/**
 * React hooks over Christmas mode's store and theme. Both are plain subscribe/get stores,
 * so `useSyncExternalStore` is all it takes (React 18 and later).
 */
import { useSyncExternalStore } from 'react';

import { christmasStore, snowLevelFor, type ChristmasState, type SnowLevel } from '../store';
import { christmasTheme, type Theme } from '../theme';

/** Christmas mode's settings; the component re-renders when any of them changes. */
export function useChristmas(): ChristmasState {
  return useSyncExternalStore(
    christmasStore.subscribe,
    christmasStore.getState,
    christmasStore.getServerState
  );
}

const serverTheme = (): Theme => 'light';

export function useChristmasTheme(): Theme {
  return useSyncExternalStore(christmasTheme.subscribe, christmasTheme.get, serverTheme);
}

/** The snow level in use: the person's choice, or Light until they make one. */
export function useSnowLevel(): SnowLevel {
  return snowLevelFor(useChristmas().snow);
}
