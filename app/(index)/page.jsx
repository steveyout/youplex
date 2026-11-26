import { CONFIG } from '@/config-global';
import { PostListHomeView } from '@/sections/movies/view';
import { getMovies, getTvShows, getTrending } from '@/actions/api';

// ----------------------------------------------------------------------

export const metadata = {
  title: `${CONFIG.site.name} — Watch Movies & TV Shows Online Free in HD & 4K`,
  description: `Stream trending movies, top-rated TV series, and new releases on ${CONFIG.site.name} in HD and 4K with fast playback and multi-language subtitles.`,
  keywords: [
    'youplex',
    'youplex.site',
    'watch movies online free',
    'stream tv shows online',
    'free movie streaming',
    'online cinema',
    'trending movies',
    '4k movies online',
    'yflix',
    'yflix alternative',
    'pstream',
    'pstream alternative',
    'flixhq',
    'flixhq alternative',
    'fmovies',
    'cineby',
    'hdtoday',
    'soap2day',
    'vidsrc',
    '123movies',
  ],
  openGraph: {
    title: `${CONFIG.site.name} — Watch Movies & TV Shows Online Free`,
    description: `Discover and stream trending movies, top-rated TV shows, and upcoming releases on ${CONFIG.site.name}.`,
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${CONFIG.site.name} — Watch Movies & TV Shows Online Free`,
    description: `Stream trending movies and TV shows in HD & 4K on ${CONFIG.site.name}.`,
  },
};

export default async function Page() {
  // Fetch multiple categories in parallel for speed
  const [
    trendingData,
    popularMoviesData,
    topRatedTvData,
    upcomingMoviesData,
  ] = await Promise.all([
    getTrending('all', 'day'),
    getMovies('popular'),
    getTvShows('top_rated'),
    getMovies('upcoming'),
  ]);

  // Clean data results
  const data = {
    trending: trendingData?.results || [],
    popularMovies: popularMoviesData?.results || [],
    topRatedTv: topRatedTvData?.results || [],
    upcoming: upcomingMoviesData?.results || [],
  };

  return <PostListHomeView categories={data} />;
}
