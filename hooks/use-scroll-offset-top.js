'use client';

import { useRef, useMemo, useState, useEffect } from 'react';

// ----------------------------------------------------------------------

export function useScrollOffSetTop(top = 0) {
  const elementRef = useRef(null);
  const [offsetTop, setOffsetTop] = useState(false);

  useEffect(() => {
    let frameId = null;

    const updateOffset = () => {
      frameId = null;
      const nextOffset = elementRef.current
        ? Math.round(elementRef.current.getBoundingClientRect().top) < top
        : (window.scrollY || document.documentElement?.scrollTop || 0) > top;

      setOffsetTop((prev) => (prev !== nextOffset ? nextOffset : prev));
    };

    const onScroll = () => {
      if (frameId === null) {
        frameId = window.requestAnimationFrame(updateOffset);
      }
    };

    updateOffset();
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [top]);

  return useMemo(() => ({ elementRef, offsetTop }), [offsetTop]);
}
