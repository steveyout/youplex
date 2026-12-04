'use client';

import 'react-christmas-effects/dist/index.css';

import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { ChristmasEffects } from 'react-christmas-effects';

// ----------------------------------------------------------------------

const SESSION_BURST_KEY = 'youplex_xmas_burst_v1';

export function ChristmasOverlay() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [showBurst, setShowBurst] = useState(false);
  const [snowCount, setSnowCount] = useState(32);
  const [pageVisible, setPageVisible] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    setMounted(true);

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motionQuery?.matches) {
      setReducedMotion(true);
    }
    setSnowCount(window.innerWidth < 768 ? 18 : 32);

    const onVisibilityChange = () => {
      setPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    try {
      if (!sessionStorage.getItem(SESSION_BURST_KEY)) {
        sessionStorage.setItem(SESSION_BURST_KEY, '1');
        setShowBurst(true);
      }
    } catch {
      // ignore storage errors
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  if (!mounted || reducedMotion || !pageVisible) return null;

  // Keep embedded and full-screen video playback unobstructed
  if (pathname?.startsWith('/embed') || pathname?.endsWith('/play')) {
    return null;
  }

  return (
    <ChristmasEffects
      snowflakeCount={snowCount}
      showText={false}
      fireworks={showBurst}
    />
  );
}
