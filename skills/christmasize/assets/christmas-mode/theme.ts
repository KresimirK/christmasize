/**
 * Whether the page is light or dark. The snow, the ice and the garland's glow are tuned
 * for each, so the scene needs to know, and needs to hear when it changes.
 *
 * Unless the config supplies `getTheme`, it is read from the page: a dark or light marker
 * on `<html>` or `<body>` (see `darkSelector` and `lightSelector` in the config), otherwise
 * how dark the page background actually is.
 */
import { christmasConfig } from './config';

export type Theme = 'light' | 'dark';

let probe: CanvasRenderingContext2D | null | undefined;

/**
 * How bright a computed colour is, 0 (black) to 1 (white); null when it is see-through.
 * The browser paints the colour and the painted pixel is read back, so every way of
 * writing a colour works (rgb, hsl, oklch, color-mix, named colours).
 */
function brightness(colour: string): number | null {
  if (!colour || colour === 'transparent') return null;
  if (probe === undefined) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    probe = canvas.getContext('2d', { willReadFrequently: true });
  }
  if (!probe) return null;
  probe.clearRect(0, 0, 1, 1);
  // A colour the canvas cannot read leaves the fill as it was: start from a marker to tell.
  probe.fillStyle = '#010203';
  probe.fillStyle = colour;
  if (probe.fillStyle === '#010203' && !/^(#010203|rgb\(1, 2, 3\))$/i.test(colour)) return null;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
  if (a < 128) return null;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function detect(): Theme {
  const html = document.documentElement;
  const body = document.body;
  for (const el of [html, body]) {
    if (el?.matches(christmasConfig.darkSelector)) return 'dark';
  }
  for (const el of [html, body]) {
    if (el?.matches(christmasConfig.lightSelector)) return 'light';
  }
  for (const el of [body, html]) {
    if (!el) continue;
    const level = brightness(getComputedStyle(el).backgroundColor);
    if (level !== null) return level < 0.4 ? 'dark' : 'light';
  }
  // No background of its own: the page is drawn on the browser's white canvas.
  return 'light';
}

export function readTheme(): Theme {
  if (typeof document === 'undefined') return 'light';
  return christmasConfig.getTheme ? christmasConfig.getTheme() : detect();
}

let current: Theme | null = null;
const listeners = new Set<() => void>();
let stopWatching: (() => void) | null = null;

/** Reads the theme again and tells whoever is listening if it changed. */
export function refreshTheme() {
  const next = readTheme();
  if (next === current) return;
  current = next;
  for (const listener of [...listeners]) listener();
}

function watch(): () => void {
  const observer = new MutationObserver(refreshTheme);
  // Any attribute: apps mark their theme in their own way (data-coreui-theme, data-color-scheme...).
  const options = { attributes: true };
  observer.observe(document.documentElement, options);
  if (document.body) observer.observe(document.body, options);
  const scheme = window.matchMedia('(prefers-color-scheme: dark)');
  scheme.addEventListener('change', refreshTheme);
  return () => {
    observer.disconnect();
    scheme.removeEventListener('change', refreshTheme);
  };
}

export const christmasTheme = {
  get(): Theme {
    current ??= readTheme();
    return current;
  },
  /** Calls `listener` when the theme changes; returns the function that stops it. */
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    if (!stopWatching && typeof window !== 'undefined') {
      refreshTheme();
      stopWatching = watch();
    }
    return () => {
      listeners.delete(listener);
      if (!listeners.size && stopWatching) {
        stopWatching();
        stopWatching = null;
        // Not watched any more, so the next read looks at the page again.
        current = null;
      }
    };
  },
};
