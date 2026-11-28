/**
 * Client-side playback enhancements:
 * - HEVC / H.265 hardware/software decode detection (prevents black-screen 4K playback)
 * - Background scrape pre-warming (watch page & next-episode binge pre-warm)
 * - Short-term provider health tracking in localStorage
 */

import { SCRAPER_API_BASE } from '@/lib/scrapers/provider-config';
import { signScraperRequest } from '@/lib/scrapers/scraper-security';

const HEALTH_STORAGE_KEY = 'youplex_provider_health_v1';
const HEALTH_TTL_MS = 15 * 60 * 1000; // 15 minutes

let cachedHevcSupport = null;
const prewarmedKeys = new Set();

/**
 * Checks whether the current browser can decode 4K HEVC (H.265) MP4 streams.
 * Cached for the lifetime of the tab.
 */
export async function supportsHevcPlayback() {
  if (cachedHevcSupport !== null) return cachedHevcSupport;
  if (typeof window === 'undefined') return true;

  try {
    if (navigator?.mediaCapabilities?.decodingInfo) {
      const info = await navigator.mediaCapabilities.decodingInfo({
        type: 'file',
        video: {
          contentType: 'video/mp4; codecs="hvc1.1.6.L120.90"',
          width: 3840,
          height: 2160,
          bitrate: 15000000,
          framerate: 30,
        },
      });
      if (info && typeof info.supported === 'boolean') {
        cachedHevcSupport = info.supported;
        return cachedHevcSupport;
      }
    }
  } catch {
    // Fallback to canPlayType
  }

  try {
    const video = document.createElement('video');
    const hvc1 = video.canPlayType('video/mp4; codecs="hvc1.1.6.L120.90"');
    const hev1 = video.canPlayType('video/mp4; codecs="hev1.1.6.L120.90"');
    cachedHevcSupport = Boolean(
      hvc1 === 'probably' || hev1 === 'probably' || hvc1 === 'maybe' || hev1 === 'maybe'
    );
    return cachedHevcSupport;
  } catch {
    cachedHevcSupport = false;
    return false;
  }
}

/**
 * Identifies whether a source entry is likely an HEVC-encoded 4K MP4 stream.
 */
export function isLikelyHevc4kSource(source) {
  if (!source) return false;
  const codec = String(source.codec || source.rawSource?.codec || '').toLowerCase();
  if (codec.includes('hevc') || codec.includes('h265') || codec.includes('h.265')) {
    return true;
  }
  const quality = String(source.quality || '').toLowerCase();
  const type = String(source.streamType || source.type || '').toLowerCase();
  const url = String(source.src || source.url || '').toLowerCase();
  return (
    (quality.includes('4k') || quality.includes('2160')) &&
    (type.includes('mp4') || url.includes('bcdn4.hakunaymatata.com'))
  );
}

/**
 * Silently pre-warms the movies-scrapper backend cache for a title or upcoming episode.
 * Deduplicated per tab session and non-blocking.
 */
export function prewarmScrape({ type, id, season, episode, provider } = {}) {
  if (typeof window === 'undefined' || !id || !type) return;
  const mediaType = type === 'tv' || type === 'series' || type === 'show' ? 'tv' : 'movie';
  const s = mediaType === 'tv' ? Number(season) || 1 : 0;
  const e = mediaType === 'tv' ? Number(episode) || 1 : 0;
  const key = `${mediaType}:${id}:${s}:${e}:${provider || 'auto'}`;

  if (prewarmedKeys.has(key)) return;
  prewarmedKeys.add(key);

  try {
    const { ts, sig } = signScraperRequest(mediaType, String(id));
    const params = new URLSearchParams({
      _ts: ts,
      _sig: sig,
      _enc: '1',
    });
    if (provider) params.set('provider', provider);

    const path =
      mediaType === 'tv'
        ? `/scrape/tv/${encodeURIComponent(id)}/${s}/${e}`
        : `/scrape/movie/${encodeURIComponent(id)}`;

    fetch(`${SCRAPER_API_BASE}${path}?${params.toString()}`, {
      method: 'GET',
      mode: 'cors',
      credentials: 'omit',
      priority: 'low',
    }).catch(() => {
      prewarmedKeys.delete(key);
    });
  } catch {
    prewarmedKeys.delete(key);
  }
}

/**
 * Records provider playback success/failure to lightly demote unstable providers for 15 minutes.
 */
export function recordProviderHealth(providerId, ok) {
  if (typeof window === 'undefined' || !providerId) return;
  try {
    const raw = localStorage.getItem(HEALTH_STORAGE_KEY);
    const data = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    const prev = data[providerId] || { fails: 0, updatedAt: now };

    if (ok) {
      data[providerId] = { fails: 0, updatedAt: now };
    } else {
      const isFresh = now - (prev.updatedAt || 0) < HEALTH_TTL_MS;
      data[providerId] = {
        fails: (isFresh ? prev.fails || 0 : 0) + 1,
        updatedAt: now,
      };
    }

    Object.keys(data).forEach((k) => {
      if (now - (data[k]?.updatedAt || 0) > HEALTH_TTL_MS) {
        delete data[k];
      }
    });

    localStorage.setItem(HEALTH_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getProviderHealthPenalty(providerId) {
  if (typeof window === 'undefined' || !providerId) return 0;
  try {
    const raw = localStorage.getItem(HEALTH_STORAGE_KEY);
    if (!raw) return 0;
    const data = JSON.parse(raw);
    const entry = data?.[providerId];
    if (!entry || Date.now() - (entry.updatedAt || 0) > HEALTH_TTL_MS) return 0;
    return Number(entry.fails) || 0;
  } catch {
    return 0;
  }
}
