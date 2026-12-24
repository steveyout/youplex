'use client';

import { paths } from '@/routes/paths';
import { maxLine } from '@/theme/styles';
import { Image } from '@/components/image';
import { Iconify } from '@/components/iconify';
import { RouterLink } from '@/routes/components';
import { RatingPill } from '@/sections/movies/post-item';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Skeleton from '@mui/material/Skeleton';
import { alpha, useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

// ----------------------------------------------------------------------

export function AnimeCard({ anime, index = 0 }) {
  const theme = useTheme();
  if (!anime) return null;

  const {
    id,
    title,
    coverImage,
    rating,
    format,
    status,
    availableEpisodes,
    episodes,
    seasonYear,
    relationType,
  } = anime;

  const epLabel = format === 'MOVIE'
    ? 'Movie'
    : availableEpisodes
    ? `EP ${availableEpisodes}${episodes && episodes !== availableEpisodes ? `/${episodes}` : ''}`
    : format || 'Anime';

  return (
    <Card
      component={RouterLink}
      href={paths.animeDetails(id)}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        textDecoration: 'none',
        position: 'relative',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        border: `1px solid ${alpha(theme.palette.grey[500], 0.16)}`,
        transition: 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease, box-shadow 0.25s ease',
        '@media (hover: hover) and (pointer: fine)': {
          '&:hover': {
            transform: 'translateY(-3px)',
            borderColor: alpha(theme.palette.grey[500], 0.38),
            boxShadow:
              theme.palette.mode === 'dark'
                ? '0 14px 28px -10px rgba(0, 0, 0, 0.72)'
                : '0 12px 24px -10px rgba(15, 23, 42, 0.22)',
            '& .anime-play-overlay': {
              opacity: 1,
            },
            '& .anime-cover-img': {
              transform: 'scale(1.035)',
            },
          },
        },
      }}
    >
      <Box sx={{ position: 'relative', pt: '142%', overflow: 'hidden', bgcolor: 'background.neutral' }}>
        <Image
          alt={title}
          src={coverImage || '/assets/placeholder.jpg'}
          ratio="3/4"
          className="anime-cover-img"
          sx={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />

        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(to top, rgba(10,10,10,0.92) 0%, rgba(10,10,10,0.2) 45%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* Top badges */}
        <Box
          sx={{
            position: 'absolute',
            top: 8,
            left: 8,
            right: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 0.5,
            zIndex: 2,
          }}
        >
          <RatingPill rating={rating} size="small" />
          {status === 'RELEASING' && (
            <Box
              sx={{
                px: 0.85,
                py: 0.3,
                borderRadius: 999,
                bgcolor: 'primary.main',
                color: 'common.white',
                fontSize: '0.65rem',
                fontWeight: 800,
                letterSpacing: 0.4,
                textTransform: 'uppercase',
                lineHeight: 1,
              }}
            >
              Airing
            </Box>
          )}
        </Box>

        {/* Bottom overlay meta */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={0.5}
          sx={{
            position: 'absolute',
            bottom: 8,
            left: 8,
            right: 8,
            zIndex: 2,
          }}
        >
          <Box
            sx={{
              px: 0.9,
              py: 0.35,
              borderRadius: 1,
              bgcolor: 'rgba(0, 0, 0, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              color: 'common.white',
              fontSize: '0.7rem',
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            {epLabel}
          </Box>

          {(relationType || seasonYear) && (
            <Box
              sx={{
                px: 0.75,
                py: 0.35,
                borderRadius: 1,
                bgcolor: 'rgba(18, 18, 22, 0.85)',
                color: 'grey.200',
                fontSize: '0.68rem',
                fontWeight: 700,
                lineHeight: 1,
                textTransform: 'capitalize',
              }}
            >
              {relationType ? relationType.toLowerCase() : seasonYear}
            </Box>
          )}
        </Stack>

        {/* Hover play circle */}
        <Box
          className="anime-play-overlay"
          sx={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: 'rgba(0, 0, 0, 0.35)',
            opacity: 0,
            transition: 'opacity 0.25s ease',
            zIndex: 3,
          }}
        >
          <Box
            sx={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'primary.main',
              color: 'common.white',
              boxShadow: '0 8px 20px rgba(0, 0, 0, 0.5)',
            }}
          >
            <Iconify icon="solar:play-bold" width={22} sx={{ ml: 0.25 }} />
          </Box>
        </Box>
      </Box>

      <Box sx={{ p: 1.25 }}>
        <Typography
          variant="subtitle2"
          sx={{
            ...maxLine({ line: 2 }),
            fontWeight: 700,
            fontSize: '0.86rem',
            lineHeight: 1.32,
            minHeight: '2.26rem',
            color: 'text.primary',
          }}
        >
          {title}
        </Typography>
      </Box>
    </Card>
  );
}

export function AnimeCardSkeleton() {
  return (
    <Card sx={{ borderRadius: 2, overflow: 'hidden', bgcolor: 'background.paper' }}>
      <Skeleton variant="rectangular" sx={{ width: '100%', pt: '142%' }} />
      <Box sx={{ p: 1.25 }}>
        <Skeleton variant="text" width="88%" height={20} />
        <Skeleton variant="text" width="55%" height={18} />
      </Box>
    </Card>
  );
}
