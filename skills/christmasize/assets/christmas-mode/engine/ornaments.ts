/**
 * Ornaments on the floor of the window: baubles, candy canes, bells, stars and gifts that
 * drop in, settle on the snow along the bottom edge and stay there. They are solid: they
 * bump into each other and the sides of the window, and the cursor moves them. Run into
 * one to push it, hit it fast to kick it, come up under it to throw it, click it to pop
 * it into the air. Clicks still reach the app underneath.
 */
import * as THREE from 'three';

import { hideBehindLifted } from './lift';
import { ORNAMENT_KINDS, OrnamentKit, type OrnamentKind } from './models';

export interface OrnamentFrame {
  dt: number;
  width: number;
  height: number;
  pointer: { x: number; y: number; vx: number; vy: number };
  /** The top of the snow lying on the bottom of the window, at a given x. */
  groundTop: (x: number) => number;
  /** A blizzard's wind, in px a second: it rolls and slides them along the floor. 0 otherwise. */
  wind: number;
  reducedMotion: boolean;
}

interface Body {
  object: THREE.Object3D;
  kind: OrnamentKind;
  scale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  mass: number;
  /** Rolls like a ball; the others slide to a stop and lie flat. */
  round: boolean;
  spin: THREE.Vector3;
  grounded: boolean;
  /** Seconds before it drops in. */
  delay: number;
  /** Counts up from 0 once it has been cleared away; gone at 1. */
  leaving: number;
}

export const MAX_ORNAMENTS = 96;
const GRAVITY = 1500;
const CURSOR_RADIUS = 18;
/** The angle a shape comes to rest at: a gift on a face, a cane on its side, a star on two points. */
const REST_STEP: Partial<Record<OrnamentKind, number>> = {
  'gift-red': Math.PI / 2,
  'gift-green': Math.PI / 2,
  cane: Math.PI,
  bell: Math.PI / 2,
  star: (Math.PI * 2) / 5,
};
const REST_OFFSET: Partial<Record<OrnamentKind, number>> = { cane: Math.PI / 2 };

export class Ornaments {
  readonly group = new THREE.Group();
  private kit = new OrnamentKit(hideBehindLifted);
  private bodies: Body[] = [];
  private width = 1200;

  /** How many are on the floor or on their way down, not counting those being cleared. */
  get count() {
    return this.bodies.filter(body => body.leaving < 0).length;
  }

  /** Drops in or clears away ornaments until there are `target` of them. */
  setCount(target: number) {
    const wanted = Math.max(0, Math.min(MAX_ORNAMENTS, Math.round(target) || 0));
    const present = this.bodies.filter(body => body.leaving < 0);
    for (let i = present.length; i < wanted; i++) this.drop((i - present.length) * 0.07);
    for (let i = wanted; i < present.length; i++) {
      const body = present[i];
      body.leaving = 0;
      body.vy = -260 - Math.random() * 420;
      body.vx += (Math.random() - 0.5) * 500;
    }
  }

  private drop(delay: number) {
    const kind = ORNAMENT_KINDS[Math.floor(Math.random() * ORNAMENT_KINDS.length)];
    const { object } = this.kit.build(kind);
    const scale = 1.05 + Math.random() * 0.45;
    object.scale.setScalar(scale);
    object.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    object.visible = false;
    object.renderOrder = 12;
    this.group.add(object);
    const radius = (kind === 'cane' ? 11.5 : 10.5) * scale;
    this.bodies.push({
      object,
      kind,
      scale,
      x: this.width * (0.04 + Math.random() * 0.92),
      y: -40 - Math.random() * 160,
      vx: (Math.random() - 0.5) * 120,
      vy: 80 + Math.random() * 160,
      radius,
      mass: radius * radius,
      round: kind.startsWith('bauble'),
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 7,
        (Math.random() - 0.5) * 7,
        (Math.random() - 0.5) * 5
      ),
      grounded: false,
      delay,
      leaving: -1,
    });
  }

  /** A click on an ornament pops it up and away from the cursor. */
  poke(x: number, y: number) {
    for (const body of this.bodies) {
      const dx = body.x - x;
      const dy = body.y - y;
      const distance = Math.hypot(dx, dy);
      if (body.delay > 0 || distance > body.radius + 8) continue;
      body.vx += (distance > 1 ? dx / distance : 0) * 320 + (Math.random() - 0.5) * 160;
      body.vy = -620 - Math.random() * 260;
      body.spin.set(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 8
      );
      body.grounded = false;
    }
  }

  update(frame: OrnamentFrame) {
    const { width, height, pointer, groundTop } = frame;
    this.width = width;
    const active = this.bodies.filter(body => body.delay <= 0);
    for (const body of this.bodies) {
      if (body.delay > 0) body.delay -= frame.dt;
    }

    // Small steps keep fast ornaments from passing through each other or the cursor.
    const steps = 3;
    const dt = frame.dt / steps;
    const cursorSpeed = Math.hypot(pointer.vx, pointer.vy);
    const cursorScale = cursorSpeed > 3200 ? 3200 / cursorSpeed : 1;
    const cursorVx = pointer.vx * cursorScale;
    const cursorVy = pointer.vy * cursorScale;

    for (let step = 1; step <= steps; step++) {
      // Where the cursor was at this point of the frame.
      const back = (steps - step) * dt;
      const cursorX = pointer.x - pointer.vx * back;
      const cursorY = pointer.y - pointer.vy * back;

      for (const body of active) {
        body.vy += GRAVITY * dt;
        body.vx *= Math.exp(-0.35 * dt);
        if (frame.wind) body.vx += (frame.wind * 0.8 - body.vx) * (body.round ? 0.9 : 0.5) * dt;
        body.x += body.vx * dt;
        body.y += body.vy * dt;

        if (body.leaving < 0) {
          // The cursor is a solid thing: whatever it runs into takes on its speed.
          const dx = body.x - cursorX;
          const dy = body.y - cursorY;
          const reach = body.radius + CURSOR_RADIUS;
          const distance = Math.hypot(dx, dy);
          if (distance < reach && distance > 0.01) {
            const nx = dx / distance;
            const ny = dy / distance;
            body.x += nx * (reach - distance);
            body.y += ny * (reach - distance);
            const closing = (body.vx - cursorVx) * nx + (body.vy - cursorVy) * ny;
            if (closing < 0) {
              body.vx -= closing * nx * 1.35;
              body.vy -= closing * ny * 1.35;
              body.spin.z += (nx * cursorVy - ny * cursorVx) * 0.004;
              body.grounded = false;
            }
          }

          // The sides of the window.
          if (body.x < body.radius) {
            body.x = body.radius;
            body.vx = Math.abs(body.vx) * 0.5;
          } else if (body.x > width - body.radius) {
            body.x = width - body.radius;
            body.vx = -Math.abs(body.vx) * 0.5;
          }

          // The floor: the snow along the bottom edge, with the ornament sunk a little into it.
          const floor = Math.min(height, groundTop(body.x)) - body.radius * 0.72;
          body.grounded = false;
          if (body.y >= floor) {
            body.y = floor;
            if (body.vy > 0) body.vy = body.vy > 90 ? -body.vy * 0.34 : 0;
            body.grounded = true;
            body.vx *= Math.exp(-(body.round ? 1.3 : 5.5) * dt);
            if (Math.abs(body.vx) < 3) body.vx = 0;
          }
        }
      }

      // Ornaments against each other.
      for (let i = 0; i < active.length; i++) {
        const a = active[i];
        if (a.leaving >= 0) continue;
        for (let j = i + 1; j < active.length; j++) {
          const b = active[j];
          if (b.leaving >= 0) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const reach = a.radius + b.radius;
          if (Math.abs(dx) >= reach || Math.abs(dy) >= reach) continue;
          const distance = Math.hypot(dx, dy);
          if (distance >= reach || distance < 0.01) continue;
          const nx = dx / distance;
          const ny = dy / distance;
          const total = a.mass + b.mass;
          const overlap = (reach - distance) * 0.8;
          a.x -= nx * overlap * (b.mass / total);
          a.y -= ny * overlap * (b.mass / total);
          b.x += nx * overlap * (a.mass / total);
          b.y += ny * overlap * (a.mass / total);
          const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (closing >= 0) continue;
          const impulse = (-1.3 * closing) / (1 / a.mass + 1 / b.mass);
          a.vx -= (impulse / a.mass) * nx;
          a.vy -= (impulse / a.mass) * ny;
          b.vx += (impulse / b.mass) * nx;
          b.vy += (impulse / b.mass) * ny;
        }
      }
    }

    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const body = this.bodies[i];
      if (body.delay > 0) continue;
      const { object, spin } = body;
      object.visible = true;

      if (body.leaving >= 0) {
        body.leaving += frame.dt / 0.45;
        object.scale.setScalar(body.scale * Math.max(0, 1 - body.leaving) ** 1.5);
        if (body.leaving >= 1 || body.y > height + 200) {
          this.group.remove(object);
          this.bodies.splice(i, 1);
          continue;
        }
      } else if (body.y > height + 400) {
        // Fell out of the window somehow: bring it back from the top.
        body.y = -60;
        body.vy = 0;
      }

      if (body.grounded) {
        // A ball rolls with its movement; anything else lies down flat, facing out.
        const settle = Math.min(1, frame.dt * 6);
        spin.x *= 1 - settle;
        spin.y *= 1 - settle;
        if (body.round) {
          spin.z = -body.vx / body.radius;
        } else {
          spin.z *= 1 - settle;
          const stride = REST_STEP[body.kind] ?? Math.PI / 2;
          const offset = REST_OFFSET[body.kind] ?? 0;
          const rest = Math.round((object.rotation.z - offset) / stride) * stride + offset;
          object.rotation.z += (rest - object.rotation.z) * settle;
          object.rotation.x +=
            (Math.round(object.rotation.x / Math.PI) * Math.PI - object.rotation.x) * settle;
          object.rotation.y +=
            (Math.round(object.rotation.y / Math.PI) * Math.PI - object.rotation.y) * settle;
        }
      }
      object.rotation.x += spin.x * frame.dt;
      object.rotation.y += spin.y * frame.dt;
      object.rotation.z += spin.z * frame.dt;
      // Each a hair nearer than the last, so two that overlap never flicker.
      object.position.set(body.x, -body.y, 8 + i * 0.05);
    }
  }

  dispose() {
    this.kit.dispose();
  }
}
