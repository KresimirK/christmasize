/**
 * Finds every surface on the page that snow can settle on, and keeps each one's pile.
 *
 * A ledge is the top edge of something visible: a word (shaped to the tops of its letters,
 * so snow sits lower on an "o" than on an "l"), a button, a card, an input, an icon. The
 * page is read a little at a time so a busy screen never stalls, and each ledge follows its
 * element as the page scrolls or animates. A pile belongs to its element: it comes back when
 * the element scrolls back into view, and falls when the element is removed.
 */

import { christmasConfig } from '../config';
import { alphaOf, isLifted } from './lift';

export interface Clip {
  l: number;
  t: number;
  r: number;
  b: number;
}

export type LedgeKind = 'text' | 'box' | 'ground';

export interface Ledge {
  /** The element or text node the pile belongs to, and which word of it. */
  key: object;
  sub: number;
  kind: LedgeKind;
  /** The element whose movement the ledge follows, and where it was when measured. */
  anchor: Element | null;
  ax: number;
  ay: number;
  aw: number;
  x: number;
  y: number;
  w: number;
  cell: number;
  n: number;
  /** Snow depth per column, in px. */
  h: Float32Array;
  /** The depth that is drawn: it rises to `h` gradually, so snow never pops into view. */
  shown: Float32Array;
  /** How far below `y` the surface starts in each column (the tops of letters). */
  base: Float32Array | null;
  /** Columns hidden under something else (an open menu over part of a card), or null. */
  mask: Uint8Array | null;
  /** How steep a pile can get before it slides. */
  slope: number;
  clip: Clip;
  dirty: boolean;
  sum: number;
  spillL: number;
  spillR: number;
}

const MAX_LEDGES = 1800;
const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'CANVAS',
  'VIDEO',
  'IFRAME',
  'OPTION',
  'BR',
  'WBR',
  'HEAD',
]);
const WORD = /\S+/g;

function resample(from: Float32Array, n: number): Float32Array {
  const out = new Float32Array(n);
  if (!from.length) return out;
  const scale = from.length / n;
  // Keeps the amount of snow the same when a ledge changes width.
  for (let i = 0; i < n; i++) out[i] = from[Math.min(from.length - 1, Math.floor(i * scale))];
  return out;
}

interface Frame {
  el: Element;
  clip: Clip;
  bg: string;
  box: Element;
  /** How see-through everything above this element has made it, 1 = solid. */
  opacity: number;
}

export class LedgeScanner {
  ledges: Ledge[] = [];
  /** Called with a ledge whose element has left the page, so its snow can fall. */
  onDrop: (ledge: Ledge) => void = () => undefined;

  private index = new Map<object, Map<number, Ledge>>();
  private memory = new WeakMap<object, Map<number, Float32Array>>();
  private anchors: { el: Element; list: Ledge[] }[] = [];
  private running: Generator<void> | null = null;
  private wanted = true;
  private lastDone = 0;
  private observer: MutationObserver;
  private range = document.createRange();
  private glyphCanvas = document.createElement('canvas');
  private glyphCtx: CanvasRenderingContext2D;
  private profiles = new Map<string, Float32Array>();

  constructor(private ignore: Element) {
    this.glyphCanvas.width = 2048;
    this.glyphCanvas.height = 256;
    const glyphCtx = this.glyphCanvas.getContext('2d', { willReadFrequently: true });
    if (!glyphCtx) throw new Error('Christmas mode: no 2D canvas to measure letters with.');
    this.glyphCtx = glyphCtx;
    this.observer = new MutationObserver(() => {
      this.wanted = true;
    });
    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'data-state', 'open'],
    });
    window.addEventListener('scroll', this.request, { capture: true, passive: true });
    window.addEventListener('resize', this.request);
    // A dialog that fades in changes nothing in the page's markup, so listen for it landing.
    document.addEventListener('animationend', this.request, true);
    document.addEventListener('transitionend', this.request, true);
  }

  request = () => {
    this.wanted = true;
  };

  dispose() {
    this.observer.disconnect();
    window.removeEventListener('scroll', this.request, { capture: true });
    window.removeEventListener('resize', this.request);
    document.removeEventListener('animationend', this.request, true);
    document.removeEventListener('transitionend', this.request, true);
  }

  /** Reads a slice of the page; call once a frame. */
  tick(now: number, budgetMs: number) {
    // Read again every couple of seconds regardless, for anything the signals above miss.
    if (now - this.lastDone > 2000) this.wanted = true;
    if (!this.running && this.wanted && now - this.lastDone > 120) {
      this.wanted = false;
      this.running = this.scan();
    }
    if (!this.running) return;
    const start = performance.now();
    while (performance.now() - start < budgetMs) {
      if (this.running.next().done) {
        this.running = null;
        this.lastDone = now;
        break;
      }
    }
  }

  /** Moves every ledge to where its element is now. */
  reposition() {
    for (const anchor of this.anchors) {
      if (!anchor.el.isConnected) {
        this.wanted = true;
        continue;
      }
      const rect = anchor.el.getBoundingClientRect();
      for (const ledge of anchor.list) {
        ledge.x += rect.left - ledge.ax;
        ledge.y += rect.top - ledge.ay;
        ledge.ax = rect.left;
        ledge.ay = rect.top;
        if (Math.abs(rect.width - ledge.aw) > 1) this.wanted = true;
      }
    }
  }

  private visibleAt(el: Element, x: number, y: number) {
    const px = Math.min(window.innerWidth - 2, Math.max(1, x));
    const py = Math.min(window.innerHeight - 2, Math.max(1, y));
    const hit = document.elementFromPoint(px, py);
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
  }

  /** The top of each letter of a word, per 2px column, measured from the top of its line box. */
  private profile(style: CSSStyleDeclaration, word: string, width: number): Float32Array {
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const key = `${font}|${style.letterSpacing}|${word}|${Math.round(width)}`;
    const cached = this.profiles.get(key);
    if (cached) return cached;
    if (this.profiles.size > 6000) this.profiles.clear();

    const ctx = this.glyphCtx;
    ctx.font = font;
    ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    ctx.textBaseline = 'alphabetic';
    const metrics = ctx.measureText(word);
    const fontSize = Number.parseFloat(style.fontSize);
    const ascent = Math.min(250, Math.ceil(metrics.fontBoundingBoxAscent || fontSize * 0.9));
    const drawn = Math.min(2046, Math.max(1, Math.ceil(metrics.width) + 2));
    ctx.clearRect(0, 0, drawn, ascent + 2);
    ctx.fillText(word, 0, ascent);
    const pixels = ctx.getImageData(0, 0, drawn, ascent + 1).data;

    const n = Math.max(1, Math.ceil(width / 2));
    const out = new Float32Array(n);
    const scale = metrics.width > 0 ? metrics.width / width : 1;
    let any = false;
    for (let c = 0; c < n; c++) {
      const x0 = Math.min(drawn - 1, Math.floor(c * 2 * scale));
      const x1 = Math.min(drawn - 1, Math.ceil((c * 2 + 2) * scale));
      let top = -1;
      for (let y = 0; y <= ascent && top < 0; y++) {
        for (let x = x0; x <= x1; x++) {
          if (pixels[(y * drawn + x) * 4 + 3] > 90) {
            top = y;
            break;
          }
        }
      }
      out[c] = top;
      if (top >= 0) any = true;
    }
    // A column with no ink (the gap beside an "i") takes the lower of its neighbours.
    if (!any) out.fill(ascent - fontSize * 0.5);
    else {
      for (let c = 0; c < n; c++) {
        if (out[c] >= 0) continue;
        let left = c - 1;
        while (left >= 0 && out[left] < 0) left--;
        let right = c + 1;
        while (right < n && out[right] < 0) right++;
        const a = left >= 0 ? out[left] : -1;
        const b = right < n ? out[right] : -1;
        out[c] = Math.max(a, b);
      }
    }
    this.profiles.set(key, out);
    return out;
  }

  private *scan(): Generator<void> {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const found: Ledge[] = [];
    const stack: Frame[] = [
      {
        el: document.body,
        clip: { l: 0, t: 0, r: W, b: H },
        bg: '',
        box: document.body,
        opacity: 1,
      },
    ];
    let steps = 0;

    const add = (
      key: object,
      sub: number,
      kind: LedgeKind,
      anchor: Element,
      anchorRect: DOMRect,
      x: number,
      y: number,
      w: number,
      base: Float32Array | null,
      clip: Clip,
      mask: Uint8Array | null = null
    ) => {
      const cell = 2;
      found.push({
        key,
        sub,
        kind,
        anchor,
        ax: anchorRect.left,
        ay: anchorRect.top,
        aw: anchorRect.width,
        x,
        y,
        w,
        cell,
        n: base ? base.length : Math.max(1, Math.ceil(w / cell)),
        h: new Float32Array(0),
        shown: new Float32Array(0),
        base,
        mask,
        slope: kind === 'text' ? 0.45 : 0.7,
        clip,
        dirty: true,
        sum: 0,
        spillL: 0,
        spillR: 0,
      });
    };

    while (stack.length && found.length < MAX_LEDGES) {
      const frame = stack.pop();
      if (!frame) break;
      const { el, clip, bg, box, opacity: inherited } = frame;
      if (++steps % 20 === 0) yield;
      if (el === this.ignore || SKIP_TAGS.has(el.tagName) || !el.isConnected) continue;

      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || +style.opacity < 0.15) {
        continue;
      }
      // A faded element (the back cards of an illustration) is too faint to hold snow:
      // a pile on it would look like it floats beside what you can actually see.
      const opacity = inherited * +style.opacity;
      const solid = opacity >= 0.75;
      const rect = el.getBoundingClientRect();
      const isSvg = el.tagName === 'svg';
      const hasBox = style.display !== 'contents';
      const anchor = hasBox ? el : box;
      const anchorRect = hasBox ? rect : box.getBoundingClientRect();
      let childClip = clip;
      let childBg = bg;
      const lifted = hasBox && isLifted(el, style);

      if (hasBox) {
        if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
          childClip = {
            l: Math.max(clip.l, rect.left),
            t: Math.max(clip.t, rect.top),
            r: Math.min(clip.r, rect.right),
            b: Math.min(clip.b, rect.bottom),
          };
          if (childClip.r - childClip.l < 2 || childClip.b - childClip.t < 2) continue;
        }

        const bgAlpha = alphaOf(style.backgroundColor);
        const filled = bgAlpha > 0.08 && style.backgroundColor !== bg;
        if (bgAlpha > 0.5) childBg = style.backgroundColor;
        const bordered =
          Number.parseFloat(style.borderTopWidth) >= 1 &&
          style.borderTopStyle !== 'none' &&
          alphaOf(style.borderTopColor) > 0.08;
        const isShape = filled || bordered || lifted || el.tagName === 'IMG' || isSvg;
        const onScreen =
          rect.top > 3 &&
          rect.top < H &&
          rect.right > 0 &&
          rect.left < W &&
          rect.top >= clip.t - 1 &&
          rect.top <= clip.b;
        const coversPage = rect.width > W * 0.97 && rect.height > H * 0.85;

        if (solid && isShape && onScreen && !coversPage && rect.width >= 10 && rect.height >= 5) {
          // A line icon's drawing starts a little inside its box; a filled mark (a logo)
          // reaches its edge, so its snow sits on top of it. A rounded corner holds no snow.
          const lineIcon = isSvg && el.matches(christmasConfig.lineIconSelector);
          const radius = Math.min(
            Number.parseFloat(style.borderTopLeftRadius) || 0,
            rect.height / 2,
            rect.width / 2
          );
          const insetX = isSvg ? rect.width * (lineIcon ? 0.14 : 0.2) : radius * 0.35;
          const insetY = lineIcon ? rect.height * 0.12 : 0;
          const x = rect.left + insetX;
          const w = rect.width - insetX * 2;
          const y = rect.top + insetY;
          if (!isSvg || rect.width <= 96) {
            // Checked every few px along the edge: something in front may cover only part of
            // it, and the pile has to stop exactly where that begins.
            const samples = Math.min(140, Math.max(2, Math.round(w / 8)));
            const columns = Math.max(1, Math.ceil(w / 2));
            let mask: Uint8Array | null = null;
            let shown = 0;
            for (let sample = 0; sample < samples; sample++) {
              if (this.visibleAt(el, x + ((sample + 0.5) * w) / samples, y + 2)) {
                shown++;
                continue;
              }
              mask ??= new Uint8Array(columns).fill(1);
              mask.fill(
                0,
                Math.floor((sample * columns) / samples),
                Math.ceil(((sample + 1) * columns) / samples)
              );
            }
            if (shown) add(el, 0, 'box', anchor, anchorRect, x, y, w, null, clip, mask);
          }
        }
      }
      // A dialog or menu floats in front of the snow: its top edge catches it, its inside stays clear.
      if (isSvg || lifted) continue;

      const fontSize = Number.parseFloat(style.fontSize);
      const readable = solid && fontSize >= 9 && alphaOf(style.color) > 0.15;
      for (let child = el.lastChild; child; child = child.previousSibling) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          stack.push({
            el: child as Element,
            clip: childClip,
            bg: childBg,
            box: anchor,
            opacity,
          });
          continue;
        }
        if (child.nodeType !== Node.TEXT_NODE || !readable) continue;
        const text = child as Text;
        const data = text.data;
        if (!/\S/.test(data)) continue;
        this.range.selectNodeContents(text);
        const whole = this.range.getBoundingClientRect();
        if (
          whole.width < 2 ||
          whole.bottom < childClip.t ||
          whole.top > childClip.b ||
          whole.right < childClip.l ||
          whole.left > childClip.r
        ) {
          continue;
        }
        WORD.lastIndex = 0;
        let match: RegExpExecArray | null;
        let sub = 0;
        for (
          match = WORD.exec(data);
          match && found.length < MAX_LEDGES;
          match = WORD.exec(data)
        ) {
          const wordIndex = sub++;
          if (++steps % 20 === 0) yield;
          if (!text.isConnected || text.data !== data) break;
          this.range.setStart(text, match.index);
          this.range.setEnd(text, match.index + match[0].length);
          const r = this.range.getClientRects()[0];
          if (
            !r ||
            r.width < 3 ||
            r.top < 3 ||
            r.top < childClip.t - 2 ||
            r.top > childClip.b ||
            r.right < childClip.l ||
            r.left > childClip.r
          ) {
            continue;
          }
          if (!this.visibleAt(el, r.left + r.width / 2, r.top + r.height / 2)) continue;
          let word = match[0];
          if (style.textTransform === 'uppercase') word = word.toUpperCase();
          else if (style.textTransform === 'lowercase') word = word.toLowerCase();
          else if (style.textTransform === 'capitalize') {
            word = word.charAt(0).toUpperCase() + word.slice(1);
          }
          const base = this.profile(style, word, r.width);
          add(text, wordIndex, 'text', anchor, anchorRect, r.left, r.top, r.width, base, childClip);
        }
      }
    }

    this.commit(found);
  }

  private commit(found: Ledge[]) {
    const next = new Map<object, Map<number, Ledge>>();
    const kept = new Set<Ledge>();
    const list: Ledge[] = [];

    for (const fresh of found) {
      const old = this.index.get(fresh.key)?.get(fresh.sub);
      let ledge: Ledge;
      if (old) {
        ledge = old;
        if (old.n !== fresh.n) {
          old.h = resample(old.h, fresh.n);
          old.shown = resample(old.shown, fresh.n);
        }
        old.anchor = fresh.anchor;
        old.ax = fresh.ax;
        old.ay = fresh.ay;
        old.aw = fresh.aw;
        old.x = fresh.x;
        old.y = fresh.y;
        old.w = fresh.w;
        old.n = fresh.n;
        old.base = fresh.base;
        old.mask = fresh.mask;
        old.clip = fresh.clip;
        kept.add(old);
      } else {
        ledge = fresh;
        const subs = this.memory.get(fresh.key);
        const remembered = subs?.get(fresh.sub);
        // Taken back out: once this pile is cleared, an old copy must not bring it back.
        subs?.delete(fresh.sub);
        ledge.h = remembered ? resample(remembered, fresh.n) : new Float32Array(fresh.n);
        // Drawn from nothing: a pile coming back into view grows in, it does not appear.
        ledge.shown = new Float32Array(fresh.n);
      }
      let subs = next.get(ledge.key);
      if (!subs) {
        subs = new Map();
        next.set(ledge.key, subs);
      }
      subs.set(ledge.sub, ledge);
      list.push(ledge);
    }

    for (const old of this.ledges) {
      if (kept.has(old) || old.sum < 0.5) continue;
      if ((old.key as Node).isConnected) {
        // Still on the page, only hidden or scrolled away: keep its pile for when it returns.
        let subs = this.memory.get(old.key);
        if (!subs) {
          subs = new Map();
          this.memory.set(old.key, subs);
        }
        subs.set(old.sub, old.h);
      } else {
        this.onDrop(old);
      }
    }

    this.index = next;
    this.ledges = list;
    const byAnchor = new Map<Element, Ledge[]>();
    for (const ledge of list) {
      if (!ledge.anchor) continue;
      const group = byAnchor.get(ledge.anchor);
      if (group) group.push(ledge);
      else byAnchor.set(ledge.anchor, [ledge]);
    }
    this.anchors = [...byAnchor].map(([el, group]) => ({ el, list: group }));
    // The page may have moved while it was being read.
    this.reposition();
  }

  /** Forgets the snow kept for elements out of view, so a sweep clears it too. */
  forget() {
    this.memory = new WeakMap();
  }

  /** Every ledge whose element sits inside `el` (a pressed button and what it holds). */
  within(el: Element): Ledge[] {
    return this.ledges.filter(ledge => ledge.anchor && el.contains(ledge.anchor));
  }
}
