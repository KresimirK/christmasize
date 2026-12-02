/**
 * Ice on floating surfaces. While a dialog, sheet or menu stays open it freezes: small
 * feathers of frost grow in its four corners and icicles grow down from its bottom edge.
 * Both are drawn as ice, clear where it is thin and bright where it catches the light,
 * never as grey paint. Sweeping snaps icicles off; they grow back.
 */
import * as THREE from 'three';

import { christmasPalette } from '../config';
import { LIFT_GLSL, liftUniforms, type Lifted } from './lift';
import { shaderColour } from './snow';
import { uniform } from './uniform';

export interface FrostFrame {
  dt: number;
  height: number;
  dpr: number;
  pointer: { x: number; y: number; sweeping: boolean };
  lifted: Lifted[];
  reducedMotion: boolean;
}

interface Icicle {
  /** Where along the flat part of the bottom edge, 0 to 1. */
  at: number;
  length: number;
  width: number;
  rate: number;
  grown: number;
  lean: number;
  falling: boolean;
  fallen: number;
  speed: number;
}

interface Ice {
  age: number;
  width: number;
  icicles: Icicle[];
}

const MAX_ICICLES = 400;
const MAX_SURFACES = 4;
/** The largest a corner's frost gets, in px: it stays in the corner, clear of the content. */
const FROST_SIZE = 118;

const ICICLE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying float vDown;
  varying float vAround;
  void main() {
    // Each icicle is stretched to its own length and width, so its normals are corrected for that.
    mat3 shape = mat3(instanceMatrix);
    vec3 stretch = vec3(dot(shape[0], shape[0]), dot(shape[1], shape[1]), dot(shape[2], shape[2]));
    vNormal = normalize(normalMatrix * (shape * (normal / stretch)));
    vDown = -position.y;
    // Where round the icicle this is, turned a little differently for each one.
    vAround = atan(position.z, position.x) + instanceMatrix[3].x * 0.37;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

/**
 * Glass, not a blue shape. A rod of clear ice is nearly invisible through its middle; what
 * shows it is how it bends the view at its sides (a deeper band along each edge), the light
 * it gathers into a line inside the far edge, the hard glint down its lit side, broken into
 * beads by the ripples, and the faint threads of air frozen along its length.
 */
const ICICLE_FRAGMENT = /* glsl */ `
  ${LIFT_GLSL}
  uniform vec3 uTint;
  uniform vec3 uDeep;
  uniform float uBody;
  uniform float uSide;
  varying vec3 vNormal;
  varying float vDown;
  varying float vAround;
  void main() {
    vec3 n = normalize(vNormal);
    float facing = clamp(n.z, 0.0, 1.0);
    // The sides: a soft deepening from a third of the way out, and a crisp line at the very edge.
    float side = smoothstep(0.3, 0.95, 1.0 - facing);
    float rim = smoothstep(0.78, 1.0, 1.0 - facing);
    // Light: a hard glint down the lit side and a broad soft one opposite.
    float key = pow(max(dot(n, normalize(vec3(-0.5, 0.3, 0.8))), 0.0), 110.0);
    float soft = pow(max(dot(n, normalize(vec3(0.62, 0.05, 0.78))), 0.0), 28.0) * 0.4;
    // Light gathered by the ice into a bright line just inside the far edge.
    float gathered = smoothstep(0.1, 0.0, abs(n.x - 0.46)) * 0.42;
    // Threads of trapped air, running its length.
    float thread = smoothstep(0.93, 1.0, sin(vAround * 7.0)) * 0.16 * (1.0 - vDown);
    // Thick and a little milky where it joins the edge, thin and clear at the tip.
    float thick = mix(1.0, 0.5, smoothstep(0.0, 1.0, vDown));
    float root = smoothstep(0.16, 0.0, vDown) * 0.2;
    float light = clamp(key + soft + gathered + thread, 0.0, 1.0);
    float shade = (uBody + root + side * uSide + rim * uSide * 1.1) * thick;
    vec3 colour = mix(mix(uTint, uDeep, clamp(side * 0.55 + rim * 0.6, 0.0, 1.0)), vec3(1.0), light);
    float a = clamp(shade + light * 0.92, 0.0, 1.0);
    gl_FragColor = vec4(colour, a * (1.0 - liftCover(gl_FragCoord.xy)));
  }
`;

const FROST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FROST_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uTint;
  uniform vec3 uCore;
  uniform float uOpacity;
  uniform float uCreep;
  uniform float uTime;
  uniform vec2 uFlip;
  uniform vec4 uOwner;
  uniform float uOwnerRadius;
  varying vec2 vUv;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  void main() {
    // (0, 0) is the surface's corner, wherever this patch sits.
    vec2 corner = mix(vUv, 1.0 - vUv, uFlip);
    float ice = texture2D(uMap, corner).a;
    // Frost grows out from the corner while the surface stays open.
    ice *= smoothstep(uCreep, uCreep - 0.35, length(corner));
    // Only on its own surface, just inside its rounded edge.
    vec2 q = abs(gl_FragCoord.xy - uOwner.xy) - uOwner.zw + uOwnerRadius;
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uOwnerRadius;
    ice *= 1.0 - smoothstep(-3.0, -1.0, edge);
    if (ice < 0.004) discard;
    // Thin ice is a clear tint; thick ice turns bright; a crystal glints now and then.
    vec3 colour = mix(uTint, uCore, smoothstep(0.2, 0.8, ice));
    float grain = hash(floor(gl_FragCoord.xy / 3.0));
    float glint = step(0.955, grain) * (0.5 + 0.5 * sin(uTime * 2.2 + grain * 50.0)) * ice;
    gl_FragColor = vec4(colour + glint * 0.5, min(1.0, ice * uOpacity + glint * 0.5));
  }
`;

/**
 * Frost for one corner, growing from the texture's (0, 0): feathers of ice (a curved spine
 * with barbs, each barb with barbs of its own) rooted along the two edges, longest at the
 * corner and shorter away from it, over a grainy crust right at the edge.
 */
function frostTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Christmas mode: no 2D canvas to draw textures with.');
  ctx.strokeStyle = ctx.fillStyle = christmasPalette.snowDark.flake;
  ctx.lineCap = 'round';
  const line = (x0: number, y0: number, x1: number, y1: number, width: number, alpha: number) => {
    ctx.lineWidth = width;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  };

  const feather = (startX: number, startY: number, angle: number, length: number) => {
    let x = startX;
    let y = startY;
    const step = 8;
    const steps = Math.max(3, Math.floor(length / step));
    const bend = (Math.random() - 0.5) * 0.09;
    let heading = angle;
    for (let s = 0; s < steps; s++) {
      const along = s / steps;
      const thin = 1 - along * 0.6;
      const nextX = x + Math.cos(heading) * step;
      const nextY = y + Math.sin(heading) * step;
      line(x, y, nextX, nextY, 3.6 * thin, 0.95);
      // Barbs on both sides: short at the root, longest a third of the way up, short at the tip.
      const reach = length * 0.36 * Math.sin(Math.PI * Math.min(1, along * 1.1 + 0.1));
      for (const side of [-1, 1]) {
        const barbAngle = heading + side * (0.9 + Math.random() * 0.25);
        const tipX = nextX + Math.cos(barbAngle) * reach;
        const tipY = nextY + Math.sin(barbAngle) * reach;
        line(nextX, nextY, tipX, tipY, 2.3 * thin, 0.85);
        const twigs = Math.floor(reach / 10);
        for (let k = 1; k <= twigs; k++) {
          const at = k / (twigs + 1);
          const fromX = nextX + (tipX - nextX) * at;
          const fromY = nextY + (tipY - nextY) * at;
          const twig = reach * 0.32 * (1 - at);
          for (const twigSide of [-1, 1]) {
            const twigAngle = barbAngle + twigSide * 0.95;
            line(
              fromX,
              fromY,
              fromX + Math.cos(twigAngle) * twig,
              fromY + Math.sin(twigAngle) * twig,
              1.5,
              0.7
            );
          }
        }
      }
      x = nextX;
      y = nextY;
      heading += bend;
    }
  };

  // A crust of ice grains hugging both edges, thickest at the corner.
  for (let i = 0; i < 1500; i++) {
    const along = Math.random() ** 1.3 * size * 0.92;
    const off = Math.random() ** 2.2 * 30 * (1 - along / size);
    ctx.globalAlpha = 0.2 + Math.random() * 0.4;
    ctx.beginPath();
    ctx.arc(i % 2 ? along : off, i % 2 ? off : along, 0.8 + Math.random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Three long feathers out of the corner itself.
  for (const angle of [0.28, 0.79, 1.29]) {
    feather(2, 2, angle + (Math.random() - 0.5) * 0.15, size * (0.4 + Math.random() * 0.14));
  }
  // Shorter ones rooted along each edge, leaning away from the corner.
  for (let i = 0; i < 34; i++) {
    const along = (0.06 + Math.random() ** 1.4 * 0.8) * size;
    const length = (1 - along / size) ** 1.4 * size * (0.16 + Math.random() * 0.2);
    const lean = 0.25 + Math.random() * 0.6;
    if (i % 2) feather(along, 0, Math.PI / 2 - lean, length);
    else feather(0, along, lean, length);
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  // Kept the way it was drawn, so the texture's (0, 0) is the corner the frost grows from.
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

export class Frost {
  readonly group = new THREE.Group();
  private ice = new WeakMap<Element, Ice>();
  private iceMaterial: THREE.ShaderMaterial;
  private icicleGeometry: THREE.LatheGeometry;
  private icicles: THREE.InstancedMesh;
  private frostMap = frostTexture();
  private frostGeometry = new THREE.PlaneGeometry(1, 1);
  private patches: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  private time = 0;
  private matrix = new THREE.Matrix4();
  private position = new THREE.Vector3();
  private rotation = new THREE.Quaternion();
  private scale = new THREE.Vector3();
  private axis = new THREE.Vector3(0, 0, 1);

  constructor() {
    this.iceMaterial = new THREE.ShaderMaterial({
      vertexShader: ICICLE_VERTEX,
      fragmentShader: ICICLE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTint: { value: new THREE.Vector3(1, 1, 1) },
        uDeep: { value: new THREE.Vector3(1, 1, 1) },
        uBody: { value: 0.1 },
        uSide: { value: 0.3 },
        ...liftUniforms,
      },
    });

    // One icicle, 1px long and 1px wide, hanging from the origin: a slim carrot of ice that
    // flares where it joins the edge, narrows in the uneven rings a real one freezes into,
    // and ends in a fine point with a drop on it.
    const profile: THREE.Vector2[] = [];
    for (let i = 0; i <= 48; i++) {
      const down = i / 48;
      const rings = 1 + 0.1 * Math.sin(down * 27 + 0.6) + 0.05 * Math.sin(down * 63);
      const body = (1 - down) ** 1.15 * 0.72 * rings;
      const flare = 0.28 * Math.exp(-down * 13);
      profile.push(new THREE.Vector2(Math.max(0.016, 0.5 * (body + flare)), -down));
    }
    profile.push(new THREE.Vector2(0.0001, -1.014));
    this.icicleGeometry = new THREE.LatheGeometry(profile, 24);
    this.icicles = new THREE.InstancedMesh(this.icicleGeometry, this.iceMaterial, MAX_ICICLES);
    this.icicles.frustumCulled = false;
    this.icicles.renderOrder = 20;
    this.icicles.count = 0;
    this.group.add(this.icicles);

    // Four patches per floating surface, one for each corner.
    for (let i = 0; i < MAX_SURFACES * 4; i++) {
      const patch = new THREE.Mesh(
        this.frostGeometry,
        new THREE.ShaderMaterial({
          vertexShader: FROST_VERTEX,
          fragmentShader: FROST_FRAGMENT,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            uMap: { value: this.frostMap },
            uTint: { value: new THREE.Vector3(1, 1, 1) },
            uCore: { value: new THREE.Vector3(1, 1, 1) },
            uOpacity: { value: 0.8 },
            uCreep: { value: 0 },
            uTime: { value: 0 },
            uFlip: { value: new THREE.Vector2(i % 2, i % 4 < 2 ? 1 : 0) },
            uOwner: { value: new THREE.Vector4() },
            uOwnerRadius: { value: 0 },
          },
        })
      );
      patch.renderOrder = 21;
      patch.visible = false;
      this.patches.push(patch);
      this.group.add(patch);
    }
  }

  setTheme(theme: 'light' | 'dark') {
    const dark = theme === 'dark';
    const palette = christmasPalette;
    const ice = this.iceMaterial.uniforms;
    uniform(ice, 'uTint').value = shaderColour(dark ? palette.iceDark : palette.iceLight);
    uniform(ice, 'uDeep').value = shaderColour(dark ? palette.iceDeepDark : palette.iceDeepLight);
    // On a white page the glass is drawn by its darker sides; on a dark one by its bright ones.
    uniform(ice, 'uBody').value = dark ? 0.1 : 0.16;
    uniform(ice, 'uSide').value = dark ? 0.26 : 0.5;
    for (const patch of this.patches) {
      const uniforms = patch.material.uniforms;
      uniform(uniforms, 'uTint').value = shaderColour(dark ? palette.frostDark : palette.frostLight);
      uniform(uniforms, 'uCore').value = shaderColour(dark ? palette.frostCoreDark : palette.frostCoreLight);
      uniform(uniforms, 'uOpacity').value = dark ? 0.78 : 0.72;
    }
  }

  private grow(surface: Lifted): Ice {
    const icicles: Icicle[] = [];
    const tallest = Math.min(52, Math.max(12, surface.h * 0.28));
    // They hang from the flat part of the edge only, never from its rounded corners.
    const span = surface.w - Math.max(16, surface.radius * 2);
    let x = Math.random() * 10;
    while (x < span && icicles.length < 90) {
      const long = Math.random() < 0.28;
      const length = tallest * (long ? 0.6 + Math.random() * 0.4 : 0.15 + Math.random() * 0.35);
      icicles.push({
        at: x / span,
        length,
        width: 3.4 + length * 0.12 + Math.random() * 1.8,
        rate: 1 / (7 + Math.random() * 16),
        grown: 0,
        lean: (Math.random() - 0.5) * 0.1,
        falling: false,
        fallen: 0,
        speed: 0,
      });
      x += 7 + Math.random() * 22;
    }
    return { age: 0, width: surface.w, icicles };
  }

  update(frame: FrostFrame) {
    const { dt, height, dpr, pointer, lifted, reducedMotion } = frame;
    this.time += dt;
    let drawn = 0;

    lifted.forEach((surface, index) => {
      let ice = this.ice.get(surface.el);
      if (!ice || Math.abs(ice.width - surface.w) > 24) {
        ice = this.grow(surface);
        this.ice.set(surface.el, ice);
      }
      ice.age += reducedMotion ? 60 : dt;
      const bottom = surface.y + surface.h;
      const inset = Math.max(8, surface.radius);

      // Frost in the four corners.
      const patchSize = Math.min(FROST_SIZE, surface.w * 0.34, surface.h * 0.34);
      for (let corner = 0; corner < 4; corner++) {
        const patch = this.patches[index * 4 + corner];
        const right = corner % 2 === 1;
        const lower = corner >= 2;
        patch.visible = true;
        patch.position.set(
          right ? surface.x + surface.w - patchSize / 2 : surface.x + patchSize / 2,
          -(lower ? bottom - patchSize / 2 : surface.y + patchSize / 2),
          3
        );
        patch.scale.setScalar(patchSize);
        const uniforms = patch.material.uniforms;
        uniform(uniforms, 'uCreep').value = Math.min(1.8, (ice.age / (8 + corner * 1.5)) * 1.8);
        uniform(uniforms, 'uTime').value = this.time;
        uniform(uniforms, 'uOwner').value.set(
          (surface.x + surface.w / 2) * dpr,
          (height - surface.y - surface.h / 2) * dpr,
          (surface.w / 2) * dpr,
          (surface.h / 2) * dpr
        );
        uniform(uniforms, 'uOwnerRadius').value = surface.radius * dpr;
      }

      // Nothing hangs from an edge that is off the bottom of the window.
      if (bottom > height - 6) return;

      for (const icicle of ice.icicles) {
        if (drawn >= MAX_ICICLES) break;
        const x = surface.x + inset + icicle.at * (surface.w - inset * 2);
        if (icicle.falling) {
          icicle.speed += 1300 * dt;
          icicle.fallen += icicle.speed * dt;
          if (bottom + icicle.fallen > height + 80) {
            icicle.falling = false;
            icicle.fallen = 0;
            icicle.speed = 0;
            icicle.grown = 0;
          }
        } else {
          icicle.grown = Math.min(1, icicle.grown + (reducedMotion ? 1 : dt * icicle.rate));
          const reached = icicle.length * icicle.grown;
          if (
            pointer.sweeping &&
            icicle.grown > 0.2 &&
            Math.abs(pointer.x - x) < 26 &&
            pointer.y > bottom - 24 &&
            pointer.y < bottom + reached + 24
          ) {
            icicle.falling = true;
          }
        }
        // Fast at first, slowing as it lengthens.
        const eased = 1 - (1 - icicle.grown) ** 2;
        const length = Math.max(0.01, icicle.length * eased);
        // Rooted a hair inside the edge, so no gap ever shows between ice and surface.
        this.position.set(x, -(bottom - 1.5 + icicle.fallen), 6);
        this.rotation.setFromAxisAngle(this.axis, icicle.lean + icicle.fallen * 0.004);
        this.scale.set(icicle.width * Math.min(1, 0.35 + eased), length, icicle.width * 0.8);
        this.matrix.compose(this.position, this.rotation, this.scale);
        this.icicles.setMatrixAt(drawn++, this.matrix);
      }
    });

    for (let i = lifted.length * 4; i < this.patches.length; i++) this.patches[i].visible = false;
    this.icicles.count = drawn;
    this.icicles.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.iceMaterial.dispose();
    this.icicleGeometry.dispose();
    this.frostGeometry.dispose();
    this.frostMap.dispose();
    for (const patch of this.patches) patch.material.dispose();
  }
}
