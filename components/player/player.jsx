'use client';

import '@vidstack/react/player/styles/base.css';
import '@vidstack/react/player/styles/default/captions.css';

import { Iconify } from '@/components/iconify';
import { getIntroTimestamps } from '@/actions/api';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import { Track, Captions, MediaPlayer, MediaProvider, isHLSProvider } from '@vidstack/react';
import { getEmbedUrl, DEFAULT_PROVIDER_ID, providers as defaultProviders } from '@/config/providers';
import {
  supportsHevcPlayback,
  isLikelyHevc4kSource,
  prewarmScrape,
  recordProviderHealth,
} from '@/lib/player-enhancements';

import Box from '@mui/material/Box';
import Menu from '@mui/material/Menu';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import { alpha } from '@mui/material/styles';
import MenuItem from '@mui/material/MenuItem';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';
import CircularProgress from '@mui/material/CircularProgress';

import NativeControls from './native-controls';

// ----------------------------------------------------------------------

const MODE_KEY = 'youplex-playback-mode';

const BRAND_COLOR = '#FF3030';

/**
 * Disguise real extractor names in the UI with a fixed pool of neutral alias
 * words. The alias for a provider is derived from a stable hash of its id.
 */
const EXTRACTOR_ALIASES = [
  'Aurora',
  'Nova',
  'Polaris',
  'Orbit',
  'Zenith',
  'Vega',
  'Atlas',
  'Phoenix',
  'Pulsar',
  'Meridian',
  'Quasar',
  'Titan',
  'Solstice',
  'Comet',
  'Drift',
  'Eclipse',
];

function hashId(value) {
  const text = String(value ?? '');
  return Array.from(text).reduce((hash, ch) => Math.imul(hash, 31) + ch.charCodeAt(0), 0);
}

function extractorAlias(id) {
  const hash = Math.abs(hashId(id));
  return EXTRACTOR_ALIASES[hash % EXTRACTOR_ALIASES.length];
}

/**
 * Unwrap external proxy URL wrappers (e.g. api.youplex.site/proxy, proxy.youplex.site)
 * and extract the true target URL and its embedded headers.
 */
function unwrapProxyUrl(rawUrl, existingHeaders = {}) {
  if (!rawUrl || typeof rawUrl !== 'string') return { url: '', headers: existingHeaders };
  if (
    rawUrl.includes('api.youplex.site/proxy') ||
    rawUrl.includes('proxy.youplex.site') ||
    (rawUrl.startsWith('http') && (rawUrl.includes('/m3u8-proxy?') || rawUrl.includes('/proxy?')))
  ) {
    try {
      const parsed = new URL(rawUrl);
      const inner =
        parsed.searchParams.get('url') ||
        parsed.searchParams.get('destination') ||
        parsed.searchParams.get('src');
      if (inner) {
        const headers = { ...existingHeaders };
        if (parsed.searchParams.get('referer')) headers.referer = parsed.searchParams.get('referer');
        if (parsed.searchParams.get('ref')) headers.referer = parsed.searchParams.get('ref');
        if (parsed.searchParams.get('origin')) headers.origin = parsed.searchParams.get('origin');
        if (parsed.searchParams.get('ua')) headers['user-agent'] = parsed.searchParams.get('ua');
        return { url: inner, headers };
      }
    } catch {}
  }
  return { url: rawUrl, headers: existingHeaders };
}

function isUrlProxied(url) {
  if (!url || typeof url !== 'string') return false;
  return (
    url.startsWith('/api/hls') ||
    url.startsWith('/api/subtitles') ||
    url.includes('api.youplex.site/proxy') ||
    url.includes('proxy.youplex.site') ||
    url.includes('/m3u8-proxy?') ||
    url.includes('/proxy?url=')
  );
}

function toProxyUrl(source) {
  if (!source?.url) return '';
  let rawUrl = source.url;

  // Subtitles always need CORS headers and proper VTT formatting
  if (
    source.isSubtitle ||
    rawUrl.endsWith('.vtt') ||
    rawUrl.endsWith('.srt') ||
    rawUrl.includes('.vtt?') ||
    rawUrl.includes('.srt?')
  ) {
    if (
      rawUrl.startsWith('/api/subtitles') ||
      rawUrl.includes('api.youplex.site/proxy') ||
      rawUrl.includes('proxy.youplex.site')
    ) {
      return rawUrl;
    }
    const unwrappedSub = unwrapProxyUrl(rawUrl);
    return `/api/subtitles?url=${encodeURIComponent(unwrappedSub.url || rawUrl)}`;
  }

  // If already proxied by local /api/hls, return directly
  if (rawUrl.startsWith('/api/hls')) {
    return rawUrl;
  }

  // If marked directly playable by client or already proxied by dedicated api.youplex.site / proxy.youplex.site proxy, return directly
  if (
    source.client === true ||
    rawUrl.includes('api.youplex.site/proxy') ||
    rawUrl.includes('proxy.youplex.site') ||
    source.alreadyProxied
  ) {
    return rawUrl;
  }

  // Unwrap any broken / external proxy wrapping (e.g. legacy wrappers)
  const mergedHeaders = {
    ...(source.headers || {}),
    ...(source.preferredHeaders || {}),
  };
  const { url: unwrappedUrl, headers: extractedHeaders } = unwrapProxyUrl(rawUrl, mergedHeaders);
  rawUrl = unwrappedUrl;

  if (rawUrl.startsWith('/api/hls')) {
    return rawUrl;
  }

  const isHls =
    source.type === 'hls' ||
    Boolean(source.isM3U8) ||
    rawUrl.includes('.m3u8') ||
    source.type === 'application/x-mpegurl';

  const hasHeaders = Object.keys(extractedHeaders).length > 0;

  // Route HLS streams or streams requiring custom headers through /api/hls
  if (isHls || hasHeaders) {
    const params = new URLSearchParams({ url: rawUrl });
    const referer = extractedHeaders.referer || extractedHeaders.Referer;
    const origin = extractedHeaders.origin || extractedHeaders.Origin;
    const ua = extractedHeaders['user-agent'] || extractedHeaders['User-Agent'];

    if (referer) params.set('referer', referer);
    if (origin) params.set('origin', origin);
    if (ua) params.set('ua', ua);
    return `/api/hls?${params.toString()}`;
  }

  return rawUrl;
}

function parseSourceQualityRank(s) {
  if (typeof s?.qualityRank === 'number' && Number.isFinite(s.qualityRank)) {
    return s.qualityRank;
  }
  const combined = `${s?.quality || ''} ${s?.name || ''}`.toLowerCase();
  if (/2160|4k|uhd/.test(combined)) return 2160;
  if (/1440|2k|qhd/.test(combined)) return 1440;
  if (/1080|fhd/.test(combined)) return 1080;
  if (/720|\bhd\b/.test(combined)) return 720;
  if (/480|\bsd\b/.test(combined)) return 480;
  if (/360/.test(combined)) return 360;
  if (/\b(auto|master|default)\b/.test(combined)) return 1050;
  return 900;
}

function buildChildSources(sources) {
  const list = Array.isArray(sources) ? sources : sources?.sources;
  if (!list || !Array.isArray(list) || list.length === 0) return [];

  return [...list]
    .filter((s) => Boolean(s?.url))
    .map((s) => ({
      ...s,
      qualityRank: parseSourceQualityRank(s),
    }))
    .sort((a, b) => {
      const scoreA = (a.directClient ? 2 : 0) + (a.client ? 1 : 0);
      const scoreB = (b.directClient ? 2 : 0) + (b.client ? 1 : 0);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return (b.qualityRank || 0) - (a.qualityRank || 0);
    })
    .map((s, index) => {
      const srcUrl = toProxyUrl(s);
      const isHls =
        s.type === 'hls' ||
        Boolean(s.isM3U8) ||
        s.type === 'application/x-mpegurl' ||
        s.url?.includes('.m3u8') ||
        (srcUrl.includes('.m3u8') && !srcUrl.includes('.mp4'));
      const streamType = isHls ? 'hls' : 'mp4';
      const qualityLabel = s.quality || (isHls ? 'Auto' : '1080p');
      const serverLabel = s.server || s.name || `Server ${index + 1}`;
      const optionLabel = s.optionLabel || `${serverLabel} • ${qualityLabel} (${streamType.toUpperCase()})`;

      return {
        id: s.id || `child_${index}`,
        index,
        src: srcUrl,
        type: isHls ? 'application/x-mpegurl' : 'video/mp4',
        streamType,
        quality: qualityLabel,
        qualityKey: s.qualityKey || (isHls ? 'auto' : '1080'),
        qualityRank: s.qualityRank,
        server: s.server || serverLabel,
        name: s.name || serverLabel,
        optionLabel,
        client: Boolean(s.client),
        directClient: Boolean(s.directClient),
        rawSource: s,
      };
    });
}

function toVidstackSrcs(sources) {
  return buildChildSources(sources).map((c) => ({ src: c.src, type: c.type }));
}

const EMPTY_ARRAY = Object.freeze([]);

const SUBTITLE_LANGUAGE_MAP = {
  en: 'English', eng: 'English',
  es: 'Spanish', spa: 'Spanish',
  fr: 'French', fre: 'French', fra: 'French',
  de: 'German', ger: 'German', deu: 'German',
  it: 'Italian', ita: 'Italian',
  pt: 'Portuguese', por: 'Portuguese',
  ru: 'Russian', rus: 'Russian',
  ja: 'Japanese', jpn: 'Japanese',
  ko: 'Korean', kor: 'Korean',
  zh: 'Chinese', chi: 'Chinese', zho: 'Chinese',
  ar: 'Arabic', ara: 'Arabic',
  hi: 'Hindi', hin: 'Hindi',
  id: 'Indonesian', ind: 'Indonesian',
  tr: 'Turkish', tur: 'Turkish',
  nl: 'Dutch', dut: 'Dutch', nld: 'Dutch',
  pl: 'Polish', pol: 'Polish',
  sv: 'Swedish', swe: 'Swedish',
  da: 'Danish', dan: 'Danish',
  fi: 'Finnish', fin: 'Finnish',
  no: 'Norwegian', nor: 'Norwegian',
  cs: 'Czech', ces: 'Czech', cze: 'Czech',
  el: 'Greek', ell: 'Greek', gre: 'Greek',
  he: 'Hebrew', heb: 'Hebrew',
  hu: 'Hungarian', hun: 'Hungarian',
  ro: 'Romanian', ron: 'Romanian', rum: 'Romanian',
  th: 'Thai', tha: 'Thai',
  vi: 'Vietnamese', vie: 'Vietnamese',
  uk: 'Ukrainian', ukr: 'Ukrainian',
  ms: 'Malay', msa: 'Malay', may: 'Malay',
  fil: 'Filipino', tl: 'Tagalog',
};

function normalizeSubtitles(subtitles) {
  if (!Array.isArray(subtitles)) return [];

  const seenUrls = new Set();
  const rawList = [];

  subtitles.forEach((track) => {
    if (!track?.url || seenUrls.has(track.url)) return;
    seenUrls.add(track.url);

    let langCode = (track.language || track.lang || '').toLowerCase().trim();
    let langName = SUBTITLE_LANGUAGE_MAP[langCode];
    if (!langName) {
      const raw = `${track.label || ''}`.toLowerCase();
      const matchedEntry = Object.entries(SUBTITLE_LANGUAGE_MAP).find(([, name]) => raw.includes(name.toLowerCase()));
      if (matchedEntry) {
        [langCode, langName] = matchedEntry;
      }
      if (!langName) langName = track.label || 'English';
    }

    const isCC = Boolean(
      track.isCC ||
      track.hearingImpaired ||
      /sdh|hearing[_\s]impaired|\[cc\]|\(cc\)/i.test(track.label || '') ||
      /sdh|hearing/i.test(track.url || '')
    );
    const isForced = Boolean(
      track.isForced ||
      /forced|forzar|foreign/i.test(track.label || '') ||
      /forced/i.test(track.url || '')
    );
    const isOpenSubs = Boolean(
      track.source === 'opensubtitles' ||
      /opensubtitles/i.test(track.label || '') ||
      /dl\.opensubtitles\.org/i.test(track.url || '')
    );

    const relMatch = (track.label || '').match(/(?:BluRay|BDRip|BRRip|WEB-DL|WEBRip|HDTV|HDRip|DVDRip|YIFY|PSA|RARBG)/i);
    const release = relMatch ? relMatch[0] : '';

    let category = 'stream_std';
    let baseLabel = '';

    if (isOpenSubs) {
      if (isForced) {
        category = 'os_forced';
        baseLabel = `${langName} [Forced] (OpenSubtitles)`;
      } else if (isCC) {
        category = 'os_sdh';
        baseLabel = `${langName} [SDH] (OpenSubtitles)`;
      } else if (release) {
        category = 'os_std';
        baseLabel = `${langName} [${release}] (OpenSubtitles)`;
      } else {
        category = 'os_std';
        baseLabel = `${langName} (OpenSubtitles)`;
      }
    } else if (isForced) {
      category = 'stream_forced';
      baseLabel = `${langName} [Forced]`;
    } else if (isCC) {
      category = 'stream_sdh';
      baseLabel = `${langName} [SDH]`;
    } else {
      category = 'stream_std';
      baseLabel = `${langName} [Stream]`;
    }

    rawList.push({
      ...track,
      langCode,
      langName,
      category,
      baseLabel,
      isEnglish: langName === 'English',
    });
  });

  // Cap counts per category to prevent 10+ ambiguous English options
  const categoryCounts = {};
  const filtered = [];

  rawList.forEach((item) => {
    const key = `${item.langName}_${item.category}`;
    const count = categoryCounts[key] || 0;
    const maxAllowed = item.category === 'stream_std' && item.isEnglish ? 2 : 1;
    if (count < maxAllowed) {
      categoryCounts[key] = count + 1;
      let label = item.baseLabel;
      if (count > 0 && item.category === 'stream_std') {
        label = `${item.langName} [Stream ${count + 1}]`;
      }
      filtered.push({ ...item, displayLabel: label });
    }
  });

  // Sort: English first (Stream -> SDH -> Forced -> OpenSubtitles), then others alphabetically
  const catOrder = {
    stream_std: 1,
    stream_sdh: 2,
    stream_forced: 3,
    os_std: 4,
    os_sdh: 5,
    os_forced: 6,
  };

  filtered.sort((a, b) => {
    if (a.isEnglish && !b.isEnglish) return -1;
    if (!a.isEnglish && b.isEnglish) return 1;
    if (a.langName !== b.langName) return a.langName.localeCompare(b.langName);
    return (catOrder[a.category] || 99) - (catOrder[b.category] || 99);
  });

  return filtered;
}

export default function Player({
  src,
  servers = EMPTY_ARRAY,
  directSources = EMPTY_ARRAY,
  subtitles = EMPTY_ARRAY,
  extractorProviders = EMPTY_ARRAY,
  activeExtractorId = null,
  sourcesLoading = false,
  loading = false,
  sourcesError = null,
  scrapeFeedback = null,
  onSelectExtractor,
  onAutoSwitch,
  onPlaybackSuccess,
  onRetrySources,
  allowEmbedMode = true,
  title,
  season,
  episode,
  backdrop,
  sceneImages = EMPTY_ARRAY,
  poster,
  type,
  id,
  tmdbId,
  onBack,
  timelineSegments: initialTimelineSegments = EMPTY_ARRAY,
  hasNextEpisode = false,
  onNextEpisode = null,
  chapters = null,
  cast = EMPTY_ARRAY,
  seasons = EMPTY_ARRAY,
  seasonEpisodes = EMPTY_ARRAY,
  seasonEpisodesLoading = false,
  onSelectEpisode = null,
  aspectRatio: propAspectRatio,
  height: propHeight,
  minHeight: propMinHeight,
  containerSx = null,
}) {
  const [isLoading, setIsLoading] = useState(true);
  const [embedLoading, setEmbedLoading] = useState(false);
  const [playbackMode, setPlaybackMode] = useState('native');
  const [selectedEmbedId, setSelectedEmbedId] = useState(null);
  const normalizedSubtitles = useMemo(() => normalizeSubtitles(subtitles), [subtitles]);
  const [selectedExtractorId, setSelectedExtractorId] = useState(null);
  const [selectedChildIdx, setSelectedChildIdx] = useState(0);
  const [failedExtractorId, setFailedExtractorId] = useState(null);
  const [playbackError, setPlaybackError] = useState(null);
  const [playbackAttempt, setPlaybackAttempt] = useState(0);
  const [isAutoRetrying, setIsAutoRetrying] = useState(false);
  const [isAutoSwitching, setIsAutoSwitching] = useState(false);
  const [autoSwitchNotice, setAutoSwitchNotice] = useState(null);
  const [embedHeaderVisible, setEmbedHeaderVisible] = useState(false);
  const [embedSrvAnchor, setEmbedSrvAnchor] = useState(null);
  const [timelineSegments, setTimelineSegments] = useState(initialTimelineSegments);
  const [videoDurationMs, setVideoDurationMs] = useState(null);

  const autoRetryCountRef = useRef(0);
  const hasStartedPlayingRef = useRef(false);
  const retryTimerRef = useRef(null);
  const hlsProviderRef = useRef(null);

  // Immediately halt active HLS downloads & playback on navigation click or unmount so route transitions don't stall
  useEffect(() => {
    const stopActiveStream = (destroyHls = false) => {
      try {
        const video = document.querySelector('media-player video');
        if (video) {
          video.pause();
        }
      } catch {
        // Ignore DOM errors
      }
      const hls = hlsProviderRef.current?.instance;
      if (hls) {
        try {
          hls.stopLoad?.();
          if (destroyHls) {
            hls.destroy?.();
          }
        } catch {
          // Ignore HLS teardown errors
        }
      }
      if (destroyHls) {
        hlsProviderRef.current = null;
      }
    };

    const handleDocClick = (evt) => {
      if (evt.defaultPrevented || evt.button !== 0 || evt.metaKey || evt.ctrlKey || evt.shiftKey || evt.altKey) {
        return;
      }
      const link = evt.target?.closest?.('a[href]');
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
      const href = link.getAttribute('href') || '';
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      try {
        const dest = new URL(href, window.location.href);
        if (dest.origin === window.location.origin && dest.href !== window.location.href) {
          stopActiveStream(false);
        }
      } catch {
        // Ignore malformed URLs
      }
    };

    document.addEventListener('click', handleDocClick, true);
    return () => {
      document.removeEventListener('click', handleDocClick, true);
      stopActiveStream(true);
    };
  }, []);
  const triedExtractorsRef = useRef(new Set());
  const triedChildIndicesRef = useRef(new Set());
  const pendingResumeTimeRef = useRef(null);
  const isSwitchingRef = useRef(false);
  const embedFallbackRetryRef = useRef(0);
  const prewarmedNextEpRef = useRef('');
  const subtitleOffsetRef = useRef(0);

  const resolvedTmdbId = tmdbId || id;
  const resolvedSeasonNum = season ? Number(season) : undefined;
  const resolvedEpisodeNum = episode ? Number(episode) : undefined;

  // Always ensure each movie/show starts from native player first and clear legacy stored embed mode
  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(MODE_KEY);
      } catch {
        // ignore
      }
    }
  }, []);

  // Always reset to native player whenever media changes (movie/show or episode)
  useEffect(() => {
    setPlaybackMode('native');
    setPlaybackError(null);
    setSelectedExtractorId(null);
    setFailedExtractorId(null);
    setSelectedEmbedId(null);
    setIsLoading(true);
    setPlaybackAttempt(0);
    autoRetryCountRef.current = 0;
    embedFallbackRetryRef.current = 0;
    setIsAutoRetrying(false);
    setAutoSwitchNotice(null);
    triedExtractorsRef.current.clear();
    isSwitchingRef.current = false;
  }, [resolvedTmdbId, type, resolvedSeasonNum, resolvedEpisodeNum]);

  // Load Google Cast Web SDK for Chromecast support
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!document.querySelector('script[src*="cast_sender.js"]')) {
      const script = document.createElement('script');
      script.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
      script.async = true;
      document.head.appendChild(script);
    }
  }, []);

  // Reset retry counters on source / stream change
  useEffect(() => {
    autoRetryCountRef.current = 0;
    hasStartedPlayingRef.current = false;
    setSelectedChildIdx(0);
    triedChildIndicesRef.current.clear();
    setIsAutoRetrying(false);
    setPlaybackError(null);
  }, [src, directSources, activeExtractorId, selectedExtractorId]);

  // Sync external initial timeline segments
  useEffect(() => {
    if (initialTimelineSegments && initialTimelineSegments.length > 0) {
      setTimelineSegments(initialTimelineSegments);
    }
  }, [initialTimelineSegments]);

  // Auto-fetch intro/outro timestamps if not passed from server
  const lastTimestampsKeyRef = useRef('');

  useEffect(() => {
    let active = true;

    if (type === 'live') {
      setTimelineSegments(EMPTY_ARRAY);
      return undefined;
    }

    if (initialTimelineSegments && initialTimelineSegments.length > 0) {
      setTimelineSegments(initialTimelineSegments);
    } else if (!resolvedTmdbId) {
      setTimelineSegments((prev) => (prev.length === 0 ? prev : EMPTY_ARRAY));
    } else {
      const isTv = type === 'tv';
      const requestKey = `${resolvedTmdbId}:${type || 'movie'}:${isTv ? resolvedSeasonNum : 'm'}:${isTv ? resolvedEpisodeNum : 'm'}:${videoDurationMs || 'none'}`;
      if (lastTimestampsKeyRef.current !== requestKey) {
        lastTimestampsKeyRef.current = requestKey;

        getIntroTimestamps({
          tmdbId: resolvedTmdbId,
          type: type || 'movie',
          ...(isTv ? { season: resolvedSeasonNum, episode: resolvedEpisodeNum } : {}),
          ...(videoDurationMs ? { durationMs: videoDurationMs } : {}),
        })
          .then((res) => {
            if (active && res?.success && Array.isArray(res.segments)) {
              setTimelineSegments(res.segments);
            }
          })
          .catch(() => {});
      }
    }

    return () => {
      active = false;
    };
  }, [resolvedTmdbId, type, resolvedSeasonNum, resolvedEpisodeNum, videoDurationMs, initialTimelineSegments]);

  // Auto-fill segments with null end time (e.g. End Credits) once video duration is known
  useEffect(() => {
    if (videoDurationMs && Number(videoDurationMs) > 60000) {
      const durSec = Math.round(Number(videoDurationMs) / 1000);
      setTimelineSegments((prev) => {
        if (!Array.isArray(prev) || prev.length === 0) return prev;
        const needsUpdate = prev.some((s) => s.end == null);
        if (!needsUpdate) return prev;
        return prev.map((s) => (s.end == null ? { ...s, end: durSec } : s));
      });
    }
  }, [videoDurationMs]);

  // Child stream options and active Vidstack src array
  const childSources = useMemo(() => buildChildSources(directSources), [directSources]);
  const activeChildSource = childSources[selectedChildIdx] || childSources[0] || null;
  const nativeSrc = useMemo(
    () => (activeChildSource ? [{ src: activeChildSource.src, type: activeChildSource.type }] : []),
    [activeChildSource]
  );
  const nativeReady = nativeSrc.length > 0;
  const activeNativeSrc = nativeSrc[0]?.src;
  const resolvedMode = playbackMode;

  // Once native stream is mapped and ready, dismiss loading and ensure native mode is active
  useEffect(() => {
    if (nativeReady) {
      setIsLoading(false);
      setPlaybackMode('native');
      setPlaybackError(null);
    }
  }, [nativeReady]);

  // Auto-fallback away from 4K HEVC MP4 if browser lacks HEVC decode support
  useEffect(() => {
    let active = true;
    const current = childSources[selectedChildIdx];
    if (!current || !isLikelyHevc4kSource(current)) return undefined;

    supportsHevcPlayback().then((supported) => {
      if (!active || supported) return;
      const safeIdx = childSources.findIndex((item) => !isLikelyHevc4kSource(item));
      if (safeIdx !== -1 && safeIdx !== selectedChildIdx) {
        setSelectedChildIdx(safeIdx);
        setAutoSwitchNotice(`4K HEVC unsupported in this browser. Switched to ${childSources[safeIdx].quality}.`);
        setTimeout(() => setAutoSwitchNotice(null), 3500);
      }
    });

    return () => {
      active = false;
    };
  }, [childSources, selectedChildIdx]);

  // Browser Media Session integration (hardware media keys, lockscreen, OS controls)
  useEffect(() => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator) || !title) return undefined;
    try {
      const episodeSuffix =
        type === 'tv' && resolvedSeasonNum && resolvedEpisodeNum
          ? ` — S${resolvedSeasonNum}E${resolvedEpisodeNum}`
          : '';
      const artwork = [poster, backdrop]
        .filter((u) => typeof u === 'string' && u.startsWith('http'))
        .map((srcUrl) => ({ src: srcUrl, sizes: '512x512', type: 'image/jpeg' }));

      // eslint-disable-next-line no-undef
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${title}${episodeSuffix}`,
        artist: 'Youplex',
        album: type === 'tv' ? 'TV Series' : 'Movie',
        artwork,
      });

      const getVideo = () => document.querySelector('media-player video');
      const handlers = {
        play: () => getVideo()?.play().catch(() => {}),
        pause: () => getVideo()?.pause(),
        seekbackward: (details) => {
          const video = getVideo();
          if (video) video.currentTime = Math.max(0, video.currentTime - (details?.seekOffset || 10));
        },
        seekforward: (details) => {
          const video = getVideo();
          if (video) video.currentTime = Math.min(video.duration || Infinity, video.currentTime + (details?.seekOffset || 10));
        },
        seekto: (details) => {
          const video = getVideo();
          if (video && typeof details?.seekTime === 'number') video.currentTime = details.seekTime;
        },
        nexttrack: hasNextEpisode && typeof onNextEpisode === 'function' ? () => onNextEpisode() : null,
      };

      Object.entries(handlers).forEach(([action, handler]) => {
        try {
          navigator.mediaSession.setActionHandler(action, handler);
        } catch {
          // Action unsupported
        }
      });

      return () => {
        Object.keys(handlers).forEach((action) => {
          try {
            navigator.mediaSession.setActionHandler(action, null);
          } catch {
            // ignore
          }
        });
      };
    } catch {
      return undefined;
    }
  }, [title, type, resolvedSeasonNum, resolvedEpisodeNum, poster, backdrop, hasNextEpisode, onNextEpisode]);

  // Subtitle timing sync hotkeys: G (-0.1s), H (+0.1s), Shift+G (reset 0.0s)
  useEffect(() => {
    if (typeof window === 'undefined' || resolvedMode !== 'native') return undefined;
    const shiftCues = (delta) => {
      const video = document.querySelector('media-player video');
      const tracks = video?.textTracks;
      if (!tracks || tracks.length === 0) return false;
      let shifted = false;
      for (let i = 0; i < tracks.length; i += 1) {
        const cues = tracks[i]?.cues;
        if (cues) {
          for (let j = 0; j < cues.length; j += 1) {
            cues[j].startTime = Math.max(0, cues[j].startTime + delta);
            cues[j].endTime = Math.max(cues[j].startTime + 0.1, cues[j].endTime + delta);
            shifted = true;
          }
        }
      }
      return shifted;
    };

    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }
      const key = e.key?.toLowerCase();
      if (key !== 'g' && key !== 'h') return;

      let delta = 0;
      if (key === 'g' && e.shiftKey) {
        delta = -subtitleOffsetRef.current;
      } else if (key === 'g') {
        delta = -0.1;
      } else if (key === 'h') {
        delta = 0.1;
      }
      if (Math.abs(delta) < 0.001) {
        setAutoSwitchNotice('Subtitle sync: 0.0s');
        setTimeout(() => setAutoSwitchNotice(null), 1800);
        return;
      }
      if (shiftCues(delta)) {
        subtitleOffsetRef.current = Math.round((subtitleOffsetRef.current + delta) * 10) / 10;
        const sign = subtitleOffsetRef.current > 0 ? '+' : '';
        setAutoSwitchNotice(`Subtitle sync: ${sign}${subtitleOffsetRef.current.toFixed(1)}s`);
        setTimeout(() => setAutoSwitchNotice(null), 1800);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resolvedMode]);

  const resolvedActiveExtractorId =
    selectedExtractorId ||
    activeExtractorId ||
    directSources?.provider ||
    directSources?.sourceId ||
    directSources?.sources?.[0]?.provider ||
    null;
  const effectiveSelectedExtractor = resolvedActiveExtractorId
    ? String(resolvedActiveExtractorId).trim().toLowerCase()
    : null;

  // Build server list based on mode with completely anonymous extractor names
  const serverList = useMemo(() => {
    if (resolvedMode === 'native') {
      const mediaType = type === 'tv' ? 'tv' : 'movie';
      const mapped = extractorProviders
        .filter((ep) => !ep.supportedContent || ep.supportedContent.includes(mediaType))
        .map((ep) => ({
          id: ep.id,
          name: (ep.label || extractorAlias(ep.id)).replace(/\s*\([^)]*\)/g, '').trim(),
          kind: 'extractor',
        }));

      if (
        effectiveSelectedExtractor &&
        !mapped.some((item) => String(item.id).trim().toLowerCase() === effectiveSelectedExtractor)
      ) {
        const fallbackLabel = (
          directSources?.providerLabel ||
          directSources?.label ||
          directSources?.providerName ||
          extractorAlias(effectiveSelectedExtractor)
        )
          .replace(/\s*\([^)]*\)/g, '')
          .trim();
        mapped.unshift({
          id: effectiveSelectedExtractor,
          name: fallbackLabel,
          kind: 'extractor',
        });
      }

      return mapped;
    }
    const baseProviders = servers && servers.length > 0 ? servers : defaultProviders.filter((p) => p.enabled);
    return baseProviders.map((s) => ({
      id: s.id,
      name: (s.name || '').replace(/\s*\([^)]*\)/g, '').trim(),
      kind: 'embed',
      url: resolvedTmdbId
        ? getEmbedUrl(s.id, type, resolvedTmdbId, resolvedSeasonNum, resolvedEpisodeNum)
        : s.url || src,
    }));
  }, [
    resolvedMode,
    extractorProviders,
    servers,
    resolvedTmdbId,
    type,
    resolvedSeasonNum,
    resolvedEpisodeNum,
    src,
    effectiveSelectedExtractor,
    directSources?.providerLabel,
    directSources?.label,
    directSources?.providerName,
  ]);

  // Determine active embed URL
  const activeEmbedUrl = useMemo(() => {
    if (playbackMode === 'embed') {
      const targetId = selectedEmbedId || servers[0]?.id || DEFAULT_PROVIDER_ID;
      const matched = serverList.find((s) => s.id === targetId);
      if (matched?.url) return matched.url;

      if (resolvedTmdbId) {
        return getEmbedUrl(DEFAULT_PROVIDER_ID, type, resolvedTmdbId, resolvedSeasonNum, resolvedEpisodeNum);
      }
      return src;
    }
    return src;
  }, [playbackMode, selectedEmbedId, servers, serverList, resolvedTmdbId, type, resolvedSeasonNum, resolvedEpisodeNum, src]);

  const embedAvailable = allowEmbedMode && (Boolean(activeEmbedUrl) || Boolean(src) || servers.length > 0);

  // Auto-clear embed loading indicator after 1500ms max so player is never stuck behind a loader
  useEffect(() => {
    let timer = null;
    if (resolvedMode === 'embed') {
      setIsLoading(false);
      timer = setTimeout(() => {
        setEmbedLoading(false);
      }, 1500);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [resolvedMode, activeEmbedUrl]);

  // Keep loader consistent with async background scraping state
  useEffect(() => {
    if (resolvedMode === 'native') {
      if (sourcesLoading) {
        setIsLoading(true);
      } else if (nativeReady) {
        setIsLoading(false);
      } else if (sourcesError) {
        setIsLoading(false);
      }
    }
  }, [sourcesLoading, nativeReady, sourcesError, resolvedMode]);

  // When native scraping finishes without any playable streams, auto-switch to Embed Player
  useEffect(() => {
    let timer = null;
    if (
      resolvedMode === 'native' &&
      !isAutoSwitching &&
      !isSwitchingRef.current &&
      !sourcesLoading &&
      !nativeReady &&
      !loading &&
      (sourcesError || (Array.isArray(directSources?.sources) && directSources.sources.length === 0))
    ) {
      if (embedFallbackRetryRef.current < 1 && typeof onRetrySources === 'function') {
        embedFallbackRetryRef.current += 1;
        setAutoSwitchNotice('Direct stream unavailable. Retrying providers before embed...');
        triedExtractorsRef.current.clear();
        setSelectedExtractorId(null);
        setFailedExtractorId(null);
        onRetrySources();
        return undefined;
      }

      if (allowEmbedMode && embedAvailable) {
        timer = setTimeout(() => {
          setPlaybackMode('embed');
          setIsLoading(false);
          setEmbedLoading(true);
          setAutoSwitchNotice('Native stream unavailable. Switched to Embed Player.');
          setTimeout(() => setAutoSwitchNotice(null), 4000);
        }, 1200);
        return () => clearTimeout(timer);
      }
    }
    return undefined;
  }, [resolvedMode, isAutoSwitching, sourcesLoading, nativeReady, loading, sourcesError, directSources, allowEmbedMode, embedAvailable, onRetrySources]);

  // Safety timer: Never allow spinning loader to persist indefinitely
  useEffect(() => {
    if (!isLoading) return undefined;
    const safetyTimer = setTimeout(() => {
      if (!sourcesLoading && !nativeReady) {
        setAutoSwitchNotice('Native stream is taking longer than usual.');
        setTimeout(() => setAutoSwitchNotice(null), 5000);
      }
      setIsLoading(false);
    }, 20000);
    return () => clearTimeout(safetyTimer);
  }, [
    isLoading,
    allowEmbedMode,
    embedAvailable,
    resolvedMode,
    sourcesLoading,
    loading,
    nativeReady,
    sourcesError,
    scrapeFeedback?.status,
  ]);

  useEffect(() => {
    autoRetryCountRef.current = 0;
    setIsAutoRetrying(false);
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }

    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, [activeNativeSrc, effectiveSelectedExtractor]);

  // Current server label
  const currentServerLabel = useMemo(() => {
    if (resolvedMode === 'native') {
      const active =
        serverList.find(
          (e) => String(e.id).trim().toLowerCase() === effectiveSelectedExtractor
        ) ||
        extractorProviders.find(
          (e) => String(e.id).trim().toLowerCase() === effectiveSelectedExtractor
        );
      if (active) {
        return (active.name || active.label || extractorAlias(active.id))
          .replace(/\s*\([^)]*\)/g, '')
          .trim();
      }
      return (directSources?.providerLabel || directSources?.providerName || 'Native Player')
        .replace(/\s*\([^)]*\)/g, '')
        .trim();
    }
    const embedServer = serverList.find((s) => s.id === selectedEmbedId);
    return embedServer?.name || serverList[0]?.name || (servers[0]?.name ?? 'Embed Server');
  }, [
    resolvedMode,
    serverList,
    selectedEmbedId,
    extractorProviders,
    effectiveSelectedExtractor,
    servers,
    directSources?.providerLabel,
    directSources?.providerName,
  ]);

  // Storyboard / Thumbnail VTT track if provided by extractor
  const thumbnailsUrl = useMemo(() => {
    let raw = directSources?.thumbnailTrack?.url || null;
    if (!raw && Array.isArray(directSources)) {
      const match = directSources.find((s) => Boolean(s?.thumbnailTrack?.url || s?.thumbnails));
      if (match) {
        raw = match.thumbnailTrack?.url || match.thumbnails;
      }
    }
    if (!raw) return null;
    return toProxyUrl({ url: raw, isSubtitle: true });
  }, [directSources]);

  const handleModeChange = useCallback((newMode) => {
    if (newMode && newMode !== playbackMode) {
      setPlaybackMode(newMode);
      setPlaybackError(null);
      setAutoSwitchNotice(null);
      if (newMode === 'native') {
        setIsLoading(true);
      } else {
        setIsLoading(false);
        setEmbedLoading(true);
      }
      setPlaybackAttempt((attempt) => attempt + 1);
    }
  }, [playbackMode]);

  /**
   * Automatically advances to the next available native extractor in sequence.
   * Runs sequentially across untried scrapers until a playable stream is acquired.
   * If all native scrapers fail, seamlessly falls back to the embed player.
   */
  const switchToNextExtractor = useCallback(
    async (currentId, reason = '') => {
      if (isSwitchingRef.current) return;
      isSwitchingRef.current = true;
      setIsAutoSwitching(true);

      try {
        const failedId = currentId || effectiveSelectedExtractor || serverList[0]?.id;
        if (failedId) {
          triedExtractorsRef.current.add(failedId);
          setFailedExtractorId(failedId);
        }

        const reasonText = reason ? ` (${reason})` : '';
        setAutoSwitchNotice(`Stream unavailable${reasonText}. Auto-switching to next stream...`);
        setIsLoading(true);
        setPlaybackError(null);

        // Priority 1: Use onAutoSwitch (streamwatch resumeScraping pattern across all providers)
        if (typeof onAutoSwitch === 'function') {
          try {
            const success = await onAutoSwitch(failedId);
            if (success) {
              setSelectedExtractorId(null);
              setPlaybackAttempt((prev) => prev + 1);
              setPlaybackError(null);
              setFailedExtractorId(null);
              setIsAutoSwitching(false);
              setIsLoading(false);
              setAutoSwitchNotice('Auto-switched stream successfully.');
              setTimeout(() => setAutoSwitchNotice(null), 3000);
              return;
            }
          } catch (err) {
            console.warn('[Player] onAutoSwitch failed:', err);
          }
        }

        // Priority 2: Fallback to sequential onSelectExtractor if onAutoSwitch unavailable or failed
        const extractors = serverList.filter((s) => s.kind === 'extractor');
        const currentIndex = extractors.findIndex((e) => e.id === failedId);
        const orderedCandidates =
          currentIndex !== -1
            ? [...extractors.slice(currentIndex + 1), ...extractors.slice(0, currentIndex)]
            : extractors;

        let nextCandidate = orderedCandidates.find(
          (e) => !triedExtractorsRef.current.has(e.id)
        );

        while (nextCandidate) {
          triedExtractorsRef.current.add(nextCandidate.id);
          setAutoSwitchNotice(`Stream unavailable${reasonText}. Auto-switching to ${nextCandidate.name}...`);
          setSelectedExtractorId(nextCandidate.id);

          if (onSelectExtractor) {
            try {
              const success = await onSelectExtractor(nextCandidate.id);
              if (success) {
                setPlaybackAttempt((prev) => prev + 1);
                setPlaybackError(null);
                setFailedExtractorId(null);
                setIsAutoSwitching(false);
                setIsLoading(false);
                setAutoSwitchNotice(`Switched to ${nextCandidate.name}.`);
                setTimeout(() => setAutoSwitchNotice(null), 3000);
                return;
              }
            } catch (err) {
              console.warn(`[Player] Extractor ${nextCandidate.name} failed:`, err);
            }
          }

          setFailedExtractorId(nextCandidate.id);
          nextCandidate = orderedCandidates.find(
            (e) => !triedExtractorsRef.current.has(e.id)
          );
        }

        // All native extractors exhausted! Before switching to embed, retry providers once
        if (embedFallbackRetryRef.current < 1 && typeof onRetrySources === 'function') {
          embedFallbackRetryRef.current += 1;
          setAutoSwitchNotice('Direct stream unavailable. Retrying providers before embed...');
          triedExtractorsRef.current.clear();
          setSelectedExtractorId(null);
          setFailedExtractorId(null);
          setIsLoading(true);
          try {
            const success = await onRetrySources();
            if (success) {
              setPlaybackAttempt((prev) => prev + 1);
              setPlaybackError(null);
              setIsAutoSwitching(false);
              setIsLoading(false);
              setAutoSwitchNotice('Stream connected successfully.');
              setTimeout(() => setAutoSwitchNotice(null), 3000);
              return;
            }
          } catch (retryErr) {
            console.warn('[Player] Retry before embed failed:', retryErr);
          }
        }

        setIsAutoSwitching(false);
        if (allowEmbedMode && embedAvailable) {
          setAutoSwitchNotice('All direct sources unavailable. Switched to Embed Player.');
          setPlaybackMode('embed');
          setIsLoading(false);
          setEmbedLoading(true);
          setTimeout(() => setAutoSwitchNotice(null), 4000);
        } else {
          setIsLoading(false);
          setPlaybackError(
            'All native stream sources were unavailable. You can retry or choose a provider manually.'
          );
        }
      } finally {
        isSwitchingRef.current = false;
      }
    },
    [serverList, effectiveSelectedExtractor, onAutoSwitch, onSelectExtractor, onRetrySources, allowEmbedMode, embedAvailable]
  );

  /**
   * Robust playback failure handler for Vidstack / HLS / Media errors.
   * Auto-switches immediately when HTTP 404, 403, 401, or manifest load errors occur.
   */
  const handlePlaybackFailure = useCallback(
    (errorDetail, source = 'media') => {
      // Ignore autoplay policy rejections (e.g. browser requiring direct user click)
      const errorMsg = String(errorDetail?.message || errorDetail?.detail?.message || '').toLowerCase();
      const errorName = String(errorDetail?.name || errorDetail?.detail?.name || '');
      if (
        errorName === 'NotAllowedError' ||
        errorMsg.includes('notallowederror') ||
        errorMsg.includes('interact')
      ) {
        return;
      }

      // Ignore subtitle track errors
      if (
        errorDetail?.target?.nodeName === 'TRACK' ||
        errorDetail?.target?.tagName === 'TRACK' ||
        errorDetail?.type === 'track'
      ) {
        return;
      }

      // Check for HLS details (whether forwarded via onHlsError or onError)
      const hlsData = errorDetail?.detail || errorDetail?.data || errorDetail;
      const isHls =
        source === 'hls' ||
        Boolean(hlsData?.details) ||
        Boolean(errorDetail?.details) ||
        Boolean(hlsData?.levelRetry) ||
        Boolean(errorDetail?.levelRetry) ||
        (hlsData?.type === 'networkError' && Boolean(hlsData?.details));

      if (isHls) {
        const isFatal = Boolean(hlsData?.fatal ?? errorDetail?.fatal ?? false);
        const detailsStr = String(
          hlsData?.details || errorDetail?.details || ''
        ).toLowerCase();

        // Non-fatal HLS events (e.g. levelLoadError with levelRetry, fragLoadError, buffer stalls)
        // Hls.js recovers and switches levels automatically. ONLY switch if fatal is true OR manifest itself fails to load!
        if (
          !isFatal &&
          !detailsStr.includes('manifestloaderror') &&
          !detailsStr.includes('manifestparsingerror')
        ) {
          return;
        }

        if (hlsData?.levelRetry || errorDetail?.levelRetry) {
          return;
        }
      }

      // 2. If Media element event: Ignore aborted operations (code 1)
      if (source === 'media') {
        const code = Number(
          errorDetail?.code ||
          errorDetail?.detail?.code ||
          errorDetail?.target?.error?.code ||
          0
        );
        if (code === 1) {
          // MEDIA_ERR_ABORTED - browser aborted fetch because of source switch/remount
          return;
        }

        // Chromium and Firefox HTMLMediaElement does not natively support HLS (.m3u8),
        // firing MEDIA_ERR_SRC_NOT_SUPPORTED (code 4) before Hls.js attaches MediaSource.
        // Never treat code 4 as fatal on HLS streams so Hls.js can load normally!
        if (code === 4 && (activeNativeSrc?.includes('.m3u8') || activeNativeSrc?.includes('/api/hls'))) {
          return;
        }
      }

      const rawStatus =
        errorDetail?.status ||
        errorDetail?.detail?.status ||
        errorDetail?.detail?.response?.status ||
        errorDetail?.detail?.response?.code ||
        errorDetail?.error?.response?.status ||
        errorDetail?.data?.response?.status ||
        errorDetail?.response?.status ||
        errorDetail?.detail?.networkDetails?.status;

      const code = Number(
        errorDetail?.code ||
        errorDetail?.detail?.code ||
        errorDetail?.target?.error?.code ||
        0
      );

      const detailsStr = String(
        errorDetail?.detail?.details ||
        errorDetail?.details ||
        errorDetail?.detail?.message ||
        errorDetail?.message ||
        ''
      ).toLowerCase();

      // Explicit fatal HTTP status checks
      const isHttpFatal =
        rawStatus === 404 ||
        rawStatus === 403 ||
        rawStatus === 401 ||
        rawStatus === 410 ||
        rawStatus === 500 ||
        rawStatus === 502 ||
        rawStatus === 503 ||
        (rawStatus >= 520 && rawStatus <= 526);

      // Explicit fatal manifest load errors (only master playlist failures, not rendition levels)
      const isManifestFatal =
        detailsStr.includes('manifestloaderror') ||
        detailsStr.includes('manifestparsingerror');

      // Detail from Hls.js error event
      const isFatalHls = isHls && Boolean(hlsData?.fatal ?? errorDetail?.fatal ?? false);

      // In HLS.js, non-fatal errors (e.g. fragLoadError retry, levelLoadError retry, buffer stalls)
      // are handled automatically by Hls.js internal retry mechanism.
      // Never fail or auto-switch on non-fatal HLS errors!
      if (isHls && !isFatalHls) {
        return;
      }

      const isCorsOrConnectionFatal =
        isManifestFatal ||
        (isFatalHls && rawStatus === 0);

      const isNetworkFatal =
        isHttpFatal ||
        isCorsOrConnectionFatal ||
        code === 2 || // MEDIA_ERR_NETWORK
        code === 4;   // MEDIA_ERR_SRC_NOT_SUPPORTED

      // If not a true fatal error, do NOT switch providers!
      if (!isNetworkFatal && !isFatalHls) {
        return;
      }

      console.warn(`[Player] Fatal playback failure (${source}):`, errorDetail);
      setIsLoading(false);

      const statusLabel = rawStatus
        ? `HTTP ${rawStatus}`
        : isManifestFatal
          ? 'Manifest error'
          : isCorsOrConnectionFatal
            ? 'CORS / Network error'
            : isNetworkFatal
              ? 'Network error'
              : 'Playback error';

      // If the stream was ALREADY playing successfully, allow 1 retry first in case of momentary connection dip
      if (hasStartedPlayingRef.current && autoRetryCountRef.current < 1) {
        autoRetryCountRef.current += 1;
        setIsAutoRetrying(true);
        setAutoSwitchNotice('Stream interrupted. Reconnecting...');
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        retryTimerRef.current = setTimeout(() => {
          setIsAutoRetrying(false);
          setAutoSwitchNotice(null);
          setPlaybackAttempt((prev) => prev + 1);
        }, 1500);
        return;
      }

      // If fatal error before playback started (e.g. dead link 404/403) or retries exhausted:
      autoRetryCountRef.current = 0;
      setIsAutoRetrying(false);

      // Try remaining child stream/quality options inside the active provider before switching providers
      if (childSources.length > 1) {
        triedChildIndicesRef.current.add(selectedChildIdx);
        const nextChildIdx = childSources.findIndex((_, idx) => !triedChildIndicesRef.current.has(idx));
        if (nextChildIdx !== -1) {
          const nextChild = childSources[nextChildIdx];
          setAutoSwitchNotice(`Stream unavailable (${statusLabel}). Switching to ${nextChild.optionLabel}...`);
          setSelectedChildIdx(nextChildIdx);
          setPlaybackAttempt((prev) => prev + 1);
          setTimeout(() => setAutoSwitchNotice(null), 3000);
          return;
        }
      }

      if (effectiveSelectedExtractor) {
        recordProviderHealth(effectiveSelectedExtractor, false);
      }
      switchToNextExtractor(effectiveSelectedExtractor, statusLabel);
    },
    [effectiveSelectedExtractor, switchToNextExtractor, childSources, selectedChildIdx]
  );

  const handleSelectChildSource = useCallback(
    (idx, currentMediaTime = 0) => {
      if (idx < 0 || idx >= childSources.length) return;
      if (typeof currentMediaTime === 'number' && Number.isFinite(currentMediaTime) && currentMediaTime > 1) {
        pendingResumeTimeRef.current = currentMediaTime;
      }
      setSelectedChildIdx(idx);
      setPlaybackError(null);
      setIsLoading(true);
      setPlaybackAttempt((attempt) => attempt + 1);
    },
    [childSources.length]
  );

  const handleSelectServer = useCallback(
    async (server) => {
      if (!server) return;
      if (server.kind === 'extractor' || resolvedMode === 'native') {
        setSelectedExtractorId(server.id);
        setFailedExtractorId(null);
        setPlaybackError(null);
        setIsLoading(true);
        if (onSelectExtractor) {
          const success = await onSelectExtractor(server.id);
          if (!success) {
            setFailedExtractorId(server.id);
            switchToNextExtractor(server.id, 'Provider unavailable');
          }
        }
      } else {
        setSelectedEmbedId(server.id);
        setPlaybackError(null);
        setEmbedLoading(true);
        setPlaybackAttempt((attempt) => attempt + 1);
      }
    },
    [resolvedMode, onSelectExtractor, switchToNextExtractor]
  );

  const handleRetry = useCallback(() => {
    embedFallbackRetryRef.current = 0;
    autoRetryCountRef.current = 0;
    setSelectedExtractorId(null);
    setPlaybackError(null);
    setIsLoading(true);
    setPlaybackAttempt((attempt) => attempt + 1);
    if (onRetrySources) {
      onRetrySources();
    }
  }, [onRetrySources]);

  const renderPlayer = () => {
    if (resolvedMode === 'native') {
      if (isAutoSwitching || sourcesLoading || (isLoading && !nativeReady)) {
        return (
          <Stack
            alignItems="center"
            justifyContent="center"
            spacing={2.5}
            sx={{ position: 'absolute', inset: 0, bgcolor: '#000', zIndex: 10, color: 'common.white', p: 3 }}
          >
            <CircularProgress size={48} sx={{ color: 'primary.main' }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
              {autoSwitchNotice || scrapeFeedback?.message || 'Switching to next stream...'}
            </Typography>
            {scrapeFeedback?.activeProviderName && (
              <Typography variant="caption" sx={{ color: alpha('#ffffff', 0.6) }}>
                Connecting to {scrapeFeedback.activeProviderName}...
              </Typography>
            )}
          </Stack>
        );
      }

      if (nativeReady && !playbackError) {
        return (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              bgcolor: '#000',
              zIndex: playbackError ? 12 : 1,
              '& media-player, & [data-media-player]': {
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                aspectRatio: 'unset',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                '--video-aspect-ratio': 'unset',
              },
              '& media-provider, & [data-media-provider]': {
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              },
              '& media-provider video, & [data-media-provider] video, & [data-media-player] video': {
                width: '100%',
                height: '100%',
                maxHeight: '100%',
                objectFit: 'contain',
              },
            }}
          >
            <MediaPlayer
              key={`native-player-${activeNativeSrc}-${playbackAttempt}`}
              src={nativeSrc}
              crossOrigin="anonymous"
              load="eager"
              preload="auto"
              autoPlay
              playsInline
              title={title || ''}
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                aspectRatio: 'unset',
              }}
              googleCast={{
                androidReceiverCompatible: true,
              }}
              onProviderChange={(provider) => {
                if (provider && (isHLSProvider(provider) || provider.type === 'hls')) {
                  hlsProviderRef.current = provider;
                  provider.config = {
                    ...(provider.config || {}),
                    maxBufferLength: 45,
                    maxMaxBufferLength: 90,
                    maxBufferSize: 120 * 1000 * 1000,
                    startFragPrefetch: true,
                    lowLatencyMode: false,
                    backBufferLength: 30,
                  };
                } else {
                  hlsProviderRef.current = null;
                }
              }}
              onCanPlay={() => {
                setIsLoading(false);
                autoRetryCountRef.current = 0;
                embedFallbackRetryRef.current = 0;
                setIsAutoRetrying(false);
                setPlaybackError(null);
                hasStartedPlayingRef.current = true;
                if (typeof onPlaybackSuccess === 'function') {
                  onPlaybackSuccess();
                }
              }}
              onLoadedData={() => {
                setIsLoading(false);
              }}
              onLoadedMetadata={() => {
                setIsLoading(false);
              }}
              onPlaying={() => {
                setIsLoading(false);
                hasStartedPlayingRef.current = true;
                embedFallbackRetryRef.current = 0;
                if (effectiveSelectedExtractor) {
                  recordProviderHealth(effectiveSelectedExtractor, true);
                }
                if (typeof onPlaybackSuccess === 'function') {
                  onPlaybackSuccess();
                }
              }}
              onTimeUpdate={(detail) => {
                if (type !== 'tv' || !hasNextEpisode || !resolvedTmdbId) return;
                const currentTime = Number(detail?.currentTime ?? 0);
                const video = document.querySelector('media-player video');
                const dur = Number(video?.duration || (videoDurationMs ? videoDurationMs / 1000 : 0));
                if (dur > 60 && dur - currentTime <= 90) {
                  const nextEp = (resolvedEpisodeNum || 1) + 1;
                  const epKey = `${resolvedTmdbId}:${resolvedSeasonNum || 1}:${nextEp}`;
                  if (prewarmedNextEpRef.current !== epKey) {
                    prewarmedNextEpRef.current = epKey;
                    prewarmScrape({
                      type: 'tv',
                      id: resolvedTmdbId,
                      season: resolvedSeasonNum || 1,
                      episode: nextEp,
                      provider: effectiveSelectedExtractor || undefined,
                    });
                  }
                }
              }}
              onPlay={() => {
                setIsLoading(false);
              }}
              onEnd={() => {
                if (hasNextEpisode && typeof onNextEpisode === 'function') {
                  onNextEpisode();
                }
              }}
              onEnded={() => {
                if (hasNextEpisode && typeof onNextEpisode === 'function') {
                  onNextEpisode();
                }
              }}
              onDurationChange={(detail) => {
                const dur = typeof detail === 'number' ? detail : detail?.detail;
                if (typeof dur === 'number' && Number.isFinite(dur) && dur > 60) {
                  setVideoDurationMs(Math.round(dur * 1000));
                }
              }}
              onError={(detail) => {
                handlePlaybackFailure(detail, 'media');
              }}
              onHlsError={(detail) => {
                handlePlaybackFailure(detail, 'hls');
              }}
            >
              <MediaProvider
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {normalizedSubtitles.map((track, index) => (
                  <Track
                    key={`${track.url}-${index}`}
                    src={toProxyUrl({ url: track.url, isSubtitle: true })}
                    type="vtt"
                    kind="subtitles"
                    label={track.displayLabel}
                    lang={track.langCode || 'en'}
                    default={index === 0 && Boolean(track.isEnglish)}
                  />
                ))}
              </MediaProvider>
              <Captions className="youplex-vds-captions vds-captions" />
              <NativeControls
                title={title}
                season={season}
                episode={episode}
                onBack={onBack}
                resolvedMode={resolvedMode}
                allowModeChange={allowEmbedMode}
                serverList={serverList}
                effectiveSelectedExtractor={effectiveSelectedExtractor}
                selectedEmbedId={selectedEmbedId}
                failedExtractorId={failedExtractorId}
                onSelectServer={handleSelectServer}
                handleSelectServer={handleSelectServer}
                currentServerLabel={currentServerLabel}
                childSources={childSources}
                selectedChildIdx={selectedChildIdx}
                onSelectChildSource={handleSelectChildSource}
                pendingResumeTimeRef={pendingResumeTimeRef}
                sourcesLoading={sourcesLoading}
                videoSrc={activeNativeSrc}
                thumbnailsUrl={thumbnailsUrl}
                onModeChange={handleModeChange}
                timelineSegments={timelineSegments}
                hasNextEpisode={hasNextEpisode}
                onNextEpisode={onNextEpisode}
                backdrop={backdrop}
                sceneImages={sceneImages}
                poster={poster}
                type={type}
                id={id || tmdbId}
                tmdbId={tmdbId || id}
                chapters={chapters}
                cast={cast}
                seasons={seasons}
                seasonEpisodes={seasonEpisodes}
                seasonEpisodesLoading={seasonEpisodesLoading}
                onSelectEpisode={onSelectEpisode}
              />
            </MediaPlayer>
          </Box>
        );
      }
    }

    if (resolvedMode === 'embed') {
      return (
        <Box sx={{ position: 'absolute', inset: 0, bgcolor: '#000' }}>
          {/* Subtle Embed Controls overlay (top bar) */}
          <Box
            sx={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 10,
              p: { xs: 1, sm: 1.5 },
              background: 'linear-gradient(to bottom, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 70%, transparent 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              opacity: embedHeaderVisible ? 1 : 0,
              pointerEvents: embedHeaderVisible ? 'auto' : 'none',
              transition: 'opacity 0.25s ease',
            }}
          >
            <Stack direction="row" spacing={1} alignItems="center">
              {onBack && (
                <Button
                  size="small"
                  variant="contained"
                  onClick={onBack}
                  startIcon={<Iconify icon="eva:arrow-ios-back-fill" width={16} />}
                  sx={{
                    bgcolor: alpha('#ffffff', 0.15),
                    color: 'common.white',
                    fontSize: 12,
                    px: 1.25,
                    backdropFilter: 'blur(8px)',
                    '&:hover': { bgcolor: alpha('#ffffff', 0.25) },
                  }}
                >
                  Back
                </Button>
              )}
              {title && (
                <Typography
                  variant="subtitle2"
                  noWrap
                  sx={{
                    color: 'common.white',
                    fontWeight: 600,
                    fontSize: { xs: 12, sm: 14 },
                    maxWidth: { xs: 140, sm: 260 },
                  }}
                >
                  {title} {season ? `• S${season} E${episode}` : ''}
                </Typography>
              )}
            </Stack>

            <Stack direction="row" spacing={1} alignItems="center">
              {/* Embed Server Switcher button */}
              <Button
                size="small"
                variant="contained"
                onClick={(e) => setEmbedSrvAnchor(e.currentTarget)}
                startIcon={<Iconify icon="solar:server-square-bold" width={16} />}
                sx={{
                  bgcolor: alpha('#ffffff', 0.15),
                  color: 'common.white',
                  fontSize: 12,
                  px: 1.25,
                  backdropFilter: 'blur(8px)',
                  '&:hover': { bgcolor: alpha('#ffffff', 0.25) },
                }}
              >
                {currentServerLabel}
              </Button>

              <Menu
                anchorEl={embedSrvAnchor}
                open={Boolean(embedSrvAnchor)}
                onClose={() => setEmbedSrvAnchor(null)}
                slotProps={{
                  paper: {
                    sx: {
                      bgcolor: '#0d1117',
                      color: 'common.white',
                      border: `1px solid ${alpha('#ffffff', 0.15)}`,
                      minWidth: 160,
                    },
                  },
                }}
              >
                <Typography variant="caption" sx={{ px: 2, py: 1, display: 'block', color: 'text.secondary' }}>
                  Select Embed Server
                </Typography>
                <Divider sx={{ borderColor: alpha('#ffffff', 0.1) }} />
                {serverList.map((srv) => {
                  const isSelected = (selectedEmbedId || serverList[0]?.id) === srv.id;
                  return (
                    <MenuItem
                      key={srv.id}
                      selected={isSelected}
                      onClick={() => {
                        setEmbedSrvAnchor(null);
                        handleSelectServer(srv);
                      }}
                      sx={{
                        fontSize: 13,
                        borderRadius: 1.25,
                        mx: 0.75,
                        my: 0.25,
                        px: 1.25,
                        py: 0.85,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1.5,
                        color: isSelected ? 'common.white' : 'text.secondary',
                        fontWeight: isSelected ? 700 : 400,
                        borderLeft: isSelected ? '3px solid #FF3030' : '3px solid transparent',
                        '&.Mui-selected': {
                          bgcolor: alpha('#FF3030', 0.18),
                          '&:hover': { bgcolor: alpha('#FF3030', 0.26) },
                        },
                      }}
                    >
                      <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
                        <Box
                          sx={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            flexShrink: 0,
                            bgcolor: isSelected ? '#22C55E' : alpha('#ffffff', 0.25),
                            boxShadow: isSelected ? '0 0 8px #22C55E' : 'none',
                          }}
                        />
                        <Typography variant="body2" noWrap sx={{ fontSize: 13, fontWeight: isSelected ? 700 : 400 }}>
                          {srv.name}
                        </Typography>
                        {isSelected && (
                          <Box
                            sx={{
                              px: 0.65,
                              py: 0.1,
                              borderRadius: 0.75,
                              fontSize: 9.5,
                              fontWeight: 800,
                              letterSpacing: 0.4,
                              textTransform: 'uppercase',
                              bgcolor: alpha('#22C55E', 0.18),
                              color: '#4ADE80',
                              border: `1px solid ${alpha('#22C55E', 0.4)}`,
                              lineHeight: 1.3,
                            }}
                          >
                            Active
                          </Box>
                        )}
                      </Stack>
                      {isSelected && (
                        <Iconify
                          icon="solar:check-circle-bold"
                          width={17}
                          sx={{ color: '#4ADE80', flexShrink: 0 }}
                        />
                      )}
                    </MenuItem>
                  );
                })}
              </Menu>

              {/* Mode Toggle Button: Switch back to Native */}
              {allowEmbedMode && (
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => handleModeChange('native')}
                  startIcon={<Iconify icon="solar:play-stream-bold-duotone" width={16} />}
                  sx={{
                    bgcolor: 'primary.main',
                    color: 'common.white',
                    fontSize: 12,
                    px: 1.25,
                    '&:hover': { bgcolor: 'primary.dark' },
                  }}
                >
                  Native Player
                </Button>
              )}
            </Stack>
          </Box>

          {/* Embed Loading indicator (fade out quickly so iframe is never stuck) */}
          {embedLoading && (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: '#000',
                zIndex: 2,
                pointerEvents: 'none',
              }}
            >
              <CircularProgress size={48} sx={{ color: 'primary.main' }} />
            </Box>
          )}

          <iframe
            key={`embed-${activeEmbedUrl}-${playbackAttempt}`}
            src={activeEmbedUrl}
            width="100%"
            height="100%"
            allowFullScreen
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            title="Media player"
            onLoad={() => {
              setIsLoading(false);
              setEmbedLoading(false);
            }}
            onError={() => {
              setIsLoading(false);
              setEmbedLoading(false);
              setPlaybackError('The embed player failed to load. Try another server or switch to Native.');
            }}
            style={{ position: 'absolute', top: 0, left: 0, zIndex: 1, border: 0, overflow: 'hidden' }}
          />
        </Box>
      );
    }

    // Empty state - if native returned empty or error, offer instant embed switch or retry
    return (
      <Stack
        alignItems="center"
        justifyContent="center"
        spacing={2}
        sx={{ position: 'relative', zIndex: 1, height: 1, color: 'text.disabled', p: 3 }}
      >
        <Iconify icon="solar:videocamera-broken" width={56} sx={{ color: alpha('#ffffff', 0.3) }} />
        <Typography variant="h6" sx={{ color: 'common.white' }}>
          {sourcesError ? 'Native stream unavailable' : 'No direct stream found'}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', maxWidth: 420 }}>
          {sourcesError
            ? 'Native scraper could not resolve a stream immediately. You can switch to our fast Embed server or search again.'
            : 'Direct stream could not be loaded. You can switch to embed servers instantly to watch now.'}
        </Typography>
        <Stack direction="row" spacing={1.5} alignItems="center">
          {allowEmbedMode && embedAvailable && (
            <Button
              variant="contained"
              onClick={() => handleModeChange('embed')}
              startIcon={<Iconify icon="solar:code-bold" />}
              sx={{ bgcolor: 'primary.main', '&:hover': { bgcolor: 'primary.dark' } }}
            >
              Switch to Embed Player
            </Button>
          )}
          {onRetrySources && (
            <Button
              variant="outlined"
              onClick={handleRetry}
              startIcon={<Iconify icon="solar:refresh-bold" />}
              sx={{ color: 'common.white', borderColor: alpha('#ffffff', 0.2) }}
            >
              Retry Native
            </Button>
          )}
        </Stack>
      </Stack>
    );
  };

  const hasAnyFullHeight =
    propHeight === '100%' ||
    containerSx?.height === '100%' ||
    Boolean(typeof propHeight === 'object' && propHeight?.sm === '100%') ||
    Boolean(typeof containerSx?.height === 'object' && containerSx?.height?.sm === '100%');

  const resolvedFullHeight = useMemo(() => {
    if (propHeight === '100%' || containerSx?.height === '100%') {
      return 1;
    }
    const heightObj =
      (typeof containerSx?.height === 'object' && containerSx?.height) ||
      (typeof propHeight === 'object' && propHeight);
    if (heightObj) {
      return {
        xs: heightObj.xs === '100%' ? 1 : 'auto',
        sm: heightObj.sm === '100%' ? 1 : 'auto',
        md: heightObj.md === '100%' ? 1 : 'auto',
      };
    }
    return 'auto';
  }, [propHeight, containerSx]);

  return (
    <Box
      className="youplex-player"
      sx={{
        width: 1,
        ...(hasAnyFullHeight
          ? {
              height: resolvedFullHeight,
              display: { xs: 'block', sm: 'flex' },
              alignItems: { sm: 'center' },
              justifyContent: { sm: 'center' },
            }
          : {}),
      }}
    >
      {/* Player Canvas Box */}
      <Box
        sx={{
          position: 'relative',
          width: 1,
          aspectRatio: propAspectRatio ?? { xs: 'auto', sm: '16/9' },
          minHeight: propMinHeight ?? { xs: '70vh', sm: 360, md: 480 },
          height: propHeight ?? { xs: '75vh', sm: 'auto' },
          '@media (orientation: landscape) and (max-height: 500px)': {
            height: '100vh',
            minHeight: '100vh',
          },
          overflow: 'hidden',
          bgcolor: '#000',
          borderRadius: { xs: 0, sm: 3 },
          border: { xs: 'none', sm: `1px solid ${alpha('#ffffff', 0.12)}` },
          boxShadow: { xs: 'none', sm: `0 24px 60px -12px ${alpha('#000000', 0.9)}` },
          '--media-brand': BRAND_COLOR,
          '--media-font-family': '"Public Sans", sans-serif',
          '& media-player, & [data-media-player]': {
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
          },
          ...containerSx,
        }}
        onMouseEnter={() => {
          if (resolvedMode === 'embed') setEmbedHeaderVisible(true);
        }}
        onMouseLeave={() => {
          if (resolvedMode === 'embed') setEmbedHeaderVisible(false);
        }}
        onTouchStart={() => {
          if (resolvedMode === 'embed') {
            setEmbedHeaderVisible(true);
            setTimeout(() => setEmbedHeaderVisible(false), 4000);
          }
        }}
      >
        {renderPlayer()}

        {/* Transient auto-switch or retry notice banner */}
        {autoSwitchNotice && (
          <Box
            sx={{
              position: 'absolute',
              top: 56,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 15,
              px: 2,
              py: 0.8,
              borderRadius: 2,
              bgcolor: alpha('#111827', 0.92),
              backdropFilter: 'blur(10px)',
              border: `1px solid ${alpha('#FF3030', 0.3)}`,
              color: 'common.white',
              fontSize: 13,
              fontWeight: 600,
              boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              animation: 'youplex-fade-up 0.25s ease',
              pointerEvents: 'none',
            }}
          >
            <Box
              sx={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor: 'primary.main',
                boxShadow: '0 0 8px #FF3030',
              }}
            />
            {autoSwitchNotice}
          </Box>
        )}

        {/* Global Loading overlay (fade out when ready) */}
        {isLoading && (!nativeReady || sourcesLoading || isAutoSwitching) && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              bgcolor: 'rgba(5, 7, 9, 0.82)',
              backdropFilter: 'blur(12px)',
              zIndex: 10,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              pointerEvents: 'none',
              animation: 'fade-in 0.2s ease',
            }}
          >
            <CircularProgress size={52} thickness={4} sx={{ color: type === 'live' ? '#FF3030' : 'primary.main' }} />
            <Stack alignItems="center" spacing={0.5} sx={{ px: 2, textAlign: 'center' }}>
              {type === 'live' && (
                <Box
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.75,
                    bgcolor: alpha('#FF3030', 0.16),
                    border: `1px solid ${alpha('#FF3030', 0.45)}`,
                    borderRadius: 1.5,
                    px: 1.25,
                    py: 0.4,
                    mb: 0.5,
                  }}
                >
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      bgcolor: '#FF3030',
                      boxShadow: '0 0 8px #FF3030',
                      animation: 'livetv-blink 1.2s infinite',
                      '@keyframes livetv-blink': {
                        '0%, 100%': { opacity: 1 },
                        '50%': { opacity: 0.3 },
                      },
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{
                      color: 'common.white',
                      fontWeight: 800,
                      fontSize: 10.5,
                      letterSpacing: 0.75,
                    }}
                  >
                    CONNECTING LIVE FEED
                  </Typography>
                </Box>
              )}
              <Typography variant="subtitle2" sx={{ color: 'common.white', fontWeight: 600 }}>
                {type === 'live' ? 'Tuning live broadcast...' : (scrapeFeedback?.message || 'Connecting to best media source...')}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {type === 'live' ? 'Securing encrypted high-speed stream' : (sourcesLoading ? 'Scraping high-speed direct streams' : 'Buffering media stream')}
              </Typography>
            </Stack>

            {scrapeFeedback?.status === 'pending' && (
              <Box sx={{ width: 180, mt: 1 }}>
                <LinearProgress
                  variant="determinate"
                  value={scrapeFeedback.percentage}
                  sx={{
                    height: 4,
                    borderRadius: 2,
                    bgcolor: alpha('#ffffff', 0.1),
                    '& .MuiLinearProgress-bar': { bgcolor: 'primary.main' },
                  }}
                />
              </Box>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}
