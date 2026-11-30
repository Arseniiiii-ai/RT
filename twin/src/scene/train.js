import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { STATUS } from "../domain/alerts.js";
import { STATUS_COLOR, beamMaterial } from "./materials.js";

/** Reference car (Stadler CHARME) in world units. Consists are drawn about 30x larger than map scale. */
export const CAR = { len: 0.62, gap: 0.045, w: 0.13, h: 0.15, base: 0.045 };
const LOCO = { len: 0.74, h: 0.17 };
const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * Rolling-stock styles. Colours are a stylised reading of public photos,
 * dimensions are relative (Talgo cars are short and low).
 */
const STYLES = {
  charme: { body: "#e9eef1", livery: "#1f5aa6", pin: "#f0c330", len: 0.62, h: 0.15 },
  rws: { body: "#2d5ca3", livery: "#f2c230", pin: "#e9eef1", len: 0.62, h: 0.15 },
  talgo: { body: "#d3dade", livery: "#2b6cb0", pin: "#e0b43a", len: 0.34, h: 0.12 },
};
/** Window rows per car type. Generator cars have none. */
const WINDOWS = { kupe: 7, platskart: 9, staff: 5, restaurant: 4, prm: 6, generator: 0, scenario: 7, talgo: 4 };

const PULSE = {
  alert: { stripe: [1.4, 2.2], beam: [0.55, 0.45], ringRate: 0.8, ringGrow: 2.2, ringOpacity: 0.85 },
  forecast: { stripe: [1.2, 1.0], beam: [0.4, 0.25], ringRate: 0.5, ringGrow: 1.6, ringOpacity: 0.6 },
};
const STEADY = { ok: 1.3, estimate: 0.85, nodata: 0.7 };

function windowsGeometry(len, rows, y, w, tall = false) {
  if (!rows) return null;
  const parts = [];
  const step = (len - 0.12) / rows;
  for (let k = 0; k < rows; k++) {
    const x = -len / 2 + 0.06 + step * (k + 0.5);
    for (const side of [1, -1]) {
      const g = new THREE.PlaneGeometry(step * (tall ? 0.82 : 0.72), tall ? 0.05 : 0.036);
      if (side < 0) g.rotateY(Math.PI);
      g.translate(x, y, side * (w / 2 + 0.0016));
      parts.push(g);
    }
  }
  return mergeGeometries(parts);
}

/** Louvre grilles on the sides of generator cars. */
function louvreGeometry(len, base, h, w) {
  const parts = [];
  for (let k = 0; k < 5; k++) {
    for (const side of [1, -1]) {
      const g = new THREE.PlaneGeometry(len * 0.11, h * 0.42);
      if (side < 0) g.rotateY(Math.PI);
      g.translate(-len * 0.36 + k * len * 0.18, base + h * 0.55, side * (w / 2 + 0.0016));
      parts.push(g);
    }
  }
  return mergeGeometries(parts);
}

function bogieGeometry() {
  const parts = [new THREE.BoxGeometry(0.13, 0.026, 0.085).translate(0, 0.03, 0)];
  for (const x of [-0.042, 0.042]) {
    for (const z of [-0.04, 0.04]) {
      const wheel = new THREE.CylinderGeometry(0.019, 0.019, 0.01, 18);
      wheel.rotateX(Math.PI / 2);
      wheel.translate(x, 0.02, z);
      parts.push(wheel);
    }
  }
  return mergeGeometries(parts);
}

function locoGeometry(w) {
  const L = LOCO.len;
  const H = LOCO.h;
  const s = new THREE.Shape();
  s.moveTo(-L / 2, 0);
  s.lineTo(L / 2 - 0.03, 0);
  s.quadraticCurveTo(L / 2 + 0.008, 0, L / 2 + 0.004, 0.04);
  s.lineTo(L / 2 - 0.05, H * 0.6);
  s.quadraticCurveTo(L / 2 - 0.11, H, L / 2 - 0.21, H);
  s.lineTo(-L / 2, H);
  s.lineTo(-L / 2, 0);
  const depth = w - 0.02;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 3,
    curveSegments: 14,
  });
  g.translate(0, CAR.base, -depth / 2);
  g.computeVertexNormals();
  return g;
}

function windshieldGeometry() {
  const L = LOCO.len;
  const H = LOCO.h;
  const a = new THREE.Vector2(L / 2 - 0.052, H * 0.6);
  const b = new THREE.Vector2(L / 2 - 0.128, H * 0.94);
  const d = b.clone().sub(a);
  const n = new THREE.Vector2(d.y, -d.x).normalize().multiplyScalar(0.012);
  const y = CAR.base;
  const z = 0.052;
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        a.x + n.x,
        a.y + n.y + y,
        -z,
        a.x + n.x,
        a.y + n.y + y,
        z,
        b.x + n.x,
        b.y + n.y + y,
        z,
        b.x + n.x,
        b.y + n.y + y,
        -z,
      ],
      3,
    ),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

const shared = {
  bogie: null,
  under: new THREE.MeshStandardMaterial({ color: "#1b2124", metalness: 0.5, roughness: 0.7 }),
  roofUnit: new THREE.MeshStandardMaterial({ color: "#5f6b72", metalness: 0.6, roughness: 0.5 }),
  windows: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.5), toneMapped: false }),
  louvre: new THREE.MeshStandardMaterial({ color: "#2a3338", metalness: 0.6, roughness: 0.5 }),
  glass: new THREE.MeshStandardMaterial({ color: "#0b1a22", metalness: 0.9, roughness: 0.08, side: THREE.DoubleSide }),
  lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.2), toneMapped: false }),
  ghost: new THREE.MeshStandardMaterial({
    color: "#a9eef5",
    emissive: "#0b4450",
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    side: THREE.DoubleSide,
  }),
};
const styleCache = new Map();
function styleKit(name) {
  if (styleCache.has(name)) return styleCache.get(name);
  const s = STYLES[name] ?? STYLES.charme;
  const len = s.len;
  const h = s.h;
  const w = CAR.w;
  const kit = {
    dims: { len, h, w, gap: CAR.gap, base: CAR.base },
    body: new THREE.MeshStandardMaterial({ color: s.body, metalness: 0.35, roughness: 0.42 }),
    bodyNoData: new THREE.MeshStandardMaterial({
      color: new THREE.Color(s.body).lerp(new THREE.Color("#7f8b91"), 0.55),
      metalness: 0.3,
      roughness: 0.55,
    }),
    livery: new THREE.MeshStandardMaterial({ color: s.livery, metalness: 0.4, roughness: 0.35 }),
    pin: new THREE.MeshStandardMaterial({
      color: s.pin,
      metalness: 0.4,
      roughness: 0.4,
      emissive: new THREE.Color(s.pin).multiplyScalar(0.15),
    }),
    geo: {
      body: new RoundedBoxGeometry(len, h, w, 4, name === "talgo" ? 0.04 : 0.03),
      livery: new THREE.BoxGeometry(len * 0.985, 0.016, w + 0.003),
      pin: new THREE.BoxGeometry(len * 0.985, 0.004, w + 0.004),
      stripe: new THREE.BoxGeometry(len * 0.94, 0.011, w + 0.006),
      roof: new THREE.BoxGeometry(Math.min(0.17, len * 0.5), 0.022, 0.085),
      gangway: new THREE.BoxGeometry(CAR.gap + 0.02, h * 0.78, w * 0.72),
      outline: new THREE.EdgesGeometry(new THREE.BoxGeometry(len + 0.03, h + 0.03, w + 0.03)),
      louvre: louvreGeometry(len, CAR.base, h, w),
      windows: Object.fromEntries(
        Object.entries(WINDOWS).map(([type, rows]) => [
          type,
          windowsGeometry(
            len,
            name === "talgo" && rows ? WINDOWS.talgo : rows,
            CAR.base + h * 0.63,
            w,
            type === "restaurant",
          ),
        ]),
      ),
    },
  };
  styleCache.set(name, kit);
  return kit;
}

const beamGeometry = new THREE.CylinderGeometry(0.045, 0.045, 2.6, 18, 1, true);
const ringGeometry = new THREE.RingGeometry(0.26, 0.31, 56);

/**
 * One train on its route. Each car spec is {position, label, type}, style is charme, rws or talgo.
 * Detail parts (bogies, roof units, gangways) are shown only for the selected train.
 */
export function createTrain(scene, route, { cars: spec, style = "charme", hasTelemetry = false, id }) {
  shared.bogie ??= bogieGeometry();
  const kit = styleKit(style);
  const D = kit.dims;
  const root = new THREE.Group();

  // Locomotive: the type per train is not published, so it is drawn generic.
  const loco = new THREE.Group();
  const locoBody = new THREE.Mesh(locoGeometry(CAR.w), kit.body);
  const locoLivery = new THREE.Mesh(new THREE.BoxGeometry(LOCO.len * 0.86, 0.016, CAR.w + 0.003), kit.livery);
  locoLivery.position.set(-0.05, CAR.base + LOCO.h * 0.33, 0);
  const shield = new THREE.Mesh(windshieldGeometry(), shared.glass);
  const lamps = [-0.036, 0.036].map((z) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), shared.lamp);
    lamp.position.set(LOCO.len / 2 + 0.006, CAR.base + 0.032, z);
    return lamp;
  });
  const pantograph = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.05), shared.roofUnit);
  pantograph.position.set(-0.12, CAR.base + LOCO.h + 0.012, 0);
  const locoBogies = [-0.24, 0.2].map((x) => {
    const bogie = new THREE.Mesh(shared.bogie, shared.under);
    bogie.position.x = x;
    return bogie;
  });
  loco.add(locoBody, locoLivery, shield, pantograph, ...lamps, ...locoBogies);
  locoBody.userData.pick = { kind: "loco", train: id };
  root.add(loco);

  const cars = spec.map(({ position, type }) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(kit.geo.body, kit.body);
    body.position.y = CAR.base + D.h / 2;
    body.userData.pick = { kind: "car", position, train: id };
    const livery = new THREE.Mesh(kit.geo.livery, kit.livery);
    livery.position.y = CAR.base + D.h * 0.36;
    const pin = new THREE.Mesh(kit.geo.pin, kit.pin);
    pin.position.y = CAR.base + D.h * 0.36 + 0.012;
    const stripeMaterial = new THREE.MeshBasicMaterial({ color: STATUS_COLOR.nodata.clone(), toneMapped: false });
    const stripe = new THREE.Mesh(kit.geo.stripe, stripeMaterial);
    stripe.position.y = CAR.base + 0.018;
    const windowGeo = type in kit.geo.windows ? kit.geo.windows[type] : kit.geo.windows.scenario;
    const windows = windowGeo
      ? new THREE.Mesh(windowGeo, shared.windows)
      : new THREE.Mesh(kit.geo.louvre, shared.louvre);
    const roof = new THREE.Mesh(kit.geo.roof, shared.roofUnit);
    roof.position.y = CAR.base + D.h + 0.01;
    if (type === "generator") roof.scale.set(2.2, 1.6, 1.1);
    const gangway = new THREE.Mesh(kit.geo.gangway, shared.under);
    gangway.position.set(D.len / 2 + D.gap / 2, CAR.base + D.h * 0.45, 0);
    const bogies = (style === "talgo" ? [0.14] : [-0.22, 0.22]).map((x) => {
      const bogie = new THREE.Mesh(shared.bogie, shared.under);
      bogie.position.x = x;
      return bogie;
    });
    const outlineMaterial = new THREE.LineBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    const outline = new THREE.LineSegments(kit.geo.outline, outlineMaterial);
    outline.position.y = CAR.base + D.h / 2;
    outline.visible = false;
    const beamMat = beamMaterial(STATUS.alert.color);
    const beam = new THREE.Mesh(beamGeometry, beamMat);
    beam.visible = false;
    const ringMat = new THREE.MeshBasicMaterial({
      color: STATUS_COLOR.alert.clone(),
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeometry, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    ring.visible = false;
    group.add(body, livery, pin, stripe, windows, roof, gangway, outline, beam, ring, ...bogies);
    root.add(group);
    return {
      position,
      type,
      group,
      body,
      livery,
      pin,
      stripeMaterial,
      windows,
      roof,
      gangway,
      bogies,
      outline,
      outlineMaterial,
      beam,
      beamMat,
      ring,
      ringMat,
      status: null,
      ghost: false,
    };
  });
  scene.add(root);

  const trainLength = LOCO.len + spec.length * (D.len + D.gap) + D.gap;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const dir = new THREE.Vector3();
  function place(object, center, halfSpan) {
    route.pointAt(center - halfSpan, a);
    route.pointAt(center + halfSpan, b);
    object.position.addVectors(a, b).multiplyScalar(0.5);
    dir.subVectors(b, a).normalize();
    object.quaternion.setFromUnitVectors(X_AXIS, dir);
  }

  let frontS = trainLength;
  let detail = true;
  const byPosition = new Map(cars.map((car) => [car.position, car]));

  /** Every visual that depends on status, ghost or detail, in one place. */
  function refreshLook(car) {
    const flagged = Boolean(STATUS[car.status]?.flagged);
    car.body.material = car.ghost ? shared.ghost : hasTelemetry && car.status === "nodata" ? kit.bodyNoData : kit.body;
    car.beam.visible = flagged && !car.ghost;
    car.ring.visible = flagged && !car.ghost && detail;
    car.windows.visible = !car.ghost;
    car.livery.visible = !car.ghost;
    car.pin.visible = !car.ghost;
    car.roof.visible = !car.ghost && detail;
    car.gangway.visible = detail;
    car.bogies.forEach((bogie) => (bogie.visible = detail));
  }

  const midCar = new THREE.Vector3(0, CAR.base + D.h / 2, 0);
  return {
    id,
    root,
    loco,
    trainLength,
    dims: D,
    pickables: [locoBody, ...cars.map((car) => car.body)],
    frontS: () => frontS,
    setProgress(progress) {
      frontS = trainLength + progress * (route.length - trainLength - 0.4);
      place(loco, frontS - LOCO.len / 2, LOCO.len * 0.34);
      let s = frontS - LOCO.len - D.gap;
      for (const car of cars) {
        place(car.group, s - D.len / 2, D.len * 0.36);
        s -= D.len + D.gap;
      }
    },
    setDetail(on) {
      if (detail === on) return;
      detail = on;
      locoBogies.forEach((bogie) => (bogie.visible = on));
      pantograph.visible = on;
      cars.forEach(refreshLook);
    },
    setStatus(position, status) {
      const car = byPosition.get(position);
      if (!car || car.status === status) return;
      car.status = status;
      refreshLook(car);
      car.stripeMaterial.color.copy(STATUS_COLOR[status]).multiplyScalar(STEADY[status] ?? 1);
      car.beamMat.uniforms.uColor.value.copy(STATUS_COLOR[status]);
      car.ringMat.color.copy(STATUS_COLOR[status]);
      car.beam.scale.y = status === "alert" ? 1 : 0.55;
      car.beam.position.y = CAR.base + D.h + 1.3 * car.beam.scale.y;
    },
    setHighlight(selected, hovered) {
      for (const car of cars) {
        const isSelected = car.position === selected;
        car.outline.visible = isSelected || car.position === hovered;
        car.outlineMaterial.opacity = isSelected ? 0.95 : 0.45;
        car.outlineMaterial.color.set(isSelected ? "#ffffff" : "#9fe8f0");
      }
    },
    setGhost(position) {
      for (const car of cars) {
        car.ghost = car.position === position;
        refreshLook(car);
      }
    },
    animate(time) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
      for (const car of cars) {
        const p = PULSE[car.status];
        if (!p) continue; // steady colour was set once in setStatus
        const phase = (time * p.ringRate) % 1;
        car.stripeMaterial.color.copy(STATUS_COLOR[car.status]).multiplyScalar(p.stripe[0] + pulse * p.stripe[1]);
        car.beamMat.uniforms.uStrength.value = p.beam[0] + pulse * p.beam[1];
        car.ring.scale.setScalar(1 + phase * p.ringGrow);
        car.ringMat.opacity = p.ringOpacity * (1 - phase);
      }
    },
    carCenter(position, target = new THREE.Vector3()) {
      return target.copy(byPosition.get(position).group.position).add(midCar);
    },
    carGroup: (position) => byPosition.get(position)?.group,
    carType: (position) => byPosition.get(position)?.type,
    head(target = new THREE.Vector3()) {
      return target.copy(loco.position);
    },
    tangent(target = new THREE.Vector3()) {
      return route.tangentAt(frontS - trainLength / 2, target);
    },
    carTangent(position, target = new THREE.Vector3()) {
      return target.set(1, 0, 0).applyQuaternion(byPosition.get(position).group.quaternion);
    },
  };
}
