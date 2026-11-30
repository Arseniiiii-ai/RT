import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Camera director. Wraps OrbitControls with smooth flights between views and
 * a follow mode that keeps a moving focus (the train or one car) in frame
 * while the user can still orbit and zoom freely.
 */
export function createDirector(camera, dom) {
  const controls = new OrbitControls(camera, dom);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 0.3;
  controls.maxDistance = 1100;
  controls.maxPolarAngle = 1.46;
  controls.screenSpacePanning = false;
  controls.zoomSpeed = 1.1;

  let focus = null;
  let flight = null;
  const lastFocus = new THREE.Vector3();
  const listeners = new Set();

  controls.addEventListener("start", () => {
    if (flight) {
      flight = null;
      if (focus) lastFocus.copy(focus());
    }
    listeners.forEach((fn) => fn());
  });

  function flyTo({ focusFn, offset, duration = 1.6 }) {
    const fromTarget = controls.target.clone();
    const fromOffset = camera.position.clone().sub(fromTarget);
    flight = { t: 0, duration, fromTarget, fromOffset, offset: offset.clone() };
    focus = focusFn;
  }

  const target = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const toDir = new THREE.Vector3();
  const delta = new THREE.Vector3();

  function update(dt) {
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / flight.duration);
      const k = ease(flight.t);
      const end = focus();
      target.lerpVectors(flight.fromTarget, end, k);
      const fromLen = flight.fromOffset.length();
      const toLen = flight.offset.length();
      const len = Math.exp(THREE.MathUtils.lerp(Math.log(fromLen), Math.log(toLen), k));
      dir.copy(flight.fromOffset).normalize();
      toDir.copy(flight.offset).normalize();
      dir.lerp(toDir, k).normalize();
      const travel = flight.fromTarget.distanceTo(end);
      const lift = Math.sin(Math.PI * k) * Math.min(30, travel * 0.25);
      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(dir, len);
      camera.position.y += lift;
      if (flight.t >= 1) {
        flight = null;
        lastFocus.copy(end);
      }
    } else if (focus) {
      const f = focus();
      delta.subVectors(f, lastFocus);
      camera.position.add(delta);
      controls.target.add(delta);
      lastFocus.copy(f);
    }
    controls.update();
  }

  function dolly(factor) {
    flight = null;
    const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
    const len = THREE.MathUtils.clamp(offset.length(), controls.minDistance, controls.maxDistance);
    offset.setLength(len);
    camera.position.copy(controls.target).add(offset);
    if (focus) lastFocus.copy(focus());
  }

  return {
    controls,
    flyTo,
    update,
    dolly,
    isFlying: () => Boolean(flight),
    distance: () => camera.position.distanceTo(controls.target),
    onUser: (fn) => listeners.add(fn),
  };
}
