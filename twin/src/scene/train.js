import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { STATUS } from "../domain/alerts.js";
import { STATUS_COLOR, beamMaterial } from "./materials.js";

/** Car dimensions in world units. The consist is drawn about 30x larger than map scale. */
export const CAR = { len: 0.62, gap: 0.045, w: 0.13, h: 0.15, base: 0.045 };
const LOCO = { len: 0.74, h: 0.17 };
const X_AXIS = new THREE.Vector3(1, 0, 0);
const CAR_MID = new THREE.Vector3(0, CAR.base + CAR.h / 2, 0);
/** Pulse style of flagged cars: stripe brightness, beam strength, ground ring. */
const PULSE = {
  alert: { stripe: [1.4, 2.2], beam: [0.55, 0.45], ringRate: 0.8, ringGrow: 2.2, ringOpacity: 0.85 },
  forecast: { stripe: [1.2, 1.0], beam: [0.4, 0.25], ringRate: 0.5, ringGrow: 1.6, ringOpacity: 0.6 },
};
const STEADY = { ok: 1.3, nodata: 0.7 };

function windowsGeometry(len, rows, y, w) {
  const parts = [];
  const step = (len - 0.12) / rows;
  for (let k = 0; k < rows; k++) {
    const x = -len / 2 + 0.06 + step * (k + 0.5);
    for (const side of [1, -1]) {
      const g = new THREE.PlaneGeometry(step * 0.72, 0.036);
      if (side < 0) g.rotateY(Math.PI);
      g.translate(x, y, side * (w / 2 + 0.0016));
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
  const verts = [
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
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

export function createTrain(scene, route, positions) {
  const root = new THREE.Group();
  const shared = {
    body: new THREE.MeshStandardMaterial({ color: "#e7edf0", metalness: 0.35, roughness: 0.42 }),
    bodyNoData: new THREE.MeshStandardMaterial({ color: "#8f9ba1", metalness: 0.3, roughness: 0.55 }),
    ghost: new THREE.MeshStandardMaterial({
      color: "#a9eef5",
      emissive: "#0b4450",
      metalness: 0,
      roughness: 0.4,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    livery: new THREE.MeshStandardMaterial({ color: "#178fa3", metalness: 0.4, roughness: 0.35, emissive: "#06333b" }),
    roofUnit: new THREE.MeshStandardMaterial({ color: "#5f6b72", metalness: 0.6, roughness: 0.5 }),
    under: new THREE.MeshStandardMaterial({ color: "#1b2124", metalness: 0.5, roughness: 0.7 }),
    windows: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.78, 0.5), toneMapped: false }),
    glass: new THREE.MeshStandardMaterial({
      color: "#0b1a22",
      metalness: 0.9,
      roughness: 0.08,
      side: THREE.DoubleSide,
    }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.8, 3.2), toneMapped: false }),
  };
  const geo = {
    body: new RoundedBoxGeometry(CAR.len, CAR.h, CAR.w, 4, 0.03),
    livery: new THREE.BoxGeometry(CAR.len * 0.985, 0.016, CAR.w + 0.003),
    stripe: new THREE.BoxGeometry(CAR.len * 0.94, 0.011, CAR.w + 0.006),
    roof: new THREE.BoxGeometry(0.17, 0.022, 0.085),
    windows: windowsGeometry(CAR.len, 7, CAR.base + CAR.h * 0.63, CAR.w),
    bogie: bogieGeometry(),
    gangway: new THREE.BoxGeometry(CAR.gap + 0.02, CAR.h * 0.78, CAR.w * 0.72),
    outline: new THREE.EdgesGeometry(new THREE.BoxGeometry(CAR.len + 0.03, CAR.h + 0.03, CAR.w + 0.03)),
    beam: new THREE.CylinderGeometry(0.045, 0.045, 2.6, 18, 1, true),
    ring: new THREE.RingGeometry(0.26, 0.31, 56),
  };

  // Locomotive.
  const loco = new THREE.Group();
  const locoBody = new THREE.Mesh(locoGeometry(CAR.w), shared.body);
  const locoLivery = new THREE.Mesh(new THREE.BoxGeometry(LOCO.len * 0.86, 0.016, CAR.w + 0.003), shared.livery);
  locoLivery.position.set(-0.05, CAR.base + LOCO.h * 0.33, 0);
  const shield = new THREE.Mesh(windshieldGeometry(), shared.glass);
  const lamps = [-0.036, 0.036].map((z) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), shared.lamp);
    lamp.position.set(LOCO.len / 2 + 0.006, CAR.base + 0.032, z);
    return lamp;
  });
  const locoWindows = new THREE.Mesh(
    windowsGeometry(LOCO.len * 0.6, 3, CAR.base + LOCO.h * 0.62, CAR.w),
    shared.windows,
  );
  locoWindows.position.x = -0.12;
  const pantograph = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.05), shared.roofUnit);
  pantograph.position.set(-0.12, CAR.base + LOCO.h + 0.012, 0);
  const headlight = new THREE.SpotLight("#fff1d2", 9, 6, 0.42, 0.65, 1.3);
  headlight.position.set(LOCO.len / 2, CAR.base + 0.06, 0);
  headlight.target.position.set(LOCO.len / 2 + 3, -0.3, 0);
  loco.add(locoBody, locoLivery, shield, locoWindows, pantograph, headlight, headlight.target, ...lamps);
  for (const x of [-0.24, 0.2]) {
    const bogie = new THREE.Mesh(geo.bogie, shared.under);
    bogie.position.set(x, 0, 0);
    loco.add(bogie);
  }
  locoBody.userData.pick = { kind: "loco" };
  root.add(loco);

  const cars = positions.map((position) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(geo.body, shared.body);
    body.position.y = CAR.base + CAR.h / 2;
    body.userData.pick = { kind: "car", position };
    const livery = new THREE.Mesh(geo.livery, shared.livery);
    livery.position.y = CAR.base + CAR.h * 0.36;
    const stripeMaterial = new THREE.MeshBasicMaterial({ color: STATUS_COLOR.ok.clone(), toneMapped: false });
    const stripe = new THREE.Mesh(geo.stripe, stripeMaterial);
    stripe.position.y = CAR.base + 0.018;
    const roof = new THREE.Mesh(geo.roof, shared.roofUnit);
    roof.position.y = CAR.base + CAR.h + 0.01;
    const windows = new THREE.Mesh(geo.windows, shared.windows);
    const gangway = new THREE.Mesh(geo.gangway, shared.under);
    gangway.position.set(CAR.len / 2 + CAR.gap / 2, CAR.base + CAR.h * 0.45, 0);
    const bogies = [-0.22, 0.22].map((x) => {
      const bogie = new THREE.Mesh(geo.bogie, shared.under);
      bogie.position.x = x;
      return bogie;
    });
    const outlineMaterial = new THREE.LineBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
    });
    const outline = new THREE.LineSegments(geo.outline, outlineMaterial);
    outline.position.y = CAR.base + CAR.h / 2;
    outline.visible = false;
    const beamMat = beamMaterial(STATUS.alert.color);
    const beam = new THREE.Mesh(geo.beam, beamMat);
    beam.position.y = CAR.base + CAR.h + 1.3;
    beam.visible = false;
    const ringMat = new THREE.MeshBasicMaterial({
      color: STATUS_COLOR.alert.clone(),
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      toneMapped: false,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo.ring, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    ring.visible = false;
    group.add(body, livery, stripe, roof, windows, gangway, outline, beam, ring, ...bogies);
    root.add(group);
    return {
      position,
      group,
      body,
      livery,
      stripe,
      stripeMaterial,
      roof,
      windows,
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

  const trainLength = LOCO.len + positions.length * (CAR.len + CAR.gap) + CAR.gap;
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
  const byPosition = new Map(cars.map((car) => [car.position, car]));

  /** Body, beam and ring follow from status + ghost, in one place. */
  function refreshLook(car) {
    const flagged = Boolean(STATUS[car.status]?.flagged);
    car.body.material = car.ghost ? shared.ghost : car.status === "nodata" ? shared.bodyNoData : shared.body;
    car.beam.visible = flagged && !car.ghost;
    car.ring.visible = flagged && !car.ghost;
    car.windows.visible = !car.ghost;
    car.livery.visible = !car.ghost;
    car.roof.visible = !car.ghost;
  }

  return {
    trainLength,
    pickables: [locoBody, ...cars.map((car) => car.body)],
    frontS: () => frontS,
    setProgress(progress) {
      frontS = trainLength + progress * (route.length - trainLength - 0.4);
      place(loco, frontS - LOCO.len / 2, LOCO.len * 0.34);
      let s = frontS - LOCO.len - CAR.gap;
      for (const car of cars) {
        place(car.group, s - CAR.len / 2, CAR.len * 0.36);
        s -= CAR.len + CAR.gap;
      }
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
      car.beam.position.y = CAR.base + CAR.h + 1.3 * car.beam.scale.y;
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
      const car = byPosition.get(position);
      return target.copy(car.group.position).add(CAR_MID);
    },
    carGroup: (position) => byPosition.get(position)?.group,
    head(target = new THREE.Vector3()) {
      return target.copy(loco.position);
    },
    tangent(target = new THREE.Vector3()) {
      return route.tangentAt(frontS - trainLength / 2, target);
    },
    carTangent(position, target = new THREE.Vector3()) {
      const car = byPosition.get(position);
      return target.set(1, 0, 0).applyQuaternion(car.group.quaternion);
    },
  };
}
