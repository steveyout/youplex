'use client';

import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';

import { varAlpha } from '@/theme/styles';

// ----------------------------------------------------------------------

export function BackgroundGradient() {
  const theme = useTheme();

  const { primary, secondary, info } = theme.vars.palette;

  return (
    <Box
      aria-hidden
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: -1,
        overflow: 'hidden',
        pointerEvents: 'none',
        contain: 'strict',
        transform: 'translate3d(0, 0, 0)',
      }}
    >
      <Box
        className="youplex-aurora"
        sx={{
          top: '-12%',
          left: '-8%',
          width: { xs: 340, sm: 460, md: 640 },
          height: { xs: 340, sm: 460, md: 640 },
          filter: 'none',
          animation: 'none',
          transform: 'translate3d(0, 0, 0)',
          background: `radial-gradient(circle at 50% 50%, ${varAlpha(
            primary.mainChannel,
            0.22
          )} 0%, ${varAlpha(primary.mainChannel, 0.06)} 48%, transparent 72%)`,
        }}
      />

      <Box
        className="youplex-aurora"
        sx={{
          top: '18%',
          right: '-14%',
          width: { xs: 380, sm: 520, md: 720 },
          height: { xs: 380, sm: 520, md: 720 },
          filter: 'none',
          animation: 'none',
          transform: 'translate3d(0, 0, 0)',
          background: `radial-gradient(circle at 50% 50%, ${varAlpha(
            secondary.mainChannel,
            0.16
          )} 0%, ${varAlpha(secondary.mainChannel, 0.05)} 48%, transparent 72%)`,
        }}
      />

      <Box
        className="youplex-aurora"
        sx={{
          bottom: '-18%',
          left: '16%',
          width: { xs: 380, sm: 540, md: 700 },
          height: { xs: 380, sm: 540, md: 700 },
          filter: 'none',
          animation: 'none',
          transform: 'translate3d(0, 0, 0)',
          background: `radial-gradient(circle at 50% 50%, ${varAlpha(
            info.mainChannel,
            0.12
          )} 0%, ${varAlpha(info.mainChannel, 0.03)} 48%, transparent 72%)`,
        }}
      />
    </Box>
  );
}

export default BackgroundGradient;
