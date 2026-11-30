import * as THREE from "three";
import { STATUS } from "../domain/alerts.js";

/** Status colours for the 3D scene, built from the single STATUS table. */
export const STATUS_COLOR = Object.fromEntries(Object.entries(STATUS).map(([key, s]) => [key, new THREE.Color(s.color)]));

export const UV_VERTEX =
  "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

/** Additive vertical light beam that fades upwards (stations, alert cars). */
export function beamMaterial(color, { strength = 1, falloff = 1.8, gain = 2.0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uColor: { value: new THREE.Color(color) }, uStrength: { value: strength } },
    vertexShader: UV_VERTEX,
    fragmentShader: `uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
      void main(){ float a = pow(max(1.0 - vUv.y, 0.0), ${falloff.toFixed(2)}) * uStrength; gl_FragColor = vec4(uColor * a * ${gain.toFixed(2)}, a); }`,
  });
}
