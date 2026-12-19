import { fetchFromLiveScraper } from '@/lib/livetv/scraper-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams;
    const forward = new URLSearchParams();
    for (const key of ['category', 'search', 'provider']) {
      const val = params.get(key);
      if (val) forward.set(key, val);
    }
    const qs = forward.toString();
    const { ok, status, data } = await fetchFromLiveScraper(
      `/live/schedule${qs ? `?${qs}` : ''}`,
      { signType: 'providers', signId: 'list' }
    );

    if (!ok) {
      return Response.json(
        data || { success: true, schedule: { categories: [] }, warning: 'Schedule temporarily unavailable' },
        { status: status && status < 500 ? status : 200 }
      );
    }

    return Response.json(data, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=180' },
    });
  } catch {
    return Response.json({
      success: true,
      schedule: { categories: [] },
      warning: 'Schedule temporarily unavailable',
    });
  }
}
