import { SCRAPER_API_BASE } from '@/lib/scrapers/provider-config';
import {
  signScraperRequest,
  decryptScraperPayload,
  getScraperAuthHeaders,
} from '@/lib/scrapers/scraper-security';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const MEDIA_CARD_FIELDS = `
  id
  idMal
  title {
    english
    romaji
    native
  }
  coverImage {
    extraLarge
    large
    color
  }
  bannerImage
  description(asHtml: false)
  format
  status
  episodes
  duration
  season
  seasonYear
  averageScore
  popularity
  genres
  isAdult
  nextAiringEpisode {
    episode
    airingAt
  }
`;

export function stripAniListHtml(text = '') {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .replace(/(\n\s*){2,}/g, '\n\n')
    .trim();
}

export function normalizeAniListMedia(media) {
  if (!media) return null;
  const displayTitle = media.title?.english || media.title?.romaji || media.title?.native || 'Untitled';
  const availableEpisodes = media.nextAiringEpisode?.episode
    ? Math.max(1, media.nextAiringEpisode.episode - 1)
    : media.episodes || null;

  return {
    id: media.id,
    idMal: media.idMal || null,
    title: displayTitle,
    romajiTitle: media.title?.romaji || displayTitle,
    englishTitle: media.title?.english || displayTitle,
    nativeTitle: media.title?.native || '',
    coverImage: media.coverImage?.extraLarge || media.coverImage?.large || '',
    bannerImage: media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || '',
    accentColor: media.coverImage?.color || null,
    description: stripAniListHtml(media.description || ''),
    format: media.format || 'TV',
    status: media.status || 'FINISHED',
    episodes: media.episodes || availableEpisodes || null,
    availableEpisodes: availableEpisodes || media.episodes || 1,
    duration: media.duration || 24,
    season: media.season || null,
    seasonYear: media.seasonYear || null,
    averageScore: media.averageScore || null,
    rating: media.averageScore ? Number((media.averageScore / 10).toFixed(1)) : 0,
    popularity: media.popularity || 0,
    genres: Array.isArray(media.genres) ? media.genres : [],
    nextAiringEpisode: media.nextAiringEpisode || null,
  };
}

export function getCurrentAnimeSeason() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (month >= 1 && month <= 3) return { season: 'WINTER', seasonYear: year };
  if (month >= 4 && month <= 6) return { season: 'SPRING', seasonYear: year };
  if (month >= 7 && month <= 9) return { season: 'SUMMER', seasonYear: year };
  return { season: 'FALL', seasonYear: year };
}

async function fetchAniListGraphQL(query, variables = {}, revalidate = 300) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
      ...(typeof window === 'undefined' ? { next: { revalidate } } : {}),
    });

    if (!res.ok) {
      return null;
    }

    const json = await res.json();
    return json?.data || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getAnimeHomeData() {
  const { season, seasonYear } = getCurrentAnimeSeason();

  const query = `
    query AnimeHome($season: MediaSeason, $seasonYear: Int) {
      trending: Page(page: 1, perPage: 18) {
        media(type: ANIME, isAdult: false, sort: [TRENDING_DESC, POPULARITY_DESC]) {
          ${MEDIA_CARD_FIELDS}
        }
      }
      airing: Page(page: 1, perPage: 18) {
        media(type: ANIME, isAdult: false, status: RELEASING, sort: [POPULARITY_DESC, TRENDING_DESC]) {
          ${MEDIA_CARD_FIELDS}
        }
      }
      seasonPopular: Page(page: 1, perPage: 18) {
        media(type: ANIME, isAdult: false, season: $season, seasonYear: $seasonYear, sort: [POPULARITY_DESC]) {
          ${MEDIA_CARD_FIELDS}
        }
      }
      popular: Page(page: 1, perPage: 18) {
        media(type: ANIME, isAdult: false, sort: [POPULARITY_DESC]) {
          ${MEDIA_CARD_FIELDS}
        }
      }
      topRated: Page(page: 1, perPage: 18) {
        media(type: ANIME, isAdult: false, sort: [SCORE_DESC, POPULARITY_DESC]) {
          ${MEDIA_CARD_FIELDS}
        }
      }
      movies: Page(page: 1, perPage: 18) {
        media(type: ANIME, isAdult: false, format: MOVIE, sort: [POPULARITY_DESC]) {
          ${MEDIA_CARD_FIELDS}
        }
      }
    }
  `;

  const data = await fetchAniListGraphQL(query, { season, seasonYear }, 300);

  return {
    trending: (data?.trending?.media || []).map(normalizeAniListMedia).filter(Boolean),
    airing: (data?.airing?.media || []).map(normalizeAniListMedia).filter(Boolean),
    seasonPopular: (data?.seasonPopular?.media || []).map(normalizeAniListMedia).filter(Boolean),
    popular: (data?.popular?.media || []).map(normalizeAniListMedia).filter(Boolean),
    topRated: (data?.topRated?.media || []).map(normalizeAniListMedia).filter(Boolean),
    movies: (data?.movies?.media || []).map(normalizeAniListMedia).filter(Boolean),
    seasonLabel: `${season.charAt(0) + season.slice(1).toLowerCase()} ${seasonYear}`,
  };
}

export async function browseAnime({
  search = '',
  genre = '',
  format = '',
  status = '',
  sort = 'TRENDING_DESC',
  page = 1,
  perPage = 24,
} = {}) {
  const query = `
    query BrowseAnime(
      $page: Int,
      $perPage: Int,
      $search: String,
      $genre: String,
      $format: MediaFormat,
      $status: MediaStatus,
      $sort: [MediaSort]
    ) {
      Page(page: $page, perPage: $perPage) {
        pageInfo {
          total
          currentPage
          lastPage
          hasNextPage
        }
        media(
          type: ANIME,
          isAdult: false,
          search: $search,
          genre: $genre,
          format: $format,
          status: $status,
          sort: $sort
        ) {
          ${MEDIA_CARD_FIELDS}
        }
      }
    }
  `;

  const variables = {
    page,
    perPage,
    sort: [sort || 'TRENDING_DESC'],
    ...(search?.trim() ? { search: search.trim() } : {}),
    ...(genre ? { genre } : {}),
    ...(format ? { format } : {}),
    ...(status ? { status } : {}),
  };

  const data = await fetchAniListGraphQL(query, variables, 60);
  const pageData = data?.Page;

  return {
    results: (pageData?.media || []).map(normalizeAniListMedia).filter(Boolean),
    pageInfo: pageData?.pageInfo || {
      total: 0,
      currentPage: page,
      lastPage: 1,
      hasNextPage: false,
    },
  };
}

export async function getAnimeDetails(id) {
  const numericId = parseInt(id, 10);
  if (!numericId || Number.isNaN(numericId)) return null;

  const query = `
    query AnimeDetails($id: Int) {
      Media(id: $id, type: ANIME) {
        ${MEDIA_CARD_FIELDS}
        startDate { year month day }
        endDate { year month day }
        studios(isMain: true) {
          nodes { id name }
        }
        trailer {
          id
          site
        }
        relations {
          edges {
            relationType(version: 2)
            node {
              id
              idMal
              type
              format
              status
              episodes
              averageScore
              title { english romaji }
              coverImage { large extraLarge }
            }
          }
        }
        recommendations(page: 1, perPage: 12, sort: RATING_DESC) {
          nodes {
            mediaRecommendation {
              ${MEDIA_CARD_FIELDS}
            }
          }
        }
      }
    }
  `;

  const data = await fetchAniListGraphQL(query, { id: numericId }, 300);
  const raw = data?.Media;
  if (!raw || raw.isAdult) return null;

  const base = normalizeAniListMedia(raw);
  const relatedAnime = (raw.relations?.edges || [])
    .filter((edge) => edge?.node?.type === 'ANIME')
    .map((edge) => ({
      ...normalizeAniListMedia(edge.node),
      relationType: String(edge.relationType || '').replace(/_/g, ' '),
    }))
    .filter(Boolean);

  const recommendations = (raw.recommendations?.nodes || [])
    .map((node) => normalizeAniListMedia(node?.mediaRecommendation))
    .filter(Boolean);

  return {
    ...base,
    startDate: raw.startDate || null,
    endDate: raw.endDate || null,
    studios: (raw.studios?.nodes || []).map((s) => s.name).filter(Boolean),
    trailer: raw.trailer || null,
    relatedAnime,
    recommendations,
  };
}

const FALLBACK_ANIME_PROVIDERS = [{ id: 'zorotv', label: '⛩️ Kitsune', name: 'Kitsune' }];
let cachedAnimeProviders = null;
let cachedAnimeProvidersAt = 0;
let inflightAnimeProviders = null;

export async function fetchActiveAnimeProviders({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedAnimeProviders && now - cachedAnimeProvidersAt < 5 * 60 * 1000) {
    return cachedAnimeProviders;
  }

  if (!forceRefresh && inflightAnimeProviders) {
    return inflightAnimeProviders;
  }

  inflightAnimeProviders = (async () => {
    try {
      const { ts, sig } = signScraperRequest('providers', 'list');
      const url = `${SCRAPER_API_BASE}/providers/anime?_ts=${encodeURIComponent(ts)}&_sig=${encodeURIComponent(sig)}`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          ...getScraperAuthHeaders('providers', 'list'),
        },
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const rawList = Array.isArray(json?.providers) ? json.providers : [];
      if (rawList.length > 0) {
        cachedAnimeProviders = rawList.map((p) => ({
          id: p.id,
          label: p.label || p.name || p.id,
          name: p.providerName || p.displayName || p.name || p.id,
        }));
        cachedAnimeProvidersAt = Date.now();
        return cachedAnimeProviders;
      }
    } catch {
      // Fall back to default provider list
    } finally {
      inflightAnimeProviders = null;
    }
    return cachedAnimeProviders || FALLBACK_ANIME_PROVIDERS;
  })();

  return inflightAnimeProviders;
}

export async function getAnimeStreams({
  anilistId,
  malId,
  episode = 1,
  audio = 'sub',
  title = '',
  altTitle = '',
  provider = '',
  refresh = false,
}) {
  if (!anilistId) {
    return { success: false, sources: [], embeds: [], subtitles: [] };
  }

  const cleanId = String(anilistId);
  const { ts, sig } = signScraperRequest('anime', cleanId);
  const params = new URLSearchParams({
    audio: audio === 'dub' ? 'dub' : 'sub',
    _enc: '1',
    _ts: ts,
    _sig: sig,
  });

  if (malId) params.set('malId', String(malId));
  if (title) params.set('title', title);
  if (altTitle && altTitle !== title) params.set('altTitle', altTitle);
  if (provider) params.set('provider', provider);
  if (refresh) params.set('refresh', 'true');

  const url = `${SCRAPER_API_BASE}/scrape/anime/${encodeURIComponent(cleanId)}/${encodeURIComponent(String(episode))}?${params.toString()}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...getScraperAuthHeaders('anime', cleanId),
      },
      cache: 'no-store',
    });

    const json = await res.json();
    const decrypted = decryptScraperPayload(json);
    if (!res.ok) {
      return {
        success: false,
        error: decrypted?.error || `HTTP ${res.status}`,
        sources: [],
        embeds: [],
        subtitles: [],
      };
    }

    return decrypted;
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Failed to load anime streams',
      sources: [],
      embeds: [],
      subtitles: [],
    };
  }
}
