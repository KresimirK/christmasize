/**
 * Floating surfaces (dialogs, sheets, popovers, menus) sit in front of the weather: snow
 * and decorations pass behind them. This finds them each frame and gives every shader the
 * same list of rounded rectangles to stay out of.
 */
import * as THREE from 'three';

import { christmasConfig } from '../config';

const LIFT_SELECTOR = christmasConfig.liftedSelector;
const MAX_LIFTED = 4;

export interface Lifted {
  el: Element;
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
}

/** How solid a computed CSS colour is, 0 to 1. */
export function alphaOf(color: string): number {
  if (!color || color === 'transparent') return 0;
  const slash = color.lastIndexOf('/');
  if (slash > -1) return Number.parseFloat(color.slice(slash + 1)) || 0;
  if (color.startsWith('rgba')) return Number.parseFloat(color.slice(color.lastIndexOf(',') + 1)) || 0;
  return 1;
}

/**
 * A dialog or menu that floats over the page, not a list that is part of it: it matches the
 * lifted selector and either it or the wrapper a positioning library puts round it is fixed
 * to the window.
 */
export function isLifted(el: Element, style: CSSStyleDeclaration): boolean {
  if (!el.matches(LIFT_SELECTOR)) return false;
  if (style.position === 'fixed') return true;
  const wrapper = el.parentElement;
  if (!wrapper || wrapper === document.body) return false;
  return (
    wrapper.matches(christmasConfig.floatingWrapperSelector) ||
    getComputedStyle(wrapper).position === 'fixed'
  );
}

export function findLifted(): Lifted[] {
  const found: Lifted[] = [];
  for (const el of Array.from(document.querySelectorAll(LIFT_SELECTOR))) {
    const style = getComputedStyle(el);
    if (!isLifted(el, style) || style.visibility === 'hidden') continue;
    // On its way out (a menu fading as it closes): the weather is not kept off it any longer.
    if (el.getAttribute('data-state') === 'closed' || Number(style.opacity) < 0.5) continue;
    if (el.parentElement?.closest(LIFT_SELECTOR)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 36) continue;
    found.push({
      el,
      x: rect.left,
      y: rect.top,
      w: rect.width,
      h: rect.height,
      radius: Math.min(Number.parseFloat(style.borderTopLeftRadius) || 0, rect.height / 2),
    });
  }
  // The last ones in the page are the ones on top.
  return found.slice(-MAX_LIFTED);
}

/** Shared by every material: the rectangles to stay out of, in canvas px. */
export const liftUniforms = {
  uLift: { value: Array.from({ length: MAX_LIFTED }, () => new THREE.Vector4()) },
  uLiftRadius: { value: Array.from({ length: MAX_LIFTED }, () => 0) },
  uLiftCount: { value: 0 },
};

export function setLifted(lifted: Lifted[], dpr: number, height: number) {
  liftUniforms.uLiftCount.value = lifted.length;
  lifted.forEach((item, i) => {
    liftUniforms.uLift.value[i].set(
      (item.x + item.w / 2) * dpr,
      (height - item.y - item.h / 2) * dpr,
      (item.w / 2) * dpr,
      (item.h / 2) * dpr
    );
    liftUniforms.uLiftRadius.value[i] = item.radius * dpr;
  });
}

/** `liftCover(gl_FragCoord.xy)` is 1 inside a floating surface and 0 outside. */
export const LIFT_GLSL = /* glsl */ `
  uniform vec4 uLift[${MAX_LIFTED}];
  uniform float uLiftRadius[${MAX_LIFTED}];
  uniform int uLiftCount;
  float roundedBox(vec2 p, vec4 box, float radius) {
    vec2 q = abs(p - box.xy) - box.zw + radius;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  }
  float liftCover(vec2 p) {
    float cover = 0.0;
    for (int i = 0; i < ${MAX_LIFTED}; i++) {
      if (i >= uLiftCount) break;
      cover = max(cover, 1.0 - smoothstep(-1.0, 0.5, roundedBox(p, uLift[i], uLiftRadius[i])));
    }
    return cover;
  }
`;

/** For a solid material: not drawn at all where a floating surface is in front of it. */
export function hideBehindLifted<T extends THREE.Material>(material: T): T {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, liftUniforms);
    shader.fragmentShader = `${LIFT_GLSL}\n${shader.fragmentShader}`.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      if (liftCover(gl_FragCoord.xy) > 0.5) discard;`
    );
  };
  return material;
}
