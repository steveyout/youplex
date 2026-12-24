'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Select from '@mui/material/Select';
import Skeleton from '@mui/material/Skeleton';
import MenuItem from '@mui/material/MenuItem';
import Container from '@mui/material/Container';
import TextField from '@mui/material/TextField';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import { alpha, useTheme } from '@mui/material/styles';
import DialogContent from '@mui/material/DialogContent';
import useMediaQuery from '@mui/material/useMediaQuery';
import InputAdornment from '@mui/material/InputAdornment';
import LinearProgress from '@mui/material/LinearProgress';
import CardActionArea from '@mui/material/CardActionArea';

import { Iconify } from '@/components/iconify';

const Player = dynamic(() => import('@/components/player/player'), {
  ssr: false,
});

const categoryNames = { all: 'All channels' };
const EMPTY_ARRAY = Object.freeze([]);
const FAVORITES_KEY = 'youplex_livetv_favorites';

export default function LiveTvView() {
  const theme = useTheme();
  const [mounted, setMounted] = useState(false);
  const isMobileQuery = useMediaQuery(theme.breakpoints.down('sm'));
  const isMobile = mounted ? isMobileQuery : false;

  useEffect(() => {
    setMounted(true);
  }, []);

  const [channels, setChannels] = useState([]);
  const [categories, setCategories] = useState([]);
  const [providersList, setProvidersList] = useState([]);
  const [events, setEvents] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [provider, setProvider] = useState('all');
  const [favoriteIds, setFavoriteIds] = useState([]);
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(FAVORITES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setFavoriteIds(parsed.map(String));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleFavorite = useCallback((channelId, event) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    const idStr = String(channelId || '');
    if (!idStr) return;
    setFavoriteIds((prev) => {
      const exists = prev.includes(idStr);
      const next = exists ? prev.filter((id) => id !== idStr) : [idStr, ...prev];
      try {
        window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  const [selected, setSelected] = useState(null);
  const [streamError, setStreamError] = useState('');
  const [loading, setLoading] = useState(true);
  const [streamLoading, setStreamLoading] = useState(false);
  const [source, setSource] = useState(null);
  const [streamSources, setStreamSources] = useState(EMPTY_ARRAY);
  const [activeStreamIndex, setActiveStreamIndex] = useState(0);

  const [selectedServer, setSelectedServer] = useState('');

  const handleSwitchServer = useCallback((mirror) => {
    setSelectedServer(mirror.id);
    setSource((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        iframeUrl: mirror.url,
        url: mirror.url,
        currentMirror: mirror.id,
      };
    });
  }, []);

  const refreshSelectedStream = useCallback(() => {
    setSelected((current) => (current ? { ...current } : current));
  }, []);

  const [modalChannelQuery, setModalChannelQuery] = useState('');

  const selectedChannelId = selected ? String(selected.id) : '';

  const currentChannelIndex = useMemo(() => {
    if (!selected || channels.length === 0) return -1;
    return channels.findIndex((ch) => String(ch.id) === selectedChannelId);
  }, [selected, channels, selectedChannelId]);

  const handlePrevChannel = useCallback(() => {
    if (!channels || channels.length === 0) return;
    const idx = channels.findIndex((ch) => String(ch.id) === selectedChannelId);
    if (idx <= 0) {
      setSelected(channels[channels.length - 1]);
    } else {
      setSelected(channels[idx - 1]);
    }
  }, [selectedChannelId, channels]);

  const handleNextChannel = useCallback(() => {
    if (!channels || channels.length === 0) return;
    const idx = channels.findIndex((ch) => String(ch.id) === selectedChannelId);
    if (idx < 0 || idx >= channels.length - 1) {
      setSelected(channels[0]);
    } else {
      setSelected(channels[idx + 1]);
    }
  }, [selectedChannelId, channels]);

  const selectChannelOptions = useMemo(() => {
    if (!channels || channels.length === 0) {
      return selected ? [selected] : EMPTY_ARRAY;
    }
    const exists = channels.some((c) => String(c.id) === selectedChannelId);
    if (!exists && selected) {
      return [selected, ...channels];
    }
    return channels;
  }, [channels, selected, selectedChannelId]);

  const isValidSelectedValue = useMemo(() => {
    return selectChannelOptions.some((c) => String(c.id) === selectedChannelId);
  }, [selectChannelOptions, selectedChannelId]);

  const modalFilteredChannels = useMemo(() => {
    if (!modalChannelQuery.trim()) return channels;
    const q = modalChannelQuery.toLowerCase().trim();
    return channels.filter((ch) => ch.name.toLowerCase().includes(q) || (ch.country && ch.country.toLowerCase().includes(q)));
  }, [channels, modalChannelQuery]);

  const activeProviderMeta = useMemo(() => {
    const pid = source?.provider || selected?.provider || 'live';
    const matched = providersList.find((p) => p.id === pid);
    const label =
      source?.providerLabel ||
      selected?.providerLabel ||
      matched?.label ||
      matched?.displayName ||
      matched?.name ||
      pid;
    return { id: pid, label };
  }, [
    source?.provider,
    source?.providerLabel,
    selected?.provider,
    selected?.providerLabel,
    providersList,
  ]);

  const liveExtractorProviders = useMemo(() => {
    if (!source) return EMPTY_ARRAY;
    if (streamSources.length > 1) {
      return streamSources.map((s, idx) => {
        const streamName = s.label || s.quality || `Stream ${idx + 1}`;
        return {
          id: `${activeProviderMeta.id}::${idx}`,
          label: `${activeProviderMeta.label} \u00b7 ${streamName}`,
        };
      });
    }
    return [{ id: activeProviderMeta.id, label: activeProviderMeta.label }];
  }, [source, streamSources, activeProviderMeta]);

  const activeLiveExtractorId = useMemo(() => {
    if (!source) return null;
    if (streamSources.length > 1) {
      return `${activeProviderMeta.id}::${activeStreamIndex}`;
    }
    return activeProviderMeta.id;
  }, [source, streamSources.length, activeProviderMeta.id, activeStreamIndex]);

  const handleSelectLiveExtractor = useCallback(
    async (extractorId) => {
      if (!extractorId || streamSources.length <= 1) return false;
      const parts = String(extractorId).split('::');
      const idx = Number.parseInt(parts[1], 10);
      if (Number.isInteger(idx) && idx >= 0 && idx < streamSources.length) {
        setActiveStreamIndex(idx);
        setSource(streamSources[idx]);
        return true;
      }
      return false;
    },
    [streamSources]
  );

  const playerDirectSources = useMemo(() => {
    if (!source) return EMPTY_ARRAY;
    return {
      success: true,
      provider: activeProviderMeta.id,
      providerLabel: activeProviderMeta.label,
      sources: [source],
      subtitles: EMPTY_ARRAY,
    };
  }, [source, activeProviderMeta]);

  useEffect(() => {
    Promise.allSettled([
      fetch('/api/livetv/channels').then(async (response) => {
        if (!response.ok) throw new Error('Channels request failed');
        const text = await response.text();
        try {
          return JSON.parse(text);
        } catch {
          throw new Error('Invalid channels JSON');
        }
      }),
      fetch('/api/livetv/schedule').then(async (response) => {
        if (!response.ok) throw new Error('Schedule request failed');
        const text = await response.text();
        try {
          return JSON.parse(text);
        } catch {
          throw new Error('Invalid schedule JSON');
        }
      }),
    ])
      .then(([channelsResult, scheduleResult]) => {
        if (channelsResult.status === 'fulfilled' && channelsResult.value?.channels) {
          setChannels(channelsResult.value.channels || []);
          setCategories(channelsResult.value.categories || []);
          setProvidersList(channelsResult.value.providers || []);
        } else {
          setStreamError('Unable to load live TV channels right now.');
        }
        if (scheduleResult.status === 'fulfilled' && scheduleResult.value?.schedule) {
          const allEvents = (scheduleResult.value.schedule?.categories || []).flatMap((item) => item.events || []);
          const seenIds = new Set();
          const uniqueEvents = allEvents.filter((ev) => {
            const key = ev.id || `${ev.title}-${ev.time}`;
            if (seenIds.has(key)) return false;
            seenIds.add(key);
            return true;
          });
          setEvents(uniqueEvents);
        }
      })
      .catch(() => setStreamError('Unable to load live TV right now.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selected) return undefined;
    let active = true;
    setStreamError('');
    setSource(null);
    setStreamSources(EMPTY_ARRAY);
    setActiveStreamIndex(0);
    setStreamLoading(true);
    const mirrorParam = selectedServer ? `&mirror=${encodeURIComponent(selectedServer)}` : '';
    const providerParam = selected.provider ? `&provider=${encodeURIComponent(selected.provider)}` : '';
    fetch(`/api/livetv/stream?channel=${encodeURIComponent(selected.id)}${mirrorParam}${providerParam}`)
      .then(async (response) => {
        const text = await response.text();
        let data = null;
        try {
          data = JSON.parse(text);
        } catch {
          return { ok: false, data: { error: 'Live stream server returned an invalid response' } };
        }
        return { ok: response.ok, data };
      })
      .then(({ ok, data }) => {
        if (!ok || !data?.source?.url) throw new Error(data?.error || 'Stream unavailable');
        if (!active) return;
        const list = Array.isArray(data.sources) && data.sources.length > 0 ? data.sources : [data.source];
        setStreamSources(list);
        setActiveStreamIndex(0);
        setSource(list[0]);
      })
      .catch((error) => active && setStreamError(error.message || 'Stream connection failed'))
      .finally(() => active && setStreamLoading(false));
    return () => {
      active = false;
    };
  }, [selected, selectedServer]);

  const favoriteCount = useMemo(
    () => channels.filter((ch) => favoriteIds.includes(String(ch.id))).length,
    [channels, favoriteIds]
  );

  const filteredChannels = useMemo(() => channels.filter((channel) => {
    const matchesCategory = category === 'all' || channel.category === category;
    const matchesProvider = provider === 'all' || channel.provider === provider;
    const matchesFavorite = !onlyFavorites || favoriteIds.includes(String(channel.id));
    const matchesQuery = !query || channel.name.toLowerCase().includes(query.toLowerCase());
    return matchesCategory && matchesProvider && matchesFavorite && matchesQuery;
  }), [channels, category, provider, onlyFavorites, favoriteIds, query]);

  return (
    <Container maxWidth="xl" sx={{ py: { xs: 3, md: 6 }, pb: 12 }}>
      <Box sx={{ mb: 4 }}>
        <Typography variant="h2" sx={{ fontWeight: 800, mb: 1 }}>Live TV</Typography>
        <Typography color="text.secondary">
          Stream live FAST channels, 24/7 series &amp; movies, global news, and sports.
        </Typography>
      </Box>

      {/* Dynamic Provider Switcher (synced from movies-scrapper /providers/live) */}
      <Box sx={{ display: 'flex', gap: 1, mb: 3, flexWrap: 'wrap' }}>
        <Chip
          icon={<Iconify icon="solar:tv-bold" width={16} />}
          label={`All Channels (${channels.length})`}
          color={!onlyFavorites && provider === 'all' ? 'primary' : 'default'}
          variant={!onlyFavorites && provider === 'all' ? 'filled' : 'outlined'}
          onClick={() => {
            setOnlyFavorites(false);
            setProvider('all');
          }}
          sx={{ fontWeight: 700 }}
        />
        {favoriteIds.length > 0 && (
          <Chip
            icon={<Iconify icon="solar:star-bold" width={16} sx={{ color: onlyFavorites ? 'inherit' : '#F59E0B' }} />}
            label={`\u2605 Favorites (${favoriteCount})`}
            color={onlyFavorites ? 'warning' : 'default'}
            variant={onlyFavorites ? 'filled' : 'outlined'}
            onClick={() => setOnlyFavorites((prev) => !prev)}
            sx={{ fontWeight: 700 }}
          />
        )}
        {providersList.map((p) => {
          const active = !onlyFavorites && provider === p.id;
          const labelCount = typeof p.count === 'number' ? ` (${p.count})` : '';
          return (
            <Chip
              key={p.id}
              icon={
                <Iconify
                  icon={p.isNative ? 'solar:bolt-bold' : 'solar:transmission-bold'}
                  width={16}
                />
              }
              label={`${p.label || p.displayName || p.name}${labelCount}`}
              color={active ? (p.isNative ? 'success' : 'primary') : 'default'}
              variant={active ? 'filled' : 'outlined'}
              onClick={() => {
                setOnlyFavorites(false);
                setProvider(p.id);
              }}
              sx={{ fontWeight: 700 }}
            />
          );
        })}
      </Box>
      {events.length > 0 && (
        <Box sx={{ mb: 4 }}>
          <Typography variant="h5" sx={{ mb: 2, fontWeight: 700 }}>Live events</Typography>
          <Grid container spacing={2}>
            {events.filter((event) => event.isLive).slice(0, 8).map((event, eventIdx) => (
              <Grid item xs={12} sm={6} md={3} key={event.id ? `${event.id}-${eventIdx}` : `live-event-${eventIdx}`}>
                <Card
                  sx={{
                    height: '100%',
                    width: 1,
                    textAlign: 'left',
                    color: 'inherit',
                    borderRadius: 2,
                    bgcolor: 'background.paper',
                    border: (t) => `1px solid ${alpha(t.palette.grey[500], 0.16)}`,
                    transition: 'transform 0.2s ease, background-color 0.2s ease, border-color 0.2s ease',
                    '@media (hover: hover) and (pointer: fine)': {
                      '&:hover': event.channels[0]
                        ? {
                            transform: 'translateY(-2px)',
                            bgcolor: 'action.hover',
                            borderColor: (t) => alpha(t.palette.grey[500], 0.38),
                          }
                        : {},
                    },
                  }}
                >
                  <CardActionArea
                    onClick={() => {
                      if (!event.channels[0]) return;
                      const chId = String(event.channels[0].channelId);
                      const matchingChannel = channels.find((c) => String(c.id) === chId);
                      if (matchingChannel) {
                        setSelected(matchingChannel);
                      } else {
                        setSelected({
                          id: chId,
                          name: event.channels[0].name || event.title,
                          firstLetter: (event.channels[0].name || event.title)?.[0] || 'T',
                        });
                      }
                    }}
                    disabled={!event.channels[0]}
                    sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'flex-start' }}
                  >
                    <Chip size="small" color="error" label="LIVE" sx={{ mb: 1, fontWeight: 800, fontSize: 10 }} />
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{event.title}</Typography>
                    {event.channels[0] && (
                      <Box sx={{ mt: 'auto', pt: 1.5, display: 'flex', alignItems: 'center', gap: 0.5, color: 'primary.light', fontSize: 12.5, fontWeight: 600 }}>
                        <Iconify icon="solar:play-bold" width={14} />
                        Watch Stream
                      </Box>
                    )}
                  </CardActionArea>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>
      )}
      <Box sx={{ display: 'flex', gap: 1, mb: 2, overflowX: 'auto', pb: 1 }}>
        <Chip label={categoryNames.all} color={category === 'all' ? 'primary' : 'default'} onClick={() => setCategory('all')} />
        {categories.map((item) => <Chip key={item.id} label={`${item.icon} ${item.name} (${item.count})`} color={category === item.id ? 'primary' : 'default'} onClick={() => setCategory(item.id)} />)}
      </Box>
      <TextField fullWidth value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search live channels..." sx={{ mb: 3 }} InputProps={{ startAdornment: <InputAdornment position="start"><Iconify icon="solar:magnifer-bold" /></InputAdornment> }} />
      {loading ? (
        <ChannelSkeleton />
      ) : streamError && !selected ? (
        <LiveTvError message={streamError} onRetry={() => window.location.reload()} />
      ) : (
        <Grid container spacing={2}>
          {filteredChannels.map((channel) => {
            const isFav = favoriteIds.includes(String(channel.id));
            return (
              <Grid item xs={6} sm={4} md={3} lg={2} key={channel.id}>
                <Card
                  sx={{
                    width: 1,
                    minHeight: 116,
                    height: '100%',
                    position: 'relative',
                    textAlign: 'left',
                    color: 'inherit',
                    borderRadius: 2,
                    bgcolor: 'background.paper',
                    border: (t) => `1px solid ${alpha(t.palette.grey[500], 0.16)}`,
                    transition: 'transform 0.2s ease, background-color 0.2s ease, border-color 0.2s ease',
                    '@media (hover: hover) and (pointer: fine)': {
                      '&:hover': {
                        transform: 'translateY(-2px)',
                        bgcolor: 'action.hover',
                        borderColor: (t) => alpha(t.palette.grey[500], 0.38),
                      },
                    },
                  }}
                >
                  <IconButton
                    size="small"
                    aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    onClick={(e) => toggleFavorite(channel.id, e)}
                    sx={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      zIndex: 2,
                      p: 0.5,
                      color: isFav ? '#F59E0B' : 'text.disabled',
                      '&:hover': { color: '#F59E0B', bgcolor: alpha('#F59E0B', 0.12) },
                    }}
                  >
                    <Iconify icon={isFav ? 'solar:star-bold' : 'solar:star-linear'} width={16} />
                  </IconButton>

                  <CardActionArea
                    onClick={() => setSelected(channel)}
                    sx={{ p: 2, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between' }}
                  >
                    <Box sx={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1, minHeight: 32, pr: 3.5 }}>
                      {channel.logo ? (
                        <Box
                          component="img"
                          src={channel.logo}
                          alt={channel.name}
                          loading="lazy"
                          sx={{ maxHeight: 32, maxWidth: 90, objectFit: 'contain' }}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                      ) : (
                        <Typography variant="h5" sx={{ color: 'primary.main', fontWeight: 800 }}>
                          {channel.firstLetter || channel.name[0]}
                        </Typography>
                      )}
                    </Box>
                    <Box sx={{ width: '100%' }}>
                      <Stack direction="row" alignItems="center" spacing={0.75}>
                        {channel.isNative && (
                          <Box
                            sx={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              bgcolor: '#EF4444',
                              opacity: 0.85,
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <Typography variant="subtitle2" sx={{ fontWeight: 700 }} noWrap>{channel.name}</Typography>
                      </Stack>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {channel.group || channel.country || 'Live'}
                      </Typography>
                    </Box>
                  </CardActionArea>
                </Card>
              </Grid>
            );
          })}
        </Grid>
      )}

      {/* Enhanced Live TV Player Modal */}
      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        fullScreen={isMobile}
        fullWidth
        maxWidth="lg"
        PaperProps={{
          sx: {
            bgcolor: '#080c14',
            backgroundImage: 'none',
            border: isMobile ? 'none' : `1px solid ${alpha('#ffffff', 0.12)}`,
            borderRadius: { xs: 0, sm: 2.5 },
            overflow: 'hidden',
            boxShadow: '0 24px 80px rgba(0, 0, 0, 0.95)',
            maxHeight: { xs: '100dvh', sm: 'calc(100vh - 48px)' },
            m: { xs: 0, sm: 2 },
            display: 'flex',
            flexDirection: 'column',
          },
        }}
        slotProps={{
          backdrop: {
            sx: {
              bgcolor: 'rgba(4, 6, 10, 0.88)',
              backdropFilter: 'blur(16px)',
            },
          },
        }}
      >
        {selected && (
          <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
            {/* Modal Header */}
            <Stack
              direction="row"
              alignItems="center"
              justifyContent="space-between"
              sx={{
                p: { xs: 1.25, sm: 1.5 },
                px: { xs: 1.5, sm: 2.5 },
                borderBottom: `1px solid ${alpha('#ffffff', 0.08)}`,
                bgcolor: 'rgba(8, 12, 20, 0.98)',
                flexShrink: 0,
                zIndex: 10,
              }}
            >
              {/* Left Channel Information */}
              <Stack direction="row" alignItems="center" spacing={{ xs: 1, sm: 1.5 }} sx={{ minWidth: 0, flex: 1 }}>
                {isMobile && (
                  <IconButton
                    onClick={() => setSelected(null)}
                    size="small"
                    sx={{
                      color: 'common.white',
                      bgcolor: alpha('#ffffff', 0.06),
                      p: 0.75,
                      borderRadius: 1.5,
                      mr: 0.5,
                      '&:hover': { bgcolor: alpha('#ffffff', 0.16) },
                    }}
                  >
                    <Iconify icon="eva:arrow-ios-back-fill" width={20} />
                  </IconButton>
                )}

                {/* Desktop Server Dropdown Selector */}
                {!isMobile && source?.mirrors && source.mirrors.length > 1 && (
                  <Select
                    size="small"
                    value={source.currentMirror || (source.iframeUrl ? new URL(source.iframeUrl).hostname : '')}
                    onChange={(event) => {
                      const targetMirror = source.mirrors.find((m) => m.id === event.target.value);
                      if (targetMirror) handleSwitchServer(targetMirror);
                    }}
                    MenuProps={{
                      PaperProps: {
                        sx: {
                          maxHeight: 300,
                          bgcolor: '#0a0e14',
                          color: 'common.white',
                          border: `1px solid ${alpha('#ffffff', 0.12)}`,
                          '& .MuiMenuItem-root': {
                            fontSize: 12.5,
                            '&:hover': { bgcolor: alpha('#ffffff', 0.08) },
                            '&.Mui-selected': { bgcolor: alpha('#FF3030', 0.16) },
                          },
                        },
                      },
                    }}
                    sx={{
                      minWidth: 160,
                      maxWidth: 220,
                      color: 'common.white',
                      height: 34,
                      fontSize: 12,
                      bgcolor: alpha('#ffffff', 0.05),
                      borderRadius: 1.5,
                      '& .MuiOutlinedInput-notchedOutline': { borderColor: alpha('#ffffff', 0.15) },
                      '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha('#ffffff', 0.3) },
                      '& .MuiSvgIcon-root': { color: 'common.white' },
                    }}
                  >
                    {source.mirrors.map((m) => (
                      <MenuItem key={`server-opt-${m.id}`} value={m.id} sx={{ fontSize: 12.5 }}>
                        {m.name}
                      </MenuItem>
                    ))}
                  </Select>
                )}

                {selected.logo ? (
                  <Box
                    component="img"
                    src={selected.logo}
                    alt={selected.name}
                    sx={{ width: { xs: 32, sm: 38 }, height: { xs: 32, sm: 38 }, objectFit: 'contain', flexShrink: 0 }}
                  />
                ) : (
                  <Box
                    sx={{
                      width: { xs: 32, sm: 38 },
                      height: { xs: 32, sm: 38 },
                      borderRadius: 1.5,
                      bgcolor: alpha('#FF3030', 0.15),
                      border: `1px solid ${alpha('#FF3030', 0.35)}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      color: '#FF7A7A',
                      fontSize: { xs: 14, sm: 17 },
                      flexShrink: 0,
                    }}
                  >
                    {selected.firstLetter || selected.name[0]}
                  </Box>
                )}

                <Stack spacing={0.2} sx={{ minWidth: 0 }}>
                  <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
                    <Typography
                      variant="subtitle1"
                      noWrap
                      sx={{
                        fontWeight: 700,
                        color: 'common.white',
                        fontSize: { xs: 13.5, sm: 16 },
                        maxWidth: { xs: 140, sm: 320, md: 500 },
                      }}
                    >
                      {selected.name}
                    </Typography>
                    <Chip
                      size="small"
                      color="error"
                      label="LIVE"
                      sx={{
                        height: { xs: 18, sm: 20 },
                        fontSize: { xs: 9, sm: 9.5 },
                        fontWeight: 800,
                        px: 0.4,
                      }}
                    />
                  </Stack>
                  <Typography
                    variant="caption"
                    noWrap
                    sx={{ color: 'text.secondary', fontSize: { xs: 10.5, sm: 11.5 }, maxWidth: { xs: 160, sm: 320 } }}
                  >
                    {selected.country ? `${selected.country} \u2022 ` : ''}{activeProviderMeta.label}
                  </Typography>
                </Stack>
              </Stack>

              {/* Right Navigation & Switcher Controls */}
              <Stack direction="row" alignItems="center" spacing={{ xs: 0.5, sm: 1 }}>
                <IconButton
                  onClick={(e) => toggleFavorite(selected.id, e)}
                  size="small"
                  title={favoriteIds.includes(String(selected.id)) ? 'Remove from favorites' : 'Add to favorites'}
                  sx={{
                    color: favoriteIds.includes(String(selected.id)) ? '#F59E0B' : 'common.white',
                    bgcolor: alpha('#ffffff', 0.06),
                    p: { xs: 0.6, sm: 0.75 },
                    borderRadius: 1.5,
                    '&:hover': { bgcolor: alpha('#ffffff', 0.16), color: '#F59E0B' },
                  }}
                >
                  <Iconify
                    icon={favoriteIds.includes(String(selected.id)) ? 'solar:star-bold' : 'solar:star-linear'}
                    width={16}
                  />
                </IconButton>

                {/* Channel Surfing buttons: Previous / Next Channel */}
                {channels.length > 1 && (
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <IconButton
                      onClick={handlePrevChannel}
                      size="small"
                      title="Previous Channel"
                      sx={{
                        color: 'common.white',
                        bgcolor: alpha('#ffffff', 0.06),
                        p: { xs: 0.6, sm: 0.75 },
                        borderRadius: 1.5,
                        '&:hover': { bgcolor: alpha('#ffffff', 0.16) },
                      }}
                    >
                      <Iconify icon="solar:alt-arrow-left-bold" width={16} />
                    </IconButton>
                    <IconButton
                      onClick={handleNextChannel}
                      size="small"
                      title="Next Channel"
                      sx={{
                        color: 'common.white',
                        bgcolor: alpha('#ffffff', 0.06),
                        p: { xs: 0.6, sm: 0.75 },
                        borderRadius: 1.5,
                        '&:hover': { bgcolor: alpha('#ffffff', 0.16) },
                      }}
                    >
                      <Iconify icon="solar:alt-arrow-right-bold" width={16} />
                    </IconButton>
                  </Stack>
                )}

                {/* Desktop Channel Dropdown Selector */}
                {!isMobile && (
                  <Select
                    size="small"
                    value={isValidSelectedValue ? selectedChannelId : ''}
                    onChange={(event) => {
                      const targetId = String(event.target.value);
                      const next = selectChannelOptions.find((channel) => String(channel.id) === targetId);
                      if (next) setSelected(next);
                    }}
                    MenuProps={{
                      PaperProps: {
                        sx: {
                          maxHeight: 380,
                          bgcolor: '#0a0e14',
                          color: 'common.white',
                          border: `1px solid ${alpha('#ffffff', 0.12)}`,
                          '& .MuiMenuItem-root': {
                            fontSize: 13,
                            '&:hover': { bgcolor: alpha('#ffffff', 0.08) },
                            '&.Mui-selected': { bgcolor: alpha('#FF3030', 0.16) },
                          },
                        },
                      },
                    }}
                    sx={{
                      minWidth: 180,
                      maxWidth: 240,
                      color: 'common.white',
                      height: 34,
                      fontSize: 12.5,
                      bgcolor: alpha('#ffffff', 0.05),
                      borderRadius: 1.5,
                      '& .MuiOutlinedInput-notchedOutline': { borderColor: alpha('#ffffff', 0.15) },
                      '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: alpha('#ffffff', 0.3) },
                      '& .MuiSvgIcon-root': { color: 'common.white' },
                    }}
                  >
                    {selectChannelOptions.map((channel) => (
                      <MenuItem key={`player-channel-${channel.id}`} value={String(channel.id)} sx={{ fontSize: 13 }}>
                        {channel.name} {channel.country ? `(${channel.country})` : ''}
                      </MenuItem>
                    ))}
                  </Select>
                )}

                {!isMobile && (
                  <IconButton
                    onClick={() => setSelected(null)}
                    sx={{
                      color: 'common.white',
                      bgcolor: alpha('#ffffff', 0.06),
                      p: 0.75,
                      borderRadius: 1.5,
                      transition: 'all 0.2s ease',
                      '&:hover': { bgcolor: alpha('#ffffff', 0.16) },
                    }}
                  >
                    <Iconify icon="eva:close-fill" width={20} />
                  </IconButton>
                )}
              </Stack>
            </Stack>

            {/* Modal Player Canvas / Content */}
            <DialogContent
              sx={{
                p: 0,
                bgcolor: '#000',
                overflowX: 'hidden',
                overflowY: isMobile ? 'auto' : 'hidden',
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                minHeight: 0,
                alignItems: { xs: 'stretch', sm: 'center' },
                justifyContent: { xs: 'flex-start', sm: 'center' },
                '&::-webkit-scrollbar': { width: 6 },
                '&::-webkit-scrollbar-thumb': {
                  bgcolor: alpha('#ffffff', 0.15),
                  borderRadius: 3,
                },
              }}
            >
              {/* Cinema Theater 16:9 Video Canvas Frame */}
              <Box
                sx={{
                  width: 1,
                  height: { xs: 'auto', sm: '100%' },
                  flex: { xs: '0 0 auto', sm: 1 },
                  flexShrink: 0,
                  position: 'relative',
                  bgcolor: '#000',
                  minHeight: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {streamLoading ? (
                  <LiveTvLoading channel={selected} />
                ) : streamError ? (
                  <LiveTvError
                    message={streamError}
                    onRetry={refreshSelectedStream}
                    mirrors={source?.mirrors}
                    currentMirror={source?.currentMirror}
                    onSwitchServer={handleSwitchServer}
                  />
                ) : source ? (
                  source.type === 'iframe' || source.isIframe || source.iframeUrl ? (
                    <Box
                      sx={{
                        width: '100%',
                        height: { xs: 'auto', sm: '100%' },
                        aspectRatio: '16/9',
                        maxWidth: { sm: 'calc((100vh - 140px) * 16 / 9)' },
                        bgcolor: '#000',
                        position: 'relative',
                        overflow: 'hidden',
                      }}
                    >
                      <iframe
                        key={`livetv-${selected.id}-${source.iframeUrl || source.url}`}
                        src={source.iframeUrl || source.url}
                        width="100%"
                        height="100%"
                        allowFullScreen
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        style={{ width: '100%', height: '100%', border: 0, bgcolor: '#000' }}
                      />
                    </Box>
                  ) : (
                  <Player
                    id={selected.id}
                    tmdbId={selected.id}
                    title={selected.name}
                    src={source.url}
                    type="live"
                    directSources={playerDirectSources}
                    subtitles={EMPTY_ARRAY}
                    servers={EMPTY_ARRAY}
                    extractorProviders={liveExtractorProviders}
                    sourcesLoading={false}
                    activeExtractorId={activeLiveExtractorId}
                    onSelectExtractor={handleSelectLiveExtractor}
                    allowEmbedMode={false}
                    onRetrySources={refreshSelectedStream}
                    aspectRatio="16/9"
                    height={{ xs: 'auto', sm: '100%' }}
                    minHeight={0}
                    containerSx={{
                      width: '100%',
                      height: { xs: 'auto', sm: '100%' },
                      aspectRatio: '16/9',
                      maxWidth: { sm: 'calc((100vh - 140px) * 16 / 9)' },
                      borderRadius: 0,
                      border: 'none',
                      boxShadow: 'none',
                    }}
                  />
                  )
                ) : null}
              </Box>

              {/* Mobile Quick Channel Navigator & Guide (Below the 16:9 player) */}
              {isMobile && (
                <Box
                  sx={{
                    flex: 1,
                    p: 2,
                    pb: 4,
                    bgcolor: '#070b12',
                    borderTop: `1px solid ${alpha('#ffffff', 0.08)}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}
                >
                  {/* Channel Quick Info & Stream Health */}
                  <Stack
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      bgcolor: alpha('#ffffff', 0.03),
                      border: `1px solid ${alpha('#ffffff', 0.06)}`,
                    }}
                  >
                    <Stack spacing={0.25}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'common.white' }}>
                        {selected.name}
                      </Typography>
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <Box
                          sx={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            bgcolor: 'success.main',
                            boxShadow: '0 0 6px #22C55E',
                          }}
                        />
                        <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 11 }}>
                          Live Feed Active \u2022 {selected.country || 'Global'}
                        </Typography>
                      </Stack>
                    </Stack>

                    <Button
                      size="small"
                      variant="outlined"
                      onClick={refreshSelectedStream}
                      startIcon={<Iconify icon="solar:refresh-bold" width={14} />}
                      sx={{
                        color: 'common.white',
                        borderColor: alpha('#ffffff', 0.15),
                        fontSize: 11.5,
                        px: 1.25,
                        py: 0.5,
                      }}
                    >
                      Reload Feed
                    </Button>
                  </Stack>

                  {/* Server Switcher on Mobile */}
                  {source?.mirrors && source.mirrors.length > 1 && (
                    <Stack direction="row" alignItems="center" spacing={1} sx={{ overflowX: 'auto', py: 0.5 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, flexShrink: 0 }}>
                        Server:
                      </Typography>
                      {source.mirrors.map((m) => {
                        const active = (source.currentMirror === m.id) || (source.iframeUrl && source.iframeUrl.includes(m.id));
                        return (
                          <Chip
                            key={`mobile-server-${m.id}`}
                            label={m.name}
                            size="small"
                            clickable
                            color={active ? 'primary' : 'default'}
                            variant={active ? 'filled' : 'outlined'}
                            onClick={() => handleSwitchServer(m)}
                            sx={{ fontSize: 11, fontWeight: active ? 700 : 500, flexShrink: 0 }}
                          />
                        );
                      })}
                    </Stack>
                  )}

                  {/* Channel Switcher Header */}
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'common.white', fontSize: 13 }}>
                      Quick Channel Switcher ({channels.length})
                    </Typography>
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      Tap to switch
                    </Typography>
                  </Stack>

                  {/* Search Channels Input */}
                  <TextField
                    size="small"
                    fullWidth
                    value={modalChannelQuery}
                    onChange={(e) => setModalChannelQuery(e.target.value)}
                    placeholder="Search channels to flip..."
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <Iconify icon="solar:magnifer-bold" width={16} sx={{ color: 'text.disabled' }} />
                        </InputAdornment>
                      ),
                    }}
                    sx={{
                      '& .MuiOutlinedInput-root': {
                        bgcolor: alpha('#ffffff', 0.04),
                        borderRadius: 1.75,
                        fontSize: 12.5,
                        color: 'common.white',
                      },
                      '& .MuiOutlinedInput-notchedOutline': {
                        borderColor: alpha('#ffffff', 0.1),
                      },
                    }}
                  />

                  {/* Scrollable Channel Rail / Cards */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: 1.25,
                      maxHeight: 280,
                      overflowY: 'auto',
                      pr: 0.5,
                      '&::-webkit-scrollbar': { width: 4 },
                      '&::-webkit-scrollbar-thumb': { bgcolor: alpha('#ffffff', 0.1), borderRadius: 2 },
                    }}
                  >
                    {modalFilteredChannels.slice(0, 100).map((ch) => {
                      const isCurrent = ch.id === selected.id;
                      return (
                        <Box
                          key={`modal-nav-ch-${ch.id}`}
                          onClick={() => setSelected(ch)}
                          sx={{
                            p: 1.25,
                            borderRadius: 1.75,
                            bgcolor: isCurrent ? alpha('#FF3030', 0.12) : alpha('#ffffff', 0.04),
                            border: `1px solid ${isCurrent ? alpha('#FF3030', 0.5) : alpha('#ffffff', 0.07)}`,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1,
                            transition: 'all 0.15s ease',
                            '&:active': {
                              transform: 'scale(0.97)',
                            },
                          }}
                        >
                          <Box
                            sx={{
                              width: 26,
                              height: 26,
                              borderRadius: 1,
                              bgcolor: isCurrent ? '#FF3030' : alpha('#ffffff', 0.1),
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'common.white',
                              fontWeight: 800,
                              fontSize: 12,
                              flexShrink: 0,
                            }}
                          >
                            {ch.firstLetter || ch.name[0]}
                          </Box>
                          <Stack spacing={0.1} sx={{ minWidth: 0, flex: 1 }}>
                            <Typography
                              variant="caption"
                              noWrap
                              sx={{
                                color: isCurrent ? '#FF7A7A' : 'common.white',
                                fontWeight: isCurrent ? 700 : 600,
                                fontSize: 11.5,
                              }}
                            >
                              {ch.name}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: 10 }} noWrap>
                              {ch.country || 'Live'}
                            </Typography>
                          </Stack>
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              )}
            </DialogContent>
          </Box>
        )}
      </Dialog>
    </Container>
  );
}

function LiveTvLoading({ channel }) {
  return (
    <Box
      sx={{
        width: 1,
        height: { xs: 'auto', sm: '100%' },
        aspectRatio: '16/9',
        maxWidth: { sm: 'calc((100vh - 140px) * 16 / 9)' },
        bgcolor: '#07090d',
        borderRadius: 0,
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        border: `1px solid ${alpha('#ffffff', 0.08)}`,
      }}
    >
      <Box
        sx={{
          width: 56,
          height: 56,
          borderRadius: 2,
          bgcolor: 'rgba(255, 255, 255, 0.05)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mb: 2,
        }}
      >
        <Typography variant="h4" sx={{ fontWeight: 800, color: 'common.white' }}>
          {channel?.firstLetter || channel?.name?.[0] || 'TV'}
        </Typography>
      </Box>

      <Stack spacing={0.5} alignItems="center" sx={{ textAlign: 'center', px: 2 }}>
        <Typography variant="subtitle1" sx={{ color: 'common.white', fontWeight: 700 }}>
          {channel?.name || 'Tuning channel...'}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: 13 }}>
          Connecting to live stream...
        </Typography>

        <Box sx={{ width: 180, pt: 1.5 }}>
          <LinearProgress
            sx={{
              height: 2,
              borderRadius: 1,
              bgcolor: 'rgba(255, 255, 255, 0.1)',
              '& .MuiLinearProgress-bar': {
                borderRadius: 1,
                bgcolor: 'primary.main',
              },
            }}
          />
        </Box>
      </Stack>
    </Box>
  );
}

function ChannelSkeleton() {
  return (
    <Grid container spacing={2}>
      {Array.from({ length: 24 }).map((_, index) => (
        <Grid item xs={6} sm={4} md={3} lg={2} key={index}>
          <Skeleton variant="rounded" animation="wave" sx={{ height: 112, borderRadius: 2 }} />
        </Grid>
      ))}
    </Grid>
  );
}

function LiveTvError({ message, onRetry, mirrors, onSwitchServer, currentMirror }) {
  return (
    <Stack
      alignItems="center"
      justifyContent="center"
      spacing={1.5}
      sx={{
        width: 1,
        height: { xs: 'auto', sm: '100%' },
        aspectRatio: '16/9',
        maxWidth: { sm: 'calc((100vh - 140px) * 16 / 9)' },
        py: { xs: 3, sm: 6 },
        px: 2,
        textAlign: 'center',
        bgcolor: '#05070a',
      }}
    >
      <Iconify icon="solar:shield-warning-bold" width={52} sx={{ color: 'text.disabled' }} />
      <Typography variant="h6" sx={{ color: 'common.white' }}>Live TV is unavailable</Typography>
      <Typography variant="body2" color="text.secondary">{message}</Typography>
      <Button variant="contained" startIcon={<Iconify icon="solar:refresh-bold" />} onClick={onRetry}>
        Try again
      </Button>
      {mirrors && mirrors.length > 1 && onSwitchServer && (
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 2, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', mr: 0.5 }}>Try other server:</Typography>
          {mirrors.map((m) => (
            <Chip
              key={`err-server-${m.id}`}
              label={m.name}
              size="small"
              clickable
              color={currentMirror === m.id ? 'primary' : 'default'}
              variant={currentMirror === m.id ? 'filled' : 'outlined'}
              onClick={() => onSwitchServer(m)}
              sx={{ fontSize: 11 }}
            />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
