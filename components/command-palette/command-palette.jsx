'use client';

import { paths } from '@/routes/paths';
import { searchMedia } from '@/actions/api';
import { Iconify } from '@/components/iconify';
import { browseAnime } from '@/actions/anilist';
import { useRouter, usePathname } from 'next/navigation';
import { useRef, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Dialog from '@mui/material/Dialog';
import { alpha } from '@mui/material/styles';
import InputBase from '@mui/material/InputBase';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';

const RECENT_SEARCHES_KEY = 'youplex_recent_searches_v1';

const QUICK_LINKS = [
  { label: 'Trending Movies', path: '/movies', icon: 'solar:clapperboard-play-bold-duotone' },
  { label: 'Top TV Shows', path: '/tv', icon: 'solar:tv-bold-duotone' },
  { label: 'Browse Anime', path: '/anime', icon: 'solar:star-shine-bold-duotone' },
  { label: 'Asian Dramas', path: '/asia', icon: 'solar:globus-bold-duotone' },
  { label: 'Live TV', path: '/live-tv', icon: 'solar:play-stream-bold-duotone' },
  { label: 'Bookmarks', path: '/bookmarks', icon: 'solar:bookmark-bold-duotone' },
  { label: 'Watch History', path: '/history', icon: 'solar:history-bold-duotone' },
];

function slugifyTitle(title) {
  return encodeURIComponent(
    String(title || 'watch')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'watch'
  );
}

export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentSearches(parsed.slice(0, 5));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const saveRecentSearch = useCallback((term) => {
    const clean = String(term || '').trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      try {
        window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (pathname === '/search') return;
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pathname]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setResults([]);
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!open || trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const [tmdbRes, animeRes] = await Promise.allSettled([
          searchMedia(trimmed),
          browseAnime({ search: trimmed, perPage: 5, sort: 'POPULARITY_DESC' }),
        ]);

        if (!cancelled) {
          const mediaItems = (tmdbRes.status === 'fulfilled' ? tmdbRes.value?.results || [] : [])
            .filter((item) => item.media_type === 'movie' || item.media_type === 'tv')
            .slice(0, 6);

          const animeItems = (animeRes.status === 'fulfilled' ? animeRes.value?.results || [] : [])
            .slice(0, 5)
            .map((item) => ({
              id: item.id,
              media_type: 'anime',
              title: item.title,
              poster_path: item.coverImage,
              seasonYear: item.seasonYear,
              format: item.format,
              rating: item.rating,
            }));

          const merged = [];
          const maxLen = Math.max(mediaItems.length, animeItems.length);
          for (let i = 0; i < maxLen; i += 1) {
            if (i < mediaItems.length) merged.push(mediaItems[i]);
            if (i < animeItems.length) merged.push(animeItems[i]);
          }

          setResults(merged.slice(0, 10));
          setActiveIndex(0);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  const navigateToItem = useCallback(
    (item) => {
      setOpen(false);
      if (item.path) {
        router.push(item.path);
        return;
      }
      if (query.trim().length >= 2) {
        saveRecentSearch(query.trim());
      }
      if (item.media_type === 'anime') {
        router.push(paths.animeDetails(item.id));
        return;
      }
      const mediaType = item.media_type === 'tv' ? 'tv' : 'movie';
      const title = item.title || item.name || 'watch';
      const slug = slugifyTitle(title);
      router.push(`/watch/${mediaType}/${slug}?id=${item.id}`);
    },
    [router, query, saveRecentSearch]
  );

  const items = query.trim().length >= 2 ? results : QUICK_LINKS;

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[activeIndex]) {
        navigateToItem(items[activeIndex]);
      } else if (query.trim()) {
        saveRecentSearch(query.trim());
        setOpen(false);
        router.push(`/search?q=${encodeURIComponent(query.trim())}`);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 2.5,
          overflow: 'hidden',
          bgcolor: (theme) => alpha(theme.palette.background.paper, 0.96),
          backdropFilter: 'blur(16px)',
          border: (theme) => `1px solid ${alpha(theme.palette.divider, 0.25)}`,
          mt: '10vh',
          verticalAlign: 'top',
        },
      }}
      sx={{
        '& .MuiDialog-container': { alignItems: 'flex-start' },
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.5}
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: (theme) => `1px solid ${alpha(theme.palette.divider, 0.16)}`,
        }}
      >
        <Iconify icon="eva:search-fill" width={22} sx={{ color: 'text.secondary' }} />
        <InputBase
          inputRef={inputRef}
          fullWidth
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search movies, TV shows & anime... (Arrow keys, Enter to open)"
          sx={{ fontSize: 15 }}
        />
        {loading ? (
          <CircularProgress size={18} />
        ) : (
          <Chip label="ESC" size="small" variant="outlined" sx={{ height: 22, fontSize: 11 }} />
        )}
      </Stack>

      <Box sx={{ maxHeight: 380, overflowY: 'auto', p: 1 }}>
        {query.trim().length < 2 && recentSearches.length > 0 && (
          <Box sx={{ px: 1.5, pt: 0.5, pb: 1.25 }}>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.75 }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                Recent Searches
              </Typography>
              <Typography
                component="button"
                type="button"
                variant="caption"
                onClick={clearRecentSearches}
                sx={{
                  border: 0,
                  p: 0,
                  bgcolor: 'transparent',
                  color: 'text.disabled',
                  cursor: 'pointer',
                  '&:hover': { color: 'text.primary' },
                }}
              >
                Clear
              </Typography>
            </Stack>
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {recentSearches.map((term) => (
                <Chip
                  key={term}
                  size="small"
                  label={term}
                  variant="outlined"
                  onClick={() => setQuery(term)}
                  sx={{ borderRadius: 1.5, fontSize: 12 }}
                />
              ))}
            </Stack>
          </Box>
        )}

        {items.length === 0 && query.trim().length >= 2 && !loading && (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
            No titles found for &ldquo;{query.trim()}&rdquo; — press Enter for full search.
          </Typography>
        )}

        {items.map((item, idx) => {
          const isSelected = idx === activeIndex;
          const isQuick = Boolean(item.path);
          const isAnime = item.media_type === 'anime';
          const itemTitle = isQuick ? item.label : item.title || item.name;
          const year = !isQuick
            ? isAnime
              ? item.seasonYear || ''
              : (item.release_date || item.first_air_date || '').split('-')[0]
            : '';
          const poster =
            !isQuick && item.poster_path
              ? item.poster_path.startsWith('http')
                ? item.poster_path
                : `https://image.tmdb.org/t/p/w92${item.poster_path}`
              : null;
          const ratingValue = isAnime ? item.rating : item.vote_average;

          return (
            <Stack
              key={isQuick ? item.path : `${item.media_type}_${item.id}`}
              direction="row"
              alignItems="center"
              spacing={1.5}
              onClick={() => navigateToItem(item)}
              onMouseEnter={() => setActiveIndex(idx)}
              sx={{
                px: 1.5,
                py: 1,
                borderRadius: 1.5,
                cursor: 'pointer',
                bgcolor: isSelected
                  ? (theme) => alpha(theme.palette.primary.main, 0.14)
                  : 'transparent',
                transition: 'background-color 120ms ease',
              }}
            >
              {isQuick ? (
                <Iconify icon={item.icon} width={22} sx={{ color: 'primary.main' }} />
              ) : poster ? (
                <Box
                  component="img"
                  src={poster}
                  alt={itemTitle}
                  sx={{ width: 32, height: 48, borderRadius: 0.75, objectFit: 'cover', flexShrink: 0 }}
                />
              ) : (
                <Iconify icon="solar:film-bold-duotone" width={24} sx={{ color: 'text.disabled' }} />
              )}

              <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                <Typography variant="subtitle2" noWrap>
                  {itemTitle}
                </Typography>
                {!isQuick && (
                  <Typography variant="caption" color="text.secondary">
                    {isAnime ? `Anime • ${item.format || 'TV'}` : item.media_type === 'tv' ? 'TV Series' : 'Movie'}
                    {year ? ` • ${year}` : ''}
                    {ratingValue ? ` • Rating ${Number(ratingValue).toFixed(1)}` : ''}
                  </Typography>
                )}
              </Box>

              {isSelected && (
                <Chip label="Open" size="small" color="primary" sx={{ height: 20, fontSize: 11 }} />
              )}
            </Stack>
          );
        })}
      </Box>
    </Dialog>
  );
}
