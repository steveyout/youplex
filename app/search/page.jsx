import { Suspense } from 'react';
import { CONFIG } from '@/config-global';
import { SearchView } from '@/sections/movies/search/search-view';

import Stack from '@mui/material/Stack';
import CircularProgress from '@mui/material/CircularProgress';

// ----------------------------------------------------------------------

function SearchFallback() {
  return (
    <Stack alignItems="center" justifyContent="center" sx={{ minHeight: '60vh' }}>
      <CircularProgress color="inherit" />
    </Stack>
  );
}

// ----------------------------------------------------------------------

export const metadata = {
  title: `Search Movies, TV Shows & Anime — ${CONFIG.site.name}`,
  description: `Search the ${CONFIG.site.name} catalog for movies, TV series, and anime to stream online in HD and 4K.`,
  keywords: [
    'search movies online',
    'search tv shows',
    'stream anime free',
    'youplex search',
    'yflix alternative',
    'pstream alternative',
    'flixhq alternative',
    'watch free movies',
  ],
  openGraph: {
    title: `Search Movies & TV Shows — ${CONFIG.site.name}`,
    description: `Find your next favorite movie, series, or anime on ${CONFIG.site.name}.`,
    type: 'website',
  },
};

// ----------------------------------------------------------------------

export default async function Page({ searchParams }) {
  const { q = '' } = await searchParams;

  return (
    <Suspense fallback={<SearchFallback />}>
      <SearchView initialQuery={typeof q === 'string' ? q : ''} />
    </Suspense>
  );
}