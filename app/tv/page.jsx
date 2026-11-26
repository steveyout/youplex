import { CONFIG } from '@/config-global';
import { getTvShows, getTrending } from '@/actions/api';
import { PostListHomeView } from '@/sections/movies/view';

// ----------------------------------------------------------------------

export const metadata = {
  title: `Watch TV Shows & Series Online Free — ${CONFIG.site.name}`,
  description: `Stream top-rated TV series, binge-watch full seasons, and catch new episodes airing today in HD and 4K on ${CONFIG.site.name}.`,
  keywords: [
    'watch tv shows online free',
    'stream tv series hd',
    'binge watch series',
    'top rated tv shows',
    'new episodes online',
    'youplex tv',
    'yflix tv shows',
    'pstream series',
    'flixhq tv',
    'soap2day',
    'hdtoday',
  ],
  openGraph: {
    title: `Watch TV Shows & Series Online Free — ${CONFIG.site.name}`,
    description: `Browse and stream full seasons of top TV series on ${CONFIG.site.name}.`,
    type: 'website',
  },
};

export default async function Page() {
  // Fetch TV-specific categories in parallel for speed
  const [
    trendingData,
    popularData,
    topRatedData,
    onTheAirData,
    airingTodayData,
  ] = await Promise.all([
    getTrending('tv', 'day'),
    getTvShows('popular'),
    getTvShows('top_rated'),
    getTvShows('on_the_air'),
    getTvShows('airing_today'),
  ]);

  // Organizing data specifically for TV Series view with recommendations
  const data = {
    trending: trendingData?.results || [],
    recommended: topRatedData?.results?.slice(0, 12) || [],
    airingToday: airingTodayData?.results || [],
    onTheAir: onTheAirData?.results || [],
    popular: popularData?.results || [],
    topRated: topRatedData?.results || [],
  };

  return <PostListHomeView categories={data} pageType="tv" />;
}
