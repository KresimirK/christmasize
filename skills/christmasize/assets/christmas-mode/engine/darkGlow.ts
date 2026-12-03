/**
 * The light the string of bulbs throws on a dark page.
 *
 * On a white page the WebGL wash (decorations.ts) tints the page and looks right. On a dark page
 * light has to be added to what is behind it, and the scene's canvas cannot do that: it is a
 * see-through layer, so light with no coverage of its own breaks everything drawn over it. So
 * on a dark page the glow is a layer of its own, under the scene and over the app, that
 * brightens what is behind it as light does (screen blending: black leaves the page as it is).
 *
 * It is lit in wide pools, each in one of the bulbs' own colours in turn, brightening and
 * dimming with the bulbs above it. (The bulbs alternate colours every 40px, so blurring their
 * light together gives a muddy brown, never their colours.) Each pool fades from its centre
 * along a gaussian to exactly nothing at its rim, in the same colour all the way (fading
 * towards a different colour, such as transparent black, greys the edge), and neighbouring
 * pools overlap, so no edge or shape shows.
 */
import { christmasConfig, christmasPalette } from '../config';

/** How far apart the pools are, in px. */
const POOL = 260;
/** How far down the page the light reaches, in px. */
const REACH = 300;
/** How strong a pool is at its brightest, 0 to 1. */
const STRENGTH = 0.62;

/** Stops for a gaussian that eases to exactly zero at the rim, in the pool's own colour. */
function poolGradient(hex: string): string {
  const stops: string[] = [];
  for (let step = 0; step <= 12; step++) {
    const r = step / 12;
    const strength = Math.exp(-r * r * 3.2) * (1 - r * r) * (1 - r * r);
    const alpha = Math.round(strength * 255)
      .toString(16)
      .padStart(2, '0');
    stops.push(`${hex}${alpha} ${Math.round(r * 100)}%`);
  }
  return `radial-gradient(closest-side, ${stops.join(', ')})`;
}

export class DarkGlow {
  private root = document.createElement('div');
  private pools: { el: HTMLDivElement; centre: number }[] = [];
  private shown = false;

  constructor() {
    this.root.setAttribute('aria-hidden', 'true');
    Object.assign(this.root.style, {
      position: 'fixed',
      left: '0',
      right: '0',
      top: '0',
      height: `${REACH}px`,
      overflow: 'hidden',
      pointerEvents: 'none',
      // Over the app and its sticky headers, under menus and dialogs, which cover it.
      zIndex: String(christmasConfig.glowZIndex),
      mixBlendMode: 'screen',
      display: 'none',
    });
    document.body.appendChild(this.root);
  }

  /** Lays the pools out across the window, in the bulbs' colours in turn. */
  layout(width: number) {
    this.root.replaceChildren();
    this.pools = [];
    const colours = christmasPalette.bulbs;
    const count = Math.ceil(width / POOL) + 1;
    for (let k = 0; k < count; k++) {
      const centre = (k + 0.5) * POOL;
      const el = document.createElement('div');
      Object.assign(el.style, {
        position: 'absolute',
        left: `${centre - POOL * 1.1}px`,
        top: `${-REACH}px`,
        width: `${POOL * 2.2}px`,
        height: `${REACH * 2}px`,
        background: poolGradient(colours[k % colours.length]),
        opacity: '0',
      });
      this.root.appendChild(el);
      this.pools.push({ el, centre });
    }
  }

  /** On a dark page only. */
  setShown(shown: boolean) {
    this.shown = shown;
    this.root.style.display = shown ? 'block' : 'none';
  }

  /**
   * How bright each pool is this frame: the bulbs within it, averaged. `bulbs` are their
   * positions across the window and how brightly each shines (0 off, about 1 fully on).
   */
  update(bulbs: { x: number; shining: number }[]) {
    if (!this.shown) return;
    for (const pool of this.pools) {
      let sum = 0;
      let count = 0;
      for (const bulb of bulbs) {
        if (Math.abs(bulb.x - pool.centre) > POOL * 0.6) continue;
        sum += Math.min(1, bulb.shining);
        count++;
      }
      const level = count ? (sum / count) * STRENGTH : 0;
      pool.el.style.opacity = level.toFixed(3);
    }
  }

  dispose() {
    this.root.remove();
  }
}
