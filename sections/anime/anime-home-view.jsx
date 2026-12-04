'use client';

import { varAlpha } from '@/theme/styles';
import { Iconify } from '@/components/iconify';
import { browseAnime } from '@/actions/anilist';
import { useDebounce } from '@/hooks/use-debounce';
import { SliderRow } from '@/components/slider-row/slider-row';
import { useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Container from '@mui/material/Container';
import { useTheme } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';

import { AnimeHero } from './anime-hero';
import { AnimeCard, AnimeCardSkeleton } from './anime-card';

// ----------------------------------------------------------------------

const ANIME_GENRES = [
  'All Genres',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Mystery',
  'Psychological',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Sports',
  'Supernatural',
  'Thriller',
];

const FORMAT_OPTIONS = [
  { value: '', label: 'All Formats' },
  { value: 'TV', label: 'TV Series' },
  { value: 'MOVIE', label: 'Movies' },
  { value: 'OVA', label: 'OVA' },
  { value: 'ONA', label: 'ONA' },
  { value: 'SPECIAL', label: 'Special' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'RELEASING', label: 'Airing Now' },
  { value: 'FINISHED', label: 'Completed' },
  { value: 'NOT_YET_RELEASED', label: 'Upcoming' },
];

const SORT_OPTIONS = [
  { value: 'TRENDING_DESC', label: 'Trending' },
  { value: 'POPULARITY_DESC', label: 'Most Popular' },
  { value: 'SCORE_DESC', label: 'Top Rated' },
  { value: 'START_DATE_DESC', label: 'Newest' },
];

function SectionSlider({ title, icon, items = [], sectionIndex = 0 }) {
  if (!items.length) return null;
  const isDeferred = sectionIndex >= 1;

  return (
    <Box
      sx={{
        mb: 5,
        ...(isDeferred
          ? {
              contentVisibility: 'auto',
              containIntrinsicSize: 'auto none auto 360px',
            }
          : {}),
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        {icon && <Iconify icon={icon} width={22} sx={{ color: 'primary.main' }} />}
        <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: -0.2 }}>
          {title}
        </Typography>
      </Stack>

      <SliderRow itemWidth={{ xs: 150, sm: 175, md: 196 }} gap={2}>
        {items.map((anime, index) => (
          <Box key={anime.id}>
            <AnimeCard anime={anime} index={index} />
          </Box>
        ))}
      </SliderRow>
    </Box>
  );
}

export function AnimeHomeView({ initialData = {} }) {
  const theme = useTheme();
  const {
    trending = [],
    airing = [],
    seasonPopular = [],
    popular = [],
    topRated = [],
    movies = [],
    seasonLabel = 'This Season',
  } = initialData;

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [selectedGenre, setSelectedGenre] = useState('All Genres');
  const [selectedFormat, setSelectedFormat] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedSort, setSelectedSort] = useState('TRENDING_DESC');

  const [browseResults, setBrowseResults] = useState([]);
  const [pageInfo, setPageInfo] = useState({ currentPage: 1, hasNextPage: false, total: 0 });
  const [loadingBrowse, setLoadingBrowse] = useState(false);

  const isFiltering = useMemo(
    () =>
      Boolean(
        debouncedSearch.trim() ||
          (selectedGenre && selectedGenre !== 'All Genres') ||
          selectedFormat ||
          selectedStatus ||
          selectedSort !== 'TRENDING_DESC'
      ),
    [debouncedSearch, selectedGenre, selectedFormat, selectedStatus, selectedSort]
  );

  const fetchFilteredAnime = useCallback(
    async (pageNum = 1, append = false) => {
      setLoadingBrowse(true);
      try {
        const res = await browseAnime({
          search: debouncedSearch,
          genre: selectedGenre !== 'All Genres' ? selectedGenre : '',
          format: selectedFormat,
          status: selectedStatus,
          sort: selectedSort,
          page: pageNum,
          perPage: 24,
        });
        setBrowseResults((prev) => (append ? [...prev, ...res.results] : res.results));
        setPageInfo(res.pageInfo);
      } finally {
        setLoadingBrowse(false);
      }
    },
    [debouncedSearch, selectedGenre, selectedFormat, selectedStatus, selectedSort]
  );

  useEffect(() => {
    if (!isFiltering) {
      setBrowseResults([]);
      return;
    }
    fetchFilteredAnime(1, false);
  }, [isFiltering, fetchFilteredAnime]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedGenre('All Genres');
    setSelectedFormat('');
    setSelectedStatus('');
    setSelectedSort('TRENDING_DESC');
  };

  return (
    <Box sx={{ pb: { xs: 10, md: 8 } }}>
      <Container maxWidth="xl" sx={{ px: { xs: 0, md: 3 }, pt: { xs: 0, md: 2 } }}>
        <AnimeHero items={trending.length ? trending : popular} />
      </Container>

      <Container maxWidth="xl">
        {/* Search & Filters Bar - styled using Youplex dark glassmorphic surface */}
        <Box
          sx={{
            mb: 4,
            p: { xs: 2, md: 2.5 },
            borderRadius: 2.5,
            bgcolor: varAlpha(theme.vars.palette.background.paperChannel, 0.72),
            backdropFilter: 'blur(12px)',
            border: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            alignItems={{ xs: 'stretch', md: 'center' }}
            sx={{ mb: 2 }}
          >
            <TextField
              fullWidth
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search anime by title (e.g. One Piece, Solo Leveling, Attack on Titan)..."
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Iconify icon="eva:search-fill" width={20} sx={{ color: 'text.disabled' }} />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <Button size="small" onClick={() => setSearchQuery('')} sx={{ minWidth: 'auto', px: 1 }}>
                      Clear
                    </Button>
                  </InputAdornment>
                ) : null,
              }}
            />

            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ flexShrink: 0 }}>
              <Select
                size="small"
                value={selectedFormat}
                onChange={(e) => setSelectedFormat(e.target.value)}
                displayEmpty
                sx={{ minWidth: 130 }}
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>

              <Select
                size="small"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                displayEmpty
                sx={{ minWidth: 130 }}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>

              <Select
                size="small"
                value={selectedSort}
                onChange={(e) => setSelectedSort(e.target.value)}
                sx={{ minWidth: 140 }}
              >
                {SORT_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>

              {isFiltering && (
                <Button
                  variant="outlined"
                  color="inherit"
                  size="small"
                  onClick={handleResetFilters}
                  startIcon={<Iconify icon="solar:restart-bold" width={16} />}
                >
                  Reset
                </Button>
              )}
            </Stack>
          </Stack>

          {/* Genre Filter Pills */}
          <Stack
            direction="row"
            spacing={0.85}
            sx={{
              overflowX: 'auto',
              pb: 0.5,
              '&::-webkit-scrollbar': { height: 4 },
            }}
          >
            {ANIME_GENRES.map((genre) => {
              const active = selectedGenre === genre;
              return (
                <Chip
                  key={genre}
                  label={genre}
                  clickable
                  size="small"
                  color={active ? 'primary' : 'default'}
                  variant={active ? 'filled' : 'outlined'}
                  onClick={() => setSelectedGenre(genre)}
                  sx={{
                    flexShrink: 0,
                    fontWeight: active ? 700 : 500,
                    borderColor: active ? 'primary.main' : 'divider',
                  }}
                />
              );
            })}
          </Stack>
        </Box>

        {/* Filtered Grid View OR Curated Carousels (full width, NO Top 10 sidebar) */}
        {isFiltering ? (
          <Box>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2.5 }}>
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                {debouncedSearch.trim()
                  ? `Search Results for "${debouncedSearch.trim()}"`
                  : 'Filtered Anime'}
              </Typography>
              {pageInfo.total > 0 && (
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {pageInfo.total.toLocaleString()} titles
                </Typography>
              )}
            </Stack>

            {loadingBrowse && !browseResults.length ? (
              <Box
                gap={2.5}
                display="grid"
                gridTemplateColumns={{
                  xs: 'repeat(2, 1fr)',
                  sm: 'repeat(3, 1fr)',
                  md: 'repeat(5, 1fr)',
                  lg: 'repeat(6, 1fr)',
                }}
              >
                {Array.from({ length: 12 }).map((_, idx) => (
                  <AnimeCardSkeleton key={idx} />
                ))}
              </Box>
            ) : browseResults.length > 0 ? (
              <>
                <Box
                  gap={2.5}
                  display="grid"
                  gridTemplateColumns={{
                    xs: 'repeat(2, 1fr)',
                    sm: 'repeat(3, 1fr)',
                    md: 'repeat(5, 1fr)',
                    lg: 'repeat(6, 1fr)',
                  }}
                >
                  {browseResults.map((anime, index) => (
                    <AnimeCard key={`${anime.id}-${index}`} anime={anime} index={index} />
                  ))}
                </Box>

                {pageInfo.hasNextPage && (
                  <Stack alignItems="center" sx={{ mt: 4 }}>
                    <Button
                      variant="contained"
                      color="primary"
                      disabled={loadingBrowse}
                      onClick={() => fetchFilteredAnime((pageInfo.currentPage || 1) + 1, true)}
                      sx={{ borderRadius: 999, px: 4 }}
                    >
                      {loadingBrowse ? 'Loading...' : 'Load More Anime'}
                    </Button>
                  </Stack>
                )}
              </>
            ) : (
              <Box
                sx={{
                  py: 8,
                  textAlign: 'center',
                  borderRadius: 2.5,
                  border: `1px dashed ${theme.palette.divider}`,
                }}
              >
                <Iconify icon="solar:ghost-bold-duotone" width={48} sx={{ color: 'text.disabled', mb: 1 }} />
                <Typography variant="h6">No anime matched your filters</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                  Try clearing a filter or searching by Romaji / English title.
                </Typography>
                <Button variant="outlined" onClick={handleResetFilters}>
                  Reset Filters
                </Button>
              </Box>
            )}
          </Box>
        ) : (
          <Box>
            <SectionSlider
              title="Trending Anime"
              icon="solar:fire-bold-duotone"
              items={trending}
              sectionIndex={0}
            />
            <SectionSlider
              title="Airing Now"
              icon="solar:broadcast-bold-duotone"
              items={airing}
              sectionIndex={1}
            />
            <SectionSlider
              title={`Popular ${seasonLabel}`}
              icon="solar:calendar-date-bold-duotone"
              items={seasonPopular}
              sectionIndex={2}
            />
            <SectionSlider
              title="All-Time Popular"
              icon="solar:crown-bold-duotone"
              items={popular}
              sectionIndex={3}
            />
            <SectionSlider
              title="Top Rated Anime"
              icon="solar:star-bold-duotone"
              items={topRated}
              sectionIndex={4}
            />
            <SectionSlider
              title="Anime Movies"
              icon="solar:clapperboard-play-bold-duotone"
              items={movies}
              sectionIndex={5}
            />
          </Box>
        )}
      </Container>
    </Box>
  );
}
