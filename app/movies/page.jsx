import { CONFIG } from '@/config-global';
import { getMovies, getTrending } from '@/actions/api';
import { PostListHomeView } from '@/sections/movies/view';

// ----------------------------------------------------------------------

export const metadata = {
  title: `Watch Movies Online Free in HD & 4K — ${CONFIG.site.name}`,
  description: `Stream the latest movies, top-rated classics, and upcoming releases in HD and 4K on ${CONFIG.site.name}.`,
  keywords: [
    'watch movies online free',
    'stream movies hd',
    'free movies online',
    '4k movies',
    'popular movies',
    'new movie releases',
    'youplex movies',
    'flixhq alternative',
    'yflix movies',
    'pstream movies',
    'fmovies',
    '123movies',
  ],
  openGraph: {
    title: `Watch Movies Online Free — ${CONFIG.site.name}`,
    description: `Browse and stream our full library of HD and 4K movies on ${CONFIG.site.name}.`,
    type: 'website',
  },
};

export default async function Page() {
  // Fetch movie-specific categories in parallel for speed
  const [
    trendingData,
    popularData,
    topRatedData,
    nowPlayingData,
    upcomingData,
  ] = await Promise.all([
    getTrending('movie', 'day'),
    getMovies('popular'),
    getMovies('top_rated'),
    getMovies('now_playing'),
    getMovies('upcoming'),
  ]);

  // Organizing data specifically for Movies view with curated recommendations
  const data = {
    trending: trendingData?.results || [],
    recommended: topRatedData?.results?.slice(0, 12) || [],
    nowPlaying: nowPlayingData?.results || [],
    popular: popularData?.results || [],
    topRated: topRatedData?.results || [],
    upcoming: upcomingData?.results || [],
  };

  return <PostListHomeView categories={data} pageType="movies" />;
}
