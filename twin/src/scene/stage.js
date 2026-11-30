import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { buildRoute, NORTH } from "../geo/route.js";
import { createWorld } from "./world.js";
import { createTrack } from "./track.js";
import { createTrain, CAR } from "./train.js";
import { createInterior, SENSOR_PINS } from "./interior.js";
import { createDirector } from "./director.js";
import { createLabels } from "./labels.js";

const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();
const STATION_LIFT = { terminal: new THREE.Vector3(0, 4.5, 0), other: new THREE.Vector3(0, 1.8, 0) };
const HEAD_LIFT = new THREE.Vector3(0, 0.9, 0);
const NUMBER_LIFT = new THREE.Vector3(0, CAR.h / 2 + 0.07, 0);
const ALERT_LIFT = new THREE.Vector3(0, 1.9, 0);
const CAR_FOCUS_DROP = new THREE.Vector3(0, -0.02, 0);

/**
 * The 3D stage. It knows nothing about data sources. The app feeds it a trip
 * progress, a status per position, the selected car and label text.
 */
export function createStage({ canvas, labelsEl, cars, tripLabel, onPick, onUserCamera, reducedMotion, debug = false }) {
  const positions = cars.map((c) => c.position);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: debug,
  });
  if (!renderer.getContext()) throw new Error("WebGL unavailable");
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 1600);
  camera.position.set(0, 90, 100);

  const route = buildRoute();
  createWorld(scene, route);
  const track = createTrack(scene, route);
  const train = createTrain(scene, route, positions);
  const interior = createInterior();
  const director = createDirector(camera, canvas);
  const labels = createLabels(labelsEl, camera);
  director.onUser(() => onUserCamera?.());

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.42, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const state = {
    view: "route",
    selected: null,
    hovered: null,
    progress: -1,
    portrait: false,
    insetLeft: 0,
    insetRight: 0,
  };

  function resize() {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    const ratio = Math.min(window.devicePixelRatio || 1, w < 700 ? 1.5 : 2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    labels.setSize(w, h);
    camera.aspect = w / h;
    state.portrait = w / h < 1.05;
    // Keep the focus centred in the area not covered by side panels.
    const shift = (state.insetRight - state.insetLeft) / 2;
    if (Math.abs(shift) > 1 && !state.portrait) camera.setViewOffset(w, h, shift, 0, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // One table describes each camera view: where to look, from where, how fast.
  const side = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const focusVec = new THREE.Vector3();
  const offset = (t, along, up, across) => {
    side.set(-t.z, 0, t.x).normalize();
    return t.clone().multiplyScalar(along).addScaledVector(UP, up).addScaledVector(side, across);
  };
  // Frame the consist from ahead of the locomotive, looking along the front third.
  const trainFocus = () => positions[Math.min(positions.length - 1, state.portrait ? 4 : 7)];
  const VIEWS = {
    route: {
      duration: 2.2,
      focus: () => ORIGIN,
      offset: () => (state.portrait ? new THREE.Vector3(-128, 96, 30) : new THREE.Vector3(0, 104, 112)),
    },
    train: {
      duration: 2.0,
      focus: () => train.carCenter(trainFocus(), focusVec),
      offset: () => {
        train.tangent(tan);
        return state.portrait ? offset(tan, 2.2, 6.2, 3.2) : offset(tan, 6.2, 2.9, 5.2);
      },
    },
    car: {
      duration: 1.5,
      focus: () => train.carCenter(state.selected, focusVec).add(CAR_FOCUS_DROP),
      offset: () => {
        train.carTangent(state.selected, tan);
        return state.portrait ? offset(tan, -0.3, 1.15, 1.35) : offset(tan, 0.18, 0.92, 1.12);
      },
    },
  };

  /** The selected car is shown in x-ray only in the car view. */
  function syncGhost() {
    const ghost = state.view === "car" ? state.selected : null;
    train.setGhost(ghost);
    if (ghost) interior.attachTo(train.carGroup(ghost));
    else interior.hide();
  }

  function applyView(view, { instant = false } = {}) {
    state.view = view;
    director.controls.zoomToCursor = view === "route";
    syncGhost();
    const preset = VIEWS[view];
    director.flyTo({
      focusFn: preset.focus,
      offset: preset.offset(),
      duration: instant || reducedMotion ? 0.0001 : preset.duration,
    });
    if (instant || reducedMotion) director.update(1);
  }

  // Labels for stations, train head, cars, alerts and sensors.
  for (const station of route.stations) {
    const lift = station.terminal ? STATION_LIFT.terminal : STATION_LIFT.other;
    labels.set(`st-${station.id}`, {
      className: station.terminal ? "station terminal" : "station",
      html: `<b>${station.name}</b>${station.sub ? `<span>${station.sub}</span>` : ""}`,
      anchor: (v) => v.copy(station.position).add(lift),
      visible: () => state.view !== "car" && (station.terminal || camera.position.distanceTo(station.position) < 70),
    });
  }
  labels.set("head", {
    className: "train-tag",
    html: tripLabel,
    anchor: (v) => train.head(v).add(HEAD_LIFT),
    visible: () => state.view === "route" && director.distance() > 22,
  });
  const alertHtml = new Map();
  for (const { position, label } of cars) {
    labels.set(`num-${position}`, {
      className: "car-num",
      html: label,
      anchor: (v) => train.carCenter(position, v).add(NUMBER_LIFT),
      visible: () => state.view === "train" && director.distance() < 9.5,
    });
    labels.set(`alert-${position}`, {
      className: "alert-tag",
      html: "",
      anchor: (v) => train.carCenter(position, v).add(ALERT_LIFT),
      visible: () => Boolean(alertHtml.get(position)) && !(state.view === "car" && state.selected === position),
    });
  }
  const pinLocal = new THREE.Vector3();
  for (const key of Object.keys(SENSOR_PINS)) {
    labels.set(`pin-${key}`, {
      className: `pin pin-${key}`,
      html: "",
      anchor: (v) => v.copy(train.carGroup(state.selected).localToWorld(pinLocal.copy(SENSOR_PINS[key]))),
      visible: () => state.view === "car" && !director.isFlying(),
    });
  }

  // Picking.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(train.pickables, false)[0];
    return hit ? hit.object.userData.pick : null;
  }
  canvas.addEventListener("pointerdown", (e) => {
    down = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 6) return;
    const hit = pick(e);
    if (hit?.kind === "car") onPick?.(hit.position);
  });
  let hoverQueued = null;
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") hoverQueued = e;
  });

  // Main loop.
  const clock = new THREE.Clock();
  let elapsed = 0;
  let placedProgress = null;
  const north = new THREE.Vector3();
  const a = new THREE.Vector3();
  let compassAngle = 0;
  function render() {
    composer.render();
    labels.update();
  }
  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;
    if (hoverQueued) {
      const hit = pick(hoverQueued);
      const hovered = hit?.kind === "car" ? hit.position : null;
      canvas.style.cursor = hit ? "pointer" : "";
      if (hovered !== state.hovered) {
        state.hovered = hovered;
        train.setHighlight(state.selected, hovered);
      }
      hoverQueued = null;
    }
    if (state.progress !== placedProgress) {
      train.setProgress(state.progress);
      placedProgress = state.progress;
    }
    train.animate(reducedMotion ? 0.3 : elapsed);
    interior.animate(elapsed);
    director.update(dt);
    track.update({
      progress: (train.frontS() - train.trainLength / 2) / route.length,
      time: elapsed,
      cameraDistance: director.distance(),
    });
    a.copy(director.controls.target).project(camera);
    north.copy(director.controls.target).addScaledVector(NORTH, 5).project(camera);
    compassAngle = Math.atan2(north.x - a.x, north.y - a.y);
    render();
    requestAnimationFrame(frame);
  }

  return {
    start() {
      requestAnimationFrame(frame);
    },
    setProgress(p) {
      state.progress = p;
    },
    setStatus(position, status) {
      train.setStatus(position, status);
    },
    select(position) {
      state.selected = position;
      train.setHighlight(position, state.hovered);
      syncGhost();
    },
    setView: applyView,
    dolly: (f) => director.dolly(f),
    setInterior(reading, status) {
      interior.setReading(reading, status);
    },
    setLabel(key, html, className) {
      labels.set(key, { html, className });
    },
    setAlertLabel(position, html) {
      alertHtml.set(position, html);
      labels.set(`alert-${position}`, { html });
    },
    compass: () => compassAngle,
    setInsets(left, right) {
      if (left === state.insetLeft && right === state.insetRight) return;
      state.insetLeft = left;
      state.insetRight = right;
      resize();
    },
    // Only populated with ?debug, for pixel-level checks in automated browser tests.
    debug: debug ? { scene, camera, renderer, director, bloom, render } : null,
  };
}
