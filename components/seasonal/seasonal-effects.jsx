'use client';

import { useState, useEffect } from 'react';

import { Halloween } from '@/components/halloween';
import { ChristmasOverlay } from '@/components/christmas';

// ----------------------------------------------------------------------

function getActiveFestival() {
  const month = new Date().getMonth(); // 0-indexed: 9 = October, 11 = December
  if (month === 9) return 'halloween';
  if (month === 11) return 'christmas';
  return null;
}

export function SeasonalEffects() {
  const [festival, setFestival] = useState(null);

  useEffect(() => {
    setFestival(getActiveFestival());
  }, []);

  if (festival === 'halloween') {
    return <Halloween />;
  }

  if (festival === 'christmas') {
    return <ChristmasOverlay />;
  }

  return null;
}
