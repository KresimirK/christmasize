/**
 * What the blizzard does to the page: it takes it apart.
 *
 * The live app is never touched. A copy of it (a snapshot) is laid over it, and the copy is
 * what comes to pieces: small things first (icons, labels, buttons), then the rows and
 * cards they sat in, then the panels, big cards cracking into shards as they go. Each piece
 * shakes in place, tears loose and is either carried off by the wind (light ones) or drops
 * to the bottom of the window (heavy ones) and is dragged along it off the screen; the cursor
 * can push them about on the way. Nothing stays: whatever is left at the end goes in one
 * last gust, and then the screen is empty. Switching the blizzard off removes the copy and
 * the app is there underneath, exactly as it was.
 *
 * A piece that tears loose is a copy of its element placed where the element was (fixed to
 * the window, so nothing clips it); the element itself is hidden but keeps its room, so the
 * rest of the page does not shift as it empties.
 */

import { christmasConfig } from './config';
import { addRules } from './engine/sheet';

export interface Blizzard {
  /** Takes the copy away and gives the app back. */
  stop(): void;
}

type Part = HTMLElement | SVGElement;

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

interface Piece {
  source: Part;
  /** The copy that flies; null until it tears loose, and for pieces that only vanish. */
  node: Part | null;
  /** The card or panel it sits in, which goes after it. */
  shell: Piece | null;
  flies: boolean;
  /** Seconds into the blizzard at which it tears loose. */
  at: number;
  /** For a card or panel: when the last thing in it goes. */
  latest: number;
  left: number;
  top: number;
  w: number;
  h: number;
  /** Its centre now, and where that started. */
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  /** 1 for a scrap the wind carries off, towards 0 for a slab that just drops. */
  light: number;
  /** Seconds of rattling left before it lets go, and how long that was to begin with. */
  hold: number;
  held: number;
  phase: number;
  still: number;
  grounded: boolean;
  state: 'waiting' | 'loose' | 'gone';
  /** A card or panel (it goes once what was in it has gone), not a single control or label. */
  isShell: boolean;
  /** For a shard of a broken card: the outline it was cut along, and the point it turns about. */
  clip: string | null;
  origin: string | null;
}

/** Things that tear off whole, however much is inside them. */
const WHOLE =
  'button, a, input, textarea, select, img, svg, canvas, video, td, th, label, [role="button"], [role="switch"], [role="checkbox"], [role="tab"]';
const MOST_PIECES = 420;
const MOST_SHELLS = 140;
const GRAVITY = 1100;
const CURSOR = 26;
const FLYER = 'data-blizzard-piece';
/** Seconds a piece shakes in place, harder and harder, before it tears loose. */
const WARN = 0.9;
/** A card at least this big (in square px) breaks into shards as it tears loose, instead of leaving whole. */
const BREAKS = 26000;
/** Every shard is a whole copy of its card: past this many copied elements, cards leave whole. */
const MOST_SHARD_ELEMENTS = 6000;

/** How see-through a computed colour is: 0 for none at all. */
function alphaOf(colour: string): number {
  if (!colour || colour === 'transparent') return 0;
  const slash = colour.lastIndexOf('/');
  if (slash > -1) return Number.parseFloat(colour.slice(slash + 1)) || 0;
  if (colour.startsWith('rgba')) return Number.parseFloat(colour.slice(colour.lastIndexOf(',') + 1)) || 0;
  return 1;
}

/** Has a background, a border or a shadow of its own: something to see once it is empty. */
function paints(style: CSSStyleDeclaration): boolean {
  return (
    alphaOf(style.backgroundColor) > 0.03 ||
    style.backgroundImage !== 'none' ||
    style.boxShadow !== 'none' ||
    (Number.parseFloat(style.borderTopWidth) > 0 && alphaOf(style.borderTopColor) > 0.05) ||
    (Number.parseFloat(style.borderBottomWidth) > 0 && alphaOf(style.borderBottomColor) > 0.05) ||
    (Number.parseFloat(style.borderLeftWidth) > 0 && alphaOf(style.borderLeftColor) > 0.05) ||
    (Number.parseFloat(style.borderRightWidth) > 0 && alphaOf(style.borderRightColor) > 0.05)
  );
}

function hasText(el: Element): boolean {
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return true;
  }
  return false;
}

/** The wind, in px a second: the same gale the snow is flying in, building over the first seconds. */
function windAt(time: number): number {
  const gale = 780 + Math.sin(time * 0.8) * 260 + Math.sin(time * 2.3 + 1) * 140;
  return gale * Math.min(1, 0.5 + time / 4);
}

/** Elements that load something of their own when they are put on a page. */
const EMBEDDED = new Set(['IFRAME', 'FRAME', 'EMBED', 'OBJECT', 'VIDEO', 'AUDIO', 'PORTAL']);

/**
 * What stands in for an embedded element in the copy: a box of the same size and colour
 * that loads nothing; for a video, the frame it is showing, where the browser allows that.
 */
function stillOf(real: Element, copy: Element): HTMLElement {
  const box = real.getBoundingClientRect();
  const look = getComputedStyle(real);
  let still: HTMLElement = document.createElement('div');
  if (real instanceof HTMLVideoElement && box.width > 0 && box.height > 0) {
    const frame = document.createElement('canvas');
    frame.width = Math.round(box.width);
    frame.height = Math.round(box.height);
    try {
      frame.getContext('2d')?.drawImage(real, 0, 0, frame.width, frame.height);
    } catch {
      // A video from elsewhere cannot be read: the box stays plain.
    }
    still = frame;
  }
  const classes = copy.getAttribute('class');
  if (classes) still.setAttribute('class', classes);
  Object.assign(still.style, {
    display: look.display === 'inline' ? 'inline-block' : look.display,
    width: `${box.width}px`,
    height: `${box.height}px`,
    backgroundColor: look.backgroundColor,
    borderRadius: look.borderRadius,
  });
  return still;
}

/**
 * What the page gives the app root by its id or by where it sits (`#root { display: flex }`,
 * `body > div { ... }`) does not follow a copy, so the ones that shape it are carried over.
 */
const ROOT_STYLES = [
  'display',
  'flex-direction',
  'flex-wrap',
  'align-items',
  'align-content',
  'justify-content',
  'justify-items',
  'gap',
  'grid-template-columns',
  'grid-template-rows',
  'grid-template-areas',
  'grid-auto-flow',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'line-height',
  'letter-spacing',
  'text-align',
  'background-color',
  'background-image',
  'overflow-x',
  'overflow-y',
];

/** A copy of the app as it looks now, laid over it: the layer that covers the window, and the copy in it. */
function takeSnapshot(app: HTMLElement): { layer: HTMLElement; snapshot: HTMLElement } {
  const place = app.getBoundingClientRect();
  const live = getComputedStyle(app);
  // Copied in a page of its own that runs nothing, so the app's own custom elements are not
  // started up again in the copy (they stand in as stills below).
  const blank = document.implementation.createHTMLDocument('');
  const snapshot = blank.importNode(app, true);
  snapshot.removeAttribute('id');
  for (const name of ROOT_STYLES) snapshot.style.setProperty(name, live.getPropertyValue(name));
  Object.assign(snapshot.style, {
    position: 'absolute',
    left: `${place.left}px`,
    top: `${place.top}px`,
    width: `${place.width}px`,
    height: `${place.height}px`,
    minWidth: '0',
    minHeight: '0',
    maxWidth: 'none',
    maxHeight: 'none',
    margin: '0',
    boxSizing: 'border-box',
  });
  const layer = document.createElement('div');
  layer.setAttribute('data-blizzard', '');
  layer.setAttribute('aria-hidden', 'true');
  layer.inert = true;
  const page = getComputedStyle(document.body).backgroundColor;
  const backdrop =
    alphaOf(page) > 0 ? page : getComputedStyle(document.documentElement).backgroundColor;
  Object.assign(layer.style, {
    position: 'fixed',
    inset: '0',
    overflow: 'hidden',
    zIndex: String(christmasConfig.zIndex),
    // A page with no colour of its own is drawn on the browser's canvas colour.
    background: alphaOf(backdrop) > 0 ? backdrop : 'Canvas',
  });
  layer.appendChild(snapshot);

  // What a copy does not carry over: how far things are scrolled, what is typed, what is drawn.
  const from = app.querySelectorAll('*');
  const to = snapshot.querySelectorAll('*');
  const scrolled: [Element, number, number][] = [];
  const embedded: [Element, Element][] = [];
  for (let i = 0; i < from.length; i++) {
    const real = from[i];
    const copy = to[i];
    // Inline handlers (onload, onerror...) would run in the copy: the copy only has to look right.
    for (const name of copy.getAttributeNames()) {
      if (name.toLowerCase().startsWith('on')) copy.removeAttribute(name);
    }
    if (real.scrollTop || real.scrollLeft) scrolled.push([copy, real.scrollTop, real.scrollLeft]);
    if (real instanceof HTMLCanvasElement && copy instanceof HTMLCanvasElement) {
      try {
        copy.getContext('2d')?.drawImage(real, 0, 0);
      } catch {
        // A canvas that cannot be read (a 3D one, or one with a foreign image) stays blank.
      }
    } else if (EMBEDDED.has(real.tagName) || customElements.get(real.localName)) {
      embedded.push([real, copy]);
    } else if (
      (real instanceof HTMLInputElement && copy instanceof HTMLInputElement && real.type !== 'file') ||
      (real instanceof HTMLTextAreaElement && copy instanceof HTMLTextAreaElement)
    ) {
      try {
        copy.value = real.value;
      } catch {
        // A value the copy will not take stays as the page wrote it.
      }
    }
  }
  // Embedded pages, plug-ins, media and the app's custom elements are not copied: the copy
  // would load them again or run their code. A still stands in their place, the same size,
  // before the copy is ever put on the page.
  for (const [real, copy] of embedded) copy.replaceWith(stillOf(real, copy));
  // Straight after the app, so anything added to the page later (the bar that ends this) is above it.
  app.after(layer);
  for (const [copy, top, left] of scrolled) {
    copy.scrollTop = top;
    copy.scrollLeft = left;
  }
  return { layer, snapshot };
}

export function startBlizzard(onCleared?: () => void): Blizzard {
  const app = document.querySelector<HTMLElement>(christmasConfig.appRootSelector);
  // The copy is laid over the page beside the app root, so the root has to be inside the body.
  if (!app || app === document.body || app === document.documentElement) {
    return { stop: () => undefined };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const wasInert = app.inert;
  // A copy starts its entrance animations again; here everything is already where it ends up.
  const removeStillRules = addRules(
    '[data-blizzard] *, [data-blizzard] *::before, [data-blizzard] *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition: none !important; will-change: auto !important; }'
  );
  const { layer, snapshot } = takeSnapshot(app);
  app.inert = true;

  // ── What comes off, and in what order ─────────────────────────────────────
  const bits: Piece[] = [];
  const shells: Piece[] = [];
  const piece = (source: Part, rect: DOMRect, shell: Piece | null): Piece => ({
    source,
    node: null,
    shell,
    flies: true,
    at: 0,
    latest: 0,
    left: rect.left,
    top: rect.top,
    w: rect.width,
    h: rect.height,
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
    ox: rect.left + rect.width / 2,
    oy: rect.top + rect.height / 2,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
    light: 1 / (1 + (rect.width * rect.height) / 9000),
    hold: 0,
    held: 0,
    phase: Math.random() * Math.PI * 2,
    still: 0,
    grounded: false,
    state: 'waiting',
    isShell: false,
    clip: null,
    origin: null,
  });

  const collect = (parent: Element, shell: Piece | null, clip: Box) => {
    for (const child of Array.from(parent.children)) {
      if (!(child instanceof HTMLElement || child instanceof SVGElement)) continue;
      if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT') continue;
      const style = getComputedStyle(child);
      if (
        style.display === 'none' ||
        style.visibility !== 'visible' ||
        Number(style.opacity) < 0.05
      ) {
        continue;
      }
      const rect = child.getBoundingClientRect();
      const empty = rect.width < 2 || rect.height < 2;
      const whole = child.matches(WHOLE) || hasText(child);
      const leaf = child.childElementCount === 0;
      if (!empty) {
        const seenW = Math.min(rect.right, clip.r) - Math.max(rect.left, clip.l);
        const seenH = Math.min(rect.bottom, clip.b) - Math.max(rect.top, clip.t);
        // Scrolled out of sight, or off the window: it was never there to blow away.
        if (seenW <= 0 || seenH <= 0) continue;
        if (whole || leaf) {
          // Partly hidden too (a label cut short by its box): whatever shows has to go.
          if (whole || paints(style)) bits.push(piece(child, rect, shell));
          continue;
        }
      } else if (whole || leaf) {
        continue;
      }
      let within = shell;
      // The page's own backdrop stays: there has to be something for it all to fall off.
      if (!empty && paints(style) && rect.width * rect.height < width * height * 0.9) {
        within = piece(child, rect, shell);
        shells.push(within);
      }
      const clips = !empty && (style.overflowX !== 'visible' || style.overflowY !== 'visible');
      collect(
        child,
        within,
        clips
          ? {
              l: Math.max(clip.l, rect.left),
              t: Math.max(clip.t, rect.top),
              r: Math.min(clip.r, rect.right),
              b: Math.min(clip.b, rect.bottom),
            }
          : clip
      );
    }
  };
  collect(snapshot, null, { l: 0, t: 0, r: width, b: height });

  // Small things go first, and it starts slowly: a few at a time, then faster and faster.
  const order = bits
    .map(bit => ({ bit, key: Math.sqrt(bit.w * bit.h) * (0.4 + Math.random() * 1.2) }))
    .sort((a, b) => a.key - b.key)
    .map(entry => entry.bit);
  order.forEach((bit, index) => {
    // The first things go almost at once, and plenty of them, so the storm is felt straight away.
    bit.at = 0.4 + 20 * (index / Math.max(1, order.length)) ** 1.3;
    if (bit.shell) bit.shell.latest = Math.max(bit.shell.latest, bit.at);
  });
  // On a very full page some only vanish when their turn comes, so the rest can fly.
  if (order.length > MOST_PIECES) {
    const keep = order.length / MOST_PIECES;
    order.forEach((bit, index) => {
      bit.flies = Math.floor(index / keep) !== Math.floor((index - 1) / keep);
    });
  }
  // A card goes once it is empty; a panel once its cards have gone.
  for (let i = shells.length - 1; i >= 0; i--) {
    const shell = shells[i];
    shell.isShell = true;
    shell.at = Math.max(shell.latest + 0.4 + Math.random(), 3 + Math.random() * 3);
    if (shell.shell) shell.shell.latest = Math.max(shell.shell.latest, shell.at);
  }
  if (shells.length > MOST_SHELLS) {
    const smallest = [...shells].sort((a, b) => b.w * b.h - a.w * a.h).slice(MOST_SHELLS);
    for (const shell of smallest) shell.flies = false;
  }
  const waiting = [...order, ...shells].sort((a, b) => a.at - b.at);
  const loose: Piece[] = [];
  let shardElementsLeft = MOST_SHARD_ELEMENTS;

  /** Tears a piece off: a copy of it takes its place and the original is hidden. */
  const release = (item: Piece) => {
    item.state = 'loose';
    const { source } = item;
    if (!source.isConnected) {
      item.state = 'gone';
      return;
    }
    shaking.delete(item);
    source.style.transform = '';
    const shards = item.flies && item.isShell && item.w * item.h >= BREAKS ? shardsOf(item) : [];
    const cost = shards.length * (source.getElementsByTagName('*').length + 1);
    if (shards.length && cost <= shardElementsLeft) {
      // A big card breaks up as it goes: it cracks into shards, and each flies on its own.
      shardElementsLeft -= cost;
      for (const shard of shards) loose.push(launch(shard));
    } else if (item.flies) {
      loose.push(launch(item));
    } else {
      item.state = 'gone';
    }
    source.style.visibility = 'hidden';
  };

  /**
   * Whatever is still showing once everything planned has gone: things the first look passed
   * over. Taken whole, so nothing is left behind on the screen.
   */
  const leftovers = (): Piece[] => {
    const found: Piece[] = [];
    const walk = (parent: Element) => {
      for (const child of Array.from(parent.children)) {
        if (!(child instanceof HTMLElement || child instanceof SVGElement)) continue;
        if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT' || child.hasAttribute(FLYER)) {
          continue;
        }
        const style = getComputedStyle(child);
        if (style.display === 'none' || Number(style.opacity) < 0.05) continue;
        const rect = child.getBoundingClientRect();
        const onScreen =
          rect.right > 0 && rect.left < width && rect.bottom > 0 && rect.top < height;
        const shows =
          style.visibility === 'visible' &&
          rect.width >= 2 &&
          rect.height >= 2 &&
          (child.matches(WHOLE) || hasText(child) || paints(style));
        if (onScreen && shows && rect.width * rect.height < width * height * 0.9) {
          const item = piece(child, rect, null);
          item.isShell = paints(style) && !child.matches(WHOLE) && !hasText(child);
          item.flies = found.length < MOST_PIECES;
          found.push(item);
          continue;
        }
        walk(child);
      }
    };
    walk(snapshot);
    return found;
  };

  /** Cuts a card into irregular shards along a jittered grid, so they fit together exactly. */
  const shardsOf = (item: Piece): Piece[] => {
    const cols = Math.max(2, Math.min(4, Math.round(item.w / 170)));
    const rows = Math.max(2, Math.min(4, Math.round(item.h / 150)));
    const cellW = item.w / cols;
    const cellH = item.h / rows;
    const corner: [number, number][][] = [];
    for (let r = 0; r <= rows; r++) {
      corner.push([]);
      for (let c = 0; c <= cols; c++) {
        const inside = r > 0 && r < rows && c > 0 && c < cols;
        const edgeX = c > 0 && c < cols;
        const edgeY = r > 0 && r < rows;
        corner[r].push([
          c * cellW + (inside || edgeX ? (Math.random() - 0.5) * cellW * 0.5 : 0),
          r * cellH + (inside || edgeY ? (Math.random() - 0.5) * cellH * 0.5 : 0),
        ]);
      }
    }
    const shards: Piece[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const points = [corner[r][c], corner[r][c + 1], corner[r + 1][c + 1], corner[r + 1][c]];
        const xs = points.map(point => point[0]);
        const ys = points.map(point => point[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const w = Math.max(...xs) - Math.min(...xs);
        const h = Math.max(...ys) - Math.min(...ys);
        shards.push({
          ...item,
          w,
          h,
          x: item.left + cx,
          y: item.top + cy,
          ox: item.left + cx,
          oy: item.top + cy,
          light: 1 / (1 + (w * h) / 9000),
          phase: Math.random() * Math.PI * 2,
          clip: `polygon(${points.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(', ')})`,
          origin: `${cx.toFixed(1)}px ${cy.toFixed(1)}px`,
          node: null,
        });
      }
    }
    return shards;
  };

  /** A copy of the piece (or of its card, cut to a shard) laid exactly over it, ready to fly. */
  const launch = (item: Piece): Piece => {
    const { source } = item;
    {
      const node = source.cloneNode(true) as Part;
      // A copy of a canvas is blank: draw what it shows (charts, video stills) into the copy.
      const drawn = source instanceof HTMLCanvasElement ? [source] : Array.from(source.querySelectorAll('canvas'));
      const blankCanvases = node instanceof HTMLCanvasElement ? [node] : Array.from(node.querySelectorAll('canvas'));
      drawn.forEach((canvas, index) => {
        try {
          blankCanvases[index]?.getContext('2d')?.drawImage(canvas, 0, 0);
        } catch {
          // One that cannot be read stays blank.
        }
      });
      // The pieces already torn out of it are flying on their own.
      for (const flown of Array.from(node.querySelectorAll(`[${FLYER}]`))) flown.remove();
      node.setAttribute(FLYER, '');
      const layoutW = source instanceof HTMLElement ? source.offsetWidth || item.w : item.w;
      const layoutH = source instanceof HTMLElement ? source.offsetHeight || item.h : item.h;
      Object.assign(node.style, {
        position: 'fixed',
        left: '0px',
        top: '0px',
        right: 'auto',
        bottom: 'auto',
        width: `${layoutW}px`,
        height: `${layoutH}px`,
        minWidth: '0',
        minHeight: '0',
        maxWidth: 'none',
        maxHeight: 'none',
        margin: '0',
        boxSizing: 'border-box',
        transform: 'none',
        transformOrigin: item.origin ?? 'center',
        clipPath: item.clip ?? 'none',
        visibility: 'visible',
        zIndex: String(christmasConfig.zIndex),
      });
      source.after(node);
      // Wherever "fixed" measures from here, put it exactly over the original.
      const placed = node.getBoundingClientRect();
      node.style.left = `${item.left - placed.left}px`;
      node.style.top = `${item.top - placed.top}px`;
      item.node = node;
      item.state = 'loose';
      // It has already shaken in place (WARN): one last strain, and it goes.
      item.held = 0.12 + Math.random() * 0.2;
      item.hold = item.held;
    }
    return item;
  };

  // ── The cursor ───────────────────────────────────────────────────────────
  const pointer = { x: -999, y: -999, lastX: -999, lastY: -999, vx: 0, vy: 0 };
  const onMove = (event: PointerEvent) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  };
  window.addEventListener('pointermove', onMove, { capture: true, passive: true });

  const letGo = (item: Piece, wind: number) => {
    item.hold = 0;
    // Torn off sideways, the way the wind is going: nothing hops up first.
    item.vx = wind * (0.45 + 0.55 * item.light);
    item.vy = 0;
    item.spin = (Math.random() - 0.5) * 4 * (0.3 + item.light);
  };

  const move = (item: Piece, dt: number, time: number, wind: number) => {
    const node = item.node;
    if (!node) return;

    if (item.hold > 0) {
      // Straining downwind and rattling, harder and harder, before it lets go.
      item.hold -= dt;
      const shake = 1 - Math.max(0, item.hold) / item.held;
      item.angle = Math.sin(time * 38 + item.phase) * 0.05 * shake * (0.4 + item.light);
      item.x =
        item.ox +
        shake * shake * 14 * (0.3 + item.light) +
        Math.sin(time * 31 + item.phase) * 3 * shake;
      if (item.hold <= 0) letGo(item, wind);
    } else {
      // How much the wind has hold of it: a scrap goes straight off sideways, a label is
      // thrown a long way before it comes down, a card is dragged along as it falls.
      const carry = item.light * item.light;
      // Once it is lying on the floor the wind only moves the lightest scraps.
      if (!item.grounded || carry > 0.6) item.vx += (wind - item.vx) * (0.5 + 3 * carry) * dt;
      // A scrap wavers a little on the wind, but nothing is ever lifted.
      const waver = Math.sin(time * 2.7 + item.phase) * 140 * carry;
      item.vy += (GRAVITY * (1 - 0.82 * carry) - waver) * dt;
      item.vy *= Math.exp(-0.4 * carry * dt);
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.angle += item.spin * dt;
      item.spin *= Math.exp(-0.5 * dt);
    }

    // The cursor is a solid thing: it knocks loose what is rattling and shoves what it meets.
    const cos = Math.cos(item.angle);
    const sin = Math.sin(item.angle);
    const dx = pointer.x - item.x;
    const dy = pointer.y - item.y;
    const localX = dx * cos + dy * sin;
    const localY = -dx * sin + dy * cos;
    const nearX = Math.max(-item.w / 2, Math.min(item.w / 2, localX));
    const nearY = Math.max(-item.h / 2, Math.min(item.h / 2, localY));
    const gapX = localX - nearX;
    const gapY = localY - nearY;
    const gap = Math.hypot(gapX, gapY);
    if (gap < CURSOR) {
      const inside = gap < 0.01;
      const size = inside ? Math.hypot(localX, localY) || 1 : gap;
      const nx = ((inside ? localX : gapX) / size) * cos - ((inside ? localY : gapY) / size) * sin;
      const ny = ((inside ? localX : gapX) / size) * sin + ((inside ? localY : gapY) / size) * cos;
      const closing = (item.vx - pointer.vx) * nx + (item.vy - pointer.vy) * ny;
      if (closing > 0) {
        if (item.hold > 0) letGo(item, wind);
        item.vx -= closing * nx * 1.25;
        item.vy -= closing * ny * 1.25;
        const twist = (nearX * ny - nearY * nx) * closing * 0.00004;
        item.spin = Math.max(-12, Math.min(12, item.spin - twist));
        item.grounded = false;
        item.still = 0;
      }
      if (!inside && item.hold <= 0) {
        item.x -= nx * (CURSOR - gap) * 0.5;
        item.y -= ny * (CURSOR - gap) * 0.5;
      }
    }

    if (item.hold <= 0) {
      // The floor.
      const half = (Math.abs(sin) * item.w + Math.abs(cos) * item.h) / 2;
      const floor = height - half;
      item.grounded = item.y >= floor;
      if (item.grounded) {
        item.y = floor;
        if (item.vy > 0) item.vy = item.vy > 140 ? -item.vy * 0.22 : 0;
        // Nothing stays: the wind drags whatever lands along the floor and off the screen,
        // the heavy pieces slowly, the light ones quickly.
        const slide = wind * (0.3 + 0.55 * item.light);
        item.vx += (slide - item.vx) * 1.4 * dt;
        // It comes to lie on its longer side.
        const upright = item.h > item.w * 1.3 ? Math.PI / 2 : 0;
        const flat = Math.round((item.angle - upright) / Math.PI) * Math.PI + upright;
        item.angle += (flat - item.angle) * Math.min(1, dt * 5);
        item.spin *= Math.exp(-6 * dt);
      }
      const reach = Math.max(item.w, item.h);
      if (item.x - reach > width + 60 || item.x + reach < -60 || item.y - reach > height + 200) {
        node.remove();
        item.node = null;
        item.state = 'gone';
        return;
      }
    }
    node.style.transform = `translate3d(${item.x - item.ox}px, ${item.y - item.oy}px, 0) rotate(${item.angle}rad)`;
  };

  let raf = 0;
  let last = performance.now();
  let time = 0;
  let next = 0;
  let warned = 0;
  let swept = false;
  const shaking = new Set<Piece>();
  let emptyFor = 0;
  let cleared = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden || dt <= 0) return;
    time += dt;

    const speed = Math.hypot(
      (pointer.x - pointer.lastX) / dt || 0,
      (pointer.y - pointer.lastY) / dt || 0
    );
    // No previous position yet: no speed. Otherwise capped, so one jumpy frame is not a hurricane.
    let scale = speed > 3200 ? 3200 / speed : 1;
    if (pointer.lastX < -900) scale = 0;
    pointer.vx = ((pointer.x - pointer.lastX) / dt) * scale;
    pointer.vy = ((pointer.y - pointer.lastY) / dt) * scale;
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;

    // What is about to go shakes in place first, harder and harder.
    for (; warned < waiting.length && waiting[warned].at - WARN <= time; warned++) {
      if (waiting[warned].state === 'waiting') shaking.add(waiting[warned]);
    }
    for (const item of shaking) {
      const k = Math.min(1, Math.max(0, 1 - (item.at - time) / WARN));
      const amp = k * k * (0.5 + item.light);
      // Big things tremble, small ones rattle.
      const size = item.isShell ? 0.5 : 1;
      item.source.style.transform = `translate(${(Math.sin(time * 47 + item.phase) * 2.6 * amp * size).toFixed(2)}px, ${(Math.sin(time * 39 + item.phase * 1.7) * 1.4 * amp * size).toFixed(2)}px) rotate(${(Math.sin(time * 33 + item.phase) * 0.025 * amp * size).toFixed(4)}rad)`;
    }

    // A handful at most each frame, so a crowded moment never stalls the storm.
    for (let released = 0; next < waiting.length && waiting[next].at <= time; next++) {
      if (released++ > 5) break;
      release(waiting[next]);
    }
    // Everything planned has been torn off: anything still showing goes too, in one last gust.
    if (!swept && next >= waiting.length) {
      swept = true;
      const rest = leftovers();
      rest.forEach((item, index) => {
        item.at = time + 0.2 + Math.min(2.5, index * 0.02);
      });
      waiting.push(...rest.sort((a, b) => a.at - b.at));
    }
    // The screen is empty: a moment for the last of it to clear, then say so.
    if (!cleared && swept && next >= waiting.length && (loose.length === 0 || emptyFor > 12)) {
      emptyFor += dt;
      if (emptyFor > 1.5) {
        cleared = true;
        onCleared?.();
      }
    }
    const wind = windAt(time);
    for (let i = loose.length - 1; i >= 0; i--) {
      move(loose[i], dt, time, wind);
      if (loose[i].state === 'gone') loose.splice(i, 1);
    }
  };
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove, { capture: true });
      app.inert = wasInert;
      layer.style.transition = 'opacity 350ms ease-out';
      layer.style.opacity = '0';
      window.setTimeout(() => {
        layer.remove();
        removeStillRules();
      }, 380);
    },
  };
}
