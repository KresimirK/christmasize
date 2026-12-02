/**
 * The snow: flakes falling through real depth (far ones small and slow, near ones large
 * and out of focus), the piles they build on every ledge, and the loose snow that falls
 * when a pile is swept, shaken off or slides over an edge.
 */
import * as THREE from 'three';

import { christmasPalette } from '../config';
import type { Ledge } from './ledges';
import { LIFT_GLSL, liftUniforms } from './lift';
import { uniform } from './uniform';

export interface SnowFrame {
  dt: number;
  time: number;
  width: number;
  height: number;
  /** Distance from the camera to the page, in px. */
  focus: number;
  pointer: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** 0 = not sweeping; up to 1 = the broom at full strength (Shift, or a very fast mouse). */
    sweep: number;
    /** Shift is held: show where the broom is. */
    broom: boolean;
  };
  ledges: Ledge[];
}

const MAX_FLAKES = 6400;
const MAX_PUFFS = 2400;
const MAX_PILE_VERTS = 900_000;
/**
 * White flakes show far more on a dark page than pale ones on a white page, so the same
 * number looks like a much heavier fall there. Dark mode gets this share of each level's
 * flakes: Light is thinned the most, so it stays a light fall.
 */
const DARK_SHARE: Record<Weather, number> = { none: 1, light: 0.3, heavy: 0.4, blizzard: 0.75 };
/** How far the soft shadow round a pile reaches, in px (light theme only). */
const HALO = 4;
const BUCKET = 24;
const SWEEP_RADIUS = 34;

/** The snow levels a person can pick. */
export type SnowLevel = 'none' | 'light' | 'heavy';
/** What the sky is doing: one of the snow levels, or the blizzard that tears the page apart. */
export type Weather = SnowLevel | 'blizzard';

const LEVELS: Record<Weather, { count: number; speed: number; deposit: number; gust: number }> = {
  none: { count: 0, speed: 1, deposit: 0, gust: 0.5 },
  light: { count: 520, speed: 1, deposit: 30, gust: 0.6 },
  heavy: { count: 1250, speed: 1.15, deposit: 26, gust: 0.9 },
  // Thick, fast and sideways: nothing settles in it.
  blizzard: { count: 3600, speed: 2.5, deposit: 0, gust: 1 },
};

/** A hex colour as the three 0-1 numbers a shader takes, with no colour-space change. */
export function shaderColour(hex: string): THREE.Vector3 {
  const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return new THREE.Vector3(channel(1), channel(3), channel(5));
}

const FLAKE_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aKind;
  attribute float aRot;
  uniform float uDpr;
  uniform float uFocus;
  uniform float uBlur;
  varying float vSoft;
  varying float vAlpha;
  varying float vKind;
  varying float vRot;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = -mv.z;
    float scale = uFocus / dist;
    float core = aSize * scale;
    float blur = abs(dist - uFocus) / uFocus * mix(uBlur, 2.5, step(uFocus, dist));
    float r = core + blur;
    gl_PointSize = max(2.0, 2.0 * r * uDpr);
    vSoft = clamp(blur / r, 0.0, 1.0);
    float kept = (core * core) / (r * r);
    vAlpha = aAlpha * mix(1.0, 0.1 + 0.6 * kept, vSoft);
    vAlpha *= mix(0.45, 1.0, smoothstep(0.4, 1.0, scale));
    vKind = aKind;
    vRot = aRot;
  }
`;

const FLAKE_FRAGMENT = /* glsl */ `
  ${LIFT_GLSL}
  uniform vec3 uColour;
  uniform float uCore;
  uniform sampler2D uCrystal;
  varying float vSoft;
  varying float vAlpha;
  varying float vKind;
  varying float vRot;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    float a;
    if (vKind > 0.5) {
      float c = cos(vRot);
      float s = sin(vRot);
      vec2 q = mat2(c, -s, s, c) * p + 0.5;
      a = texture2D(uCrystal, q).a * step(d, 1.0);
    } else {
      // A clump of tiny crystals, not a disc: an uneven outline that turns as it falls, densest
      // in the middle and feathered at the edge. Out of focus it softens into a haze, never a
      // ring (a lens-style bright rim read as little circles on a white page).
      float ang = atan(p.y, p.x);
      float lobes = 1.0 + 0.17 * sin(3.0 * ang + vRot * 2.0) + 0.1 * sin(5.0 * ang - vRot * 3.0 + 1.3);
      float dd = d * mix(lobes, 1.0, vSoft * 0.7);
      float edge = mix(0.6, 1.0, vSoft);
      a = smoothstep(1.0, 1.0 - edge, dd);
      a *= 1.0 - 0.3 * smoothstep(0.0, 1.0, d);
    }
    if (a < 0.004) discard;
    vec3 colour = mix(uColour, vec3(1.0), uCore * (1.0 - smoothstep(0.0, 0.8, d)) * (1.0 - vKind));
    gl_FragColor = vec4(colour, a * vAlpha * (1.0 - liftCover(gl_FragCoord.xy)));
  }
`;

const PILE_VERTEX = /* glsl */ `
  // x: px below the pile's crest, y: how deep the pile is here, z: how steeply the crest rises.
  attribute vec3 aInfo;
  varying float vDepth;
  varying float vHeight;
  varying float vSlope;
  varying vec2 vPage;
  void main() {
    vDepth = aInfo.x;
    vHeight = aInfo.y;
    vSlope = aInfo.z;
    vPage = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Settled snow, shaded as a bank of powder rather than filled as a shape: a rounded lip
 * that catches the light, a face in soft shade below it, darker where it meets what it
 * lies on, lit from the upper left so every lump has a bright and a shaded side, and a
 * fine grain throughout. Its edge is soft and slightly ragged, never a drawn line.
 */
const PILE_FRAGMENT = /* glsl */ `
  ${LIFT_GLSL}
  uniform vec3 uBody;
  uniform vec3 uShade;
  uniform vec3 uCrest;
  uniform float uSparkle;
  uniform float uShadow;
  uniform float uFoot;
  uniform float uTime;
  varying float vDepth;
  varying float vHeight;
  varying float vSlope;
  varying vec2 vPage;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  void main() {
    float cover = 1.0 - liftCover(gl_FragCoord.xy);
    if (vDepth < 0.0) {
      // Above the crest, on a light page only: the faintest shadow behind the bank, so
      // white snow can be told from a white page without tinting the snow.
      float near = 1.0 + vDepth / ${HALO}.0;
      float halo = near * near * near * uShadow * 0.4 * smoothstep(0.0, 2.0, vHeight);
      gl_FragColor = vec4(uCrest, halo * cover);
      return;
    }
    float soft = noise(vPage * 0.85);
    float fine = hash(floor(vPage * 1.7));
    // Powder: the edge fades in over a couple of px and is a little uneven.
    float a = smoothstep(0.0, 1.9, vDepth + (soft - 0.5) * 1.5) * smoothstep(0.0, 1.5, vHeight);

    float lip = 1.0 - smoothstep(0.0, min(5.0, 1.5 + vHeight * 0.5), vDepth);
    float down = clamp(vDepth / max(vHeight, 6.0), 0.0, 1.0);
    float foot = smoothstep(max(vHeight - 3.5, vHeight * 0.45), vHeight + 0.5, vDepth);
    vec3 colour = mix(uBody, uShade, (1.0 - lip) * (0.4 + 0.6 * down));
    colour = mix(colour, uCrest, foot * uFoot);
    // Lit from the upper left: a slope facing the light brightens, one facing away shades.
    float lit = clamp(vSlope * 1.2, -1.0, 1.0);
    colour = mix(colour, lit > 0.0 ? uBody : mix(uShade, uCrest, 0.25), abs(lit) * 0.5 * (1.0 - foot));
    colour *= 1.0 + (fine - 0.5) * 0.028 + (soft - 0.5) * 0.035;

    // Below the foot of the bank: the shadow it throws on what it lies on.
    // Faint and feathered: a hint of weight, never a line under the pile.
    float below = vDepth - vHeight - 1.0;
    if (below > 0.0) {
      float fall = 1.0 - below / 5.0;
      colour = uCrest;
      a *= fall * fall * uShadow * 0.24;
    }
    // Ice crystals catching the light.
    float n = hash(floor(vPage / 2.5));
    float glint = step(0.982, n) * smoothstep(0.55, 1.0, sin(uTime * (1.2 + n * 3.0) + n * 60.0));
    colour += glint * uSparkle * (1.0 - foot);
    gl_FragColor = vec4(min(colour, vec3(1.0)), a * cover);
  }
`;

/** A six-armed snow crystal, drawn once and used for the large flakes in focus. */
function crystalTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Christmas mode: no 2D canvas to draw textures with.');
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = christmasPalette.snowDark.flake;
  ctx.lineCap = 'round';
  for (let arm = 0; arm < 6; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI) / 3);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -56);
    ctx.stroke();
    ctx.lineWidth = 4.5;
    for (const [at, length] of [
      [0.36, 19],
      [0.6, 15],
      [0.82, 9],
    ]) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -56 * at);
        ctx.lineTo(side * length * 0.87, -56 * at - length * 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

export class Snow {
  readonly group = new THREE.Group();
  private level: Weather = 'none';
  /** Off: snow falls past everything and nothing builds up. */
  private piling = true;

  // Falling flakes.
  private fx = new Float32Array(MAX_FLAKES);
  private fy = new Float32Array(MAX_FLAKES);
  private fz = new Float32Array(MAX_FLAKES);
  private fall = new Float32Array(MAX_FLAKES);
  private size = new Float32Array(MAX_FLAKES);
  private phase = new Float32Array(MAX_FLAKES);
  private sway = new Float32Array(MAX_FLAKES);
  private pushX = new Float32Array(MAX_FLAKES);
  private pushY = new Float32Array(MAX_FLAKES);
  private target = new Float32Array(MAX_FLAKES);
  private kind = new Uint8Array(MAX_FLAKES);
  private lands = new Uint8Array(MAX_FLAKES);
  private alive = new Uint8Array(MAX_FLAKES);
  private spin = new Float32Array(MAX_FLAKES);

  // Loose snow knocked off a pile.
  private px = new Float32Array(MAX_PUFFS);
  private py = new Float32Array(MAX_PUFFS);
  private pvx = new Float32Array(MAX_PUFFS);
  private pvy = new Float32Array(MAX_PUFFS);
  private psize = new Float32Array(MAX_PUFFS);
  private plife = new Float32Array(MAX_PUFFS);
  private pmass = new Float32Array(MAX_PUFFS);
  private puffs = 0;

  private ground: Ledge;
  private buckets: Ledge[][] = [];

  private points: THREE.Points;
  private pointPos: Float32Array;
  private pointSize: Float32Array;
  private pointAlpha: Float32Array;
  private pointKind: Float32Array;
  private pointRot: Float32Array;
  private flakeMaterial: THREE.ShaderMaterial;

  private piles: THREE.Mesh;
  private pilePos: Float32Array;
  private pileInfo: Float32Array;
  private pileMaterial: THREE.ShaderMaterial;

  private edges = new Float32Array(1024);
  private reach = new Float32Array(1024);
  private halo = false;
  private dark = false;
  /** Each flake's opacity: fades in when it starts, out when the snow is turned down. */
  private fade = new Float32Array(MAX_FLAKES);
  /** The sky is empty: the flakes about to start come down from above the window. */
  private starting = true;
  private ring: THREE.Mesh;
  private gustAt = 6;
  private gustUntil = 0;
  private gustForce = 0;
  /** How much snow the cursor brushed off this frame, and when it last brushed any off. */
  private brushed = 0;
  private brushedAt = -9;
  private wind = 0;

  constructor() {
    const total = MAX_FLAKES + MAX_PUFFS;
    this.pointPos = new Float32Array(total * 3);
    this.pointSize = new Float32Array(total);
    this.pointAlpha = new Float32Array(total);
    this.pointKind = new Float32Array(total);
    this.pointRot = new Float32Array(total);
    const flakeGeometry = new THREE.BufferGeometry();
    flakeGeometry.setAttribute('position', new THREE.BufferAttribute(this.pointPos, 3));
    flakeGeometry.setAttribute('aSize', new THREE.BufferAttribute(this.pointSize, 1));
    flakeGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.pointAlpha, 1));
    flakeGeometry.setAttribute('aKind', new THREE.BufferAttribute(this.pointKind, 1));
    flakeGeometry.setAttribute('aRot', new THREE.BufferAttribute(this.pointRot, 1));
    this.flakeMaterial = new THREE.ShaderMaterial({
      vertexShader: FLAKE_VERTEX,
      fragmentShader: FLAKE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uDpr: { value: 1 },
        uFocus: { value: 1000 },
        uBlur: { value: 26 },
        uColour: { value: new THREE.Vector3(1, 1, 1) },
        uCore: { value: 0 },
        ...liftUniforms,
        uCrystal: { value: crystalTexture() },
      },
    });
    this.points = new THREE.Points(flakeGeometry, this.flakeMaterial);
    this.points.frustumCulled = false;
    this.points.renderOrder = 30;

    this.pilePos = new Float32Array(MAX_PILE_VERTS * 3);
    this.pileInfo = new Float32Array(MAX_PILE_VERTS * 3);
    const pileGeometry = new THREE.BufferGeometry();
    pileGeometry.setAttribute('position', new THREE.BufferAttribute(this.pilePos, 3));
    pileGeometry.setAttribute('aInfo', new THREE.BufferAttribute(this.pileInfo, 3));
    this.pileMaterial = new THREE.ShaderMaterial({
      vertexShader: PILE_VERTEX,
      fragmentShader: PILE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: {
        uBody: { value: new THREE.Vector3(1, 1, 1) },
        uShade: { value: new THREE.Vector3(1, 1, 1) },
        uCrest: { value: new THREE.Vector3(1, 1, 1) },
        uSparkle: { value: 0.5 },
        uShadow: { value: 0 },
        uFoot: { value: 0.3 },
        ...liftUniforms,
        uTime: { value: 0 },
      },
    });
    this.piles = new THREE.Mesh(pileGeometry, this.pileMaterial);
    this.piles.frustumCulled = false;
    this.piles.renderOrder = 1;

    // Shows where the broom is while Shift is held.
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(SWEEP_RADIUS - 1.2, SWEEP_RADIUS, 64),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthTest: false })
    );
    this.ring.renderOrder = 40;

    this.group.add(this.piles, this.points, this.ring);
    this.ground = this.makeGround(window.innerWidth, window.innerHeight);
  }

  private makeGround(width: number, height: number): Ledge {
    const cell = 3;
    const n = Math.ceil(width / cell);
    return {
      key: this,
      sub: 0,
      kind: 'ground',
      anchor: null,
      ax: 0,
      ay: 0,
      aw: width,
      x: 0,
      y: height,
      w: width,
      cell,
      n,
      h: new Float32Array(n),
      shown: new Float32Array(n),
      base: null,
      mask: null,
      slope: 0.16,
      clip: { l: 0, t: 0, r: width, b: height + 4 },
      dirty: false,
      sum: 0,
      spillL: 0,
      spillR: 0,
    };
  }

  resize(width: number, height: number) {
    const old = this.ground;
    this.ground = this.makeGround(width, height);
    const scale = old.n / this.ground.n;
    for (let i = 0; i < this.ground.n; i++) {
      const from = Math.min(old.n - 1, Math.floor(i * scale));
      this.ground.h[i] = old.h[from];
      this.ground.shown[i] = old.shown[from];
    }
    this.ground.dirty = true;
  }

  /** `instant`: the snow is already falling, as on a page reloaded with it on. */
  setLevel(level: Weather, instant = false) {
    // An empty sky starts snowing from the top; more snow joins what is already falling.
    if (this.level === 'none') this.starting = !instant;
    // A level this version does not know (an old remembered value) falls back to Heavy.
    this.level = level in LEVELS ? level : 'heavy';
  }

  setTheme(theme: 'light' | 'dark', dpr: number) {
    const colours = theme === 'dark' ? christmasPalette.snowDark : christmasPalette.snowLight;
    uniform(this.flakeMaterial.uniforms, 'uColour').value = shaderColour(colours.flake);
    uniform(this.flakeMaterial.uniforms, 'uDpr').value = dpr;
    // No white heart in light mode: on a white page it made each flake read as a ring.
    uniform(this.flakeMaterial.uniforms, 'uCore').value = 0;
    const pile = this.pileMaterial.uniforms;
    uniform(pile, 'uBody').value = shaderColour(colours.body);
    uniform(pile, 'uShade').value = shaderColour(colours.shade);
    uniform(pile, 'uCrest').value = shaderColour(colours.crest);
    uniform(pile, 'uShadow').value = theme === 'dark' ? 0 : 0.5;
    // How much the pile darkens where it meets what it lies on: barely, on a white page.
    uniform(pile, 'uFoot').value = theme === 'dark' ? 0.3 : 0.08;
    this.halo = theme !== 'dark';
    this.dark = theme === 'dark';
    uniform(pile, 'uSparkle').value = theme === 'dark' ? 0.5 : 0.1;
    (this.ring.material as THREE.MeshBasicMaterial).color.set(colours.flake);
  }

  // ── Piles ────────────────────────────────────────────────────────────────

  private surface(ledge: Ledge, column: number) {
    return ledge.y + (ledge.base ? ledge.base[column] : 0) - ledge.h[column];
  }

  private deposit(ledge: Ledge, column: number, area: number) {
    const { h, n, cell } = ledge;
    // Spread wide: snow builds as an even blanket, not as a heap where each flake landed.
    const reach = Math.max(3, Math.round(14 / cell));
    const share = area / cell / ((reach + 1) * (reach + 1));
    for (let k = -reach; k <= reach; k++) {
      const i = column + k;
      if (i < 0 || i >= n) continue;
      h[i] += share * (reach + 1 - Math.abs(k));
    }
    ledge.dirty = true;
  }

  /** Snow steeper than it can hold slides to the lower side, and off the ends of a ledge. */
  private settle(ledge: Ledge) {
    const { h, base, n, cell } = ledge;
    const edge = ledge.slope * cell;
    const grounded = ledge.kind === 'ground';
    const limits = this.limits(ledge);
    let moved = 0;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n - 1; i++) {
        const steepest = grounded ? edge : limits[i];
        const drop = h[i] - h[i + 1] - (base ? base[i] - base[i + 1] : 0);
        if (drop > steepest) {
          const amount = Math.min(h[i], (drop - steepest) * 0.25);
          h[i] -= amount;
          h[i + 1] += amount;
          moved += amount;
        } else if (drop < -steepest) {
          const amount = Math.min(h[i + 1], (-drop - steepest) * 0.25);
          h[i + 1] -= amount;
          h[i] += amount;
          moved += amount;
        }
      }
    }
    if (!grounded) {
      const overhang = edge * 2 + 1.5;
      if (h[0] > overhang) {
        const amount = (h[0] - overhang) * 0.3;
        h[0] -= amount;
        ledge.spillL += amount * cell;
        moved += amount;
      }
      if (h[n - 1] > overhang) {
        const amount = (h[n - 1] - overhang) * 0.3;
        h[n - 1] -= amount;
        ledge.spillR += amount * cell;
        moved += amount;
      }
      if (ledge.spillL > 5) {
        this.puff(
          ledge.x - 1,
          this.surface(ledge, 0),
          -10 - Math.random() * 18,
          0,
          ledge.spillL * 0.2
        );
        ledge.spillL = 0;
      }
      if (ledge.spillR > 5) {
        this.puff(
          ledge.x + ledge.w + 1,
          this.surface(ledge, n - 1),
          10 + Math.random() * 18,
          0,
          ledge.spillR * 0.2
        );
        ledge.spillR = 0;
      }
    }
    if (grounded) {
      // The snow along the bottom of the window levels itself into long, low drifts.
      for (let i = 0; i < n - 1; i++) {
        const flow = (h[i] - h[i + 1]) * 0.08;
        h[i] -= flow;
        h[i + 1] += flow;
        moved += Math.abs(flow);
      }
    }
    let sum = 0;
    for (let i = 0; i < n; i++) sum += h[i];
    ledge.sum = sum;
    ledge.dirty = moved > 0.003;
  }

  /**
   * How steep the pile may be at each column: steep near a ledge's ends and nearly flat
   * in the middle, which is what rounds a pile into a dome instead of a tent.
   */
  private limitCache = new WeakMap<Ledge, Float32Array>();
  private limits(ledge: Ledge): Float32Array {
    let limits = this.limitCache.get(ledge);
    if (limits && limits.length === ledge.n) return limits;
    limits = new Float32Array(ledge.n);
    const half = Math.max(1, (ledge.n - 1) / 2);
    for (let i = 0; i < ledge.n; i++) {
      const fromEdge = Math.min(i + 0.5, ledge.n - 1.5 - i) / half;
      limits[i] = ledge.slope * ledge.cell * Math.max(0.06, (1 - fromEdge) ** 0.8);
    }
    this.limitCache.set(ledge, limits);
    return limits;
  }

  private puff(x: number, y: number, vx: number, vy: number, mass: number) {
    if (this.puffs >= MAX_PUFFS) return;
    const i = this.puffs++;
    this.px[i] = x;
    this.py[i] = y;
    this.pvx[i] = vx;
    this.pvy[i] = vy;
    this.pmass[i] = mass;
    this.psize[i] = Math.min(4.2, 1.1 + Math.sqrt(Math.max(mass, 0.5)) * 0.45);
    this.plife[i] = 1;
  }

  /**
   * Empties a ledge. `fall`: the snow drops and lands on the ground below.
   * `blow`: it is thrown along (vx, vy) and gone.
   */
  private dump(ledge: Ledge, mode: 'fall' | 'blow', vx = 0, vy = 0) {
    const { h, n, cell } = ledge;
    const stride = Math.max(1, Math.round(5 / cell));
    for (let i = 0; i < n; i += stride) {
      let area = 0;
      let tallest = 0;
      for (let k = i; k < Math.min(n, i + stride); k++) {
        area += h[k] * cell;
        tallest = Math.max(tallest, h[k]);
        h[k] = 0;
      }
      if (area < 0.8) continue;
      const x = ledge.x + (i + stride / 2) * cell;
      const y = ledge.y + (ledge.base ? ledge.base[i] : 0) - tallest * Math.random();
      this.puff(
        x,
        y,
        vx + (Math.random() - 0.5) * 46,
        vy + (Math.random() - 0.6) * 40,
        // Most of it reaches the bottom of the window and lies there.
        area * (mode === 'fall' ? 0.4 : 0.28)
      );
      // Fine powder that hangs in the air a moment.
      if (Math.random() < 0.6) {
        this.puff(x, y, vx * 0.5 + (Math.random() - 0.5) * 70, vy - Math.random() * 50, 0);
      }
    }
    ledge.sum = 0;
    ledge.dirty = false;
  }

  /** The top of the snow lying along the bottom of the window, at `x`. */
  groundTop(x: number): number {
    const ground = this.ground;
    const column = Math.min(ground.n - 1, Math.max(0, Math.floor(x / ground.cell)));
    return ground.y - ground.shown[column];
  }

  /**
   * Brings what is drawn towards what has fallen: up slowly, so a pile grows into place
   * instead of jumping each time a flake lands; down at once, so sweeping feels immediate.
   */
  private ease(ledge: Ledge, rise: number) {
    const { h, shown, n } = ledge;
    for (let i = 0; i < n; i++) {
      shown[i] = shown[i] > h[i] ? h[i] : shown[i] + (h[i] - shown[i]) * rise;
    }
  }

  /** A removed element's snow falls. */
  drop(ledge: Ledge) {
    this.dump(ledge, 'fall');
  }

  /** Pressing something shakes its snow loose. */
  shake(ledges: Ledge[]) {
    for (const ledge of ledges) if (ledge.sum > 0.5) this.dump(ledge, 'fall');
  }

  /** When the cursor last brushed snow off a pile, in the scene's seconds. */
  get lastBrushed() {
    return this.brushedAt;
  }

  setPiling(on: boolean) {
    this.piling = on;
  }

  /** The wind while a blizzard blows, in px a second; 0 in any other weather. */
  get gale() {
    return this.level === 'blizzard' ? this.wind : 0;
  }

  /** Clears every pile on the page, the ground included. */
  sweepAll(ledges: Ledge[]) {
    for (const ledge of ledges) {
      if (ledge.sum > 0.5) this.dump(ledge, 'blow', (Math.random() - 0.5) * 240, -90);
    }
    this.dump(this.ground, 'blow', 0, -160);
  }

  /** Sweeps along the path the cursor took this frame, so a fast stroke leaves no gaps. */
  private sweep(frame: SnowFrame) {
    const { pointer, dt } = frame;
    const fromX = pointer.x - pointer.vx * dt;
    const fromY = pointer.y - pointer.vy * dt;
    const steps = Math.min(
      16,
      Math.max(1, Math.ceil((Math.hypot(pointer.vx, pointer.vy) * dt) / 22))
    );
    const take = Math.min(1, dt * 16 * pointer.sweep);
    for (let step = 1; step <= steps; step++) {
      const along = step / steps;
      this.sweepAt(
        {
          ...pointer,
          x: fromX + (pointer.x - fromX) * along,
          y: fromY + (pointer.y - fromY) * along,
        },
        take
      );
    }
  }

  private sweepAt(pointer: SnowFrame['pointer'], take: number) {
    const first = Math.max(0, Math.floor((pointer.x - SWEEP_RADIUS) / BUCKET));
    const last = Math.min(this.buckets.length - 1, Math.floor((pointer.x + SWEEP_RADIUS) / BUCKET));
    const done = new Set<Ledge>();
    for (let b = first; b <= last; b++) {
      for (const ledge of this.buckets[b]) {
        if (done.has(ledge) || ledge.sum < 0.2) continue;
        done.add(ledge);
        const from = Math.max(0, Math.floor((pointer.x - SWEEP_RADIUS - ledge.x) / ledge.cell));
        const to = Math.min(
          ledge.n - 1,
          Math.ceil((pointer.x + SWEEP_RADIUS - ledge.x) / ledge.cell)
        );
        let loose = 0;
        for (let i = from; i <= to; i++) {
          if (ledge.h[i] < 0.05) continue;
          const cx = ledge.x + (i + 0.5) * ledge.cell;
          const floor = ledge.y + (ledge.base ? ledge.base[i] : 0);
          // Reach of the broom at this column, against the pile from its top to its foot.
          const reach = Math.sqrt(Math.max(0, SWEEP_RADIUS ** 2 - (cx - pointer.x) ** 2));
          if (pointer.y + reach < floor - ledge.h[i] || pointer.y - reach > floor) continue;
          const removed = ledge.h[i] * take;
          ledge.h[i] -= removed;
          this.brushed += removed;
          loose += removed * ledge.cell;
          if (loose > 3.5) {
            this.puff(
              cx,
              floor - ledge.h[i],
              pointer.vx * 0.3 + (Math.random() - 0.5) * 70,
              pointer.vy * 0.3 - Math.random() * 70,
              loose * 0.3
            );
            loose = 0;
          }
        }
        ledge.dirty = true;
      }
    }
  }

  private rebuildBuckets(frame: SnowFrame) {
    const count = Math.ceil(frame.width / BUCKET) + 1;
    if (this.buckets.length !== count) {
      this.buckets = Array.from({ length: count }, () => []);
    } else {
      for (const bucket of this.buckets) bucket.length = 0;
    }
    const place = (ledge: Ledge) => {
      const first = Math.max(0, Math.floor(ledge.x / BUCKET));
      const last = Math.min(count - 1, Math.floor((ledge.x + ledge.w) / BUCKET));
      for (let b = first; b <= last; b++) this.buckets[b].push(ledge);
    };
    for (const ledge of frame.ledges) {
      // A ledge scrolled out of its container catches nothing.
      if (ledge.y < ledge.clip.t - 2 || ledge.y > ledge.clip.b) continue;
      place(ledge);
    }
    place(this.ground);
  }

  // ── Flakes ───────────────────────────────────────────────────────────────

  private spawn(i: number, frame: SnowFrame, from: 'top' | 'anywhere' | 'above') {
    const { width, height, focus } = frame;
    const roll = Math.random();
    const heavy = this.level === 'heavy' || this.level === 'blizzard';
    // Most snow is behind the page, some lands on it, a little drifts close to the lens.
    let z: number;
    if (roll < 0.4) {
      z = (Math.random() - 0.5) * 50;
      this.lands[i] = 1;
    } else if (roll < 0.975) {
      z = -60 - Math.random() * focus * 1.3;
      this.lands[i] = 0;
    } else {
      z = 120 + Math.random() * focus * 0.45;
      this.lands[i] = 0;
    }
    const spread = (focus - z) / focus;
    this.fz[i] = z;
    this.fx[i] = width / 2 + (Math.random() - 0.5) * (width * spread + 240);
    const top = height / 2 - (height / 2) * spread - 30;
    const drop = height * spread + 60;
    // `anywhere`: already part-way down, so a change of snow shows across the whole window.
    // `above`: queued over the window with the first flakes just inside it, so it starts snowing
    // at once from the top and the fall works its way down.
    this.fy[i] =
      from === 'anywhere'
        ? top + Math.random() * drop
        : from === 'above'
          ? top - (Math.random() ** 0.8 * 0.95 - 0.12) * drop
          : top;
    // The flakes in focus, near the page, are often whole crystals; the rest are small clumps.
    const big = Math.random() < (heavy ? 0.3 : 0.24) && this.lands[i] === 1;
    this.kind[i] = big ? 1 : 0;
    this.size[i] = big ? 3.4 + Math.random() * 3.6 : 1 + Math.random() ** 2 * (heavy ? 2.4 : 1.9);
    this.fall[i] = 30 + this.size[i] * 9 + Math.random() * 16;
    this.phase[i] = Math.random() * Math.PI * 2;
    this.sway[i] = 6 + Math.random() * 16;
    this.spin[i] = (Math.random() - 0.5) * 1.6;
    this.pushX[i] = 0;
    this.pushY[i] = 0;
    this.target[i] = Math.random() * height;
    this.alive[i] = 1;
  }

  update(frame: SnowFrame) {
    const { dt, time, width, height, focus, pointer } = frame;
    const level = LEVELS[this.level];
    const density = this.dark ? DARK_SHARE[this.level] : 1;
    // The counts are for a 1024 x 768 window: a bigger window gets as dense a snowfall.
    const count = Math.min(
      MAX_FLAKES,
      Math.round((level.count * density * width * height) / 786_432)
    );
    this.rebuildBuckets(frame);

    // Wind: a slow drift, with a gust now and then.
    if (time > this.gustAt) {
      this.gustUntil = time + 2.5 + Math.random() * 2.5;
      this.gustAt = this.gustUntil + 9 + Math.random() * 18;
      this.gustForce = (Math.random() < 0.5 ? -1 : 1) * (40 + Math.random() * 60) * level.gust;
    }
    const gust =
      time < this.gustUntil
        ? Math.sin(((this.gustUntil - time) / 5) * Math.PI) * this.gustForce
        : 0;
    const drift = Math.sin(time * 0.07) * 9 + Math.sin(time * 0.031 + 1.7) * 7;
    if (this.level === 'blizzard') {
      // A gale from the left that never lets up, only surges.
      const gale = 560 + Math.sin(time * 0.8) * 240 + Math.sin(time * 2.3 + 1) * 130;
      this.wind += (gale - this.wind) * Math.min(1, dt * 0.9);
    } else {
      this.wind += (drift + gust - this.wind) * Math.min(1, dt * 1.5);
    }
    const piling = this.piling && this.level !== 'blizzard';

    const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
    const damp = Math.exp(-2.2 * dt);

    for (let i = 0; i < MAX_FLAKES; i++) {
      const wanted = i < count;
      if (!this.alive[i] && wanted) {
        this.spawn(i, frame, this.starting ? 'above' : 'anywhere');
        this.fade[i] = 0;
      }
      this.fade[i] += ((wanted ? 1 : 0) - this.fade[i]) * Math.min(1, dt * (wanted ? 3.5 : 8));
      if (!wanted && this.fade[i] < 0.03) this.alive[i] = 0;
      if (!this.alive[i]) {
        this.pointAlpha[i] = 0;
        continue;
      }
      const lastY = this.fy[i];
      let x = this.fx[i];
      let y = lastY;

      // A fast-moving cursor stirs the flakes around it.
      if (this.lands[i] && pointerSpeed > 80) {
        const dx = x - pointer.x;
        const dy = y - pointer.y;
        const distance = dx * dx + dy * dy;
        if (distance < 8100) {
          const near = 1 - distance / 8100;
          this.pushX[i] += pointer.vx * near * dt * 3.2;
          this.pushY[i] += pointer.vy * near * dt * 2.4;
        }
      }
      this.pushX[i] *= damp;
      this.pushY[i] *= damp;

      x += (this.wind + Math.sin(time * 0.9 + this.phase[i]) * this.sway[i] + this.pushX[i]) * dt;
      y += (this.fall[i] * level.speed + this.pushY[i]) * dt;

      let gone = false;
      if (piling && this.lands[i] && y >= this.target[i] && x >= 0 && x < width) {
        const bucket = this.buckets[Math.floor(x / BUCKET)];
        for (let b = 0; b < bucket.length; b++) {
          const ledge = bucket[b];
          if (x < ledge.x || x >= ledge.x + ledge.w || x < ledge.clip.l || x > ledge.clip.r) {
            continue;
          }
          const column = Math.min(ledge.n - 1, Math.floor((x - ledge.x) / ledge.cell));
          if (ledge.mask && !ledge.mask[column]) continue;
          const top = this.surface(ledge, column);
          if (lastY <= top && y >= top) {
            // Fewer flakes in dark mode each leave more, so snow builds at the same pace.
            const amount = (level.deposit * (0.6 + this.size[i] * 0.2)) / density;
            this.deposit(ledge, column, ledge.kind === 'ground' ? amount * 0.3 : amount);
            gone = true;
            break;
          }
        }
      }

      const spread = (focus - this.fz[i]) / focus;
      const edge = (width * spread) / 2 + 130;
      if (x < width / 2 - edge) x += edge * 2;
      else if (x > width / 2 + edge) x -= edge * 2;
      if (y > height / 2 + (height / 2) * spread + 30) gone = true;

      if (gone) {
        if (i < count) this.spawn(i, frame, 'top');
        else this.alive[i] = 0;
        x = this.fx[i];
        y = this.fy[i];
      }
      this.fx[i] = x;
      this.fy[i] = y;

      const at = i * 3;
      this.pointPos[at] = x;
      this.pointPos[at + 1] = -y;
      this.pointPos[at + 2] = this.fz[i];
      this.pointSize[i] = this.size[i];
      this.pointAlpha[i] = this.alive[i] ? this.fade[i] : 0;
      this.pointKind[i] = this.kind[i];
      this.pointRot[i] = this.phase[i] + time * this.spin[i];
    }
    if (count > 0) this.starting = false;

    this.brushed = 0;
    if (pointer.sweep > 0 && pointerSpeed > 4) this.sweep(frame);
    if (this.brushed > 0.5) this.brushedAt = time;

    // Loose snow.
    const ground = this.ground;
    for (let i = this.puffs - 1; i >= 0; i--) {
      // It falls as anything does: slowly at first, then faster and faster.
      this.pvy[i] = Math.min(this.pvy[i] + 1150 * dt, 1600);
      this.pvx[i] *= Math.exp(-1.6 * dt);
      this.px[i] += (this.pvx[i] + this.wind * 0.6) * dt;
      this.py[i] += this.pvy[i] * dt;
      // Fine powder with no weight hangs a moment and is gone before it lands.
      if (this.pmass[i] === 0) this.plife[i] -= dt * 0.6;
      const column = Math.min(ground.n - 1, Math.max(0, Math.floor(this.px[i] / ground.cell)));
      const landed = this.pmass[i] > 0 && this.py[i] >= ground.y - ground.h[column];
      // It only builds up while snow is settling: with piling off, or in a blizzard, it is gone.
      if (landed && this.piling && this.level !== 'blizzard') {
        this.deposit(ground, column, this.pmass[i]);
      }
      if (landed || this.plife[i] <= 0 || this.py[i] > height + 30) {
        const last = --this.puffs;
        this.px[i] = this.px[last];
        this.py[i] = this.py[last];
        this.pvx[i] = this.pvx[last];
        this.pvy[i] = this.pvy[last];
        this.psize[i] = this.psize[last];
        this.plife[i] = this.plife[last];
        this.pmass[i] = this.pmass[last];
      }
    }
    for (let i = 0; i < this.puffs; i++) {
      const slot = MAX_FLAKES + i;
      this.pointPos[slot * 3] = this.px[i];
      this.pointPos[slot * 3 + 1] = -this.py[i];
      this.pointPos[slot * 3 + 2] = 2;
      this.pointSize[slot] = this.psize[i];
      this.pointAlpha[slot] = Math.min(1, this.plife[i] * 1.6);
      this.pointKind[slot] = 0;
      this.pointRot[slot] = 0;
    }
    const flakes = this.points.geometry;
    flakes.setDrawRange(0, MAX_FLAKES + this.puffs);
    for (const name of ['position', 'aSize', 'aAlpha', 'aKind', 'aRot']) {
      flakes.attributes[name].needsUpdate = true;
    }
    uniform(this.flakeMaterial.uniforms, 'uFocus').value = focus;

    const rise = 1 - Math.exp(-dt / 1.1);
    for (const ledge of frame.ledges) {
      if (ledge.dirty) this.settle(ledge);
      if (ledge.sum > 0) this.ease(ledge, rise);
    }
    if (ground.dirty) this.settle(ground);
    this.ease(ground, rise);
    this.drawPiles(frame);

    // The broom ring.
    const ringMaterial = this.ring.material as THREE.MeshBasicMaterial;
    ringMaterial.opacity +=
      ((pointer.broom ? 0.5 : 0) - ringMaterial.opacity) * Math.min(1, dt * 12);
    this.ring.position.set(pointer.x, -pointer.y, 4);
    this.ring.visible = ringMaterial.opacity > 0.01;
    uniform(this.pileMaterial.uniforms, 'uTime').value = time;
  }

  private drawPiles(frame: SnowFrame) {
    const pos = this.pilePos;
    const info = this.pileInfo;
    let v = 0;
    const vertex = (x: number, y: number, depth: number, height: number, slope: number) => {
      pos[v * 3] = x;
      pos[v * 3 + 1] = -y;
      pos[v * 3 + 2] = 0;
      info[v * 3] = depth;
      info[v * 3 + 1] = height;
      info[v * 3 + 2] = slope;
      v++;
    };
    const draw = (ledge: Ledge) => {
      if (ledge.sum < 0.3) return;
      const { shown: h, base, n, cell, x, y, w, clip, mask } = ledge;
      const grounded = ledge.kind === 'ground';
      if (!grounded && (y < clip.t - 2 || y > clip.b)) return;
      // The drawn surface: the pile smoothed, rounded off at a ledge's two ends.
      if (this.edges.length < n + 1) this.edges = new Float32Array(n + 64);
      const edges = this.edges;
      // How many columns each one is from where the pile has to end: a ledge's own end, or
      // the edge of whatever covers part of it. A pile tapers into both, never stops dead.
      if (this.reach.length < n) this.reach = new Float32Array(n + 64);
      const reach = this.reach;
      const hidden = (i: number) => {
        if (mask && !mask[i]) return true;
        return x + (i + 1) * cell < clip.l || x + i * cell > clip.r;
      };
      let run = 0;
      for (let i = 0; i < n; i++) reach[i] = run = hidden(i) ? 0 : run + 1;
      run = 0;
      for (let i = n - 1; i >= 0; i--) {
        run = hidden(i) ? 0 : run + 1;
        if (run < reach[i]) reach[i] = run;
      }
      for (let i = 0; i <= n; i++) {
        let total = 0;
        let weight = 0;
        for (let k = -5; k <= 4; k++) {
          const at = i + k;
          if (at < 0 || at >= n) continue;
          const share = 5.5 - Math.abs(k + 0.5);
          total += h[at] * share;
          weight += share;
        }
        let height = total / weight;
        if (!grounded) {
          const fromEnd = (i === 0 || i === n ? 0 : Math.min(reach[i - 1], reach[i])) * cell;
          // A long, gentle run-out: the pile thins to nothing, it does not end in a step.
          const taper = Math.min(34, 8 + height * 2.4);
          if (fromEnd < taper) {
            const along = fromEnd / taper;
            height *= along * along * (3 - 2 * along);
          }
        }
        edges[i] = height;
      }
      for (let i = 0; i < n; i++) {
        // The pile mesh is full: the rest of this pile waits for the next frame's room.
        if (v >= MAX_PILE_VERTS - 12) break;
        const x0 = x + i * cell;
        const x1 = Math.min(x + w, x0 + cell);
        if (x1 < clip.l || x0 > clip.r || (mask && !mask[i])) continue;
        const left = edges[i];
        const right = edges[i + 1];
        // How steeply the crest rises at each side of the column, for the lighting.
        // Measured over a few columns, so the light models the lumps and not every ripple.
        const slopeLeft = (edges[Math.min(n, i + 3)] - edges[Math.max(0, i - 3)]) / (cell * 6);
        const slopeRight = (edges[Math.min(n, i + 4)] - edges[Math.max(0, i - 2)]) / (cell * 6);
        if (left < 0.05 && right < 0.05) continue;
        const floorLeft = y + 1 + (base ? Math.max(base[Math.max(0, i - 1)], base[i]) : 0);
        const floorRight = y + 1 + (base ? Math.max(base[i], base[Math.min(n - 1, i + 1)]) : 0);
        vertex(x0, floorLeft + 5, left + 6, left, slopeLeft);
        vertex(x1, floorRight + 5, right + 6, right, slopeRight);
        vertex(x1, floorRight - right - 1, 0, right, slopeRight);
        vertex(x0, floorLeft + 5, left + 6, left, slopeLeft);
        vertex(x1, floorRight - right - 1, 0, right, slopeRight);
        vertex(x0, floorLeft - left - 1, 0, left, slopeLeft);
        if (this.halo) {
          vertex(x0, floorLeft - left - 1, 0, left, slopeLeft);
          vertex(x1, floorRight - right - 1, 0, right, slopeRight);
          vertex(x1, floorRight - right - 1 - HALO, -HALO, right, slopeRight);
          vertex(x0, floorLeft - left - 1, 0, left, slopeLeft);
          vertex(x1, floorRight - right - 1 - HALO, -HALO, right, slopeRight);
          vertex(x0, floorLeft - left - 1 - HALO, -HALO, left, slopeLeft);
        }
      }
    };
    for (const ledge of frame.ledges) draw(ledge);
    draw(this.ground);
    const geometry = this.piles.geometry;
    geometry.setDrawRange(0, v);
    geometry.getAttribute('position').needsUpdate = true;
    geometry.getAttribute('aInfo').needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    uniform(this.flakeMaterial.uniforms, 'uCrystal').value.dispose();
    this.flakeMaterial.dispose();
    this.piles.geometry.dispose();
    this.pileMaterial.dispose();
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
  }
}
