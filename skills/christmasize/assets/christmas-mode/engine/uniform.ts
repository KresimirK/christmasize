import type * as THREE from 'three';

/**
 * One of a material's shader settings, by name. three.js types `material.uniforms` as a
 * loose lookup; reading through this keeps strict TypeScript settings and linters content.
 */
export function uniform(uniforms: Record<string, THREE.IUniform>, name: string): THREE.IUniform {
  const found = uniforms[name];
  if (!found) throw new Error(`Christmas mode: no shader setting named ${name}.`);
  return found;
}
