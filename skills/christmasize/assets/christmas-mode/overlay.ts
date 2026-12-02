/**
 * Puts Christmas mode on the page: one see-through canvas over the whole window, the
 * scene that draws on it, and the blizzard. Call `mountChristmasOverlay()` once when the
 * app starts; it follows the store and the theme from then on, and the function it
 * returns takes everything away again.
 *
 * Nothing is loaded or added to the page until the mode is on and the welcome has been
 * closed. The canvas never takes a click, and sits in the browser's top layer so it is in
 * front of every menu and dialog.
 */
import { startBlizzard, type Blizzard } from './blizzard';
import { christmasConfig } from './config';
import type { ChristmasEngine } from './engine';
import type { Weather } from './engine/snow';
import { christmasStore, effectsOn, snowLevelFor } from './store';
import { christmasTheme, type Theme } from './theme';

/** How long the whole layer takes to fade in, and out again when the mode is switched off. */
const FADE_MS = 500;

interface Scene {
  canvas: HTMLCanvasElement;
  engine: ChristmasEngine | null;
  cancelled: boolean;
}

interface Applied {
  snow: Weather;
  piling: boolean;
  decorations: boolean;
  lights: boolean;
  ornaments: number;
  theme: Theme;
}

function makeCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-christmas-canvas', '');
  // The top layer: in front of everything on the page, whatever its z-index.
  canvas.setAttribute('popover', 'manual');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    maxWidth: 'none',
    maxHeight: 'none',
    margin: '0',
    padding: '0',
    border: '0',
    overflow: 'hidden',
    background: 'transparent',
    pointerEvents: 'none',
    zIndex: String(christmasConfig.zIndex),
    // Starts see-through and fades in; fades out again before it is taken away.
    opacity: '0',
    transition: `opacity ${FADE_MS}ms ease-out`,
  });
  return canvas;
}

export function mountChristmasOverlay(): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let scene: Scene | null = null;
  let storm: Blizzard | null = null;
  let applied: Applied | null = null;
  let sweeps = christmasStore.getState().sweeps;
  // On when the page loaded: the snow and decorations are simply there, with no entrance.
  let restored = effectsOn(christmasStore.getState());

  const wanted = (): Applied => {
    const state = christmasStore.getState();
    const theme = christmasTheme.get();
    return {
      snow: state.blizzard ? 'blizzard' : snowLevelFor(state.snow),
      piling: state.piling,
      decorations: state.decorations,
      lights: state.lights,
      ornaments: state.ornaments,
      theme,
    };
  };

  const open = () => {
    const canvas = makeCanvas();
    document.body.appendChild(canvas);
    try {
      canvas.showPopover?.();
    } catch {
      // No top layer here: the canvas stays where its z-index puts it.
    }
    const mine: Scene = { canvas, engine: null, cancelled: false };
    scene = mine;
    void import('./engine')
      .then(({ createChristmasEngine }) => {
        if (mine.cancelled) return;
        const engine = createChristmasEngine(canvas);
        mine.engine = engine;
        const now = wanted();
        engine.setTheme(now.theme);
        engine.setSnow(now.snow, restored);
        engine.setPiling(now.piling);
        engine.setDecorations(now.decorations, restored);
        engine.setLights(now.lights, restored);
        engine.setOrnaments(now.ornaments, restored);
        applied = now;
        restored = false;
        requestAnimationFrame(() => {
          canvas.style.opacity = '1';
        });
      })
      // No WebGL (an old machine, a locked-down browser): the app simply carries on without it.
      .catch(() => canvas.remove());
  };

  const close = () => {
    const mine = scene;
    if (!mine) return;
    scene = null;
    applied = null;
    mine.cancelled = true;
    mine.canvas.style.opacity = '0';
    window.setTimeout(() => {
      mine.engine?.dispose();
      mine.canvas.remove();
    }, FADE_MS);
  };

  const sync = () => {
    const state = christmasStore.getState();
    const on = effectsOn(state);
    if (on && !scene) open();
    else if (!on && scene) close();

    // The blizzard takes a copy of the page apart; ending it gives the page back.
    if (on && state.blizzard && !storm) storm = startBlizzard(christmasStore.markBlizzardCleared);
    else if (storm && !(on && state.blizzard)) {
      storm.stop();
      storm = null;
    }

    const engine = scene?.engine;
    if (engine && applied) {
      const now = wanted();
      if (now.theme !== applied.theme) engine.setTheme(now.theme);
      if (now.snow !== applied.snow) engine.setSnow(now.snow);
      if (now.piling !== applied.piling) engine.setPiling(now.piling);
      if (now.decorations !== applied.decorations) engine.setDecorations(now.decorations);
      if (now.lights !== applied.lights) engine.setLights(now.lights);
      if (now.ornaments !== applied.ornaments) engine.setOrnaments(now.ornaments);
      applied = now;
      if (state.sweeps !== sweeps) engine.sweepAll();
    }
    sweeps = state.sweeps;
  };

  const stopStore = christmasStore.subscribe(sync);
  const stopTheme = christmasTheme.subscribe(sync);
  sync();

  return () => {
    stopStore();
    stopTheme();
    storm?.stop();
    storm = null;
    close();
  };
}
