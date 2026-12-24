'use client';

import { paths } from '@/routes/paths';
import { varAlpha } from '@/theme/styles';
import { Image } from '@/components/image';
import { Iconify } from '@/components/iconify';
import Player from '@/components/player/player';
import { RouterLink } from '@/routes/components';
import { RatingPill } from '@/sections/movies/post-item';
import { toast } from '@/components/snackbar';
import { useBookmarks } from '@/hooks/use-bookmarks';
import { SocialShare } from '@/components/share/social-share';
import { SliderRow } from '@/components/slider-row/slider-row';
import { useMemo, useState, useEffect, useCallback } from 'react';
import { getAnimeStreams, fetchActiveAnimeProviders } from '@/actions/anilist';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Container from '@mui/material/Container';
import { useTheme } from '@mui/material/styles';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import ListSubheader from '@mui/material/ListSubheader';
import CircularProgress from '@mui/material/CircularProgress';

import { AnimeCard } from './anime-card';

// ----------------------------------------------------------------------

const EPISODES_PER_RANGE = 50;

function buildBackupAnimeMirrors(malId, episode, audio) {
  if (!malId) return [];
  const safeMal = encodeURIComponent(String(malId));
  const ep = Math.max(1, parseInt(episode, 10) || 1);
  const mode = String(audio).toLowerCase() === 'dub' ? 'dub' : 'sub';
  const tag = mode.toUpperCase();
  return [
    {
      id: `backup-mirror-a-${mode}`,
      name: `Mirror A (${tag})`,
      url: `https://megavid.buzz/mal/${safeMal}/${ep}/${mode}`,
    },
    {
      id: `backup-mirror-b-${mode}`,
      name: `Mirror B (${tag})`,
      url: `https://megaplay.buzz/stream/ani/${safeMal}/${ep}/${mode}`,
    },
  ];
}

export function AnimeWatchView({ anime, initialEpisode = 1, initialAudio = 'sub' }) {
  const theme = useTheme();
  const { bookmarks, isLoaded: bookmarksLoaded, toggleBookmark } = useBookmarks();
  const savedInWatchlist =
    bookmarksLoaded &&
    Boolean(anime?.id) &&
    bookmarks.some((b) => String(b.id) === String(anime.id) && (b.type || 'movie') === 'anime');

  const totalEpisodes = Math.max(1, anime?.availableEpisodes || anime?.episodes || 1);
  const clampedInitialEp = Math.min(totalEpisodes, Math.max(1, Number(initialEpisode) || 1));

  const [currentEpisode, setCurrentEpisode] = useState(clampedInitialEp);
  const [audioMode, setAudioMode] = useState(initialAudio === 'dub' ? 'dub' : 'sub');
  const [streamData, setStreamData] = useState({
    sources: [],
    embeds: [],
    subtitles: [],
    mappings: null,
    providerLabel: '',
  });
  const [loadingStreams, setLoadingStreams] = useState(true);
  const [streamError, setStreamError] = useState('');
  const [selectedServerKey, setSelectedServerKey] = useState('auto');
  const [animeProviders, setAnimeProviders] = useState([]);
  const [activeProviderId, setActiveProviderId] = useState('');
  const [rangeIndex, setRangeIndex] = useState(
    Math.floor((clampedInitialEp - 1) / EPISODES_PER_RANGE)
  );
  const [episodeJump, setEpisodeJump] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchActiveAnimeProviders().then((list) => {
      if (mounted && Array.isArray(list) && list.length > 0) {
        setAnimeProviders(list);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const loadStreams = useCallback(
    async (epNum, audio, forceRefresh = false, providerId = activeProviderId) => {
      if (!anime?.id) return;
      setLoadingStreams(true);
      setStreamError('');

      try {
        const res = await getAnimeStreams({
          anilistId: anime.id,
          malId: anime.idMal,
          episode: epNum,
          audio,
          title: anime.englishTitle || anime.title,
          altTitle: anime.romajiTitle,
          provider: providerId,
          refresh: forceRefresh,
        });

        const sources = Array.isArray(res?.sources) ? res.sources : [];
        const effectiveMalId = anime?.idMal || res?.mappings?.malId || null;
        const embeds = buildBackupAnimeMirrors(effectiveMalId, epNum, audio);
        if (Array.isArray(res?.available_providers) && res.available_providers.length > 0) {
          setAnimeProviders(res.available_providers);
        }

        setStreamData({
          sources,
          embeds,
          subtitles: Array.isArray(res?.subtitles) ? res.subtitles : [],
          mappings: res?.mappings || null,
          providerLabel: res?.providerLabel || res?.providerName || '',
        });

        if (sources.length > 0) {
          setSelectedServerKey('direct');
        } else if (embeds.length > 0) {
          setSelectedServerKey(embeds[0].id || 'embed-0');
        } else {
          setSelectedServerKey('none');
          setStreamError(res?.error || 'No streams or backup mirrors returned for this episode.');
        }
      } catch (err) {
        setStreamError(err?.message || 'Failed to load episode streams.');
      } finally {
        setLoadingStreams(false);
      }
    },
    [anime?.id, anime?.idMal, anime?.englishTitle, anime?.title, anime?.romajiTitle, activeProviderId]
  );

  useEffect(() => {
    loadStreams(currentEpisode, audioMode, false, activeProviderId);
  }, [currentEpisode, audioMode, activeProviderId, loadStreams]);

  useEffect(() => {
    if (typeof window !== 'undefined' && anime?.id) {
      const url = new URL(window.location.href);
      url.searchParams.set('ep', String(currentEpisode));
      url.searchParams.set('audio', audioMode);
      window.history.replaceState({}, '', url.toString());
    }
  }, [anime?.id, currentEpisode, audioMode]);

  const handleSelectEpisode = (epNum) => {
    const safeEp = Math.min(totalEpisodes, Math.max(1, epNum));
    setCurrentEpisode(safeEp);
    setRangeIndex(Math.floor((safeEp - 1) / EPISODES_PER_RANGE));
  };

  const handleNextEpisode = () => {
    if (currentEpisode < totalEpisodes) {
      handleSelectEpisode(currentEpisode + 1);
    }
  };

  const handlePrevEpisode = () => {
    if (currentEpisode > 1) {
      handleSelectEpisode(currentEpisode - 1);
    }
  };

  const handleJumpSubmit = (e) => {
    e.preventDefault();
    const parsed = parseInt(episodeJump, 10);
    if (parsed >= 1 && parsed <= totalEpisodes) {
      handleSelectEpisode(parsed);
      setEpisodeJump('');
    }
  };

  const episodeRanges = useMemo(() => {
    const ranges = [];
    for (let start = 1; start <= totalEpisodes; start += EPISODES_PER_RANGE) {
      const end = Math.min(totalEpisodes, start + EPISODES_PER_RANGE - 1);
      ranges.push({ start, end, label: `${start}-${end}` });
    }
    return ranges;
  }, [totalEpisodes]);

  const visibleEpisodes = useMemo(() => {
    const currentRange = episodeRanges[rangeIndex] || episodeRanges[0] || { start: 1, end: totalEpisodes };
    const list = [];
    for (let i = currentRange.start; i <= currentRange.end; i += 1) {
      list.push(i);
    }
    return list;
  }, [episodeRanges, rangeIndex, totalEpisodes]);

  const activeEmbed = useMemo(() => {
    if (!streamData.embeds.length) return null;
    if (selectedServerKey === 'direct') return null;
    return (
      streamData.embeds.find((emb, idx) => (emb.id || `embed-${idx}`) === selectedServerKey) ||
      streamData.embeds[0]
    );
  }, [streamData.embeds, selectedServerKey]);

  const hasDirectSources = streamData.sources.length > 0;
  const usingDirectPlayer = hasDirectSources && selectedServerKey === 'direct';

  const shareUrl =
    typeof window !== 'undefined'
      ? window.location.href
      : `https://youplex.site${paths.animeDetails(anime?.id)}?ep=${currentEpisode}&audio=${audioMode}`;

  if (!anime) {
    return (
      <Container maxWidth="lg" sx={{ py: 10, textAlign: 'center' }}>
        <Typography variant="h4" sx={{ mb: 2 }}>
          Anime not found
        </Typography>
        <Button component={RouterLink} href={paths.anime} variant="contained">
          Browse Anime
        </Button>
      </Container>
    );
  }

  return (
    <Box sx={{ pb: { xs: 10, md: 8 }, pt: { xs: 2, md: 3 } }}>
      <Container maxWidth="xl">
        {/* Breadcrumbs */}
        <Breadcrumbs sx={{ mb: 2, fontSize: '0.85rem' }}>
          <Link component={RouterLink} href="/" color="inherit" underline="hover">
            Home
          </Link>
          <Link component={RouterLink} href={paths.anime} color="inherit" underline="hover">
            Anime
          </Link>
          <Typography color="text.primary" variant="body2" noWrap sx={{ maxWidth: 260 }}>
            {anime.title}
          </Typography>
        </Breadcrumbs>

        {/* Player Frame (Full-Width, NO Top 10 Sidebar) */}
        <Box
          sx={{
            borderRadius: 2.5,
            overflow: 'hidden',
            bgcolor: '#050505',
            border: `1px solid ${theme.palette.divider}`,
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65)',
            mb: 2.5,
          }}
        >
          {usingDirectPlayer ? (
            <Player
              directSources={streamData.sources}
              subtitles={streamData.subtitles}
              sourcesLoading={loadingStreams}
              title={
                anime.format === 'MOVIE'
                  ? anime.title
                  : `${anime.title} — Episode ${currentEpisode}`
              }
              poster={anime.coverImage}
              backdrop={anime.bannerImage}
              type={anime.format === 'MOVIE' ? 'movie' : 'tv'}
              id={`anilist-${anime.id}`}
              tmdbId={streamData.mappings?.tmdbId || undefined}
              season={1}
              episode={currentEpisode}
              hasNextEpisode={currentEpisode < totalEpisodes}
              onNextEpisode={handleNextEpisode}
              allowEmbedMode={false}
              onRetrySources={() => loadStreams(currentEpisode, audioMode, true)}
            />
          ) : (
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                aspectRatio: '16 / 9',
                bgcolor: '#050505',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {loadingStreams ? (
                <Stack alignItems="center" spacing={1.5}>
                  <CircularProgress color="primary" size={40} />
                  <Typography variant="body2" sx={{ color: 'grey.300' }}>
                    Loading {audioMode.toUpperCase()} servers for Episode {currentEpisode}...
                  </Typography>
                </Stack>
              ) : activeEmbed?.url ? (
                <Box
                  component="iframe"
                  key={`${activeEmbed.url}-${currentEpisode}-${audioMode}`}
                  src={activeEmbed.url}
                  title={`${anime.title} Episode ${currentEpisode} (${audioMode.toUpperCase()})`}
                  allowFullScreen
                  allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                  referrerPolicy="origin"
                  sx={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    border: 0,
                  }}
                />
              ) : (
                <Stack alignItems="center" spacing={1.5} sx={{ p: 3, textAlign: 'center' }}>
                  <Iconify icon="solar:danger-triangle-bold-duotone" width={42} sx={{ color: 'warning.main' }} />
                  <Typography variant="subtitle1" sx={{ color: 'common.white' }}>
                    {streamError || 'Stream temporarily unavailable'}
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    <Button
                      variant="contained"
                      size="small"
                      onClick={() => loadStreams(currentEpisode, audioMode, true)}
                    >
                      Retry Server
                    </Button>
                    {audioMode === 'dub' && (
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => setAudioMode('sub')}
                      >
                        Switch to SUB
                      </Button>
                    )}
                  </Stack>
                </Stack>
              )}
            </Box>
          )}

          {/* Playback Control Strip: Audio (SUB/DUB) + Server Picker + Prev/Next */}
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            alignItems={{ xs: 'stretch', md: 'center' }}
            justifyContent="space-between"
            sx={{
              p: 2,
              bgcolor: varAlpha(theme.vars.palette.background.paperChannel, 0.9),
              borderTop: `1px solid ${theme.palette.divider}`,
            }}
          >
            {/* Audio + Server Selectors */}
            <Stack direction="row" spacing={1.5} flexWrap="wrap" alignItems="center" useFlexGap>
              <Stack
                direction="row"
                spacing={0.5}
                sx={{
                  p: 0.4,
                  borderRadius: 1.5,
                  bgcolor: 'background.neutral',
                  border: `1px solid ${theme.palette.divider}`,
                }}
              >
                <Button
                  size="small"
                  variant={audioMode === 'sub' ? 'contained' : 'text'}
                  color={audioMode === 'sub' ? 'primary' : 'inherit'}
                  onClick={() => setAudioMode('sub')}
                  sx={{ minWidth: 58, fontWeight: 700, borderRadius: 1 }}
                >
                  SUB
                </Button>
                <Button
                  size="small"
                  variant={audioMode === 'dub' ? 'contained' : 'text'}
                  color={audioMode === 'dub' ? 'primary' : 'inherit'}
                  onClick={() => setAudioMode('dub')}
                  sx={{ minWidth: 58, fontWeight: 700, borderRadius: 1 }}
                >
                  DUB
                </Button>
              </Stack>

              <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center" useFlexGap>
                {animeProviders.length > 0 && (
                  <Select
                    size="small"
                    displayEmpty
                    value={activeProviderId}
                    onChange={(e) => setActiveProviderId(e.target.value)}
                    MenuProps={{
                      PaperProps: {
                        sx: {
                          maxHeight: 320,
                          mt: 0.75,
                          borderRadius: 1.5,
                        },
                      },
                    }}
                    sx={{
                      minWidth: { xs: 145, sm: 175 },
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      bgcolor: 'background.neutral',
                      '& .MuiSelect-select': {
                        py: 0.75,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                      },
                    }}
                    renderValue={(val) => {
                      const matched = animeProviders.find((p) => p.id === val);
                      const label = val
                        ? matched?.label || matched?.name || val
                        : 'Auto (Best Direct)';
                      return (
                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                          <Iconify icon="solar:bolt-bold-duotone" width={16} sx={{ color: 'primary.main', flexShrink: 0 }} />
                          <Typography variant="caption" noWrap sx={{ fontWeight: 700, fontSize: '0.8rem' }}>
                            {label}
                          </Typography>
                        </Stack>
                      );
                    }}
                  >
                    <MenuItem value="">
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        Auto (Best Direct)
                      </Typography>
                    </MenuItem>
                    {animeProviders.map((prov) => (
                      <MenuItem key={prov.id} value={prov.id}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {prov.label || prov.name || prov.id}
                        </Typography>
                      </MenuItem>
                    ))}
                  </Select>
                )}

                {(hasDirectSources || streamData.embeds.length > 0) && (
                  <Select
                    size="small"
                    displayEmpty
                    value={
                      usingDirectPlayer
                        ? 'direct'
                        : activeEmbed
                        ? activeEmbed.id || 'embed-0'
                        : ''
                    }
                    onChange={(e) => setSelectedServerKey(e.target.value)}
                    MenuProps={{
                      PaperProps: {
                        sx: {
                          maxHeight: 320,
                          mt: 0.75,
                          borderRadius: 1.5,
                        },
                      },
                    }}
                    sx={{
                      minWidth: { xs: 165, sm: 215 },
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      bgcolor: 'background.neutral',
                      '& .MuiSelect-select': {
                        py: 0.75,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                      },
                    }}
                    renderValue={(val) => {
                      let label = 'Select Server';
                      if (val === 'direct' && hasDirectSources) {
                        label = streamData.providerLabel
                          ? `Direct HD (${streamData.providerLabel})`
                          : 'Direct HD';
                      } else if (activeEmbed) {
                        label = activeEmbed.name || 'Mirror';
                      }
                      return (
                        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                          <Iconify
                            icon={val === 'direct' ? 'solar:play-circle-bold' : 'solar:server-square-bold'}
                            width={16}
                            sx={{ color: val === 'direct' ? 'primary.main' : 'text.secondary', flexShrink: 0 }}
                          />
                          <Typography variant="caption" noWrap sx={{ fontWeight: 700, fontSize: '0.8rem' }}>
                            {label}
                          </Typography>
                        </Stack>
                      );
                    }}
                  >
                    {hasDirectSources && (
                      <ListSubheader sx={{ fontSize: '0.7rem', fontWeight: 800, lineHeight: '28px' }}>
                        DIRECT STREAM
                      </ListSubheader>
                    )}
                    {hasDirectSources && (
                      <MenuItem value="direct">
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {streamData.providerLabel
                            ? `Direct HD (${streamData.providerLabel})`
                            : 'Direct HD'}
                        </Typography>
                      </MenuItem>
                    )}
                    {streamData.embeds.length > 0 && (
                      <ListSubheader sx={{ fontSize: '0.7rem', fontWeight: 800, lineHeight: '28px' }}>
                        BACKUP MIRRORS
                      </ListSubheader>
                    )}
                    {streamData.embeds.map((emb, idx) => {
                      const key = emb.id || `embed-${idx}`;
                      return (
                        <MenuItem key={key} value={key}>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>
                            {emb.name || `Mirror ${idx + 1}`}
                          </Typography>
                        </MenuItem>
                      );
                    })}
                  </Select>
                )}

                <Button
                  size="small"
                  color="inherit"
                  onClick={() => loadStreams(currentEpisode, audioMode, true)}
                  disabled={loadingStreams}
                  startIcon={<Iconify icon="solar:refresh-bold" width={15} />}
                  sx={{ ml: 0.25 }}
                >
                  Refresh
                </Button>
              </Stack>
            </Stack>

            {/* Episode Step Controls */}
            {totalEpisodes > 1 && (
              <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  disabled={currentEpisode <= 1}
                  onClick={handlePrevEpisode}
                  startIcon={<Iconify icon="solar:alt-arrow-left-bold" width={16} />}
                >
                  Prev
                </Button>
                <Typography variant="subtitle2" sx={{ px: 1, fontWeight: 700 }}>
                  EP {currentEpisode} / {totalEpisodes}
                </Typography>
                <Button
                  size="small"
                  variant="contained"
                  color="primary"
                  disabled={currentEpisode >= totalEpisodes}
                  onClick={handleNextEpisode}
                  endIcon={<Iconify icon="solar:alt-arrow-right-bold" width={16} />}
                >
                  Next
                </Button>
              </Stack>
            )}
          </Stack>
        </Box>

        {/* Episode Picker Grid */}
        {totalEpisodes > 1 && (
          <Box
            sx={{
              p: { xs: 2, md: 2.5 },
              mb: 4,
              borderRadius: 2.5,
              bgcolor: 'background.paper',
              border: `1px solid ${theme.palette.divider}`,
            }}
          >
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'stretch', sm: 'center' }}
              justifyContent="space-between"
              sx={{ mb: 2 }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <Iconify icon="solar:list-bold-duotone" width={22} sx={{ color: 'primary.main' }} />
                <Typography variant="h6" sx={{ fontWeight: 800 }}>
                  Episodes ({totalEpisodes})
                </Typography>
              </Stack>

              <Stack direction="row" spacing={1} alignItems="center">
                <Box component="form" onSubmit={handleJumpSubmit} sx={{ display: 'flex', gap: 1 }}>
                  <TextField
                    size="small"
                    value={episodeJump}
                    onChange={(e) => setEpisodeJump(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder={`Go to EP (1-${totalEpisodes})`}
                    sx={{ width: 170 }}
                  />
                  <Button type="submit" size="small" variant="outlined" color="inherit">
                    Go
                  </Button>
                </Box>
              </Stack>
            </Stack>

            {episodeRanges.length > 1 && (
              <Stack
                direction="row"
                spacing={0.85}
                sx={{ overflowX: 'auto', pb: 1.5, mb: 1.5 }}
              >
                {episodeRanges.map((rng, idx) => (
                  <Chip
                    key={rng.label}
                    clickable
                    size="small"
                    label={rng.label}
                    color={rangeIndex === idx ? 'primary' : 'default'}
                    variant={rangeIndex === idx ? 'filled' : 'outlined'}
                    onClick={() => setRangeIndex(idx)}
                    sx={{ flexShrink: 0, fontWeight: 700 }}
                  />
                ))}
              </Stack>
            )}

            <Box
              display="grid"
              gap={1}
              gridTemplateColumns={{
                xs: 'repeat(5, 1fr)',
                sm: 'repeat(8, 1fr)',
                md: 'repeat(12, 1fr)',
                lg: 'repeat(14, 1fr)',
              }}
            >
              {visibleEpisodes.map((epNum) => {
                const isCurrent = epNum === currentEpisode;
                return (
                  <Button
                    key={epNum}
                    size="small"
                    variant={isCurrent ? 'contained' : 'outlined'}
                    color={isCurrent ? 'primary' : 'inherit'}
                    onClick={() => handleSelectEpisode(epNum)}
                    sx={{
                      minWidth: 0,
                      py: 0.75,
                      fontWeight: isCurrent ? 800 : 600,
                      borderColor: isCurrent ? 'primary.main' : 'divider',
                    }}
                  >
                    {epNum}
                  </Button>
                );
              })}
            </Box>
          </Box>
        )}

        {/* Anime Metadata & Synopsis Card */}
        <Box
          sx={{
            p: { xs: 2, md: 3 },
            mb: 5,
            borderRadius: 2.5,
            bgcolor: 'background.paper',
            border: `1px solid ${theme.palette.divider}`,
          }}
        >
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={3}
            alignItems={{ xs: 'center', md: 'flex-start' }}
          >
            <Box
              data-anime-poster="true"
              sx={{
                width: { xs: 160, sm: 190, md: 210 },
                flexShrink: 0,
                alignSelf: { xs: 'center', md: 'flex-start' },
                mx: { xs: 'auto', md: 0 },
                borderRadius: 2,
                overflow: 'hidden',
                border: `1px solid ${theme.palette.divider}`,
              }}
            >
              <Image
                alt={anime.title}
                src={anime.coverImage || '/assets/placeholder.jpg'}
                ratio="3/4"
                sx={{ width: '100%' }}
              />
            </Box>

            <Stack spacing={2} sx={{ flex: 1, minWidth: 0 }}>
              <Stack spacing={0.5}>
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <RatingPill rating={anime.rating} size="medium" />
                  <Chip size="small" label={anime.format || 'TV'} color="primary" variant="outlined" />
                  <Chip size="small" label={String(anime.status || '').replace(/_/g, ' ')} variant="outlined" />
                  {anime.seasonYear && <Chip size="small" label={String(anime.seasonYear)} variant="outlined" />}
                  {anime.duration && <Chip size="small" label={`${anime.duration} min`} variant="outlined" />}
                </Stack>

                <Typography variant="h4" sx={{ fontWeight: 800, pt: 0.5 }}>
                  {anime.title}
                </Typography>

                {anime.romajiTitle && anime.romajiTitle !== anime.title && (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {anime.romajiTitle}
                  </Typography>
                )}
              </Stack>

              {!!anime.genres?.length && (
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {anime.genres.map((genre) => (
                    <Chip
                      key={genre}
                      size="small"
                      variant="outlined"
                      label={genre}
                      sx={{ fontWeight: 600, color: 'text.primary', borderColor: 'divider' }}
                    />
                  ))}
                </Stack>
              )}

              {!!anime.studios?.length && (
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  <strong>Studios:</strong> {anime.studios.join(', ')}
                </Typography>
              )}

              {anime.description && (
                <Stack spacing={1}>
                  {anime.description
                    .split(/\n+/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                    .map((paragraph, idx) => (
                      <Typography
                        key={idx}
                        variant="body2"
                        sx={{ color: 'text.secondary', lineHeight: 1.6 }}
                      >
                        {paragraph}
                      </Typography>
                    ))}
                </Stack>
              )}

              <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" sx={{ pt: 1 }}>
                <Button
                  size="small"
                  variant={savedInWatchlist ? 'contained' : 'outlined'}
                  color={savedInWatchlist ? 'primary' : 'inherit'}
                  startIcon={
                    <Iconify
                      icon={savedInWatchlist ? 'solar:bookmark-bold' : 'solar:bookmark-linear'}
                      width={18}
                    />
                  }
                  onClick={() => {
                    const numericRating = Number(anime.rating) || 0;
                    const normalizedRating = numericRating > 10 ? numericRating / 10 : numericRating;
                    const added = toggleBookmark({
                      id: anime.id,
                      type: 'anime',
                      title: anime.title,
                      poster: anime.coverImage,
                      backdrop: anime.bannerImage,
                      vote_average: normalizedRating,
                      release_date: anime.seasonYear ? String(anime.seasonYear) : null,
                      overview: anime.description || '',
                    });
                    toast.success(added ? 'Added to Watchlist' : 'Removed from Watchlist');
                  }}
                  sx={{ borderRadius: 1.5, fontWeight: 700 }}
                >
                  {savedInWatchlist ? 'In Watchlist' : 'Add to Watchlist'}
                </Button>
                <SocialShare
                  variant="bar"
                  title={`${anime.title} — Episode ${currentEpisode} (${audioMode.toUpperCase()})`}
                  subtitle={`Watch ${anime.title} Episode ${currentEpisode} free on Youplex`}
                  url={shareUrl}
                />
              </Stack>
            </Stack>
          </Stack>
        </Box>

        {/* Related Seasons / Movies */}
        {!!anime.relatedAnime?.length && (
          <Box sx={{ mb: 5 }}>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
              <Iconify icon="solar:layers-minimalistic-bold-duotone" width={22} sx={{ color: 'primary.main' }} />
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                Related Seasons & Spin-Offs
              </Typography>
            </Stack>
            <SliderRow itemWidth={{ xs: 150, sm: 175, md: 196 }} gap={2}>
              {anime.relatedAnime.map((rel, idx) => (
                <Box key={`${rel.id}-${rel.relationType}-${idx}`}>
                  <AnimeCard anime={rel} index={idx} />
                </Box>
              ))}
            </SliderRow>
          </Box>
        )}

        {/* Recommended Anime */}
        {!!anime.recommendations?.length && (
          <Box>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
              <Iconify icon="solar:magic-stick-3-bold-duotone" width={22} sx={{ color: 'primary.main' }} />
              <Typography variant="h5" sx={{ fontWeight: 800 }}>
                Recommended Anime
              </Typography>
            </Stack>
            <SliderRow itemWidth={{ xs: 150, sm: 175, md: 196 }} gap={2}>
              {anime.recommendations.map((rec, idx) => (
                <Box key={rec.id}>
                  <AnimeCard anime={rec} index={idx} />
                </Box>
              ))}
            </SliderRow>
          </Box>
        )}
      </Container>
    </Box>
  );
}
