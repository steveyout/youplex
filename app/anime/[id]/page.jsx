import { CONFIG } from '@/config-global';
import { notFound } from 'next/navigation';
import { getAnimeDetails } from '@/actions/anilist';
import { AnimeWatchView } from '@/sections/anime/anime-watch-view';

// ----------------------------------------------------------------------

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const anime = await getAnimeDetails(id);

  if (!anime) {
    return {
      title: `Watch Anime Online — ${CONFIG.site.name}`,
    };
  }

  const description = anime.description
    ? anime.description.slice(0, 160)
    : `Stream ${anime.title} Sub & Dub free in HD on ${CONFIG.site.name}.`;

  return {
    title: `Watch ${anime.title} Free in HD (Sub & Dub) — ${CONFIG.site.name}`,
    description,
    openGraph: {
      title: `${anime.title} — ${CONFIG.site.name}`,
      description,
      images: anime.bannerImage ? [anime.bannerImage] : anime.coverImage ? [anime.coverImage] : [],
    },
  };
}

export default async function AnimeWatchPage({ params, searchParams }) {
  const { id } = await params;
  const resolvedSearch = (await searchParams) || {};
  const anime = await getAnimeDetails(id);

  if (!anime) {
    notFound();
  }

  const initialEpisode = Math.max(1, parseInt(resolvedSearch.ep || '1', 10) || 1);
  const initialAudio = String(resolvedSearch.audio || 'sub').toLowerCase() === 'dub' ? 'dub' : 'sub';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': anime.format === 'MOVIE' ? 'Movie' : 'TVSeries',
    name: anime.title,
    alternateName: anime.romajiTitle !== anime.title ? anime.romajiTitle : undefined,
    description: anime.description || undefined,
    image: anime.coverImage || undefined,
    genre: anime.genres,
    aggregateRating: anime.rating
      ? {
          '@type': 'AggregateRating',
          ratingValue: anime.rating,
          bestRating: 10,
          ratingCount: anime.popularity || 100,
        }
      : undefined,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AnimeWatchView
        anime={anime}
        initialEpisode={initialEpisode}
        initialAudio={initialAudio}
      />
    </>
  );
}
