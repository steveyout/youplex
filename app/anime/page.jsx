import { CONFIG } from '@/config-global';
import { getAnimeHomeData } from '@/actions/anilist';
import { AnimeHomeView } from '@/sections/anime/anime-home-view';

// ----------------------------------------------------------------------

export const dynamic = 'force-dynamic';

export const metadata = {
  title: `Watch Anime Online Free in HD (Sub & Dub) — ${CONFIG.site.name}`,
  description: `Stream trending, currently airing, top rated, and classic anime series and movies in HD Sub & Dub free on ${CONFIG.site.name}.`,
  keywords: [
    'watch anime online free',
    'stream anime hd',
    'anime sub and dub',
    'currently airing anime',
    'trending anime',
    'youplex anime',
  ],
  openGraph: {
    title: `Watch Anime Online Free (Sub & Dub) — ${CONFIG.site.name}`,
    description: `Browse trending, airing, and top-rated anime in HD on ${CONFIG.site.name}.`,
    type: 'website',
  },
};

export default async function AnimePage() {
  const initialData = await getAnimeHomeData();
  return <AnimeHomeView initialData={initialData} />;
}
