import { fetchFromLiveScraper } from '@/lib/livetv/scraper-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const forward = new URLSearchParams();
    for (const key of ['category', 'country', 'search', 'provider']) {
      const val = params.get(key);
      if (val) forward.set(key, val);
    }
    const qs = forward.toString();
    const { ok, status, data } = await fetchFromLiveScraper(
      `/live/channels${qs ? `?${qs}` : ''}`,
      { signType: 'providers', signId: 'list' }
    );

    if (!ok) {
      return Response.json(
        data || { success: false, error: 'Failed to load live channels' },
        { status: status || 502 }
      );
    }

    return Response.json(data, {
      headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300' },
    });
  } catch (err) {
    return Response.json(
      { success: false, error: err?.message || 'Unable to load live TV channels' },
      { status: 502 }
    );
  }
}
