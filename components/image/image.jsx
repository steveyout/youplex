import { forwardRef } from 'react';

import Box from '@mui/material/Box';
import { styled } from '@mui/material/styles';

import { imageClasses } from './classes';

// ----------------------------------------------------------------------

const ImageWrapper = styled(Box)({
  overflow: 'hidden',
  position: 'relative',
  verticalAlign: 'bottom',
  display: 'inline-block',
  [`& .${imageClasses.wrapper}`]: {
    width: '100%',
    height: '100%',
    verticalAlign: 'bottom',
    backgroundSize: 'cover !important',
  },
});

const Overlay = styled('span')({
  top: 0,
  left: 0,
  zIndex: 1,
  width: '100%',
  height: '100%',
  position: 'absolute',
});

// ----------------------------------------------------------------------

export const Image = forwardRef(
  (
    {
      ratio,
      disabledEffect = false,
      alt,
      src,
      visibleByDefault,
      wrapperClassName,
      slotProps,
      sx,
      delayTime,
      threshold,
      beforeLoad,
      delayMethod,
      placeholder,
      wrapperProps,
      scrollPosition,
      effect,
      useIntersectionObserver,
      ...other
    },
    ref
  ) => {
    const isEager = Boolean(visibleByDefault);

    return (
      <ImageWrapper
        ref={ref}
        component="span"
        className={imageClasses.root}
        sx={{ ...(!!ratio && { width: 1 }), ...sx }}
        {...other}
      >
        {slotProps?.overlay && <Overlay className={imageClasses.overlay} sx={slotProps?.overlay} />}

        <Box
          component="img"
          alt={alt || ''}
          src={src || '/assets/placeholder.jpg'}
          loading={isEager ? 'eager' : 'lazy'}
          decoding="async"
          fetchPriority={isEager ? 'high' : 'low'}
          className={wrapperClassName || imageClasses.wrapper}
          sx={{
            display: 'block',
            width: 1,
            height: 1,
            objectFit: 'cover',
            verticalAlign: 'bottom',
            ...(ratio ? { aspectRatio: ratio } : {}),
          }}
        />
      </ImageWrapper>
    );
  }
);
