import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CAR } from "./train.js";
import { STATUS_COLOR } from "./materials.js";
import { DOT } from "./world.js";

const TOP = CAR.base + CAR.h;
const COLD = new THREE.Color("#4da3ff");

/** Sensor anchor points in car-local coordinates (x along the car, y up). */
export const SENSOR_PINS = {
  interior: new THREE.Vector3(0.1, CAR.base + CAR.h * 0.7, 0.046),
  supply: new THREE.Vector3(-0.15, TOP - 0.022, 0),
  outdoor: new THREE.Vector3(0.26, TOP + 0.03, 0.05),
  setpoint: new THREE.Vector3(-0.268, CAR.base + CAR.h * 0.45, 0.05),
};

function seatGeometry() {
  const cushion = new THREE.BoxGeometry(0.026, 0.009, 0.022).translate(0, 0.018, 0);
  const back = new THREE.BoxGeometry(0.006, 0.032, 0.022).translate(-0.012, 0.034, 0);
  return mergeGeometries([cushion, back]);
}

export function createInterior() {
  const group = new THREE.Group();
  group.visible = false;

  const floorMat = new THREE.MeshStandardMaterial({ color: "#2b3f47", emissive: "#0a1d23", roughness: 0.8 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(CAR.len - 0.04, 0.006, CAR.w - 0.018), floorMat);
  floor.position.y = CAR.base + 0.01;

  const rows = 10;
  const seatMat = new THREE.MeshStandardMaterial({ color: "#3f7684", emissive: "#0c2a31", roughness: 0.6 });
  const seats = new THREE.InstancedMesh(seatGeometry(), seatMat, rows * 4);
  const m = new THREE.Matrix4();
  let k = 0;
  for (let r = 0; r < rows; r++) {
    const x = -0.22 + (r * 0.44) / (rows - 1);
    for (const z of [-0.046, -0.022, 0.022, 0.046]) {
      m.makeTranslation(x, CAR.base + 0.01, z);
      seats.setMatrixAt(k++, m);
    }
  }

  const wallMat = new THREE.MeshStandardMaterial({
    color: "#7fd6e0",
    emissive: "#0d3a42",
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
  });
  const walls = [-0.27, 0.27].map((x) => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.004, CAR.h - 0.02, CAR.w - 0.02), wallMat);
    wall.position.set(x, CAR.base + CAR.h / 2, 0);
    return wall;
  });

  const unitMat = new THREE.MeshStandardMaterial({
    color: "#8b98a0",
    metalness: 0.6,
    roughness: 0.35,
    emissive: "#11191d",
  });
  const unit = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.028, 0.09), unitMat);
  unit.position.set(0, TOP + 0.012, 0);
  const fan = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.004, 6),
    new THREE.MeshStandardMaterial({ color: "#c8d3d8", metalness: 0.7, roughness: 0.3 }),
  );
  fan.position.set(0.04, TOP + 0.028, 0);
  const ductMat = new THREE.MeshBasicMaterial({
    color: "#5ec8ff",
    toneMapped: false,
    transparent: true,
    opacity: 0.85,
  });
  const duct = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.007, 0.03), ductMat);
  duct.position.set(0, TOP - 0.02, 0);

  const heatMat = new THREE.MeshBasicMaterial({
    color: STATUS_COLOR.ok.clone(),
    transparent: true,
    opacity: 0.1,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const heat = new THREE.Mesh(new THREE.BoxGeometry(CAR.len - 0.1, CAR.h - 0.045, CAR.w - 0.028), heatMat);
  heat.position.y = CAR.base + CAR.h / 2 - 0.005;

  // Airflow particles from the ceiling duct into the cabin.
  const COUNT = 220;
  const seeds = Array.from({ length: COUNT }, () => ({
    x: -0.22 + Math.random() * 0.44,
    side: Math.random() < 0.5 ? -1 : 1,
    phase: Math.random(),
    speed: 0.45 + Math.random() * 0.35,
  }));
  const airPositions = new Float32Array(COUNT * 3);
  const airGeometry = new THREE.BufferGeometry();
  airGeometry.setAttribute("position", new THREE.BufferAttribute(airPositions, 3));
  const airMat = new THREE.PointsMaterial({
    size: 0.016,
    map: DOT,
    color: "#5ec8ff",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const air = new THREE.Points(airGeometry, airMat);
  air.frustumCulled = false;

  const pinMats = {};
  const pins = Object.entries(SENSOR_PINS).map(([key, p]) => {
    pinMats[key] = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2), toneMapped: false });
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 14, 10), pinMats[key]);
    pin.position.copy(p);
    return pin;
  });

  // Generator cars carry diesel generator sets instead of seats.
  const machineMat = new THREE.MeshStandardMaterial({ color: "#59646b", metalness: 0.7, roughness: 0.4, emissive: "#121a1e" });
  const machines = new THREE.Group();
  for (const x of [-0.15, 0.12]) {
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.075), machineMat);
    block.position.set(x, CAR.base + 0.05, 0);
    machines.add(block);
  }
  machines.visible = false;

  group.add(floor, seats, machines, ...walls, unit, fan, duct, heat, air, ...pins);

  const cool = new THREE.Color("#5ec8ff");
  const warm = new THREE.Color("#ff8a3d");
  const neutral = new THREE.Color("#bdf3ff");
  let mode = "nodata";

  return {
    group,
    /** Attach to a car group, scaled to that car (Talgo cars are shorter and lower). */
    attachTo(parent, { dims = CAR, type = "scenario" } = {}) {
      if (group.parent !== parent) parent.add(group);
      group.scale.set(dims.len / CAR.len, dims.h / CAR.h, 1);
      const machine = type === "generator";
      seats.visible = !machine && type !== "restaurant";
      machines.visible = machine;
      group.visible = true;
    },
    hide() {
      group.visible = false;
    },
    setReading(reading, status) {
      mode = status;
      if (!reading) {
        air.visible = false;
        heat.visible = false;
        ductMat.color.set("#4b585e");
        seatMat.color.set("#4a5559");
        floorMat.color.set("#2b3236");
        Object.values(pinMats).forEach((mat) => mat.color.setRGB(0.45, 0.5, 0.52));
        return;
      }
      seatMat.color.set("#3f7684");
      floorMat.color.set("#2b3f47");
      air.visible = true;
      heat.visible = true;
      const delta = reading.supply - reading.interior;
      const airColor = delta >= -0.5 ? warm : delta <= -2 ? cool : neutral;
      airMat.color.copy(airColor).multiplyScalar(1.6);
      ductMat.color.copy(airColor).multiplyScalar(1.3);
      const coldAlert = status !== "ok" && reading.deviation < 0;
      heatMat.color.copy(coldAlert ? COLD : STATUS_COLOR[status]);
      heatMat.opacity = 0.03 + Math.min(1, reading.absDeviation / 5) * 0.09;
      const pinColor = STATUS_COLOR[status].clone().multiplyScalar(2.4);
      pinMats.interior.color.copy(pinColor);
      pinMats.supply.color.copy(airColor).multiplyScalar(2.4);
      pinMats.outdoor.color.setRGB(2, 2, 2);
      pinMats.setpoint.color.setRGB(2, 2, 2);
    },
    animate(time) {
      if (!group.visible) return;
      fan.rotation.y = time * 9;
      if (mode === "nodata") return;
      for (let i = 0; i < COUNT; i++) {
        const s = seeds[i];
        const t = (s.phase + time * s.speed) % 1;
        const y = TOP - 0.026 - t * (CAR.h - 0.05);
        const z = s.side * (0.01 + t * 0.045);
        airPositions[i * 3] = s.x + Math.sin(t * 6 + i) * 0.004;
        airPositions[i * 3 + 1] = y;
        airPositions[i * 3 + 2] = z;
      }
      airGeometry.attributes.position.needsUpdate = true;
    },
  };
}
