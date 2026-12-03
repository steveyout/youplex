'use client';

import { m } from 'framer-motion';
import { paths } from '@/routes/paths';
import { varAlpha } from '@/theme/styles';
import { Iconify } from '@/components/iconify';
import Autoplay from 'embla-carousel-autoplay';
import { RouterLink } from '@/routes/components';
import {
  Carousel,
  useCarousel,
  CarouselDotButtons,
  CarouselArrowBasicButtons,
} from '@/components/carousel';

import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';

// ----------------------------------------------------------------------

const contentVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06, delayChildren: 0.04 },
  },
};

const contentItemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
  },
};

export function AnimeHero({ items = [] }) {
  const heroItems = items.slice(0, 6);
  const carousel = useCarousel(
    { loop: true, duration: 40 },
    [Autoplay({ delay: 6500, stopOnInteraction: false })]
  );

  if (!heroItems.length) return null;
  const activeIndex = carousel?.dots?.selectedIndex ?? 0;

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height: { xs: '410px', sm: '470px', md: '510px', lg: '540px' },
        mb: 4,
        overflow: 'hidden',
        borderRadius: { xs: 0, md: 3 },
        isolation: 'isolate',
      }}
    >
      <Carousel
        carousel={carousel}
        sx={{
          height: '100%',
          '& .mnl__carousel__container': { height: '100%' },
          '& .mnl__carousel__slide': { height: '100%' },
        }}
      >
        {heroItems.map((item, idx) => (
          <AnimeHeroSlide key={item.id} item={item} isActive={idx === activeIndex} />
        ))}
      </Carousel>

      <Box
        sx={{
          position: 'absolute',
          inset: 'auto 0 0 0',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          pointerEvents: 'none',
          pb: 2,
        }}
      >
        <Box sx={{ display: 'flex', justifyContent: 'center', pointerEvents: 'auto' }}>
          <CarouselDotButtons {...carousel.dots} />
        </Box>
        <Box
          sx={{
            position: 'absolute',
            bottom: 20,
            right: 32,
            pointerEvents: 'auto',
            display: { xs: 'none', lg: 'block' },
          }}
        >
          <CarouselArrowBasicButtons {...carousel.arrows} />
        </Box>
      </Box>
    </Box>
  );
}

function AnimeHeroSlide({ item, isActive }) {
  const theme = useTheme();
  const backdropUrl = item.bannerImage || item.coverImage || '/fallback-backdrop.jpg';

  return (
    <Box
      sx={{
        height: '100%',
        width: '100%',
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      <Box
        className="youplex-kenburns"
        sx={{
          position: 'absolute',
          inset: -10,
          background: `url(${backdropUrl}) center 25% / cover no-repeat`,
        }}
      />

      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          background:
            'linear-gradient(to top, #0a0a0a 0%, rgba(10,10,10,0.6) 45%, rgba(10,10,10,0.16) 78%, rgba(10,10,10,0.45) 100%)',
        }}
      />
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          zIndex: 1,
          background:
            'linear-gradient(to right, #0a0a0a 0%, rgba(10,10,10,0.52) 45%, rgba(10,10,10,0.08) 75%, transparent 90%)',
        }}
      />

      <Stack
        sx={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          px: { xs: 2.5, md: 6 },
          mt: { xs: 3, md: 0 },
        }}
      >
        <m.div
          variants={contentVariants}
          initial={false}
          animate={isActive ? 'visible' : 'hidden'}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}
        >
          <m.div variants={contentItemVariants}>
            <Stack direction="row" spacing={1} flexWrap="wrap" alignItems="center" useFlexGap>
              {item.rating > 0 && (
                <Stack
                  data-anime-badge="rating"
                  direction="row"
                  alignItems="center"
                  spacing={0.5}
                  sx={{
                    px: 1.5,
                    py: 0.7,
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.22)',
                    bgcolor: 'rgba(0,0,0,0.62)',
                    backdropFilter: 'blur(8px)',
                  }}
                >
                  <Iconify icon="solar:star-bold" width={15} sx={{ color: 'warning.main' }} />
                  <Typography sx={{ color: '#FFFFFF', fontSize: 13, fontWeight: 800, lineHeight: 1 }}>
                    {item.rating.toFixed(1)}
                  </Typography>
                </Stack>
              )}

              <Box
                data-anime-badge="format"
                sx={{
                  px: 1.5,
                  py: 0.7,
                  borderRadius: 999,
                  bgcolor: 'primary.main',
                  border: `1px solid ${varAlpha(theme.vars.palette.primary.mainChannel, 0.85)}`,
                  color: '#FFFFFF',
                  fontSize: 11,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  lineHeight: 1,
                  letterSpacing: 0.5,
                }}
              >
                {item.format || 'TV'}
              </Box>

              {item.availableEpisodes > 0 && (
                <Box
                  data-anime-badge="episodes"
                  sx={{
                    px: 1.5,
                    py: 0.7,
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.22)',
                    bgcolor: 'rgba(0,0,0,0.62)',
                    backdropFilter: 'blur(8px)',
                    color: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 1,
                  }}
                >
                  {item.availableEpisodes} EP
                </Box>
              )}

              {item.seasonYear && (
                <Box
                  data-anime-badge="year"
                  sx={{
                    px: 1.5,
                    py: 0.7,
                    borderRadius: 999,
                    border: '1px solid rgba(255,255,255,0.22)',
                    bgcolor: 'rgba(0,0,0,0.62)',
                    backdropFilter: 'blur(8px)',
                    color: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 1,
                  }}
                >
                  {String(item.seasonYear)}
                </Box>
              )}
            </Stack>
          </m.div>

          <m.div variants={contentItemVariants}>
            <Typography
              variant="h1"
              sx={{
                color: 'common.white',
                maxWidth: 680,
                textShadow: '0 4px 14px rgba(0,0,0,0.55)',
                fontSize: { xs: '1.75rem', sm: '2.3rem', md: '2.9rem', lg: '3.35rem' },
                lineHeight: 1.1,
                fontWeight: 800,
              }}
            >
              {item.title}
            </Typography>
          </m.div>

          {!!item.genres?.length && (
            <m.div variants={contentItemVariants}>
              <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                {item.genres.slice(0, 4).map((g) => (
                  <Typography
                    key={g}
                    variant="caption"
                    sx={{
                      color: 'grey.300',
                      px: 1,
                      py: 0.35,
                      borderRadius: 1,
                      bgcolor: 'rgba(255,255,255,0.08)',
                      fontWeight: 600,
                    }}
                  >
                    {g}
                  </Typography>
                ))}
              </Stack>
            </m.div>
          )}

          {item.description && (
            <m.div variants={contentItemVariants}>
              <Typography
                variant="body2"
                sx={{
                  color: 'grey.300',
                  maxWidth: 580,
                  display: '-webkit-box',
                  WebkitLineClamp: { xs: 2, md: 3 },
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  lineHeight: 1.55,
                }}
              >
                {item.description}
              </Typography>
            </m.div>
          )}

          <m.div variants={contentItemVariants}>
            <Stack direction="row" spacing={1.5} sx={{ pt: 0.5 }}>
              <Button
                component={RouterLink}
                href={`${paths.animeDetails(item.id)}?ep=1`}
                variant="contained"
                color="primary"
                size="large"
                startIcon={<Iconify icon="solar:play-bold" width={20} />}
                sx={{
                  px: 3,
                  fontWeight: 700,
                  borderRadius: 999,
                }}
              >
                Watch Now
              </Button>
              <Button
                component={RouterLink}
                href={paths.animeDetails(item.id)}
                variant="outlined"
                size="large"
                startIcon={<Iconify icon="solar:info-circle-bold" width={20} />}
                sx={{
                  px: 2.5,
                  borderRadius: 999,
                  color: 'common.white',
                  borderColor: 'rgba(255,255,255,0.28)',
                  bgcolor: 'rgba(255,255,255,0.08)',
                  backdropFilter: 'blur(8px)',
                  '&:hover': {
                    borderColor: 'common.white',
                    bgcolor: 'rgba(255,255,255,0.16)',
                  },
                }}
              >
                Episodes & Info
              </Button>
            </Stack>
          </m.div>
        </m.div>
      </Stack>
    </Box>
  );
}
