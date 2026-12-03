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

  useEffect(() => {
    setMounted(true);
    try {
      if (typeof window !== 'undefined' && !sessionStorage.getItem(SESSION_BURST_KEY)) {
        sessionStorage.setItem(SESSION_BURST_KEY, '1');
        setShowBurst(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  if (!mounted) return null;

  // Keep embedded and full-screen video playback unobstructed
  if (pathname?.startsWith('/embed') || pathname?.endsWith('/play')) {
    return null;
  }

  return (
    <ChristmasEffects
      snowflakeCount={90}
      showText={false}
      fireworks={showBurst}
    />
  );
}
