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

export function AsiaCard({ item }) {
  const theme = useTheme();
  if (!item) return null;

  const { id, type, title, originalTitle, poster, rating, year, countryLabel } = item;
  const href = `${paths.watch.details(type, id, title)}&asian=1`;
  const metaLabel = `${type === 'movie' ? 'Movie' : 'Drama'}${year ? ` • ${year}` : ''}`;

  return (
    <Card
      component={RouterLink}
      href={href}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        textDecoration: 'none',
        position: 'relative',
        borderRadius: 2,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        border: `1px solid ${alpha(theme.palette.grey[500], 0.16)}`,
        transition:
          'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease, box-shadow 0.25s ease',
        '@media (hover: hover) and (pointer: fine)': {
          '&:hover': {
            transform: 'translateY(-3px)',
            borderColor: alpha(theme.palette.grey[500], 0.38),
            boxShadow:
              theme.palette.mode === 'dark'
                ? '0 14px 28px -10px rgba(0, 0, 0, 0.72)'
                : '0 12px 24px -10px rgba(15, 23, 42, 0.22)',
            '& .asia-play-overlay': { opacity: 1 },
            '& .asia-cover-img': { transform: 'scale(1.035)' },
          },
        },
      }}
    >
      <Box sx={{ position: 'relative', pt: '142%', overflow: 'hidden', bgcolor: 'background.neutral' }}>
        <Image
          alt={title}
          src={poster || '/assets/placeholder.jpg'}
          ratio="3/4"
          className="asia-cover-img"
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
            background:
              'linear-gradient(to top, rgba(10,10,10,0.92) 0%, rgba(10,10,10,0.2) 45%, transparent 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* Top badges: rating + country */}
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
          <Box
            sx={{
              px: 0.9,
              py: 0.32,
              borderRadius: 999,
              bgcolor: 'rgba(0, 0, 0, 0.72)',
              border: '1px solid rgba(255, 255, 255, 0.18)',
              color: 'common.white',
              fontSize: '0.64rem',
              fontWeight: 700,
              letterSpacing: 0.2,
              lineHeight: 1,
              whiteSpace: 'nowrap',
            }}
          >
            {countryLabel || 'Asia'}
          </Box>
        </Box>

        {/* Bottom meta */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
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
              px: 0.85,
              py: 0.35,
              borderRadius: 1,
              bgcolor: 'rgba(0, 0, 0, 0.78)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              color: 'common.white',
              fontSize: '0.68rem',
              fontWeight: 700,
              lineHeight: 1,
            }}
          >
            {metaLabel}
          </Box>
        </Stack>

        {/* Hover play overlay */}
        <Box
          className="asia-play-overlay"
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
        {originalTitle && originalTitle !== title && (
          <Typography
            variant="caption"
            noWrap
            sx={{ display: 'block', color: 'text.disabled', fontSize: '0.7rem', mt: 0.2 }}
          >
            {originalTitle}
          </Typography>
        )}
      </Box>
    </Card>
  );
}

export function AsiaRankedCard({ item, rank }) {
  const theme = useTheme();
  if (!item) return null;

  const { id, type, title, poster, rating, countryLabel, year } = item;
  const href = `${paths.watch.details(type, id, title)}&asian=1`;

  return (
    <Card
      component={RouterLink}
      href={href}
      sx={{
        display: 'block',
        textDecoration: 'none',
        position: 'relative',
        borderRadius: 2.25,
        overflow: 'hidden',
        bgcolor: 'background.paper',
        border: `1px solid ${theme.palette.divider}`,
        transition:
          'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.25s ease, box-shadow 0.25s ease',
        '&:hover': {
          transform: 'translateY(-4px)',
          borderColor: 'primary.main',
          boxShadow: `0 12px 28px rgba(0, 0, 0, 0.55), 0 0 0 1px ${theme.palette.primary.main}`,
          '& .asia-ranked-img': { transform: 'scale(1.06)' },
        },
      }}
    >
      <Box sx={{ position: 'relative', pt: '146%', overflow: 'hidden', bgcolor: 'background.neutral' }}>
        <Image
          alt={title}
          src={poster || '/assets/placeholder.jpg'}
          ratio="3/4"
          className="asia-ranked-img"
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
            background:
              'linear-gradient(to top, rgba(6,6,8,0.96) 0%, rgba(6,6,8,0.55) 42%, transparent 78%)',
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
            zIndex: 2,
          }}
        >
          <RatingPill rating={rating} size="small" />
          <Box
            sx={{
              px: 0.9,
              py: 0.3,
              borderRadius: 999,
              bgcolor: 'primary.main',
              color: 'common.white',
              fontSize: '0.62rem',
              fontWeight: 800,
              letterSpacing: 0.4,
              textTransform: 'uppercase',
              lineHeight: 1,
            }}
          >
            {countryLabel || 'Asia'}
          </Box>
        </Box>

        {/* Bottom rank + title overlay */}
        <Box
          sx={{
            position: 'absolute',
            bottom: 10,
            left: 10,
            right: 10,
            zIndex: 2,
          }}
        >
          <Typography
            sx={{
              fontSize: '1.55rem',
              fontWeight: 900,
              lineHeight: 0.95,
              letterSpacing: -0.5,
              color: 'primary.main',
              textShadow: '0 2px 10px rgba(0,0,0,0.8)',
              mb: 0.35,
            }}
          >
            TOP {rank}
          </Typography>
          <Typography
            variant="subtitle2"
            sx={{
              ...maxLine({ line: 2 }),
              color: 'common.white',
              fontWeight: 700,
              fontSize: '0.84rem',
              lineHeight: 1.25,
            }}
          >
            {title}
          </Typography>
          {year && (
            <Typography variant="caption" sx={{ color: 'grey.300', fontSize: '0.68rem' }}>
              {countryLabel} • {year}
            </Typography>
          )}
        </Box>
      </Box>
    </Card>
  );
}

export function AsiaCardSkeleton() {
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
