// ----------------------------------------------------------------------

import axios, { endpoints } from '@/utils/axios';
import { fetchActiveScraperProviders } from '@/lib/scrapers/provider-config';
import { providers, getEmbedUrl, DEFAULT_PROVIDER_ID } from '@/config/providers';
import { isContentDmcaBlocked } from '@/lib/dmca';

const TMDB_LIST_CACHE_TTL_MS = 5 * 60 * 1000;
const tmdbListCache = new Map();

async function withTmdbCache(key, fetcher) {
  const cached = tmdbListCache.get(key);
  if (cached && Date.now() - cached.ts < TMDB_LIST_CACHE_TTL_MS) {
    return cached.data;
  }

  const data = await fetcher();
  if (data) {
    if (tmdbListCache.size > 150) {
      const oldestKey = tmdbListCache.keys().next().value;
      tmdbListCache.delete(oldestKey);
    }
    tmdbListCache.set(key, { ts: Date.now(), data });
  }
  return data;
}

/**
 * Fetch active extractor providers directly from movies-scrapper API (/providers).
 */
export async function getActiveProviders(opts = {}) {
  return fetchActiveScraperProviders(opts);
}

// ----------------------------------------------------------------------

/**
 * Fetch Movies / Shows (by category or custom endpoint)
 * @param {string} endpointOrCategory - The TMDB endpoint path
 * @param {number} page - Default 1
 */
export async function getMovies(endpointOrCategory = 'popular', page = 1) {
  const url =
    typeof endpointOrCategory === 'string' && endpointOrCategory.startsWith('/')
      ? endpointOrCategory
      : endpoints.tmdb.movie(endpointOrCategory || 'popular');

  return withTmdbCache(`movies:${url}:${page}`, async () => {
    const res = await axios.get(url, { params: { page } });
    return res.data;
  });
}

// ----------------------------------------------------------------------

/**
 * Fetch TV Shows (by category or custom endpoint)
 * @param {string} endpointOrCategory - 'popular', 'top_rated', etc. or TMDB endpoint
 * @param {number} page - Default 1
 */
export async function getTvShows(endpointOrCategory = 'popular', page = 1) {
  const url =
    typeof endpointOrCategory === 'string' && endpointOrCategory.startsWith('/')
      ? endpointOrCategory
      : endpoints.tmdb.tv(endpointOrCategory || 'popular');

  return withTmdbCache(`tv:${url}:${page}`, async () => {
    const res = await axios.get(url, { params: { page } });
    return res.data;
  });
}

// ----------------------------------------------------------------------

/**
 * Fetch Trending Content
 * @param {string} type - 'all', 'movie', 'tv', 'person'
 * @param {string} timeWindow - 'day' or 'week'
 */
export async function getTrending(type = 'all', timeWindow = 'day') {
  return withTmdbCache(`trending:${type}:${timeWindow}`, async () => {
    const res = await axios.get(endpoints.tmdb.trending(type, timeWindow));
    return res.data;
  });
}

// ----------------------------------------------------------------------

/**
 * Fetch Movie / Show by ID (for Watch page)
 * @param {string} type - 'movie' or 'tv'
 * @param {string|number} id - TMDB ID
 * @param {Object} [opts] - Optional season, episode parameters
 */
export async function getMovieOrShow(type, id, opts = {}) {
  if (!id) return null;
  if (isContentDmcaBlocked({ id, type })) {
    return null;
  }

  try {
    const isTv = type === 'tv';
    const mainEndpoint = isTv ? `/tv/${id}` : `/movie/${id}`;

    const res = await axios.get(mainEndpoint, {
      params: {
        append_to_response: 'credits,videos,recommendations,similar,images',
      },
    });

    const data = res.data;
    if (!data) return null;

    const season = opts.season || 1;
    const episode = opts.episode || 1;

    const servers = providers
      .filter((provider) => provider.enabled)
      .map((provider) => ({
        id: provider.id,
        name: provider.name,
        url: getEmbedUrl(provider.id, type, id, season, episode),
      }));

    return {
      ...data,
      id: data.id,
      title: data.title || data.name,
      overview: data.overview,
      poster: data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null,
      backdrop: data.backdrop_path ? `https://image.tmdb.org/t/p/original${data.backdrop_path}` : null,
      releaseDate: data.release_date || data.first_air_date,
      rating: data.vote_average,
      voteCount: data.vote_count,
      genres: data.genres || [],
      cast: data.credits?.cast || [],
      crew: data.credits?.crew || [],
      recommendations: data.recommendations?.results || [],
      similar: data.similar?.results || [],
      runtime: data.runtime || (data.episode_run_time ? data.episode_run_time[0] : null),
      numberOfSeasons: data.number_of_seasons || null,
      numberOfEpisodes: data.number_of_episodes || null,
      seasons: data.seasons || [],
      videoUrl: getEmbedUrl(DEFAULT_PROVIDER_ID, type, id, season, episode),
      servers,
    };
  } catch (error) {
    console.error('Failed to fetch media details:', error);
    return null;
  }
}

// ----------------------------------------------------------------------

/**
 * Fetch Play Sources (HLS/Dash streams) with real-time SSE progress streaming support
 * @param {string} type - 'movie' or 'tv'
 * @param {string|number} id - TMDB ID
 * @param {Object} opts - Additional options (season, episode, provider, title, year, seasonId, episodeId, imdbId)
 * @param {Function} [onProgress] - Optional real-time progress callback: (event) => void
 */
export async function getPlaySources(type, id, opts = {}, onProgress = null) {
  if (!id) return { sources: [], subtitles: [] };

  if (isContentDmcaBlocked({ id, type, title: opts?.title })) {
    return {
      success: false,
      sources: [],
      subtitles: [],
      error: 'Gone - Content removed pursuant to DMCA',
    };
  }

  // Priority 1: When in the browser, scrape directly client-side via movies-scrapper API (api.youplex.site)
  // This bypasses Next.js proxy overhead and streams SSE progress directly from the scraper backend.
  if (typeof window !== 'undefined') {
    try {
      const { scrapeMedia } = await import('@/lib/providers');
      const excludeList = Array.isArray(opts.exclude)
        ? opts.exclude
        : opts.exclude
        ? String(opts.exclude).split(',').map((s) => s.trim())
        : [];

      const result = await scrapeMedia({
        type,
        id,
        title: opts.title,
        releaseYear: opts.year || opts.releaseYear,
        season: opts.season,
        episode: opts.episode,
        seasonTmdbId: opts.seasonId,
        episodeTmdbId: opts.episodeId,
        imdbId: opts.imdbId,
        provider: opts.provider,
        startFrom: opts.startFrom,
        exclude: excludeList,
        onProgress,
      });

      if (result && (result.success || (result.sources || []).length > 0)) {
        return {
          success: true,
          sources: result.sources || [],
          subtitles: result.subtitles || [],
          thumbnailTrack: result.thumbnailTrack || null,
          provider: result.provider || null,
          providerLabel: (result.providerLabel || result.provider || '').replace(/\s*\([^)]*\)/g, '').trim(),
          attemptedProviders: result.attemptedProviders || [],
        };
      }

      if (result && !result.success && Array.isArray(result.attemptedProviders) && result.attemptedProviders.length > 0) {
        return {
          success: false,
          sources: [],
          subtitles: [],
          provider: opts.provider || 'none',
          error: result.error || 'All providers failed',
          attemptedProviders: result.attemptedProviders || [],
        };
      }
    } catch (clientErr) {
      console.warn('[getPlaySources] Client-side scrape failed, falling back to server route:', clientErr);
    }
  }

  const params = new URLSearchParams({
    type,
    id: String(id),
    ...(opts.season ? { season: String(opts.season) } : {}),
    ...(opts.episode ? { episode: String(opts.episode) } : {}),
    ...(opts.provider ? { provider: opts.provider } : {}),
    ...(opts.startFrom ? { startFrom: opts.startFrom } : {}),
    ...(opts.exclude ? { exclude: Array.isArray(opts.exclude) ? opts.exclude.join(String.fromCharCode(44)) : String(opts.exclude) } : {}),
    ...(opts.title ? { title: String(opts.title) } : {}),
    ...(opts.year || opts.releaseYear ? { year: String(opts.year || opts.releaseYear) } : {}),
    ...(opts.seasonId ? { seasonId: String(opts.seasonId) } : {}),
    ...(opts.episodeId ? { episodeId: String(opts.episodeId) } : {}),
    ...(opts.imdbId ? { imdbId: String(opts.imdbId) } : {}),
  });

  // If onProgress callback is provided, request SSE stream for real-time provider events
  if (typeof onProgress === 'function' && typeof window !== 'undefined') {
    params.set('stream', 'true');
    try {
      const response = await fetch(`/api/scrape?${params.toString()}`, {
        headers: {
          Accept: 'text/event-stream',
        },
      });

      if (!response.ok || !response.body) {
        throw new Error(`SSE request failed: ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResult = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          try {
            const dataStr = trimmed.slice(5).trim();
            const evt = JSON.parse(dataStr);
            onProgress(evt);

            if (evt.type === 'success') {
              finalResult = {
                ...finalResult,
                ...evt,
                sources: evt.sources?.length ? evt.sources : finalResult?.sources || [],
                subtitles: evt.subtitles?.length ? evt.subtitles : finalResult?.subtitles || [],
                thumbnailTrack: evt.thumbnailTrack || finalResult?.thumbnailTrack || null,
                attemptedProviders: evt.attemptedProviders || finalResult?.attemptedProviders || [],
              };
            } else if (evt.type === 'failure') {
              if (!finalResult || finalResult.type !== 'success') {
                finalResult = evt;
              }
            }
          } catch (e) {
            // ignore malformed event lines
          }
        }
      }

      if (finalResult?.type === 'success') {
        const cleanLabel = (finalResult.providerLabel || finalResult.label || finalResult.provider || '')
          .replace(/\s*\([^)]*\)/g, '')
          .trim();
        return {
          success: (finalResult.sources || []).length > 0,
          sources: finalResult.sources || [],
          subtitles: finalResult.subtitles || [],
          thumbnailTrack: finalResult.thumbnailTrack || null,
          provider: finalResult.provider || null,
          providerLabel: cleanLabel,
          attemptedProviders: finalResult.attemptedProviders || [],
        };
      }

      // If finished without success, return empty or fallback
      if (finalResult?.type === 'failure') {
        return {
          success: false,
          sources: [],
          subtitles: [],
          error: finalResult.error || 'No active streams found',
          attemptedProviders: finalResult.attemptedProviders || [],
        };
      }
    } catch (sseErr) {
      console.warn('SSE stream failed, falling back to standard JSON fetch:', sseErr);
      // Fall through to regular fetch below
      params.delete('stream');
    }
  }

  try {
    params.delete('stream');
    const res = await fetch(`/api/scrape?${params.toString()}`);
    if (!res.ok) {
      return { sources: [], subtitles: [] };
    }
    const data = await res.json();
    const cleanLabel = (data.providerLabel || data.provider || '')
      .replace(/\s*\([^)]*\)/g, '')
      .trim();
    return {
      success: Boolean(data.success && data.sources?.length > 0),
      sources: data.sources || [],
      subtitles: data.subtitles || [],
      thumbnailTrack: data.thumbnailTrack || null,
      provider: data.provider || null,
      providerLabel: cleanLabel,
      attemptedProviders: data.attemptedProviders || [],
    };
  } catch (error) {
    console.error('Failed to fetch play sources:', error);
    return { sources: [], subtitles: [] };
  }
}

// ----------------------------------------------------------------------

/**
 * Fetch Subtitles
 * Supports both signatures:
 *   getSubtitles(tmdbId, opts)
 *   getSubtitles(type, tmdbId, opts)
 */
export async function getSubtitles(arg1, arg2 = {}, arg3 = {}) {
  let type = 'movie';
  let tmdbId = arg1;
  let opts = arg2;

  if (typeof arg1 === 'string' && (arg1 === 'movie' || arg1 === 'tv' || arg1 === 'show')) {
    type = arg1 === 'show' ? 'tv' : arg1;
    tmdbId = arg2;
    opts = arg3 || {};
  } else if (opts?.type) {
    type = opts.type === 'show' ? 'tv' : opts.type;
  }

  // Ensure tmdbId is numeric or a valid non-type string
  if (!tmdbId || tmdbId === 'movie' || tmdbId === 'tv' || isNaN(Number(tmdbId))) {
    return [];
  }

  if (isContentDmcaBlocked({ id: tmdbId, type })) {
    return [];
  }

  try {
    const params = new URLSearchParams({
      tmdb_id: String(tmdbId),
      type,
      ...(type === 'tv' && opts?.season ? { season: String(opts.season) } : {}),
      ...(type === 'tv' && opts?.episode ? { episode: String(opts.episode) } : {}),
    });

    const res = await fetch(`/api/subtitles?${params.toString()}`);
    if (!res.ok) return [];

    const data = await res.json();
    return data.subtitles || [];
  } catch (error) {
    console.error('Failed to fetch subtitles:', error);
    return [];
  }
}

// ----------------------------------------------------------------------

/**
 * Search Movies and TV Shows
 * @param {string} query - Search term
 * @param {number} page - Default 1
 */
export async function searchMedia(query, page = 1) {
  if (!query) return { results: [] };

  const res = await axios.get(endpoints.tmdb.search, {
    params: { query, page },
  });

  return res.data;
}

// ----------------------------------------------------------------------

/**
 * Fetch details for a specific Movie or TV show
 * @param {string} type - 'movie' or 'tv'
 * @param {string|number} id - TMDB ID
 */
export async function getMediaDetails(type, id) {
  if (!id) return null;
  if (isContentDmcaBlocked({ id, type })) {
    return null;
  }

  const endpoint = endpoints.tmdb.details ? endpoints.tmdb.details(type, id) : `/${type}/${id}`;

  const res = await axios.get(endpoint, {
    params: {
      append_to_response: 'credits,videos,recommendations,similar',
    },
  });

  return res.data;
}

// ----------------------------------------------------------------------

/**
 * Fetch episode list for a TV show season
 * @param {string|number} tvId - TMDB TV Show ID
 * @param {number} seasonNumber - Season number (1-based)
 */
export async function getSeasonDetails(tvId, seasonNumber) {
  if (!tvId) return null;

  const endpoint = endpoints.tmdb.seasonDetails
    ? endpoints.tmdb.seasonDetails(tvId, seasonNumber)
    : `/tv/${tvId}/season/${seasonNumber}`;

  try {
    const res = await axios.get(endpoint);
    return res.data;
  } catch (error) {
    console.warn(`Failed to fetch season ${seasonNumber} details:`, error);
    return null;
  }
}

// ----------------------------------------------------------------------

/**
 * Fetch scene stills for a specific TV episode
 * @param {string|number} tvId - TMDB TV Show ID
 * @param {number} seasonNumber - Season number (1-based)
 * @param {number} episodeNumber - Episode number (1-based)
 */
export async function getEpisodeImages(tvId, seasonNumber, episodeNumber) {
  if (!tvId || seasonNumber == null || episodeNumber == null) return [];

  try {
    const res = await axios.get('/tv/' + tvId + '/season/' + seasonNumber + '/episode/' + episodeNumber + '/images');
    return (res.data?.stills || []).map((s) => s.file_path).filter(Boolean);
  } catch (error) {
    return [];
  }
}

export async function getRecommendations(type, id) {
  if (!id) return [];

  const endpoint = endpoints.tmdb.recommendations
    ? endpoints.tmdb.recommendations(type, id)
    : `/${type}/${id}/recommendations`;

  const res = await axios.get(endpoint);

  return res.data.results || [];
}

// ----------------------------------------------------------------------

/**
 * Fetch Credits (Cast & Crew)
 * @param {string} type - 'movie' or 'tv'
 * @param {string|number} id - TMDB ID
 */
export async function getCredits(type, id) {
  const url = id ? endpoints.tmdb.credits(type, id) : '';
  if (!url) return null;

  const res = await axios.get(url);
  return res.data;
}

// ----------------------------------------------------------------------
// Intro DB (TheIntroDB API v3) - Client-side integrations
// TheIntroDB explicitly supports CORS and should be called client-side in the browser
// to avoid Cloudflare datacenter/server-side bot protection triggers in production.
// ----------------------------------------------------------------------

const TIDB_BASE_URL = (
  process.env.NEXT_PUBLIC_TIDB_BASE_URL ||
  process.env.TIDB_BASE_URL ||
  'https://api.theintrodb.org/v4'
).replace(/\/+$/, '');

const INTRO_DB_BASE_URL = `${TIDB_BASE_URL}/media`;
const INTRO_DB_SUBMIT_URL = `${TIDB_BASE_URL}/submit`;

const INTRO_DB_SEGMENT_METADATA = {
  intro: {
    label: 'Intro',
    color: '#FFB800', // Amber / Gold
    borderColor: '#FDE047',
    icon: 'solar:play-bold',
    gradient: 'linear-gradient(90deg, #FF9800 0%, #FBBF24 100%)',
  },
  recap: {
    label: 'Recap',
    color: '#00D8F6', // Cyan / Teal
    borderColor: '#67E8F9',
    icon: 'solar:history-bold',
    gradient: 'linear-gradient(90deg, #0099B8 0%, #00D8F6 100%)',
  },
  credits: {
    label: 'Credits',
    color: '#8E33FF', // Royal Purple
    borderColor: '#C084FC',
    icon: 'solar:clapperboard-play-bold',
    gradient: 'linear-gradient(90deg, #7C3AED 0%, #A855F7 100%)',
  },
  preview: {
    label: 'Preview',
    color: '#22C55E', // Emerald Green
    borderColor: '#86EFAC',
    icon: 'solar:eye-bold',
    gradient: 'linear-gradient(90deg, #059669 0%, #22C55E 100%)',
  },
};

/**
 * Normalizes raw Intro DB payload into clean, chronological video segments in seconds.
 */
function normalizeIntroDbSegments(data, durationSec = null) {
  if (!data) return [];

  const segments = [];
  const categoryKeys = ['recap', 'intro', 'preview', 'credits'];

  for (const cat of categoryKeys) {
    const list = data[cat];
    if (Array.isArray(list)) {
      list.forEach((item, index) => {
        const startSec = item.start_ms != null ? Math.max(0, item.start_ms / 1000) : 0;
        const endSec = item.end_ms != null ? Math.max(0, item.end_ms / 1000) : durationSec;

        const meta = INTRO_DB_SEGMENT_METADATA[cat] || {
          label: cat.charAt(0).toUpperCase() + cat.slice(1),
          color: '#E5A00D',
          borderColor: '#FDE047',
          icon: 'solar:play-bold',
        };

        segments.push({
          id: `${cat}-${index}-${startSec}`,
          type: cat,
          label: meta.label,
          color: meta.color,
          borderColor: meta.borderColor,
          gradient: meta.gradient,
          icon: meta.icon,
          start: startSec,
          end: endSec,
          startMs: item.start_ms,
          endMs: item.end_ms,
        });
      });
    }
  }

  // Sort segments chronologically
  segments.sort((a, b) => a.start - b.start);

  return segments;
}

// Client-side cache to avoid repeat network requests and respect IntroDB rate limits
const introDbCache = new Map();
const INTRO_DB_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

function getFromIntroDbCache(key) {
  const now = Date.now();
  const cached = introDbCache.get(key);
  if (cached) {
    if (now - cached.timestamp < INTRO_DB_CACHE_TTL_MS) {
      return cached.data;
    }
    introDbCache.delete(key);
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const stored = window.sessionStorage.getItem(`tidb_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (now - parsed.timestamp < INTRO_DB_CACHE_TTL_MS) {
          introDbCache.set(key, parsed);
          return parsed.data;
        }
        window.sessionStorage.removeItem(`tidb_${key}`);
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function setToIntroDbCache(key, data) {
  const entry = { data, timestamp: Date.now() };
  introDbCache.set(key, entry);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(`tidb_${key}`, JSON.stringify(entry));
    } catch {
      // ignore quota limits
    }
  }
}

/**
 * Fetch Intro/Recap/Credits/Preview timestamps from Intro DB directly client-side.
 * Client-side querying bypasses Cloudflare bot protection which blocks server-side IP calls in production.
 *
 * @param {Object} params
 * @param {string|number} params.tmdbId - TMDB ID
 * @param {string} [params.imdbId] - Optional IMDB ID
 * @param {string|number} [params.tvdbId] - Optional TVDB ID
 * @param {'movie'|'tv'} [params.type='movie'] - Media type
 * @param {number|string} [params.season] - TV Season number
 * @param {number|string} [params.episode] - TV Episode number
 * @param {number|string} [params.durationMs] - Video duration in ms
 */
export async function getIntroTimestamps({ tmdbId, imdbId, tvdbId, type = 'movie', season, episode, durationMs } = {}) {
  if (!tmdbId && !imdbId && !tvdbId) return { success: false, segments: [] };
  if (isContentDmcaBlocked({ id: tmdbId, type })) {
    return { success: false, segments: [], message: 'Gone - Content removed pursuant to DMCA' };
  }

  const isTv = type === 'tv' || type === 'show' || Boolean(season);
  const cacheKey = [
    tmdbId || imdbId || tvdbId,
    isTv ? 'tv' : 'movie',
    isTv ? (season || '1') : 'm',
    isTv ? (episode || '1') : 'm',
  ].join(':');

  const cached = getFromIntroDbCache(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    const url = new URL(INTRO_DB_BASE_URL);
    if (tmdbId) url.searchParams.set('tmdb_id', String(tmdbId));
    if (imdbId) url.searchParams.set('imdb_id', String(imdbId));
    if (tvdbId) url.searchParams.set('tvdb_id', String(tvdbId));

    if (isTv) {
      url.searchParams.set('season', String(season || 1));
      url.searchParams.set('episode', String(episode || 1));
    }

    if (durationMs && Number(durationMs) > 0) {
      url.searchParams.set('duration_ms', String(Math.round(Number(durationMs))));
    }

    const tidbApiKey = (
      process.env.NEXT_PUBLIC_TIDB_API_KEY ||
      process.env.TIDB_API_KEY ||
      ''
    ).trim();

    // Direct client-side fetch to TheIntroDB API v4 (bypasses server bot protection in production)
    const res = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        ...(tidbApiKey ? { Authorization: `Bearer ${tidbApiKey}` } : {}),
      },
    });

    if (!res.ok) {
      if (res.status === 404) {
        const notFoundData = {
          success: false,
          segments: [],
          message: 'No intro/outro timestamps found in TheIntroDB',
        };
        setToIntroDbCache(cacheKey, notFoundData);
        return notFoundData;
      }
      throw new Error(`IntroDB HTTP ${res.status}`);
    }

    const data = await res.json();
    const durationSec = durationMs ? Math.round(Number(durationMs) / 1000) : null;
    const segments = normalizeIntroDbSegments(data, durationSec);

    const result = {
      success: true,
      segments,
      raw: data,
    };

    setToIntroDbCache(cacheKey, result);
    return result;
  } catch (error) {
    console.warn('Failed to fetch Intro DB timestamps client-side:', error);
    return { success: false, segments: [], error: error?.message || 'Network error' };
  }
}

/**
 * Submit user-voted intro/outro timestamps to Intro DB.
 * Directly called from client-side to preserve user IP origin.
 */
export async function submitIntroTimestamp(payload) {
  try {
    const {
      tmdbId,
      imdbId,
      tvdbId,
      type = 'movie',
      season,
      episode,
      segment,
      videoDurationMs,
      startMs,
      endMs,
    } = payload || {};

    if (!tmdbId && !imdbId && !tvdbId) {
      return { success: false, error: 'One of tmdbId, imdbId, or tvdbId is required' };
    }

    if (!segment || startMs == null || endMs == null) {
      return { success: false, error: 'segment, startMs, and endMs are required' };
    }

    const body = {
      ...(tmdbId ? { tmdb_id: Number(tmdbId) } : {}),
      ...(imdbId ? { imdb_id: String(imdbId) } : {}),
      ...(tvdbId ? { tvdb_id: Number(tvdbId) } : {}),
      type: type === 'show' ? 'tv' : type,
      segment,
      start_ms: Number(startMs),
      end_ms: Number(endMs),
      ...(videoDurationMs != null ? { video_duration_ms: Number(videoDurationMs) } : {}),
      ...(type === 'tv' || season ? { season: Number(season || 1), episode: Number(episode || 1) } : {}),
    };

    const tidbApiKey = (
      process.env.NEXT_PUBLIC_TIDB_API_KEY ||
      process.env.TIDB_API_KEY ||
      ''
    ).trim();

    // Direct client-side POST to TheIntroDB API v4 (bypasses server bot protection in production)
    const res = await fetch(INTRO_DB_SUBMIT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(tidbApiKey ? { Authorization: `Bearer ${tidbApiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });

    const data = await res.json();

    if (!res.ok) {
      return {
        success: false,
        error: data?.message || data?.error || 'Failed to submit timestamp to TheIntroDB',
      };
    }

    const submissions = Array.isArray(data.submissions)
      ? data.submissions
      : data.submission
      ? [data.submission]
      : [];

    return {
      success: true,
      submissions,
      raw: data,
    };
  } catch (error) {
    console.warn('Failed to submit Intro DB timestamp client-side:', error);
    return { success: false, error: error?.message || 'Network error' };
  }
}

