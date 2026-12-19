import { signScraperRequest, INTERNAL_API_KEY } from '@/lib/scrapers/scraper-security';

// ----------------------------------------------------------------------

const PUBLIC_SCRAPER_BASE = (
  process.env.NEXT_PUBLIC_SCRAPER_API_URL || 'https://api.youplex.site'
).replace(/\/+$/, '');

function getCandidateBases() {
  const explicitInternal = process.env.SCRAPER_INTERNAL_URL?.replace(/\/+$/, '');
  const list = [];
  if (explicitInternal) list.push(explicitInternal);
  if (process.env.NODE_ENV === 'production') {
    list.push('http://127.0.0.1:3070');
  }
  if (PUBLIC_SCRAPER_BASE) {
    list.push(PUBLIC_SCRAPER_BASE);
  }
  return [...new Set(list)];
}

export async function fetchFromLiveScraper(path, { signType = 'providers', signId = 'list', timeoutMs = 12000 } = {}) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const { ts, sig, token } = signScraperRequest(signType, signId);
  const sep = cleanPath.includes('?') ? '&' : '?';
  const signedPath = `${cleanPath}${sep}_ts=${encodeURIComponent(ts)}&_sig=${encodeURIComponent(sig)}`;

  let lastErr = null;
  for (const base of getCandidateBases()) {
    try {
      const res = await fetch(`${base}${signedPath}`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'X-Internal-Key': INTERNAL_API_KEY,
          'X-Scraper-Token': token,
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });

      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`Invalid JSON from ${base}`);
      }

      return { status: res.status, ok: res.ok, data };
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr || new Error('Unable to reach live scraper backend');
}
