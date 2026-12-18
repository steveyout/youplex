'use client';

import { varAlpha } from '@/theme/styles';
import { Iconify } from '@/components/iconify';
import { RouterLink } from '@/routes/components';
import { useDebounce } from '@/hooks/use-debounce';
import { SliderRow } from '@/components/slider-row/slider-row';
import { useMemo, useState, useEffect, useCallback } from 'react';
import { browseAsia, ASIA_GENRES, ASIA_COUNTRIES } from '@/actions/asia';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Container from '@mui/material/Container';
import { useTheme } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import InputAdornment from '@mui/material/InputAdornment';

import { AsiaHero } from './asia-hero';
import { AsiaCard, AsiaRankedCard, AsiaCardSkeleton } from './asia-card';

// ----------------------------------------------------------------------

const TYPE_OPTIONS = [
  { value: 'tv', label: 'Dramas & Series' },
  { value: 'movie', label: 'Asian Movies' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: '0', label: 'Ongoing / Airing' },
  { value: '3', label: 'Completed' },
  { value: '2', label: 'Upcoming' },
];

const SORT_OPTIONS = [
  { value: 'popularity.desc', label: 'Most Popular' },
  { value: 'vote_average.desc', label: 'Top Rated' },
  { value: 'first_air_date.desc', label: 'Newest First' },
  { value: 'vote_count.desc', label: 'Most Voted' },
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [
  { value: '', label: 'All Years' },
  ...Array.from({ length: 18 }, (_, i) => {
    const y = String(CURRENT_YEAR - i);
    return { value: y, label: y };
  }),
];

const QUICK_EXPLORE_TAGS = [
  { kind: 'country', value: 'KR', label: 'South Korea' },
  { kind: 'country', value: 'CN', label: 'China' },
  { kind: 'country', value: 'JP', label: 'Japan' },
  { kind: 'country', value: 'TH', label: 'Thailand' },
  { kind: 'genre', value: 'romance', label: 'Romance' },
  { kind: 'genre', value: '10759', label: 'Action & Adventure' },
  { kind: 'genre', value: '10765', label: 'Fantasy & Sci-Fi' },
  { kind: 'genre', value: '9648', label: 'Mystery' },
  { kind: 'genre', value: '35', label: 'Comedy' },
];

// ----------------------------------------------------------------------

function SectionSlider({
  title,
  subtitle,
  icon,
  items = [],
  sectionIndex = 0,
  ranked = false,
  onViewAll,
}) {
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
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: 2 }}
      >
        <Box>
          <Stack direction="row" alignItems="center" spacing={1}>
            {icon && <Iconify icon={icon} width={22} sx={{ color: 'primary.main' }} />}
            <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: -0.2 }}>
              {title}
            </Typography>
          </Stack>
          {subtitle && (
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
              {subtitle}
            </Typography>
          )}
        </Box>

        {onViewAll && (
          <Button
            size="small"
            color="inherit"
            onClick={onViewAll}
            endIcon={<Iconify icon="solar:alt-arrow-right-linear" width={16} />}
            sx={{ color: 'text.secondary', fontWeight: 700, flexShrink: 0 }}
          >
            View All
          </Button>
        )}
      </Stack>

      <SliderRow itemWidth={{ xs: 150, sm: 175, md: 196 }} gap={2}>
        {items.map((item, index) => (
          <Box key={`${item.type}-${item.id}`}>
            {ranked ? (
              <AsiaRankedCard item={item} rank={index + 1} />
            ) : (
              <AsiaCard item={item} />
            )}
          </Box>
        ))}
      </SliderRow>
    </Box>
  );
}

function PopularStarsRow({ stars = [] }) {
  if (!stars.length) return null;

  return (
    <Box
      sx={{
        mb: 5,
        contentVisibility: 'auto',
        containIntrinsicSize: 'auto none auto 210px',
      }}
    >
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <Iconify icon="solar:users-group-rounded-bold-duotone" width={22} sx={{ color: 'primary.main' }} />
        <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: -0.2 }}>
          Popular Asian Stars
        </Typography>
      </Stack>

      <SliderRow itemWidth={{ xs: 108, sm: 120, md: 128 }} gap={2}>
        {stars.map((star) => (
          <Box
            key={star.id}
            component={RouterLink}
            href={`/search?q=${encodeURIComponent(star.name)}`}
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              textDecoration: 'none',
              color: 'inherit',
              py: 1,
              '&:hover .asia-star-avatar': {
                transform: 'scale(1.06)',
                borderColor: 'primary.main',
              },
              '&:hover .asia-star-name': {
                color: 'primary.main',
              },
            }}
          >
            <Avatar
              src={star.profileImage}
              alt={star.name}
              className="asia-star-avatar"
              sx={{
                width: { xs: 84, md: 96 },
                height: { xs: 84, md: 96 },
                mb: 1,
                border: '2px solid rgba(255,255,255,0.14)',
                transition: 'transform 0.22s ease, border-color 0.22s ease',
              }}
            />
            <Typography
              className="asia-star-name"
              variant="subtitle2"
              noWrap
              sx={{ width: '100%', fontWeight: 700, fontSize: '0.82rem', transition: 'color 0.2s ease' }}
            >
              {star.name}
            </Typography>
          </Box>
        ))}
      </SliderRow>
    </Box>
  );
}

// ----------------------------------------------------------------------

export function AsiaHomeView({ initialData = {} }) {
  const theme = useTheme();
  const {
    hero = [],
    topTrending = [],
    latestUpdates = [],
    kdramas = [],
    cdramas = [],
    thaiDramas = [],
    jdramas = [],
    philippineDramas = [],
    hkTaiwanDramas = [],
    romance = [],
    action = [],
    fantasy = [],
    mystery = [],
    comedy = [],
    asianMovies = [],
    popularStars = [],
  } = initialData;

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 350);
  const [selectedCountry, setSelectedCountry] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('all');
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedType, setSelectedType] = useState('tv');
  const [selectedSort, setSelectedSort] = useState('popularity.desc');

  const [browseResults, setBrowseResults] = useState([]);
  const [pageInfo, setPageInfo] = useState({ currentPage: 1, hasNextPage: false, total: 0 });
  const [loadingBrowse, setLoadingBrowse] = useState(false);

  // Sync optional initial URL parameters (?country=, ?genre=, ?type=) cleanly without Suspense
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const c = params.get('country');
    const g = params.get('genre');
    const t = params.get('type');
    if (c) setSelectedCountry(c.toUpperCase());
    if (g) setSelectedGenre(g);
    if (t === 'movie' || t === 'tv') setSelectedType(t);
  }, []);

  const syncCountryQuery = useCallback((countryCode) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (countryCode) {
      url.searchParams.set('country', countryCode);
    } else {
      url.searchParams.delete('country');
    }
    window.history.replaceState({}, '', url.pathname + url.search);
  }, []);

  const handleSelectCountry = useCallback(
    (code) => {
      setSelectedCountry(code);
      syncCountryQuery(code);
    },
    [syncCountryQuery]
  );

  const isFiltering = useMemo(
    () =>
      Boolean(
        debouncedSearch.trim() ||
          selectedCountry ||
          (selectedGenre && selectedGenre !== 'all') ||
          selectedYear ||
          selectedStatus ||
          selectedType !== 'tv' ||
          selectedSort !== 'popularity.desc'
      ),
    [
      debouncedSearch,
      selectedCountry,
      selectedGenre,
      selectedYear,
      selectedStatus,
      selectedType,
      selectedSort,
    ]
  );

  const fetchFilteredAsia = useCallback(
    async (pageNum = 1, append = false) => {
      setLoadingBrowse(true);
      try {
        const sortBy =
          selectedType === 'movie' && selectedSort === 'first_air_date.desc'
            ? 'primary_release_date.desc'
            : selectedSort;

        const res = await browseAsia({
          search: debouncedSearch,
          country: selectedCountry,
          genre: selectedGenre,
          year: selectedYear,
          status: selectedStatus,
          type: selectedType,
          sort: sortBy,
          page: pageNum,
        });
        setBrowseResults((prev) => (append ? [...prev, ...res.results] : res.results));
        setPageInfo(res.pageInfo);
      } finally {
        setLoadingBrowse(false);
      }
    },
    [
      debouncedSearch,
      selectedCountry,
      selectedGenre,
      selectedYear,
      selectedStatus,
      selectedType,
      selectedSort,
    ]
  );

  useEffect(() => {
    if (!isFiltering) {
      setBrowseResults([]);
      return;
    }
    fetchFilteredAsia(1, false);
  }, [isFiltering, fetchFilteredAsia]);

  const handleResetFilters = () => {
    setSearchQuery('');
    handleSelectCountry('');
    setSelectedGenre('all');
    setSelectedYear('');
    setSelectedStatus('');
    setSelectedType('tv');
    setSelectedSort('popularity.desc');
  };

  const activeCountryLabel =
    ASIA_COUNTRIES.find((c) => c.code === selectedCountry)?.label || 'Asian Shows';

  return (
    <Box sx={{ pb: { xs: 10, md: 8 } }}>
      <Container maxWidth="xl" sx={{ px: { xs: 0, md: 3 }, pt: { xs: 0, md: 2 } }}>
        <AsiaHero items={hero.length ? hero : topTrending} />
      </Container>

      <Container maxWidth="xl">
        {/* AsiaFlix-inspired Country Quick-Nav Bar + Search & Filters */}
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
          {/* Country Quick-Nav Pills */}
          <Stack
            direction="row"
            spacing={0.85}
            sx={{
              overflowX: 'auto',
              pb: 1.5,
              mb: 1.5,
              borderBottom: `1px solid ${theme.palette.divider}`,
              '&::-webkit-scrollbar': { height: 4 },
            }}
          >
            {ASIA_COUNTRIES.map((country) => {
              const active = selectedCountry === country.code;
              return (
                <Chip
                  key={country.code || 'all'}
                  label={country.label}
                  clickable
                  size="small"
                  color={active ? 'primary' : 'default'}
                  variant={active ? 'filled' : 'outlined'}
                  onClick={() => handleSelectCountry(country.code)}
                  sx={{
                    flexShrink: 0,
                    fontWeight: active ? 800 : 600,
                    borderColor: active ? 'primary.main' : 'divider',
                  }}
                />
              );
            })}
          </Stack>

          {/* Search + Dropdown Filters */}
          <Stack
            direction={{ xs: 'column', lg: 'row' }}
            spacing={1.5}
            alignItems={{ xs: 'stretch', lg: 'center' }}
            sx={{ mb: 2 }}
          >
            <TextField
              fullWidth
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Asian dramas & movies (e.g. Squid Game, The Untamed, Girl from Nowhere)..."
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
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                sx={{ minWidth: 145 }}
              >
                {TYPE_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>

              <Select
                size="small"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                displayEmpty
                sx={{ minWidth: 110 }}
              >
                {YEAR_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value || 'all'} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </Select>

              {selectedType === 'tv' && (
                <Select
                  size="small"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  displayEmpty
                  sx={{ minWidth: 135 }}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value || 'all'} value={opt.value}>
                      {opt.label}
                    </MenuItem>
                  ))}
                </Select>
              )}

              <Select
                size="small"
                value={selectedSort}
                onChange={(e) => setSelectedSort(e.target.value)}
                sx={{ minWidth: 135 }}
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
            {ASIA_GENRES.map((genre) => {
              const active = selectedGenre === genre.id;
              return (
                <Chip
                  key={genre.id}
                  label={genre.label}
                  clickable
                  size="small"
                  color={active ? 'primary' : 'default'}
                  variant={active ? 'filled' : 'outlined'}
                  onClick={() => setSelectedGenre(genre.id)}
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

        {/* Filtered Grid View OR AsiaFlix Curated Home */}
        {isFiltering ? (
          <Box>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2.5 }}>
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                {debouncedSearch.trim()
                  ? `Results for "${debouncedSearch.trim()}"`
                  : selectedCountry
                    ? `${activeCountryLabel} ${selectedType === 'movie' ? 'Movies' : 'Dramas'}`
                    : selectedType === 'movie'
                      ? 'Asian Movies'
                      : 'Filtered Asian Shows'}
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
                  <AsiaCardSkeleton key={idx} />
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
                  {browseResults.map((item, index) => (
                    <AsiaCard key={`${item.type}-${item.id}-${index}`} item={item} />
                  ))}
                </Box>

                {pageInfo.hasNextPage && (
                  <Stack alignItems="center" sx={{ mt: 4 }}>
                    <Button
                      variant="contained"
                      color="primary"
                      disabled={loadingBrowse}
                      onClick={() => fetchFilteredAsia((pageInfo.currentPage || 1) + 1, true)}
                      sx={{ borderRadius: 999, px: 4 }}
                    >
                      {loadingBrowse ? 'Loading...' : 'Load More'}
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
                <Typography variant="h6">No Asian titles matched your filters</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                  Try clearing a filter or searching by English or original title.
                </Typography>
                <Button variant="outlined" onClick={handleResetFilters}>
                  Reset Filters
                </Button>
              </Box>
            )}
          </Box>
        ) : (
          <Box>
            {/* 1. Latest Updates — 6-col portrait grid (AsiaFlix homepage signature section) */}
            {latestUpdates.length > 0 && (
              <Box sx={{ mb: 5 }}>
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
                  <Stack direction="row" alignItems="center" spacing={1}>
                    <Iconify icon="solar:bolt-bold-duotone" width={22} sx={{ color: 'primary.main' }} />
                    <Typography variant="h5" sx={{ fontWeight: 800, letterSpacing: -0.2 }}>
                      Latest Updates
                    </Typography>
                  </Stack>
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => setSelectedSort('first_air_date.desc')}
                    endIcon={<Iconify icon="solar:alt-arrow-right-linear" width={16} />}
                    sx={{ color: 'text.secondary', fontWeight: 700 }}
                  >
                    View All
                  </Button>
                </Stack>

                <Box
                  gap={2}
                  display="grid"
                  gridTemplateColumns={{
                    xs: 'repeat(2, 1fr)',
                    sm: 'repeat(3, 1fr)',
                    md: 'repeat(4, 1fr)',
                    lg: 'repeat(6, 1fr)',
                  }}
                >
                  {latestUpdates.slice(0, 18).map((item) => (
                    <AsiaCard key={`latest-${item.type}-${item.id}`} item={item} />
                  ))}
                </Box>
              </Box>
            )}

            {/* 2. Top 10 Trending Shows */}
            <SectionSlider
              title="Top 10 Trending Shows"
              icon="solar:fire-bold-duotone"
              items={topTrending}
              sectionIndex={0}
              ranked
            />

            {/* 3. Quick Explore Pill Strip */}
            <Stack
              direction="row"
              spacing={1}
              sx={{
                mb: 5,
                overflowX: 'auto',
                pb: 0.5,
                '&::-webkit-scrollbar': { height: 4 },
              }}
            >
              {QUICK_EXPLORE_TAGS.map((tag) => (
                <Chip
                  key={`${tag.kind}-${tag.value}`}
                  label={tag.label}
                  clickable
                  variant="outlined"
                  onClick={() => {
                    if (tag.kind === 'country') {
                      handleSelectCountry(tag.value);
                    } else {
                      setSelectedGenre(tag.value);
                    }
                  }}
                  sx={{
                    flexShrink: 0,
                    fontWeight: 600,
                    borderColor: 'divider',
                    bgcolor: varAlpha(theme.vars.palette.background.paperChannel, 0.55),
                    '&:hover': {
                      borderColor: 'primary.main',
                      bgcolor: varAlpha(theme.vars.palette.primary.mainChannel, 0.14),
                    },
                  }}
                />
              ))}
            </Stack>

            {/* 4. Country-Themed Carousels (deferred below the fold) */}
            <SectionSlider
              title="K-Dramas"
              subtitle="Stories That Touched Your Soul"
              icon="solar:heart-angle-bold-duotone"
              items={kdramas}
              sectionIndex={1}
              onViewAll={() => handleSelectCountry('KR')}
            />
            <SectionSlider
              title="Mainland China"
              subtitle="Epic Tales with Timeless Grace"
              icon="solar:crown-bold-duotone"
              items={cdramas}
              sectionIndex={2}
              onViewAll={() => handleSelectCountry('CN')}
            />
            <SectionSlider
              title="Thailand"
              subtitle="Passion, Plot Twists, and Pure Chaos"
              icon="solar:flame-bold-duotone"
              items={thaiDramas}
              sectionIndex={3}
              onViewAll={() => handleSelectCountry('TH')}
            />
            <SectionSlider
              title="Japanese Dramas"
              subtitle="Subtle, Striking, Unforgettable"
              icon="solar:moon-stars-bold-duotone"
              items={jdramas}
              sectionIndex={4}
              onViewAll={() => handleSelectCountry('JP')}
            />
            <SectionSlider
              title="Philippines"
              subtitle="Bold yet Beautiful"
              icon="solar:sun-2-bold-duotone"
              items={philippineDramas}
              sectionIndex={5}
              onViewAll={() => handleSelectCountry('PH')}
            />
            <SectionSlider
              title="Hong Kong & Taiwan"
              subtitle="Classic & Modern Gems"
              icon="solar:city-bold-duotone"
              items={hkTaiwanDramas}
              sectionIndex={6}
              onViewAll={() => handleSelectCountry('HK')}
            />

            {/* 5. Popular Asian Stars */}
            <PopularStarsRow stars={popularStars} />

            {/* 6. Genre & Movie Carousels */}
            <SectionSlider
              title="Sweet Romance"
              icon="solar:hearts-bold-duotone"
              items={romance}
              sectionIndex={7}
              onViewAll={() => setSelectedGenre('romance')}
            />
            <SectionSlider
              title="Action & Adventure"
              icon="solar:shield-star-bold-duotone"
              items={action}
              sectionIndex={8}
              onViewAll={() => setSelectedGenre('10759')}
            />
            <SectionSlider
              title="Fantasy & Sci-Fi"
              icon="solar:magic-stick-3-bold-duotone"
              items={fantasy}
              sectionIndex={9}
              onViewAll={() => setSelectedGenre('10765')}
            />
            <SectionSlider
              title="Mystery & Suspense"
              icon="solar:eye-bold-duotone"
              items={mystery}
              sectionIndex={10}
              onViewAll={() => setSelectedGenre('9648')}
            />
            <SectionSlider
              title="Comedy"
              icon="solar:emoji-funny-circle-bold-duotone"
              items={comedy}
              sectionIndex={11}
              onViewAll={() => setSelectedGenre('35')}
            />
            <SectionSlider
              title="Asian Movies"
              icon="solar:clapperboard-play-bold-duotone"
              items={asianMovies}
              sectionIndex={12}
              onViewAll={() => setSelectedType('movie')}
            />
          </Box>
        )}
      </Container>
    </Box>
  );
}
