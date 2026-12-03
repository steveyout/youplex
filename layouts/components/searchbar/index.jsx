'use client';

import { paths } from '@/routes/paths';
import { varAlpha } from '@/theme/styles';
import { useRouter } from '@/routes/hooks';
import { Label } from '@/components/label';
import { searchMedia } from '@/actions/api';
import { Iconify } from '@/components/iconify';
import { browseAnime } from '@/actions/anilist';
import parse from 'autosuggest-highlight/parse';
import match from 'autosuggest-highlight/match';
import { RouterLink } from '@/routes/components';
import { useBoolean } from '@/hooks/use-boolean';
import { useDebounce } from '@/hooks/use-debounce';
import { Scrollbar } from '@/components/scrollbar';
import { useEventListener } from '@/hooks/use-event-listener';
import { SearchNotFound } from '@/components/search-not-found';
import { useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import InputBase from '@mui/material/InputBase';
import { useTheme } from '@mui/material/styles';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Dialog, { dialogClasses } from '@mui/material/Dialog';
import CircularProgress from '@mui/material/CircularProgress';

import { ResultItem } from './result-item';

// ----------------------------------------------------------------------

export function Searchbar({ sx, ...other }) {
  const theme = useTheme();
  const router = useRouter();
  const search = useBoolean();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  const debouncedQuery = useDebounce(searchQuery, 500);

  const handleClose = useCallback(() => {
    search.onFalse();
    setSearchQuery('');
    setSearchResults([]);
    setActiveFilter('all');
  }, [search]);

  // Fetch Live Data from TMDB and AniList
  useEffect(() => {
    let active = true;

    const fetchResults = async () => {
      if (!debouncedQuery.trim()) {
        setSearchResults([]);
        return;
      }

      setLoading(true);
      try {
        const [tmdbRes, animeRes] = await Promise.allSettled([
          searchMedia(debouncedQuery),
          browseAnime({ search: debouncedQuery, perPage: 6, sort: 'POPULARITY_DESC' }),
        ]);

        if (!active) return;

        const tmdbItems = (tmdbRes.status === 'fulfilled' ? tmdbRes.value?.results || [] : []).map(
          (item) => ({
            ...item,
            uniqueKey: `tmdb-${item.media_type || (item.first_air_date ? 'tv' : 'movie')}-${item.id}`,
          })
        );

        const animeItems = (animeRes.status === 'fulfilled' ? animeRes.value?.results || [] : []).map(
          (item) => ({
            id: item.id,
            uniqueKey: `anime-${item.id}`,
            media_type: 'anime',
            title: item.title,
            poster_path: item.coverImage,
            format: item.format,
            seasonYear: item.seasonYear,
            availableEpisodes: item.availableEpisodes,
          })
        );

        const combined = [];
        const maxLen = Math.max(tmdbItems.length, animeItems.length);
        for (let i = 0; i < maxLen; i += 1) {
          if (i < tmdbItems.length) combined.push(tmdbItems[i]);
          if (i < animeItems.length) combined.push(animeItems[i]);
        }

        setSearchResults(combined);
      } catch (error) {
        console.error('Search Error:', error);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchResults();
    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  const handleKeyDown = (event) => {
    if (event.key === 'k' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      search.onToggle();
    }
  };

  useEventListener('keydown', handleKeyDown);

  const handleClickItem = useCallback(
    (item) => {
      if (item.media_type === 'anime') {
        router.push(paths.animeDetails(item.id));
        handleClose();
        return;
      }

      const type = item.media_type || (item.first_air_date ? 'tv' : 'movie');
      const title = item.title || item.name;

      router.push(paths.watch.details(type, item.id, title));
      handleClose();
    },
    [handleClose, router]
  );

  const animeCount = useMemo(
    () => searchResults.filter((item) => item.media_type === 'anime').length,
    [searchResults]
  );

  const mediaCount = searchResults.length - animeCount;

  const filteredResults = useMemo(() => {
    if (activeFilter === 'anime') {
      return searchResults.filter((item) => item.media_type === 'anime');
    }
    if (activeFilter === 'media') {
      return searchResults.filter((item) => item.media_type !== 'anime');
    }
    return searchResults;
  }, [activeFilter, searchResults]);

  const renderItems = () => (
    <Box component="ul">
      {filteredResults.map((item) => {
        const title = item.title || item.name || 'Untitled';
        const isAnime = item.media_type === 'anime';
        const releaseDate = item.release_date || item.first_air_date;
        const year = isAnime
          ? item.seasonYear
            ? ` • ${item.seasonYear}`
            : ''
          : releaseDate
          ? ` (${new Date(releaseDate).getFullYear()})`
          : '';
        const subtitle = isAnime
          ? `Anime • ${item.format || 'TV'}${item.availableEpisodes ? ` • ${item.availableEpisodes} EP` : ''}${year}`
          : `${item.media_type || 'Media'} • ${year}`;

        return (
          <Box component="li" key={item.uniqueKey || item.id} sx={{ display: 'flex' }}>
            <ResultItem
              title={parse(title, match(title, searchQuery))}
              path={parse(subtitle, [])}
              posterPath={item.poster_path}
              onClickItem={() => handleClickItem(item)}
            />
          </Box>
        );
      })}
    </Box>
  );

  const renderButton = (
    <Box
      display="flex"
      alignItems="center"
      onClick={search.onTrue}
      sx={{
        pr: { sm: 1 },
        pl: { xs: 1, sm: 0 },
        borderRadius: { sm: 1.5 },
        cursor: { sm: 'pointer' },
        bgcolor: { sm: varAlpha(theme.vars.palette.grey['500Channel'], 0.08) },
        ...sx,
      }}
      {...other}
    >
      <IconButton disableRipple>
        <Iconify icon="eva:search-fill" width={20} />
      </IconButton>

      <Label
        sx={{
          fontSize: 12,
          color: 'text.secondary',
          bgcolor: 'background.paper',
          border: `solid 1px ${theme.vars.palette.divider}`,
          display: { xs: 'none', sm: 'inline-flex' },
        }}
      >
        ⌘K
      </Label>
    </Box>
  );

  return (
    <>
      {renderButton}

      <Dialog
        fullWidth
        disableRestoreFocus
        maxWidth="sm"
        open={search.value}
        onClose={handleClose}
        transitionDuration={{
          enter: theme.transitions.duration.shortest,
          exit: 0,
        }}
        PaperProps={{ sx: { mt: 15, overflow: 'unset' } }}
        sx={{ [`& .${dialogClasses.container}`]: { alignItems: 'flex-start' } }}
      >
        <Box sx={{ p: 3, borderBottom: `solid 1px ${theme.vars.palette.divider}` }}>
          <InputBase
            fullWidth
            autoFocus
            placeholder="Search movies, series, anime, actors..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            startAdornment={
              <InputAdornment position="start">
                <Iconify icon="eva:search-fill" width={24} sx={{ color: 'text.disabled' }} />
              </InputAdornment>
            }
            endAdornment={
              <Stack direction="row" alignItems="center" spacing={1}>
                {loading && <CircularProgress size={18} color="inherit" />}
                <Label sx={{ letterSpacing: 1, color: 'text.secondary' }}>esc</Label>
              </Stack>
            }
            inputProps={{ sx: { typography: 'h6' } }}
          />
        </Box>

        {searchResults.length > 0 && (
          <Stack
            direction="row"
            spacing={1}
            sx={{ px: 3, py: 1.25, borderBottom: `solid 1px ${theme.vars.palette.divider}` }}
          >
            <Chip
              size="small"
              clickable
              label={`All (${searchResults.length})`}
              color={activeFilter === 'all' ? 'primary' : 'default'}
              variant={activeFilter === 'all' ? 'filled' : 'outlined'}
              onClick={() => setActiveFilter('all')}
              sx={{ fontWeight: 700 }}
            />
            <Chip
              size="small"
              clickable
              label={`Movies & TV (${mediaCount})`}
              color={activeFilter === 'media' ? 'primary' : 'default'}
              variant={activeFilter === 'media' ? 'filled' : 'outlined'}
              onClick={() => setActiveFilter('media')}
              sx={{ fontWeight: 700 }}
            />
            <Chip
              size="small"
              clickable
              label={`Anime (${animeCount})`}
              color={activeFilter === 'anime' ? 'primary' : 'default'}
              variant={activeFilter === 'anime' ? 'filled' : 'outlined'}
              onClick={() => setActiveFilter('anime')}
              sx={{ fontWeight: 700 }}
            />
          </Stack>
        )}

        {searchQuery && !loading && !filteredResults.length ? (
          <SearchNotFound query={searchQuery} sx={{ py: 15 }} />
        ) : (
          <>
            <Scrollbar sx={{ px: 3, pb: 3, pt: 2, height: 400 }}>
              {renderItems()}
            </Scrollbar>

            {searchResults.length > 0 && (
              <Box sx={{ p: 2, textAlign: 'center', borderTop: `solid 1px ${theme.vars.palette.divider}` }}>
                <Link
                  component={RouterLink}
                  href={`${paths.search}?q=${encodeURIComponent(searchQuery)}`}
                  onClick={handleClose}
                  sx={{
                    typography: 'subtitle2',
                    fontWeight: 700,
                    color: 'primary.main',
                    transition: 'opacity 0.2s ease',
                    '&:hover': { opacity: 0.72 },
                  }}
                >
                  View all results for &ldquo;{searchQuery}&rdquo;
                </Link>
              </Box>
            )}
          </>
        )}
      </Dialog>
    </>
  );
}
