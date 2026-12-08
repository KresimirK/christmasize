/**
 * The decorations: a pine garland round the top of the window with a string of coloured
 * lights woven through it, and a few ornaments hanging on gold thread. The garland and the
 * lights are each hung like the real thing (see Hang): dropped in from above the window, they
 * land slack and sagging in the middle, then are pulled tight from both ends and settle level.
 * The lights come on along the string once it has landed.
 * The hanging ornaments are drawn here but go with the ornaments on the floor
 * (ornaments.ts), not with the garland: they stay when the garland is switched off.
 *
 * Everything is real 3D lit by the scene, so glass reflects and bulbs glow. Nothing takes
 * a click, so the app underneath stays usable; the cursor only sets things swinging.
 */
import * as THREE from 'three';

import { christmasPalette } from '../config';
import { LIFT_GLSL, liftUniforms } from './lift';
import { DarkGlow } from './darkGlow';
import { glowTexture, OrnamentKit, type OrnamentKind } from './models';
import { shaderColour } from './snow';
import { uniform } from './uniform';

export interface DecorationFrame {
  dt: number;
  time: number;
  width: number;
  height: number;
  pointer: { x: number; y: number; vx: number; vy: number };
  /** A blizzard's wind, in px a second: everything that hangs is blown out sideways. 0 otherwise. */
  wind: number;
  reducedMotion: boolean;
}

interface Bulb {
  holder: THREE.Group;
  material: THREE.MeshPhysicalMaterial;
  glow: THREE.Mesh;
  x: number;
  y: number;
  rest: number;
  angle: number;
  speed: number;
  seed: number;
  /** How bright its filament is now: it warms up and cools down rather than snapping. */
  glowing: number;
  /** Its colour, for the glow it throws on the page. */
  colour: THREE.Color;
  /** How bright it is right now, all told: what the glow on the page follows. */
  shining: number;
}

interface Hanging {
  pivot: THREE.Group;
  thread: THREE.Mesh;
  body: THREE.Object3D;
  /** Its full size, which it shrinks from as it is taken away. */
  size: number;
  x: number;
  length: number;
  shown: number;
  shownSpeed: number;
  delay: number;
  angle: number;
  speed: number;
  twist: number;
}

const DROP = 210;
/** How far above its place a string starts, in px: high enough that even its side drops are out of sight. */
const LIFT = DROP + 60;
/** How deep the middle of a string sags when it has just landed, in px, before it is pulled tight. */
const SLACK = 12;

/**
 * The motion of a string hung across the top of the window (the garland, the lights), as if
 * held above the screen and let go: it falls, lands slack with its middle sagging (the
 * landing gives it a little extra dip), and a moment later is pulled tight from both ends,
 * easing level without a snap. Switched off, it is lifted back up
 * and away. `drop` is how far above its place it is; `sag` how far its middle dips.
 */
class Hang {
  drop = LIFT;
  sag = 0;
  private fall = 0;
  private sagSpeed = 0;
  private slackFor = 0;
  private wanted = false;

  set(on: boolean, instant: boolean) {
    if (on === this.wanted) return;
    this.wanted = on;
    this.fall = 0;
    if (instant) {
      this.drop = on ? 0 : LIFT;
      this.sag = 0;
      this.sagSpeed = 0;
    } else if (on) {
      this.drop = LIFT;
      this.sag = SLACK;
      this.sagSpeed = 0;
      this.slackFor = 0;
    }
  }

  /** In place, after its fall. */
  get landed() {
    return this.wanted && this.drop <= 0;
  }

  get visible() {
    return this.drop < LIFT - 0.5;
  }

  update(dt: number, reducedMotion: boolean) {
    if (reducedMotion) {
      this.drop = this.wanted ? 0 : LIFT;
      this.sag = 0;
      this.sagSpeed = 0;
      return;
    }
    if (!this.wanted) {
      // Lifted back up and away, gathering speed, straightening as it goes.
      this.fall = Math.min(this.fall + 2400 * dt, 1800);
      this.drop = Math.min(LIFT, this.drop + this.fall * dt);
      this.sag += -this.sag * Math.min(1, dt * 6);
      return;
    }
    if (this.drop > 0) {
      // Falling, faster and faster.
      this.fall = Math.min(this.fall + 2600 * dt, 2200);
      this.drop -= this.fall * dt;
      if (this.drop <= 0) {
        // It lands: the jolt pulls its middle down a little further, and it hangs slack a moment.
        this.drop = 0;
        this.sagSpeed += this.fall * 0.03;
        this.fall = 0;
        this.slackFor = 0.3;
      }
    } else if (this.slackFor > 0) {
      this.slackFor -= dt;
    }
    // Slack: a soft hang that gives a little under the landing and comes back. Tight: an even,
    // steady pull that eases into place with barely any overshoot, as a real string does.
    const slack = this.drop > 0 || this.slackFor > 0;
    const target = slack ? SLACK : 0;
    const stiffness = slack ? 70 : 55;
    const damping = slack ? 10 : 13;
    this.sagSpeed += ((target - this.sag) * stiffness - this.sagSpeed * damping) * dt;
    this.sag += this.sagSpeed * dt;
  }
}

/** How many patches the glow on the page is split into across the window. */
const BULB_MAP = 256;

/** Seconds each lighting programme runs before the next takes over. */
const PROGRAMME_SECONDS = 7;

/** A steady pseudo-random number from 0 to 1 for a bulb at a moment, the same every frame. */
const hash = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * How bright bulb `i` of `n` should be at `time`, from 0 (off) to 1, the way a string of tree
 * lights plays its programmes one after another: every other bulb blinking, every third
 * chasing along the string, slow fades in turn, random twinkling, the string filling up and
 * emptying, and pairs on, pairs off. Neighbouring programmes cross over for a moment.
 */
function treeLights(i: number, n: number, time: number): number {
  const programmes = [
    // Every other bulb, swapping.
    (t: number) => ((i + Math.floor(t * 1.6)) % 2 === 0 ? 1 : 0),
    // Every third bulb lit, running along the string.
    (t: number) => ((((i - Math.floor(t * 6)) % 3) + 3) % 3 === 0 ? 1 : 0),
    // Two sets fading down and up in turn.
    (t: number) => {
      const fade = 0.5 + 0.5 * Math.sin(t * 1.4 + (i % 2) * Math.PI);
      return fade * fade * (3 - 2 * fade);
    },
    // Each bulb on or off at random, a few times a second.
    (t: number) => (hash(i, Math.floor(t * 3 + (i % 5) * 0.37)) > 0.4 ? 1 : 0),
    // The string fills up from one end, then empties.
    (t: number) => {
      const k = (t * 0.7) % 2;
      const at = i / Math.max(1, n - 1);
      if (k < 1) return at <= k ? 1 : 0;
      return at > k - 1 ? 1 : 0;
    },
    // Two on, two off, stepping along.
    (t: number) => ((Math.floor(i / 2) + Math.floor(t * 2.2)) % 2 === 0 ? 1 : 0),
  ];
  const step = time / PROGRAMME_SECONDS;
  const current = Math.floor(step) % programmes.length;
  const next = (current + 1) % programmes.length;
  // The last half second of a programme hands over to the next.
  const handover = Math.max(
    0,
    Math.min(1, ((step % 1) * PROGRAMME_SECONDS - (PROGRAMME_SECONDS - 0.5)) / 0.5)
  );
  return programmes[current](time) * (1 - handover) + programmes[next](time) * handover;
}
/** How far down the window the lights' glow reaches, in px. */
const WASH_REACH = 360;

const WASH_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * The light the string throws on the page behind it, like an LED strip washing a wall:
 * the bulbs' colours blended into one slow-moving gradient, strongest along the top edge
 * and down the two sides where the bulbs are, fading out into the page.
 */
const WASH_FRAGMENT = /* glsl */ `
  ${LIFT_GLSL}
  uniform vec2 uSize;
  uniform float uStrength;
  // Across the window: the colour of the light the bulbs above throw (rgb) and how much of it (a).
  uniform sampler2D uBulbs;
  varying vec2 vUv;
  void main() {
    vec2 p = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y);
    float side = min(p.x, uSize.x - p.x);
    float fromTop = exp(-p.y / 95.0);
    float fromSides = exp(-side / 70.0) * smoothstep(${DROP + 110}.0, 60.0, p.y) * 0.75;
    float glow = max(fromTop, fromSides);
    // Each patch of the page takes the colour and brightness of the bulbs above it, so the glow
    // blinks, chases and fades with them, bulb by bulb.
    vec4 bulbs = texture2D(uBulbs, vec2(vUv.x, 0.5));
    gl_FragColor = vec4(bulbs.rgb, glow * bulbs.a * uStrength * (1.0 - liftCover(gl_FragCoord.xy)));
  }
`;
const HANG_KINDS: OrnamentKind[] = [
  'bauble-red',
  'star',
  'bauble-green',
  'cane',
  'bauble-gold',
  'bell',
];

export class Decorations {
  readonly group = new THREE.Group();
  private content = new THREE.Group();
  /** The string of lights and its wire: shown or hidden on its own, apart from the garland. */
  private lights = new THREE.Group();
  private lit = false;
  /** 0 = all dark, 1 = every bulb on: it sweeps along the string as it changes. */
  private litLevel = 0;
  private kit: OrnamentKit;
  private glowMap = glowTexture();
  /** The bulbs' light on a dark page (the wash is for a white page). */
  private darkGlow = new DarkGlow();
  /** The light the bulbs throw on the page, across its width: filled in every frame. */
  private bulbLight = new Uint8Array(BULB_MAP * 4);
  private bulbMap = new THREE.DataTexture(this.bulbLight, BULB_MAP, 1, THREE.RGBAFormat);
  private glowGeometry = new THREE.PlaneGeometry(1, 1);
  private wash: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private owned: { dispose(): void }[] = [];
  private bulbs: Bulb[] = [];
  private hanging: Hanging[] = [];
  /** The hanging ornaments' own layer: they belong to the ornaments, not to the garland. */
  private hung = new THREE.Group();
  private hangingOn = false;

  private on = false;
  private theme: 'light' | 'dark' = 'light';
  private width = 0;
  private height = 0;
  private built = false;
  private rebuildAt = 0;
  /** 0 = not there, 1 = fully grown: how far along itself the garland has sprouted. */
  /** How the garland and the string of lights hang: each dropped in and pulled tight on its own. */
  private garland = new Hang();
  private string = new Hang();
  /** The wire the bulbs hang on: its own material, so it can sag with the string. */
  private wireMaterial: THREE.Material | null = null;
  /** How far the middle of each string's top run dips below its line, in px (see Hang). */
  private garlandSag = { value: 0 };
  private stringSag = { value: 0 };
  /** The window's width, for where along the top a point is. */
  private across = { value: 1 };
  /** True when the ornaments were hung without an entrance. */
  private settled = false;

  constructor() {
    this.bulbMap.magFilter = THREE.LinearFilter;
    this.bulbMap.minFilter = THREE.LinearFilter;
    this.bulbMap.needsUpdate = true;
    this.kit = new OrnamentKit(this.behindLifted);
    this.wash = new THREE.Mesh(
      this.glowGeometry,
      new THREE.ShaderMaterial({
        vertexShader: WASH_VERTEX,
        fragmentShader: WASH_FRAGMENT,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: {
          uSize: { value: new THREE.Vector2(1, 1) },
          uStrength: { value: 0.3 },
          uBulbs: { value: this.bulbMap },
          ...liftUniforms,
        },
      })
    );
    this.wash.renderOrder = 2;
    // The lights and the hanging ornaments are layers of their own: neither needs the garland.
    this.group.add(this.content, this.lights, this.hung);
    this.content.visible = false;
  }

  /** Keeps a material out of dialogs, menus and other floating surfaces. */
  private behindLifted = <T extends THREE.Material>(material: T): T => {
    material.transparent = true;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, liftUniforms);
      shader.fragmentShader = `${LIFT_GLSL}\n${shader.fragmentShader}`.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        gl_FragColor.a *= 1.0 - liftCover(gl_FragCoord.xy);`
      );
    };
    return material;
  };

  /**
   * Makes a material sag with its string: the top run dips in an arch, deepest in the middle,
   * none at the corners or down the sides, by `sag` px.
   */
  private arching = <T extends THREE.Material>(material: T, sag: { value: number }): T => {
    this.behindLifted(material);
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, { uSag: sag, uAcross: this.across });
      shader.vertexShader =
        `uniform float uSag;\nuniform float uAcross;\n${shader.vertexShader}`.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        #ifdef USE_INSTANCING
          vec4 placedAt = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
        #else
          vec4 placedAt = modelMatrix * vec4(transformed, 1.0);
        #endif
        float arch = sin(3.14159 * clamp(placedAt.x / uAcross, 0.0, 1.0));
        float onTop = smoothstep(-70.0, -25.0, placedAt.y);
        mvPosition.y -= uSag * arch * onTop;
        gl_Position = projectionMatrix * mvPosition;`
        );
    };
    return material;
  };

  layout(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    // Rebuilt once the window has stopped changing size, not on every step of a drag.
    this.rebuildAt = this.width ? performance.now() + 200 : 0;
    this.width = width;
    this.height = height;
    this.built = false;
    this.darkGlow.layout(width);
  }

  /**
   * Switches the lights on or off. The string drops in and is pulled tight like the garland
   * (Hang); once it has landed the bulbs come on one after another along it, each catching
   * with a small flare. Switched off, they go out as the string is lifted away.
   * `instant`: already lit, for a page reloaded with them on.
   */
  setLights(on: boolean, instant = false) {
    this.lit = on;
    this.string.set(on, instant);
    if (instant) this.litLevel = on ? 1 : 0;
  }

  setTheme(theme: 'light' | 'dark') {
    this.theme = theme;
    for (const bulb of this.bulbs) this.styleGlow(bulb.glow.material as THREE.MeshBasicMaterial);
    // On a dark page the lights add their colour to it; on a white page they can only tint it.
    const wash = this.wash.material;
    wash.blending = theme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending;
    uniform(wash.uniforms, 'uStrength').value = theme === 'dark' ? 0.36 : 0.2;
    wash.needsUpdate = true;
    // On a dark page the wash shows its outline however it fades; a layer of its own does not.
    this.wash.visible = theme !== 'dark';
    this.darkGlow.setShown(theme === 'dark');
  }

  /** `instant`: already in place, with no entrance (the page was reloaded with them on). */
  setOn(on: boolean, instant = false) {
    if (on === this.on) return;
    this.on = on;
    this.garland.set(on, instant);
  }

  /**
   * The ornaments hanging on gold thread. They go with the ornaments on the floor, not with
   * the garland: with no garland they hang from the top edge of the window.
   */
  setHanging(on: boolean, instant = false) {
    if (on === this.hangingOn) return;
    this.hangingOn = on;
    if (!on) return;
    this.settled = instant;
    for (const item of this.hanging) {
      item.shown = instant ? 1 : 0;
      item.shownSpeed = 0;
      item.delay = instant ? 0 : 0.2 + Math.random() * 0.6;
    }
  }

  private styleGlow(material: THREE.MeshBasicMaterial) {
    // On a dark page light adds to what is behind it; on a white page it can only tint it.
    material.blending = this.theme === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending;
    material.needsUpdate = true;
  }

  private clear() {
    for (const item of this.owned) item.dispose();
    this.owned = [];
    this.content.clear();
    this.hung.clear();
    this.lights.clear();
    this.bulbs = [];
    this.hanging = [];
  }

  private build() {
    this.clear();
    this.built = true;
    const { width } = this;
    const keep = <T extends { dispose(): void }>(item: T): T => {
      this.owned.push(item);
      return item;
    };
    const at = (x: number, y: number, z: number) => new THREE.Vector3(x, -y, z);

    // ── Garland: down the left edge, across the top, down the right edge ──
    const route: THREE.Vector3[] = [at(0, DROP, 10), at(2, DROP - 55, 10), at(2, 110, 10)];
    route.push(at(2, 50, 10), at(5, 15, 10), at(17, 2, 10));
    const spans = Math.max(2, Math.round(width / 120));
    for (let i = 1; i < spans; i++) {
      route.push(at((i * width) / spans, -1 + Math.sin(i * 1.9) * 1.6, 10));
    }
    route.push(at(width - 17, 2, 10), at(width - 5, 15, 10), at(width - 2, 50, 10));
    route.push(at(width - 2, 110, 10), at(width - 2, DROP - 55, 10), at(width, DROP, 10));
    const path = new THREE.CatmullRomCurve3(route, false, 'centripetal');
    const length = path.getLength();

    // How thick the garland is at a point: fuller at the corners, tapering at its two ends.
    const thickness = (point: THREE.Vector3) => {
      const y = -point.y;
      const fromSide = Math.min(point.x, width - point.x);
      if (y > 22) return 10.5 * Math.min(1, 0.35 + (DROP - y) / 70);
      return 8.5 + 4.5 * Math.max(0, 1 - fromSide / 46);
    };

    // A pine garland is made of sprigs: short twigs, each carrying needles in two ranks
    // swept forwards, with a few standing up between them. The sprigs are laid along the
    // stem all leaning the same way, each overlapping the next like feathers, which is what
    // makes it read as a garland and not as loose needles.
    const NEEDLES_ON_A_SPRIG = 18;
    const sprigs = Math.round(length / 3.4);
    const count = sprigs * NEEDLES_ON_A_SPRIG;
    const needleGeometry = keep(new THREE.ConeGeometry(0.85, 1, 5, 1));
    needleGeometry.translate(0, 0.5, 0);
    const needleMaterial = keep(
      this.arching(
        new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 }),
        this.garlandSag
      )
    );
    const needles = new THREE.InstancedMesh(needleGeometry, needleMaterial, count);
    const twigGeometry = keep(new THREE.CylinderGeometry(0.45, 0.7, 1, 5));
    twigGeometry.translate(0, 0.5, 0);
    const twigMaterial = keep(
      this.arching(
        new THREE.MeshStandardMaterial({ color: christmasPalette.twig, roughness: 0.9 }),
        this.garlandSag
      )
    );
    const twigs = new THREE.InstancedMesh(twigGeometry, twigMaterial, sprigs);

    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const direction = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const point = new THREE.Vector3();
    const around = new THREE.Vector3();
    const lean = new THREE.Vector3();
    const sideways = new THREE.Vector3();
    const lift = new THREE.Vector3();
    const tint = new THREE.Color();
    const fresh = new THREE.Color(christmasPalette.pine[3]);
    const pine = christmasPalette.pine;
    let needle = 0;
    for (let sprig = 0; sprig < sprigs; sprig++) {
      const t = (sprig + Math.random()) / sprigs;
      const root = path.getPointAt(t);
      const tangent = path.getTangentAt(t);
      const girth = thickness(root);
      // Sprigs lean away from the middle on both halves, so the two sides mirror each other.
      const flow = t < 0.5 ? -1 : 1;
      around.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
      around.addScaledVector(tangent, -around.dot(tangent)).normalize();
      lean
        .copy(tangent)
        .multiplyScalar(flow * (0.75 + Math.random() * 0.2))
        .addScaledVector(around, 0.5 + Math.random() * 0.3)
        .normalize();
      const sprigLength = girth * (1.25 + Math.random() * 0.5);
      root.addScaledVector(around, girth * 0.12);
      rotation.setFromUnitVectors(up, lean);
      matrix.compose(root, rotation, scale.set(1, sprigLength, 1));
      twigs.setMatrixAt(sprig, matrix);

      // Across the sprig, and out of its flat.
      sideways.crossVectors(lean, around).normalize();
      lift.crossVectors(lean, sideways).normalize();
      const frosted = Math.random() < 0.1;
      const old = pine[Math.floor(Math.random() * pine.length)];
      for (let k = 0; k < NEEDLES_ON_A_SPRIG; k++) {
        const along = (k + 0.5) / NEEDLES_ON_A_SPRIG;
        const side = k % 2 ? 1 : -1;
        direction
          .copy(lean)
          .multiplyScalar(0.8)
          .addScaledVector(k % 3 === 0 ? lift : sideways, side * (0.75 + Math.random() * 0.2))
          .addScaledVector(lift, (Math.random() - 0.5) * 0.3)
          .normalize();
        point.copy(root).addScaledVector(lean, along * sprigLength);
        rotation.setFromUnitVectors(up, direction);
        // Shorter towards the tip, as on a real sprig.
        const reach = (7.5 - along * 3.5) * (0.85 + Math.random() * 0.3) * (girth / 10);
        scale.set(0.55 + Math.random() * 0.25, reach, 0.55 + Math.random() * 0.25);
        matrix.compose(point, rotation, scale);
        needles.setMatrixAt(needle, matrix);
        // Older growth at the root is dark; the tip is fresh green, or dusted with frost.
        if (frosted && along > 0.55) tint.set(christmasPalette.frost);
        else tint.set(old).lerp(fresh, along * along * 0.8 + Math.random() * 0.15);
        needles.setColorAt(needle, tint);
        needle++;
      }
    }
    needles.frustumCulled = false;
    twigs.frustumCulled = false;
    this.content.add(twigs, needles);

    // Holly berries, in threes.
    const berryGeometry = keep(new THREE.SphereGeometry(2.3, 16, 12));
    const berryMaterial = keep(
      this.arching(
        new THREE.MeshPhysicalMaterial({
          color: christmasPalette.red,
          roughness: 0.18,
          clearcoat: 1,
        }),
        this.garlandSag
      )
    );
    const clusters = Math.floor(length / 64);
    const berries = new THREE.InstancedMesh(berryGeometry, berryMaterial, clusters * 3);
    for (let c = 0; c < clusters; c++) {
      const berryAt = (c + 0.5 + (Math.random() - 0.5) * 0.5) / clusters;
      const berryPoint = path.getPointAt(berryAt);
      let inward = 0;
      if (berryPoint.x < 40) inward = 1;
      else if (berryPoint.x > width - 40) inward = -1;
      for (let b = 0; b < 3; b++) {
        offset.set(
          berryPoint.x + inward * 4 + (b - 1) * 3.4 + (Math.random() - 0.5) * 1.6,
          berryPoint.y - (inward ? (b - 1) * 2 : 3.5 + (b === 1 ? 2.6 : 0)),
          17 + Math.random() * 2
        );
        matrix.compose(offset, rotation.identity(), scale.setScalar(0.85 + Math.random() * 0.4));
        berries.setMatrixAt(c * 3 + b, matrix);
      }
    }
    berries.frustumCulled = false;
    this.content.add(berries);

    // ── Lights ──
    const colours = christmasPalette.bulbs;
    const addBulb = (x: number, y: number, rest: number) => {
      const index = this.bulbs.length;
      const colour = colours[index % colours.length];
      const holder = new THREE.Group();
      holder.position.copy(at(x, y, 20));
      holder.scale.setScalar(0.62);
      const material = keep(this.kit.bulbMaterial(colour));
      holder.add(
        new THREE.Mesh(this.kit.bulbGeometry, material),
        new THREE.Mesh(this.kit.socketGeometry, this.kit.socket)
      );
      const glowMaterial = keep(
        this.behindLifted(
          new THREE.MeshBasicMaterial({
            map: this.glowMap,
            color: colour,
            depthWrite: false,
            toneMapped: false,
          })
        )
      );
      this.styleGlow(glowMaterial);
      const glow = new THREE.Mesh(this.glowGeometry, glowMaterial);
      glow.scale.setScalar(52);
      glow.position.copy(at(x, y, 14));
      glow.renderOrder = 9;
      this.lights.add(glow, holder);
      this.bulbs.push({
        holder,
        material,
        glow,
        x,
        y,
        rest,
        angle: rest,
        speed: 0,
        seed: Math.random() * 100,
        glowing: 1,
        colour: (raw => new THREE.Color(raw.x, raw.y, raw.z))(shaderColour(colour)),
        shining: 0,
      });
    };

    // Across the top the wire sags between hooks and the bulbs hang from it.
    const hooks = Math.max(2, Math.round(width / 190));
    const span = width / hooks;
    const wireY = (x: number) => {
      const u = (x % span) / span;
      return 6 + 6.5 * 4 * u * (1 - u);
    };
    const wire: THREE.Vector3[] = [];
    for (let x = 0; x <= width; x += 8) wire.push(at(x, wireY(x), 19));
    const wireGeometry = keep(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), wire.length * 2, 0.75, 6)
    );
    this.wireMaterial = keep(this.arching(this.kit.socket.clone(), this.stringSag));
    this.lights.add(new THREE.Mesh(wireGeometry, this.wireMaterial));
    this.wash.position.set(width / 2, -WASH_REACH / 2, 1);
    this.wash.scale.set(width, WASH_REACH, 1);
    uniform(this.wash.material.uniforms, 'uSize').value.set(width, WASH_REACH);
    this.lights.add(this.wash);
    const topCount = Math.max(4, Math.round(width / 40));
    for (let i = 0; i < topCount; i++) {
      const x = ((i + 0.5) * width) / topCount;
      addBulb(x, wireY(x), (i % 2 ? 1 : -1) * (0.18 + Math.random() * 0.22));
    }
    // Down each side they poke out of the garland, pointing into the window.
    for (const side of [-1, 1]) {
      for (let y = 44; y < DROP - 30; y += 36) {
        addBulb(side < 0 ? 7 : width - 7, y, -side * (1.0 + Math.random() * 0.3));
      }
    }

    // ── Ornaments hanging on gold thread ──
    const threadGeometry = keep(new THREE.CylinderGeometry(0.35, 0.35, 1, 6));
    threadGeometry.translate(0, -0.5, 0);
    const threadMaterial = keep(
      this.behindLifted(
        new THREE.MeshStandardMaterial({
          color: christmasPalette.goldPale,
          metalness: 1,
          roughness: 0.3,
        })
      )
    );
    // One every 9.5% of the window's width, from near the right end leftwards, stopping
    // clear of the logo in the top-left corner.
    const places: number[] = [];
    for (let place = width * 0.82; place > 240; place -= width * 0.095) places.unshift(place);
    places.forEach((place, i) => {
      const x = Math.round(place + (Math.random() - 0.5) * 24);
      const ornament = this.kit.build(HANG_KINDS[i % HANG_KINDS.length]);
      const size = 0.78 + Math.random() * 0.2;
      const threadLength = 12 + ((i * 37) % 22);
      const pivot = new THREE.Group();
      pivot.position.copy(at(x, 6, 30));
      const thread = new THREE.Mesh(threadGeometry, threadMaterial);
      const body = new THREE.Group();
      ornament.object.position.y = -ornament.top;
      body.add(ornament.object);
      body.scale.setScalar(size);
      pivot.add(thread, body);
      this.hung.add(pivot);
      this.hanging.push({
        pivot,
        thread,
        body,
        x,
        length: threadLength,
        shown: this.hangingOn && this.settled ? 1 : 0,
        shownSpeed: 0,
        delay: this.settled ? 0 : 0.5 + i * 0.13,
        angle: 0,
        speed: 0,
        twist: Math.random() * 6,
        size,
      });
    });

    for (const layer of [this.content, this.lights, this.hung]) {
      layer.traverse(child => {
        if (child.renderOrder === 0) child.renderOrder = 10;
      });
    }
  }

  update(frame: DecorationFrame) {
    const { dt, time, pointer, wind, reducedMotion } = frame;
    if (!this.built && this.width > 0 && performance.now() >= this.rebuildAt) this.build();

    // The garland and the lights each drop in, land slack and are pulled tight (Hang).
    this.across.value = this.width || 1;
    this.garland.update(dt, reducedMotion);
    this.content.visible = this.garland.visible;
    this.content.position.y = this.garland.drop;
    this.garlandSag.value = this.garland.sag;
    this.string.update(dt, reducedMotion);
    this.lights.position.y = this.string.drop;
    this.stringSag.value = this.string.sag;

    // On in about 0.9s, off in about 0.45s.
    // Independent of the garland: they hang on their own wire whether it is there or not, and
    // come on once their string has landed.
    const litTarget = this.lit && this.string.landed ? 1 : 0;
    const litStep = reducedMotion ? 1 : dt / (litTarget ? 0.9 : 0.45);
    this.litLevel = Math.max(0, Math.min(1, this.litLevel + (litTarget ? litStep : -litStep)));
    this.lights.visible = this.string.visible;
    const twinkle = reducedMotion ? 0 : 1;
    for (let i = 0; i < this.bulbs.length; i++) {
      const bulb = this.bulbs[i];
      // Swings when the garland lands and when the cursor brushes past.
      const dx = pointer.x - bulb.x;
      const dy = pointer.y - (bulb.y + 8);
      if (reducedMotion) {
        // Less motion: the bulbs hang still.
        bulb.speed = 0;
        bulb.angle = bulb.rest;
      } else {
        if (dx * dx + dy * dy < 400)
          bulb.speed += Math.max(-900, Math.min(900, pointer.vx)) * 0.02 * dt * 60;
        bulb.speed += (-(bulb.angle - bulb.rest) * 110 - bulb.speed * 3.2) * dt;
        if (wind) bulb.speed += wind * 0.085 * (1 + 0.5 * Math.sin(time * 11 + bulb.seed)) * dt;
        bulb.angle += bulb.speed * dt;
      }
      bulb.holder.rotation.z = bulb.angle;
      // Along the top they sag with the string; down the sides they hang straight.
      const onTop = 1 - Math.max(0, Math.min(1, (bulb.y - 25) / 45));
      const dip =
        this.string.sag *
        Math.sin(Math.PI * Math.min(1, Math.max(0, bulb.x / (this.width || 1)))) *
        onTop;
      bulb.holder.position.y = -(bulb.y + dip);
      bulb.glow.position.y = -(bulb.y + dip);

      // Its turn in the sequence, by where it hangs along the string; it flares as it catches.
      const turn = (bulb.x / this.width) * 0.75;
      const caught = Math.max(0, Math.min(1, (this.litLevel - turn) / 0.25));
      const on = caught * caught * (3 - 2 * caught);
      const flare = 1 + 1.4 * on * (1 - on) * 4 * 0.25;
      // On the string from the start, dark until their turn to light.
      bulb.holder.scale.setScalar(0.62);

      // Like a string of tree lights on its controller, running through its programmes.
      const wanted = twinkle ? treeLights(i, this.bulbs.length, time) : 1;
      bulb.glowing += (wanted - bulb.glowing) * (1 - Math.exp(-dt / 0.08));
      const shimmer = Math.sin(time * (1.3 + (bulb.seed % 1.7)) + bulb.seed);
      const level = (0.06 + 0.94 * bulb.glowing) * (1 + 0.05 * shimmer * twinkle) * on * flare;
      bulb.material.emissiveIntensity = 1.15 * level;
      bulb.shining = Math.min(1.4, level);
      const glow = bulb.glow.material as THREE.MeshBasicMaterial;
      glow.opacity = (this.theme === 'dark' ? 0.5 : 0.34) * level;
    }

    // On a dark page: the pools of light under the bulbs along the top.
    this.darkGlow.update(this.lights.visible ? this.bulbs.filter(bulb => bulb.y < 80) : []);

    // The glow on the page, patch by patch across the window: the colour and brightness of the
    // bulbs above each patch, as they are this moment.
    if (this.lights.visible && this.width > 0) {
      const light = this.bulbLight;
      for (let t = 0; t < BULB_MAP; t++) {
        const x = ((t + 0.5) / BULB_MAP) * this.width;
        let r = 0;
        let g = 0;
        let b = 0;
        let shining = 0;
        let near = 0;
        for (const bulb of this.bulbs) {
          // About one bulb's width (they hang 40px apart), so each bulb lights its own patch.
          const reach = (bulb.x - x) / 20;
          const weight = Math.exp(-reach * reach);
          if (weight < 0.01) continue;
          near += weight;
          const lit = weight * bulb.shining;
          shining += lit;
          r += lit * bulb.colour.r;
          g += lit * bulb.colour.g;
          b += lit * bulb.colour.b;
        }
        const k = t * 4;
        const mix = shining > 1e-4 ? 1 / shining : 0;
        light[k] = Math.round(Math.min(1, r * mix) * 255);
        light[k + 1] = Math.round(Math.min(1, g * mix) * 255);
        light[k + 2] = Math.round(Math.min(1, b * mix) * 255);
        light[k + 3] = Math.round(Math.min(1, near > 0 ? shining / near : 0) * 255);
      }
      this.bulbMap.needsUpdate = true;
    }

    if (this.hangingOn && this.hanging.length && this.hanging.every(item => item.shown > 0.97)) {
      this.settled = true;
    }
    for (const item of this.hanging) {
      // Independent of the garland: switching it on or off never takes these down.
      const wanted = this.hangingOn ? 1 : 0;
      if (item.delay > 0 && wanted) item.delay -= dt;
      const goal = wanted && item.delay <= 0 ? 1 : 0;
      if (goal) {
        // Dropping in on its thread, with a little bounce at the end.
        item.shownSpeed += ((goal - item.shown) * 90 - item.shownSpeed * 7.5) * dt;
        item.shown += item.shownSpeed * dt;
      } else {
        // Taken away: drawn up and shrunk, steadily, with no bounce. (A spring here overshot
        // below zero and back, and the ornament blinked off and on as it crossed.)
        item.shownSpeed = 0;
        item.shown = Math.max(0, item.shown - dt / 0.4);
      }
      if (reducedMotion) item.shown = goal;
      const reach = Math.max(0, item.shown) * item.length;

      const bodyY = 6 + reach + 14;
      const dx = pointer.x - (item.x - Math.sin(item.angle) * reach);
      const dy = pointer.y - bodyY;
      if (dx * dx + dy * dy < 900) {
        item.speed += Math.max(-1200, Math.min(1200, pointer.vx)) * 0.0105 * dt * 60;
      }
      item.speed += (-item.angle * (26 + 500 / (item.length + 14)) - item.speed * 1.5) * dt;
      // In a blizzard it streams out downwind, snatched about by the gusts.
      if (wind) {
        const gust =
          1 + 0.45 * Math.sin(time * 7 + item.twist) + 0.25 * Math.sin(time * 19 + item.length);
        item.speed += wind * 0.034 * gust * dt;
      }
      item.speed += item.shownSpeed * 0.9 * dt;
      item.angle += item.speed * dt;
      item.pivot.rotation.z = reducedMotion ? 0 : item.angle;
      item.pivot.visible = item.shown > 0.001;
      // Full size once it has dropped a little way; shrinks away as it is drawn up.
      item.body.scale.setScalar(item.size * Math.min(1, Math.max(0, item.shown) * 2.5));
      item.thread.scale.y = Math.max(0.01, reach);
      item.body.position.y = -reach;
      item.body.rotation.y = reducedMotion
        ? 0.4
        : Math.sin(time * 0.5 + item.twist) * 0.9 + item.angle * 2;
    }
  }

  dispose() {
    this.clear();
    this.darkGlow.dispose();
    this.bulbMap.dispose();
    this.kit.dispose();
    this.glowMap.dispose();
    this.glowGeometry.dispose();
    this.wash.material.dispose();
  }
}
