import { fetchFromLiveScraper } from '@/lib/livetv/scraper-client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const channel = params.get('channel');
  const mirror = params.get('mirror');
  const provider = params.get('provider');

  if (!channel) {
    return Response.json({ success: false, error: 'Missing channel parameter' }, { status: 400 });
  }

  try {
    const forward = new URLSearchParams();
    if (mirror) forward.set('mirror', mirror);
    if (provider) forward.set('provider', provider);
    const qs = forward.toString();

    const { ok, status, data } = await fetchFromLiveScraper(
      `/live/stream/${encodeURIComponent(channel)}${qs ? `?${qs}` : ''}`,
      { signType: 'live', signId: String(channel) }
    );

    if (!ok || !data?.source?.url) {
      return Response.json(
        {
          success: false,
          error: data?.error || 'This live stream or event broadcast has ended or is currently offline.',
        },
        { status: status >= 400 ? status : 404 }
      );
    }

    return Response.json(data);
  } catch (err) {
    return Response.json(
      {
        success: false,
        error: err?.message || 'Unable to connect to live stream provider.',
      },
      { status: 502 }
    );
  }
}
