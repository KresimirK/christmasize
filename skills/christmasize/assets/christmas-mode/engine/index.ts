/**
 * Christmas mode's scene: one see-through WebGL canvas over the whole app. The camera is
 * set so that the plane at z = 0 lines up with the page pixel for pixel, which lets snow
 * land exactly on the interface while everything in front of and behind it has real depth.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { Decorations } from './decorations';
import { Frost } from './frost';
import { LedgeScanner } from './ledges';
import { Ornaments } from './ornaments';
import { findLifted, setLifted } from './lift';
import { addRules } from './sheet';
import { Snow, type Weather } from './snow';
import { christmasConfig } from '../config';

export interface ChristmasEngine {
  /** `instant`: already falling across the window, for a page reloaded with it on. */
  setSnow(level: Weather, instant?: boolean): void;
  /** Off: snow falls past the page and what has built up is blown away. */
  setPiling(on: boolean): void;
  /** `instant` hangs them with no entrance, for a page reloaded with them already on. */
  setDecorations(on: boolean, instant?: boolean): void;
  /** The string of lights woven through the garland. */
  setLights(on: boolean, instant?: boolean): void;
  /** How many ornaments lie on the floor of the window: more drop in, fewer are cleared. */
  setOrnaments(count: number, instant?: boolean): void;
  setTheme(theme: 'light' | 'dark'): void;
  sweepAll(): void;
  dispose(): void;
}

const FIELD_OF_VIEW = 30;
/** On <html> while the cursor is brushing snow off a pile: the cursor is a hand, everywhere. */
const BRUSHING = 'christmas-brushing';
const BRUSH_CSS = `html.${BRUSHING}, html.${BRUSHING} * { cursor: grab !important; }`;
const PRESSABLE =
  'button, a, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], [role="checkbox"], input, textarea, select, label';

export function createChristmasEngine(canvas: HTMLCanvasElement): ChristmasEngine {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 10, 10000);
  // Soft studio reflections for the glass and metal ornaments.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environment = environment;
  const key = new THREE.DirectionalLight(0xFFFFFF, 2.4);
  scene.add(key, key.target, new THREE.AmbientLight(0xFFFFFF, 0.5));

  // Brushing snow off a pile with the mouse should feel like brushing it with your hand.
  const removeBrushRules = addRules(BRUSH_CSS);
  const scanner = new LedgeScanner(canvas);
  const snow = new Snow();
  const decorations = new Decorations();
  const frost = new Frost();
  const ornaments = new Ornaments();
  scene.add(snow.group, decorations.group, frost.group, ornaments.group);
  scanner.onDrop = ledge => snow.drop(ledge);

  let width = 0;
  let height = 0;
  let focus = 1000;
  let theme: 'light' | 'dark' = 'light';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const resize = () => {
    width = window.innerWidth;
    height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    focus = height / 2 / Math.tan(THREE.MathUtils.degToRad(FIELD_OF_VIEW / 2));
    camera.aspect = width / height;
    camera.far = focus * 4;
    camera.position.set(width / 2, -height / 2, focus);
    camera.lookAt(width / 2, -height / 2, 0);
    camera.updateProjectionMatrix();
    key.position.set(width / 2 - 700, 500, 1400);
    key.target.position.set(width / 2, -height / 2, 0);
    snow.resize(width, height);
    snow.setTheme(theme, dpr);
    decorations.layout(width, height);
  };

  const pointer = { x: -999, y: -999, lastX: -999, lastY: -999, vx: 0, vy: 0, shift: false };
  /** The cursor's speed, smoothed, so one jumpy frame does not count as a fast stroke. */
  let pace = 0;
  const onMove = (event: PointerEvent) => {
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.shift = event.shiftKey;
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Shift') pointer.shift = event.type === 'keydown';
  };
  const onBlur = () => {
    pointer.shift = false;
  };
  const onPress = (event: PointerEvent) => {
    const pressed = (event.target as Element | null)?.closest?.(PRESSABLE);
    if (pressed) snow.shake(scanner.within(pressed));
    ornaments.poke(event.clientX, event.clientY);
  };
  window.addEventListener('pointermove', onMove, { capture: true, passive: true });
  window.addEventListener('pointerdown', onPress, { capture: true, passive: true });
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', resize);
  resize();

  let weather: Weather = 'none';
  let handShown = false;
  let brushSeen = -9;
  let brushedAt = -1e9;
  let raf = 0;
  let last = performance.now();
  let time = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden || dt <= 0) return;
    advance(dt, now);
  };
  const advance = (dt: number, now: number) => {
    time += dt;

    pointer.vx = pointer.lastX < -900 ? 0 : (pointer.x - pointer.lastX) / dt;
    pointer.vy = pointer.lastY < -900 ? 0 : (pointer.y - pointer.lastY) / dt;
    pointer.lastX = pointer.x;
    pointer.lastY = pointer.y;

    // Shift is the broom; so is a fast stroke of the mouse, harder the faster it goes.
    pace += (Math.hypot(pointer.vx, pointer.vy) - pace) * Math.min(1, dt * 12);
    const sweep = pointer.shift ? 1 : Math.max(0, Math.min(1, (pace - 1000) / 1200));
    const lifted = findLifted();
    setLifted(lifted, renderer.getPixelRatio(), height);
    // In a blizzard nothing settles, so there is nothing to look for.
    if (weather !== 'blizzard') scanner.tick(now, 6);
    scanner.reposition();
    snow.update({
      dt,
      time,
      width,
      height,
      focus,
      pointer: {
        x: pointer.x,
        y: pointer.y,
        vx: pointer.vx,
        vy: pointer.vy,
        sweep,
        broom: pointer.shift,
      },
      ledges: scanner.ledges,
    });
    // The cursor turns into a hand while it is brushing snow off a pile, and back a moment after
    // (in real time: on a slow machine the scene's own clock runs behind).
    if (snow.lastBrushed !== brushSeen) {
      brushSeen = snow.lastBrushed;
      brushedAt = now;
    }
    const brushing = now - brushedAt < 300;
    if (brushing !== handShown) {
      handShown = brushing;
      document.documentElement.classList.toggle(BRUSHING, brushing);
    }
    decorations.update({ dt, time, width, height, pointer, wind: snow.gale, reducedMotion });
    frost.update({
      dt,
      height,
      dpr: renderer.getPixelRatio(),
      pointer: { x: pointer.x, y: pointer.y, sweeping: sweep > 0.2 },
      lifted,
      reducedMotion,
    });
    ornaments.update({
      dt,
      width,
      height,
      pointer,
      groundTop: x => snow.groundTop(x),
      wind: snow.gale,
      reducedMotion,
    });
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);

  return {
    setSnow: (level, instant) => {
      // The blizzard strips the page of the snow lying on it.
      if (level === 'blizzard' && weather !== 'blizzard') {
        snow.sweepAll(scanner.ledges);
        scanner.forget();
      }
      weather = level;
      snow.setLevel(level, instant);
    },
    setPiling: on => {
      snow.setPiling(on);
      if (!on) {
        snow.sweepAll(scanner.ledges);
        scanner.forget();
      }
    },
    setDecorations: (on, instant) => decorations.setOn(on, instant),
    setLights: (on, instant) => decorations.setLights(on, instant),
    setOrnaments: (count, instant) => {
      // The ones on the floor only when the app has them switched on (config.ts); the ones
      // hanging on thread come and go with the Ornaments switch either way.
      ornaments.setCount(christmasConfig.floorOrnaments ? count : 0);
      decorations.setHanging(count > 0, instant);
    },
    setTheme: next => {
      theme = next;
      snow.setTheme(theme, renderer.getPixelRatio());
      decorations.setTheme(theme);
      frost.setTheme(theme);
    },
    sweepAll: () => {
      snow.sweepAll(scanner.ledges);
      scanner.forget();
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      document.documentElement.classList.remove(BRUSHING);
      removeBrushRules();
      window.removeEventListener('pointermove', onMove, { capture: true });
      window.removeEventListener('pointerdown', onPress, { capture: true });
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', resize);
      scanner.dispose();
      snow.dispose();
      decorations.dispose();
      frost.dispose();
      ornaments.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
