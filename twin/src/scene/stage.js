import { L } from "../i18n.js";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createGeo, NORTH } from "../geo/kz.js";
import { createWorld, DOT } from "./world.js";
import { createTrack, createRouteGlow } from "./track.js";
import { createTrain, CAR } from "./train.js";
import { createInterior, SENSOR_PINS } from "./interior.js";
import { createDirector } from "./director.js";
import { createLabels } from "./labels.js";

const UP = new THREE.Vector3(0, 1, 0);
const STATION_LIFT = { major: new THREE.Vector3(0, 4.8, 0), other: new THREE.Vector3(0, 1.9, 0) };
const HEAD_LIFT = new THREE.Vector3(0, 0.9, 0);
const NUMBER_LIFT = new THREE.Vector3(0, CAR.h / 2 + 0.07, 0);
const ALERT_LIFT = new THREE.Vector3(0, 1.9, 0);
const CAR_FOCUS_DROP = new THREE.Vector3(0, -0.02, 0);

/** Falling snow around the camera focus. Intensity and drift come from real weather. */
function createSnow(scene) {
  const COUNT = 2600;
  const box = { x: 26, y: 12, z: 26 };
  const pos = new Float32Array(COUNT * 3);
  const seed = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) {
    pos.set([(Math.random() - 0.5) * box.x, Math.random() * box.y, (Math.random() - 0.5) * box.z], i * 3);
    seed[i] = Math.random();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const material = new THREE.PointsMaterial({
    size: 0.07,
    map: DOT,
    color: "#eef6ff",
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);
  let amount = 0;
  let drift = 0;
  return {
    set({ snow = 0, gust = 0 }) {
      amount = Math.min(1, snow / 0.6);
      drift = Math.min(1, gust / 22);
    },
    update(dt, focus, cameraDistance) {
      const visible = amount > 0.01 && cameraDistance < 40;
      material.opacity += ((visible ? 0.55 + 0.4 * amount : 0) - material.opacity) * Math.min(1, dt * 2);
      points.visible = material.opacity > 0.02;
      if (!points.visible) return;
      const scale = THREE.MathUtils.clamp(cameraDistance / 14, 0.2, 2.5);
      points.scale.setScalar(scale);
      points.position.set(focus.x, focus.y - 1 * scale, focus.z);
      material.size = 0.05 + 0.03 * scale;
      const fall = (1.2 + 1.5 * amount) * dt;
      const side = (0.4 + 3.6 * drift) * dt;
      for (let i = 0; i < COUNT; i++) {
        let y = pos[i * 3 + 1] - fall * (0.6 + seed[i]);
        let x = pos[i * 3] + side * (0.7 + seed[i] * 0.6);
        if (y < 0) y += box.y;
        if (x > box.x / 2) x -= box.x;
        pos[i * 3 + 1] = y;
        pos[i * 3] = x;
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

/**
 * The 3D stage. It knows nothing about data sources. The app feeds it, per
 * train, a progress along the route and a status per car, plus the selection.
 * trains: [{id, coords, stations, cars, style, hasTelemetry, tag}]
 */
export function createStage({
  canvas,
  labelsEl,
  network,
  trains: specs,
  onPick,
  onUserCamera,
  reducedMotion,
  debug = false,
}) {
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
  const camera = new THREE.PerspectiveCamera(38, 1, 0.02, 2600);
  camera.position.set(0, 260, 240);

  const geo = createGeo(network);
  const world = createWorld(scene, geo, network);
  const track = createTrack(scene, geo, network);
  const stationById = new Map(network.stations.map((s) => [s.id, s]));

  const trains = new Map();
  for (const spec of specs) {
    const route = geo.buildRoute(
      spec.coords,
      spec.via.map((id) => stationById.get(id)),
    );
    const train = createTrain(scene, route, {
      id: spec.id,
      cars: spec.cars,
      style: spec.style,
      hasTelemetry: spec.hasTelemetry,
    });
    train.setDetail(false);
    trains.set(spec.id, {
      spec,
      route,
      train,
      glow: createRouteGlow(scene, route),
      progress: -1,
      running: true,
      placed: null,
    });
  }
  const interior = createInterior();
  const director = createDirector(camera, canvas);
  const labels = createLabels(labelsEl, camera);
  const snow = createSnow(scene);
  director.onUser(() => onUserCamera?.());

  const headlight = new THREE.SpotLight("#fff1d2", 9, 6, 0.42, 0.65, 1.3);
  headlight.position.set(0.37, CAR.base + 0.06, 0);
  headlight.target.position.set(3.4, -0.3, 0);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.42, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const state = {
    view: "network",
    trainId: null,
    selected: null,
    hovered: null,
    portrait: false,
    insetLeft: 0,
    insetRight: 0,
  };
  const current = () => trains.get(state.trainId);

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
  const NETWORK_FOCUS = new THREE.Vector3(10, 0, 14);
  const trainFocus = () => {
    const positions = current().spec.cars.map((c) => c.position);
    return positions[Math.min(positions.length - 1, state.portrait ? 4 : 7)];
  };
  const VIEWS = {
    network: {
      duration: 2.4,
      focus: () => NETWORK_FOCUS,
      offset: () => (state.portrait ? new THREE.Vector3(0, 760, 330) : new THREE.Vector3(0, 430, 250)),
    },
    train: {
      duration: 2.2,
      focus: () => current().train.carCenter(trainFocus(), focusVec),
      offset: () => {
        current().train.tangent(tan);
        return state.portrait ? offset(tan, 2.2, 6.2, 3.2) : offset(tan, 6.2, 2.9, 5.2);
      },
    },
    car: {
      duration: 1.5,
      focus: () => current().train.carCenter(state.selected, focusVec).add(CAR_FOCUS_DROP),
      offset: () => {
        current().train.carTangent(state.selected, tan);
        return state.portrait ? offset(tan, -0.3, 1.15, 1.35) : offset(tan, 0.18, 0.92, 1.12);
      },
    },
  };

  /** The selected car is shown in x-ray only in the car view of the selected train. */
  function syncGhost() {
    for (const t of trains.values()) t.train.setGhost(null);
    const t = current();
    const ghost = state.view === "car" && t ? state.selected : null;
    if (ghost && t) {
      t.train.setGhost(ghost);
      interior.attachTo(t.train.carGroup(ghost), { dims: t.train.dims, type: t.train.carType(ghost) });
    } else interior.hide();
  }

  function applyView(view, { instant = false } = {}) {
    state.view = view;
    director.controls.zoomToCursor = view === "network";
    syncGhost();
    const preset = VIEWS[view];
    director.flyTo({
      focusFn: preset.focus,
      offset: preset.offset(),
      duration: instant || reducedMotion ? 0.0001 : preset.duration,
    });
    if (instant || reducedMotion) director.update(1);
  }

  function selectTrain(id) {
    if (state.trainId === id) return;
    const previous = current();
    if (previous) {
      previous.train.setDetail(false);
      previous.train.setHighlight(null, null);
      previous.glow.mesh.visible = false;
    }
    state.trainId = id;
    const t = current();
    t.train.setDetail(true);
    t.glow.mesh.visible = true;
    t.train.loco.add(headlight, headlight.target);
  }

  // Labels: stations, weather, train tags, car numbers, alerts, sensor pins.
  const stationHtml = (station) =>
    `<b>${L(station.name)}</b>${station.city ? `<span>${L(station.city)}</span>` : ""}<i class="wx" data-wx="${station.id}"></i>`;
  for (const station of network.stations) {
    const [x, z] = geo.project(station.lat, station.lon);
    const anchor = new THREE.Vector3(x, geo.railAt(station.lat, station.lon), z).add(
      station.major ? STATION_LIFT.major : STATION_LIFT.other,
    );
    labels.set(`st-${station.id}`, {
      className: station.major ? "station terminal" : "station",
      html: stationHtml(station),
      anchor: (v) => v.copy(anchor),
      visible: () => state.view !== "car" && (station.major || camera.position.distanceTo(anchor) < 70),
    });
  }
  const tagHtml = new Map();
  for (const [id, t] of trains) {
    labels.set(`tag-${id}`, {
      className: "train-tag",
      html: t.spec.tag,
      anchor: (v) => t.train.head(v).add(HEAD_LIFT),
      visible: () => t.running && (state.view === "network" || (id !== state.trainId && director.distance() > 4)),
    });
    for (const { position, label } of t.spec.cars) {
      labels.set(`num-${id}-${position}`, {
        className: "car-num",
        html: label,
        anchor: (v) => t.train.carCenter(position, v).add(NUMBER_LIFT),
        visible: () => id === state.trainId && state.view === "train" && director.distance() < 9.5,
      });
      if (t.spec.hasTelemetry) {
        labels.set(`alert-${id}-${position}`, {
          className: "alert-tag",
          html: "",
          anchor: (v) => t.train.carCenter(position, v).add(ALERT_LIFT),
          visible: () =>
            t.running &&
            Boolean(tagHtml.get(`${id}-${position}`)) &&
            !(state.view === "car" && id === state.trainId && state.selected === position),
        });
      }
    }
  }
  const pinLocal = new THREE.Vector3();
  for (const key of Object.keys(SENSOR_PINS)) {
    labels.set(`pin-${key}`, {
      className: `pin pin-${key}`,
      html: "",
      anchor: (v) => v.copy(current().train.carGroup(state.selected).localToWorld(pinLocal.copy(SENSOR_PINS[key]))),
      visible: () => state.view === "car" && !director.isFlying(),
    });
  }

  // Picking.
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const pickables = () => [...trains.values()].filter((t) => t.running).flatMap((t) => t.train.pickables);
  let down = null;
  function pick(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickables(), false)[0];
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
    if (hit) onPick?.(hit.train, hit.kind === "car" ? hit.position : null);
  });
  let hoverQueued = null;
  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse") hoverQueued = e;
  });

  // Main loop.
  const clock = new THREE.Clock();
  let elapsed = 0;
  const north = new THREE.Vector3();
  const a = new THREE.Vector3();
  let compassAngle = 0;
  function render() {
    composer.render();
    labels.update();
  }
  function frame() {
    step(Math.min(0.05, clock.getDelta()));
    render();
    requestAnimationFrame(frame);
  }
  function step(dt) {
    elapsed += dt;
    if (hoverQueued) {
      const hit = pick(hoverQueued);
      const hovered = hit?.kind === "car" && hit.train === state.trainId ? hit.position : null;
      canvas.style.cursor = hit ? "pointer" : "";
      if (hovered !== state.hovered) {
        state.hovered = hovered;
        current()?.train.setHighlight(state.selected, hovered);
      }
      hoverQueued = null;
    }
    for (const t of trains.values()) {
      if (t.progress !== t.placed) {
        t.train.setProgress(t.progress);
        t.placed = t.progress;
      }
      t.train.animate(reducedMotion ? 0.3 : elapsed);
    }
    interior.animate(elapsed);
    director.update(dt);
    const distance = director.distance();
    track.setDistance(distance);
    // Thin the haze as the camera pulls back so the whole country stays readable.
    scene.fog.density = Math.min(0.0042, 0.55 / Math.max(distance, 1));
    // Keep depth precision: the near plane follows the camera distance (avoids water/land z-fighting).
    const near = THREE.MathUtils.clamp(distance * 0.0015, 0.02, 1.5);
    if (Math.abs(camera.near - near) > near * 0.1) {
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    const t = current();
    if (t)
      t.glow.update({
        progress: (t.train.frontS() - t.train.trainLength / 2) / t.route.length,
        time: elapsed,
        cameraDistance: distance,
      });
    snow.update(dt, director.controls.target, distance);
    a.copy(director.controls.target).project(camera);
    north.copy(director.controls.target).addScaledVector(NORTH, 5).project(camera);
    compassAngle = Math.atan2(north.x - a.x, north.y - a.y);
  }

  return {
    start() {
      requestAnimationFrame(frame);
    },
    /** progress 0..1 along the route, running=false hides the train (not departed or arrived). */
    setTrainState(id, { progress, running }) {
      const t = trains.get(id);
      t.progress = progress;
      t.running = running;
      t.train.root.visible = running;
    },
    setStatus(id, position, status) {
      trains.get(id).train.setStatus(position, status);
    },
    setAlertLabel(id, position, html) {
      tagHtml.set(`${id}-${position}`, html);
      labels.set(`alert-${id}-${position}`, { html });
    },
    setTrainTag(id, html, className) {
      labels.set(`tag-${id}`, { html, className });
    },
    /** Re-render station names after a language switch (weather chips are refilled by the caller). */
    relabelStations() {
      for (const station of network.stations) labels.set(`st-${station.id}`, { html: stationHtml(station) });
    },
    setStationWeather(id, html, className) {
      labels.set(`st-${id}`, { className });
      const el = labelsEl.querySelector(`[data-wx="${id}"]`);
      if (el && el.innerHTML !== html) el.innerHTML = html;
    },
    selectTrain,
    select(position) {
      state.selected = position;
      current()?.train.setHighlight(position, state.hovered);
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
    setWeatherFx(weather) {
      snow.set(weather ?? {});
    },
    setDaylight: (d) => world.setDaylight(d),
    compass: () => compassAngle,
    setInsets(left, right) {
      if (left === state.insetLeft && right === state.insetRight) return;
      state.insetLeft = left;
      state.insetRight = right;
      resize();
    },
    // Only populated with ?debug, for pixel-level checks in automated browser tests.
    debug: debug
      ? {
          scene,
          camera,
          renderer,
          director,
          bloom,
          render,
          step: (dt = 0.05, n = 1) => {
            for (let k = 0; k < n; k++) step(dt);
            render();
          },
        }
      : null,
  };
}
