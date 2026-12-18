import axios from '@/utils/axios';
import { isContentDmcaBlocked } from '@/lib/dmca';
import {
  signScraperRequest,
  getScraperAuthHeaders,
  decryptScraperPayload,
} from '@/lib/scrapers/scraper-security';

// ----------------------------------------------------------------------

const SCRAPER_API_BASE = (
  process.env.NEXT_PUBLIC_SCRAPER_API_URL || 'https://api.youplex.site'
).replace(/\/+$/, '');

export const FALLBACK_ASIAN_PROVIDERS = [
  {
    id: 'asiaflix',
    label: '🪷 Lotus',
    name: 'Lotus',
    displayName: 'Lotus',
    providerName: 'Lotus',
    supportedContent: ['tv', 'movie'],
    isAsianProvider: true,
  },
];

let cachedAsianProviders = null;
let cachedAsianProvidersAt = 0;
let inflightAsianProviders = null;

const TMDB_IMAGE_POSTER = 'https://image.tmdb.org/t/p/w500';
const TMDB_IMAGE_BACKDROP = 'https://image.tmdb.org/t/p/w1280';
const TMDB_IMAGE_PROFILE = 'https://image.tmdb.org/t/p/w185';

const DATA_CACHE_TTL_MS = 5 * 60 * 1000;
const STAR_CACHE_TTL_MS = 60 * 60 * 1000;

const asiaDataCache = new Map();
let cachedStars = null;
let cachedStarsTs = 0;

export const ASIA_COUNTRIES = [
  { code: '', label: 'All Asia' },
  { code: 'KR', label: 'South Korea', shortLabel: 'K-Drama' },
  { code: 'CN', label: 'China', shortLabel: 'C-Drama' },
  { code: 'JP', label: 'Japan', shortLabel: 'J-Drama' },
  { code: 'TH', label: 'Thailand', shortLabel: 'Thai' },
  { code: 'HK', label: 'Hong Kong', shortLabel: 'HK' },
  { code: 'TW', label: 'Taiwan', shortLabel: 'Taiwan' },
  { code: 'PH', label: 'Philippines', shortLabel: 'Pinoy' },
];

export const ALL_ASIA_COUNTRY_CODES = 'KR|CN|JP|TH|HK|TW|PH';

const ASIA_COUNTRY_CODES_SET = new Set(['KR', 'CN', 'JP', 'TH', 'HK', 'TW', 'PH']);
const ASIA_LANG_SET = new Set(['ko', 'zh', 'ja', 'th', 'tl', 'cn', 'yue']);

const COUNTRY_NAME_MAP = {
  KR: 'South Korea',
  CN: 'China',
  JP: 'Japan',
  TH: 'Thailand',
  HK: 'Hong Kong',
  TW: 'Taiwan',
  PH: 'Philippines',
};

const LANG_TO_COUNTRY_MAP = {
  ko: 'KR',
  zh: 'CN',
  cn: 'HK',
  yue: 'HK',
  ja: 'JP',
  th: 'TH',
  tl: 'PH',
};

export const ASIA_GENRES = [
  { id: 'all', label: 'All Genres' },
  { id: '18', label: 'Drama', tv: '18', movie: '18' },
  { id: 'romance', label: 'Romance', tvKeyword: '9840', tv: '18', movie: '10749' },
  { id: '10759', label: 'Action & Adventure', tv: '10759', movie: '28' },
  { id: '10765', label: 'Fantasy & Sci-Fi', tv: '10765', movie: '14' },
  { id: '9648', label: 'Mystery', tv: '9648', movie: '9648' },
  { id: '35', label: 'Comedy', tv: '35', movie: '35' },
  { id: '80', label: 'Crime', tv: '80', movie: '80' },
  { id: '10751', label: 'Family', tv: '10751', movie: '10751' },
];

const POPULAR_STAR_NAMES = [
  'Song Joong-ki',
  'Kim Soo-hyun',
  'Ji Chang-wook',
  'Lee Min-ho',
  'Park Shin-hye',
  'Bae Suzy',
  'Gong Yoo',
  'Cha Eun-woo',
  'Xiao Zhan',
  'Dilraba Dilmurat',
  'Zhao Lusi',
  'Yang Yang',
  'Kento Yamazaki',
  'Bright Vachirawit',
  'Byeon Woo-seok',
  'Kim Ji-won',
];

// ----------------------------------------------------------------------

function getCached(key, ttl = DATA_CACHE_TTL_MS) {
  const entry = asiaDataCache.get(key);
  if (entry && Date.now() - entry.ts < ttl) {
    return entry.data;
  }
  return null;
}

function setCached(key, data) {
  if (asiaDataCache.size > 120) {
    const oldestKey = asiaDataCache.keys().next().value;
    asiaDataCache.delete(oldestKey);
  }
  asiaDataCache.set(key, { ts: Date.now(), data });
}

function resolveCountryCode(item) {
  const origins = Array.isArray(item?.origin_country) ? item.origin_country : [];
  const asianOrigin = origins.find((c) => ASIA_COUNTRY_CODES_SET.has(c));
  if (asianOrigin) return asianOrigin;
  if (item?.original_language && LANG_TO_COUNTRY_MAP[item.original_language]) {
    return LANG_TO_COUNTRY_MAP[item.original_language];
  }
  return origins[0] || '';
}

function normalizeAsiaItem(item, forcedType, fallbackCountry) {
  if (!item?.id) return null;
  const mediaType =
    forcedType || (item.media_type === 'movie' || item.title ? 'movie' : 'tv');
  const title = item.name || item.title || item.original_name || item.original_title || 'Untitled';
  const originalTitle = item.original_name || item.original_title || '';
  const releaseDate = item.first_air_date || item.release_date || '';
  const year = releaseDate && /^\d{4}/.test(releaseDate) ? releaseDate.slice(0, 4) : '';
  const countryCode = resolveCountryCode(item) || fallbackCountry || '';

  return {
    id: item.id,
    type: mediaType,
    title,
    originalTitle,
    poster: item.poster_path ? `${TMDB_IMAGE_POSTER}${item.poster_path}` : '/assets/placeholder.jpg',
    backdrop: item.backdrop_path
      ? `${TMDB_IMAGE_BACKDROP}${item.backdrop_path}`
      : item.poster_path
        ? `${TMDB_IMAGE_POSTER}${item.poster_path}`
        : '/fallback-backdrop.jpg',
    overview: item.overview || '',
    rating: Number(item.vote_average || 0),
    year,
    releaseDate,
    countryCode,
    countryLabel: COUNTRY_NAME_MAP[countryCode] || 'Asia',
    genreIds: Array.isArray(item.genre_ids) ? item.genre_ids : [],
    status: item.status || '',
  };
}

function filterValidAsiaItems(rawResults, forcedType, fallbackCountry) {
  const seen = new Set();
  const normalized = [];

  for (const raw of rawResults || []) {
    if (!raw?.id || !raw.poster_path) continue;
    const genreIds = Array.isArray(raw.genre_ids) ? raw.genre_ids : [];
    // Exclude Animation (16), Documentary (99), Kids (10762), News (10763), Reality (10764), Talk (10767)
    if (
      genreIds.includes(16) ||
      genreIds.includes(99) ||
      genreIds.includes(10762) ||
      genreIds.includes(10763) ||
      genreIds.includes(10764) ||
      genreIds.includes(10767)
    ) {
      continue;
    }

    const item = normalizeAsiaItem(raw, forcedType, fallbackCountry);
    if (!item) continue;

    const key = `${item.type}-${item.id}`;
    if (seen.has(key)) continue;
    if (isContentDmcaBlocked({ id: item.id, type: item.type, title: item.title })) continue;

    seen.add(key);
    normalized.push(item);
  }

  return normalized;
}

async function discoverAsia(mediaType, params = {}, fallbackCountry = '') {
  const cacheKey = `discover:${mediaType}:${JSON.stringify(params)}:${fallbackCountry}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const queryParams = {
    include_adult: false,
    without_genres: '16,99,10762,10763,10764,10767',
    ...params,
  };

  const res = await axios.get(`/discover/${mediaType}`, { params: queryParams });
  const results = filterValidAsiaItems(res.data?.results, mediaType, fallbackCountry);
  const payload = {
    results,
    pageInfo: {
      currentPage: Number(res.data?.page || params.page || 1),
      totalPages: Number(res.data?.total_pages || 1),
      hasNextPage: Number(res.data?.page || 1) < Number(res.data?.total_pages || 1),
      total: Number(res.data?.total_results || results.length),
    },
  };

  setCached(cacheKey, payload);
  return payload;
}

export async function getPopularAsianStars() {
  if (cachedStars && Date.now() - cachedStarsTs < STAR_CACHE_TTL_MS) {
    return cachedStars;
  }

  const settled = await Promise.allSettled(
    POPULAR_STAR_NAMES.map(async (name) => {
      const res = await axios.get('/search/person', {
        params: { query: name, include_adult: false, page: 1 },
      });
      const person = (res.data?.results || []).find((p) => p?.profile_path) || res.data?.results?.[0];
      if (!person?.profile_path) return null;
      return {
        id: person.id,
        name: person.name || name,
        profileImage: `${TMDB_IMAGE_PROFILE}${person.profile_path}`,
        knownForDepartment: person.known_for_department || 'Acting',
      };
    })
  );

  const stars = settled
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);

  if (stars.length > 0) {
    cachedStars = stars;
    cachedStarsTs = Date.now();
  }

  return stars;
}

// ----------------------------------------------------------------------

export async function getAsiaHomeData() {
  const cached = getCached('asia-home-data');
  if (cached) return cached;

  const today = new Date();
  const sixtyDaysAgo = new Date(today.getTime() - 60 * 24 * 60 * 60 * 1000);
  const todayStr = today.toISOString().slice(0, 10);
  const pastStr = sixtyDaysAgo.toISOString().slice(0, 10);

  const settled = await Promise.allSettled([
    // 0: Hero / Top Trending Asian Dramas
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      sort_by: 'popularity.desc',
      'vote_count.gte': 15,
      page: 1,
    }),
    // 1: Latest Updates (recently aired scripted dramas)
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      'air_date.gte': pastStr,
      'air_date.lte': todayStr,
      sort_by: 'popularity.desc',
      'vote_count.gte': 10,
      page: 1,
    }),
    // 2: K-Dramas
    discoverAsia('tv', { with_origin_country: 'KR', sort_by: 'popularity.desc', 'vote_count.gte': 10, page: 1 }, 'KR'),
    // 3: C-Dramas
    discoverAsia('tv', { with_origin_country: 'CN', sort_by: 'popularity.desc', 'vote_count.gte': 10, page: 1 }, 'CN'),
    // 4: Thai Dramas
    discoverAsia('tv', { with_origin_country: 'TH', sort_by: 'popularity.desc', 'vote_count.gte': 10, page: 1 }, 'TH'),
    // 5: Japanese Dramas
    discoverAsia('tv', { with_origin_country: 'JP', sort_by: 'popularity.desc', 'vote_count.gte': 10, page: 1 }, 'JP'),
    // 6: Philippines
    discoverAsia('tv', { with_origin_country: 'PH', sort_by: 'popularity.desc', 'vote_count.gte': 5, page: 1 }, 'PH'),
    // 7: Hong Kong & Taiwan
    discoverAsia('tv', { with_origin_country: 'HK|TW', sort_by: 'popularity.desc', 'vote_count.gte': 5, page: 1 }),
    // 8: Sweet Romance (TV romance keyword 9840)
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      with_keywords: '9840',
      sort_by: 'popularity.desc',
      page: 1,
    }),
    // 9: Action & Adventure
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      with_genres: '10759',
      sort_by: 'popularity.desc',
      page: 1,
    }),
    // 10: Fantasy & Sci-Fi
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      with_genres: '10765',
      sort_by: 'popularity.desc',
      page: 1,
    }),
    // 11: Mystery & Suspense
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      with_genres: '9648',
      sort_by: 'popularity.desc',
      page: 1,
    }),
    // 12: Comedy
    discoverAsia('tv', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      with_genres: '35',
      sort_by: 'popularity.desc',
      page: 1,
    }),
    // 13: Asian Movies
    discoverAsia('movie', {
      with_origin_country: ALL_ASIA_COUNTRY_CODES,
      sort_by: 'popularity.desc',
      'vote_count.gte': 10,
      page: 1,
    }),
    // 14: Popular Asian Stars
    getPopularAsianStars(),
  ]);

  const pickResults = (idx) =>
    settled[idx]?.status === 'fulfilled' ? settled[idx].value?.results || [] : [];

  const trending = pickResults(0);
  const heroPool = trending.filter((item) => item.backdrop && !item.backdrop.includes('placeholder'));
  const latestUpdatesRaw = pickResults(1);

  const payload = {
    hero: (heroPool.length ? heroPool : trending).slice(0, 8),
    topTrending: trending.slice(0, 10),
    latestUpdates: (latestUpdatesRaw.length ? latestUpdatesRaw : trending).slice(0, 18),
    kdramas: pickResults(2).slice(0, 18),
    cdramas: pickResults(3).slice(0, 18),
    thaiDramas: pickResults(4).slice(0, 18),
    jdramas: pickResults(5).slice(0, 18),
    philippineDramas: pickResults(6).slice(0, 18),
    hkTaiwanDramas: pickResults(7).slice(0, 18),
    romance: pickResults(8).slice(0, 18),
    action: pickResults(9).slice(0, 18),
    fantasy: pickResults(10).slice(0, 18),
    mystery: pickResults(11).slice(0, 18),
    comedy: pickResults(12).slice(0, 18),
    asianMovies: pickResults(13).slice(0, 18),
    popularStars: settled[14]?.status === 'fulfilled' ? settled[14].value || [] : [],
  };

  setCached('asia-home-data', payload);
  return payload;
}

export async function browseAsia({
  search = '',
  country = '',
  genre = 'all',
  year = '',
  status = '',
  type = 'tv',
  sort = 'popularity.desc',
  page = 1,
} = {}) {
  const trimmedSearch = String(search || '').trim();
  const targetType = type === 'movie' ? 'movie' : 'tv';
  const genreConfig = ASIA_GENRES.find((g) => g.id === genre);

  if (trimmedSearch) {
    const cacheKey = `search:${targetType}:${trimmedSearch.toLowerCase()}:${country}:${genre}:${year}:${page}`;
    const cached = getCached(cacheKey);
    if (cached) return cached;

    const endpoint = targetType === 'movie' ? '/search/movie' : '/search/tv';
    const res = await axios.get(endpoint, {
      params: { query: trimmedSearch, include_adult: false, page },
    });

    const filteredRaw = (res.data?.results || []).filter((raw) => {
      const origins = Array.isArray(raw.origin_country) ? raw.origin_country : [];
      const lang = raw.original_language || '';
      const isAsian =
        origins.some((c) => ASIA_COUNTRY_CODES_SET.has(c)) || ASIA_LANG_SET.has(lang);
      if (!isAsian) return false;

      if (country) {
        const resolved = resolveCountryCode(raw);
        if (!origins.includes(country) && resolved !== country) return false;
      }

      if (year) {
        const date = raw.first_air_date || raw.release_date || '';
        if (!date.startsWith(String(year))) return false;
      }

      if (genreConfig && genreConfig.id !== 'all') {
        const targetGenreId = Number(
          targetType === 'movie' ? genreConfig.movie : genreConfig.tv
        );
        if (targetGenreId && !(raw.genre_ids || []).includes(targetGenreId)) {
          return false;
        }
      }

      return true;
    });

    const results = filterValidAsiaItems(filteredRaw, targetType, country);
    const payload = {
      results,
      pageInfo: {
        currentPage: Number(res.data?.page || page),
        totalPages: Number(res.data?.total_pages || 1),
        hasNextPage: Number(res.data?.page || 1) < Number(res.data?.total_pages || 1),
        total: results.length,
      },
    };
    setCached(cacheKey, payload);
    return payload;
  }

  const discoverParams = {
    with_origin_country: country || ALL_ASIA_COUNTRY_CODES,
    sort_by: sort || 'popularity.desc',
    page,
  };

  if (genreConfig && genreConfig.id !== 'all') {
    if (targetType === 'tv') {
      if (genreConfig.tvKeyword) {
        discoverParams.with_keywords = genreConfig.tvKeyword;
      } else if (genreConfig.tv) {
        discoverParams.with_genres = genreConfig.tv;
      }
    } else if (genreConfig.movie) {
      discoverParams.with_genres = genreConfig.movie;
    }
  }

  if (year) {
    if (targetType === 'movie') {
      discoverParams.primary_release_year = year;
    } else {
      discoverParams.first_air_date_year = year;
    }
  }

  if (status && targetType === 'tv') {
    // TMDB TV statuses: 0 = Returning Series, 2 = Planned, 3 = Ended
    discoverParams.with_status = status;
  }

  return discoverAsia(targetType, discoverParams, country);
}

// ----------------------------------------------------------------------

export function isAsianMedia(media) {
  if (!media || typeof media !== 'object') return false;

  const genreIds = [
    ...(Array.isArray(media.genre_ids) ? media.genre_ids : []),
    ...(Array.isArray(media.genres) ? media.genres.map((g) => g?.id ?? g) : []),
  ].map(Number);

  // Exclude animation (Anime belongs in /anime)
  if (genreIds.includes(16)) return false;

  const origins = [
    ...(Array.isArray(media.origin_country) ? media.origin_country : []),
    ...(Array.isArray(media.production_countries)
      ? media.production_countries.map((c) => c?.iso_3166_1).filter(Boolean)
      : []),
  ];

  if (origins.some((c) => ASIA_COUNTRY_CODES_SET.has(String(c).toUpperCase()))) {
    return true;
  }

  const lang = String(media.original_language || '').toLowerCase();
  return ASIA_LANG_SET.has(lang);
}

export async function fetchActiveAsianProviders({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedAsianProviders && now - cachedAsianProvidersAt < DATA_CACHE_TTL_MS) {
    return cachedAsianProviders;
  }

  if (!forceRefresh && inflightAsianProviders) {
    return inflightAsianProviders;
  }

  inflightAsianProviders = (async () => {
    try {
      const { ts, sig } = signScraperRequest('providers', 'list');
      const url = `${SCRAPER_API_BASE}/providers/asian?_ts=${encodeURIComponent(ts)}&_sig=${encodeURIComponent(sig)}`;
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
        cachedAsianProviders = rawList.map((p) => {
          const cleanName = p.providerName || p.displayName || p.name || p.id;
          return {
            id: p.id,
            label: p.label || p.name || p.id,
            name: cleanName,
            displayName: p.displayName || cleanName,
            providerName: cleanName,
            priority: p.priority ?? 0,
            supportedContent: ['tv', 'movie'],
            isAsianProvider: true,
          };
        });
        cachedAsianProvidersAt = Date.now();
        return cachedAsianProviders;
      }
    } catch {
      // Fall back to default Asian provider list
    } finally {
      inflightAsianProviders = null;
    }
    return cachedAsianProviders || FALLBACK_ASIAN_PROVIDERS;
  })();

  return inflightAsianProviders;
}

export async function getAsianStreams({
  type = 'tv',
  tmdbId,
  season = 1,
  episode = 1,
  title = '',
  altTitle = '',
  year = '',
  provider = '',
  refresh = false,
} = {}) {
  const cleanId = tmdbId != null ? String(tmdbId).trim() : '';
  const cleanType = type === 'movie' ? 'movie' : 'tv';
  const signTarget = cleanId || String(title || '').trim();

  if (!signTarget) {
    return { success: false, sources: [], subtitles: [] };
  }

  if (isContentDmcaBlocked({ id: cleanId, type: cleanType, title })) {
    return {
      success: false,
      sources: [],
      subtitles: [],
      error: 'Gone - Content removed pursuant to DMCA',
    };
  }

  const { ts, sig } = signScraperRequest('asian', signTarget);
  const params = new URLSearchParams({
    _enc: '1',
    _ts: ts,
    _sig: sig,
  });

  if (title) params.set('title', title);
  if (altTitle && altTitle !== title) params.set('altTitle', altTitle);
  if (year) params.set('year', String(year));
  if (provider) params.set('provider', provider);
  if (refresh) params.set('refresh', 'true');

  const path =
    cleanType === 'movie'
      ? `/scrape/asian/movie/${encodeURIComponent(cleanId || signTarget)}`
      : `/scrape/asian/tv/${encodeURIComponent(cleanId || signTarget)}/${encodeURIComponent(String(season || 1))}/${encodeURIComponent(String(episode || 1))}`;

  const url = `${SCRAPER_API_BASE}${path}?${params.toString()}`;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        ...getScraperAuthHeaders('asian', signTarget),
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
        subtitles: [],
      };
    }

    const sources = Array.isArray(decrypted?.sources) ? decrypted.sources : [];
    return {
      ...decrypted,
      success: Boolean(decrypted?.success || sources.length > 0),
      sources,
      subtitles: Array.isArray(decrypted?.subtitles) ? decrypted.subtitles : [],
      provider: decrypted?.provider || provider || 'asiaflix',
      providerLabel: (
        decrypted?.providerLabel ||
        decrypted?.label ||
        decrypted?.providerName ||
        decrypted?.provider ||
        'Lotus'
      )
        .replace(/\s*\([^)]*\)/g, '')
        .trim(),
    };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Failed to load Asian streams',
      sources: [],
      subtitles: [],
    };
  }
}
