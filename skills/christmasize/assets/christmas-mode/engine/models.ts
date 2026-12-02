/**
 * The ornaments, built as real 3D objects: glass baubles, candy canes, gold stars and
 * bells, wrapped gifts and the bulbs of the light string. Sizes are in page px, each
 * model is centred on its own middle, and `top` says how far above the middle it hangs from.
 */
import * as THREE from 'three';

import { christmasPalette } from '../config';

export interface Ornament {
  object: THREE.Object3D;
  top: number;
}

export type OrnamentKind =
  | 'bauble-red'
  | 'bauble-green'
  | 'bauble-gold'
  | 'bauble-silver'
  | 'cane'
  | 'star'
  | 'bell'
  | 'gift-red'
  | 'gift-green';

export const ORNAMENT_KINDS: OrnamentKind[] = [
  'bauble-red',
  'bauble-green',
  'bauble-gold',
  'bauble-silver',
  'cane',
  'star',
  'bell',
  'gift-red',
  'gift-green',
];

function candyStripes(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Christmas mode: no 2D canvas to draw textures with.');
  ctx.fillStyle = christmasPalette.candyWhite;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = christmasPalette.red;
  // Diagonal bands that tile, so they wind round the cane as one unbroken stripe.
  for (let k = -1; k <= 2; k++) {
    for (const [offset, band] of [
      [0, 15],
      [21, 4],
    ]) {
      const x = k * 32 + offset;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + band, 0);
      ctx.lineTo(x + band - size, size);
      ctx.lineTo(x - size, size);
      ctx.closePath();
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 1);
  texture.anisotropy = 8;
  return texture;
}

/** A soft round glow, for the light a bulb throws around itself. */
export function glowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Christmas mode: no 2D canvas to draw textures with.');
  const white = christmasPalette.snowDark.flake;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `${white}FF`);
  gradient.addColorStop(0.18, `${white}99`);
  gradient.addColorStop(0.45, `${white}33`);
  gradient.addColorStop(1, `${white}00`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export class OrnamentKit {
  private disposables: { dispose(): void }[] = [];
  private gold: THREE.MeshPhysicalMaterial;
  private glass: Record<string, THREE.MeshPhysicalMaterial>;
  private candy: THREE.MeshPhysicalMaterial;
  private wrap: Record<string, THREE.MeshPhysicalMaterial>;
  readonly socket: THREE.MeshStandardMaterial;
  private sphere: THREE.SphereGeometry;
  private capGeometry: THREE.CylinderGeometry;
  private loopGeometry: THREE.TorusGeometry;
  private bandGeometry: THREE.TorusGeometry;
  private caneGeometry: THREE.TubeGeometry;
  private caneTip: THREE.SphereGeometry;
  private caneEnds: THREE.Vector3[];
  private starGeometry: THREE.ExtrudeGeometry;
  private bellGeometry: THREE.LatheGeometry;
  private boxGeometry: THREE.BoxGeometry;
  private ribbonGeometry: THREE.BoxGeometry;
  private bowGeometry: THREE.TorusGeometry;
  readonly bulbGeometry: THREE.LatheGeometry;
  readonly socketGeometry: THREE.CylinderGeometry;

  /** `prepare` is applied to every material, so all of them fade near the cursor. */
  constructor(private prepare: <T extends THREE.Material>(material: T) => T) {
    const keep = <T extends { dispose(): void }>(item: T): T => {
      this.disposables.push(item);
      return item;
    };
    const material = (options: THREE.MeshPhysicalMaterialParameters) =>
      keep(prepare(new THREE.MeshPhysicalMaterial(options)));

    this.gold = material({ color: christmasPalette.gold, metalness: 1, roughness: 0.22 });
    const glass = (color: string) =>
      material({
        color,
        metalness: 0.92,
        roughness: 0.14,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.35,
      });
    this.glass = {
      red: glass(christmasPalette.red),
      green: glass(christmasPalette.green),
      gold: glass(christmasPalette.gold),
      silver: glass(christmasPalette.silver),
    };
    this.candy = material({
      map: keep(candyStripes()),
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    });
    this.wrap = {
      red: material({ color: christmasPalette.red, roughness: 0.42, clearcoat: 0.4 }),
      green: material({ color: christmasPalette.green, roughness: 0.42, clearcoat: 0.4 }),
    };
    this.socket = keep(
      prepare(new THREE.MeshStandardMaterial({ color: christmasPalette.wire, roughness: 0.55 }))
    );

    this.sphere = keep(new THREE.SphereGeometry(10, 48, 32));
    this.capGeometry = keep(new THREE.CylinderGeometry(2.6, 3.1, 3.2, 20));
    this.loopGeometry = keep(new THREE.TorusGeometry(1.8, 0.45, 8, 20));
    this.bandGeometry = keep(new THREE.TorusGeometry(10.05, 0.5, 8, 64));

    // Candy cane: a straight shaft with a hook over the top.
    const cane: THREE.Vector3[] = [];
    for (let y = -20; y <= 8; y += 4) cane.push(new THREE.Vector3(0, y, 0));
    for (let step = 1; step <= 12; step++) {
      const angle = Math.PI - (step / 12) * Math.PI * 1.2;
      cane.push(new THREE.Vector3(6 + Math.cos(angle) * 6, 8 + Math.sin(angle) * 6, 0));
    }
    const caneCurve = new THREE.CatmullRomCurve3(cane);
    this.caneGeometry = keep(new THREE.TubeGeometry(caneCurve, 96, 2.7, 16));
    this.caneTip = keep(new THREE.SphereGeometry(2.7, 16, 12));
    this.caneEnds = [cane[0], cane[cane.length - 1]];

    const star = new THREE.Shape();
    for (let point = 0; point < 10; point++) {
      const radius = point % 2 === 0 ? 11.5 : 4.9;
      const angle = Math.PI / 2 + (point * Math.PI) / 5;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (point === 0) star.moveTo(x, y);
      else star.lineTo(x, y);
    }
    star.closePath();
    this.starGeometry = keep(
      new THREE.ExtrudeGeometry(star, {
        depth: 2.6,
        bevelEnabled: true,
        bevelThickness: 1.6,
        bevelSize: 1.3,
        bevelSegments: 3,
      })
    );
    this.starGeometry.center();

    const bell = [
      [0.2, 9.5],
      [1.7, 9.4],
      [2.5, 8],
      [3.1, 4.5],
      [4.2, 0],
      [5.9, -4.2],
      [7.9, -7.2],
      [8.9, -8.6],
      [8.7, -9.6],
      [7.6, -9.5],
    ].map(([radius, y]) => new THREE.Vector2(radius, y));
    this.bellGeometry = keep(new THREE.LatheGeometry(bell, 40));

    this.boxGeometry = keep(new THREE.BoxGeometry(16, 13, 16));
    this.ribbonGeometry = keep(new THREE.BoxGeometry(16.4, 13.4, 3.2));
    this.bowGeometry = keep(new THREE.TorusGeometry(2.8, 0.9, 8, 20));

    // A C9 bulb: pointing down from its socket, which sits at the origin.
    const bulb = [
      [0.01, -22],
      [1.7, -21.2],
      [3.5, -18.6],
      [4.7, -15.2],
      [5, -12],
      [4.5, -9],
      [3.4, -6.6],
      [2.6, -5],
    ].map(([radius, y]) => new THREE.Vector2(radius, y));
    this.bulbGeometry = keep(new THREE.LatheGeometry(bulb, 24));
    this.socketGeometry = keep(new THREE.CylinderGeometry(2.7, 2.7, 5.4, 16));
    this.socketGeometry.translate(0, -2.7, 0);
  }

  /** A bulb's own material: each one glows at its own strength. */
  bulbMaterial(colour: string): THREE.MeshPhysicalMaterial {
    const tint = new THREE.Color(colour);
    return this.prepare(
      new THREE.MeshPhysicalMaterial({
        color: tint.clone().multiplyScalar(0.35),
        emissive: tint,
        emissiveIntensity: 1.4,
        roughness: 0.22,
        clearcoat: 1,
      })
    );
  }

  build(kind: OrnamentKind): Ornament {
    const group = new THREE.Group();
    const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const item = new THREE.Mesh(geometry, material);
      group.add(item);
      return item;
    };

    if (kind.startsWith('bauble')) {
      const colour = kind.slice('bauble-'.length);
      mesh(this.sphere, this.glass[colour]);
      mesh(this.capGeometry, this.gold).position.y = 10.9;
      mesh(this.loopGeometry, this.gold).position.y = 13.7;
      if (colour === 'red' || colour === 'green') {
        mesh(this.bandGeometry, this.gold).rotation.x = Math.PI / 2;
      }
      return { object: group, top: 15 };
    }
    if (kind === 'cane') {
      mesh(this.caneGeometry, this.candy);
      for (const end of this.caneEnds) mesh(this.caneTip, this.candy).position.copy(end);
      group.position.x = -5;
      const centred = new THREE.Group();
      centred.add(group);
      return { object: centred, top: 14.5 };
    }
    if (kind === 'star') {
      mesh(this.starGeometry, this.gold);
      return { object: group, top: 11.5 };
    }
    if (kind === 'bell') {
      const body = mesh(this.bellGeometry, this.gold);
      (body.material as THREE.Material).side = THREE.DoubleSide;
      const clapper = mesh(this.caneTip, this.gold);
      clapper.position.y = -9.6;
      clapper.scale.setScalar(0.85);
      mesh(this.loopGeometry, this.gold).position.y = 10.6;
      return { object: group, top: 12 };
    }
    const colour = kind.slice('gift-'.length);
    mesh(this.boxGeometry, this.wrap[colour]);
    mesh(this.ribbonGeometry, this.gold);
    mesh(this.ribbonGeometry, this.gold).rotation.y = Math.PI / 2;
    for (const side of [-1, 1]) {
      const loop = mesh(this.bowGeometry, this.gold);
      loop.position.set(side * 2.6, 8.4, 0);
      loop.rotation.set(0.5, 0, side * 0.5);
    }
    return { object: group, top: 9 };
  }

  dispose() {
    for (const item of this.disposables) item.dispose();
  }
}
