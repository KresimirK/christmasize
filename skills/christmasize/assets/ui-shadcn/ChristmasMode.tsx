import { useEffect } from 'react';

import { mountChristmasOverlay } from '../overlay';
import { effectsOn } from '../store';
import { BlizzardBar } from './BlizzardBar';
import { ChristmasWelcome } from './ChristmasWelcome';
import { useChristmas } from './useChristmas';

/**
 * Mount this once, anywhere inside the app that is always on screen (the root layout).
 * It draws nothing itself: it starts the overlay, shows the one-time welcome and, during a
 * blizzard, the bar that ends it. The Christmas mode button goes in the top bar separately
 * (see ChristmasModeMenu).
 */
export function ChristmasMode() {
  useEffect(() => mountChristmasOverlay(), []);
  const state = useChristmas();
  return (
    <>
      <ChristmasWelcome />
      {effectsOn(state) && state.blizzard ? <BlizzardBar cleared={state.blizzardCleared} /> : null}
    </>
  );
}
