import * as THREE from "three";
import { UV_VERTEX, beamMaterial } from "./materials.js";

const UP = new THREE.Vector3(0, 1, 0);
/** Distance between track centres (world units; the map is not to scale, trains are drawn enlarged). */
const MAIN2 = 0.27;

/**
 * Append a flat ribbon for a polyline to shared arrays.
 * uv.x = fraction along this polyline, uv.y = 0..1 across.
 */
function appendRibbon(target, points, width, offset = 0, yLift = 0) {
  const { positions, uvs, indices } = target;
  const side = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const base = positions.length / 3;
  let total = 0;
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push((total += points[i].distanceTo(points[i - 1])));
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    tangent.subVectors(b, a).setY(0).normalize();
    side.crossVectors(UP, tangent).normalize();
    const p = points[i];
    for (const s of [-1, 1]) {
      const o = offset + (s * width) / 2;
      positions.push(p.x + side.x * o, p.y + yLift, p.z + side.z * o);
      uvs.push(total ? along[i] / total : 0, s < 0 ? 0 : 1);
    }
    if (i > 0) {
      const k = base + i * 2;
      indices.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  return total;
}

function toGeometry({ positions, uvs, indices }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
const empty = () => ({ positions: [], uvs: [], indices: [] });

/**
 * Whole mapped rail network: ballast, two rails and sleepers on every line,
 * plus a soft glow so the network reads from the country-wide view.
 */
function buildNetwork(geo, network) {
  const bed = empty();
  const rails = empty();
  const glowKz = empty();
  const glowForeign = empty();
  const platforms = empty();
  const sleeperFrames = [];
  const tangent = new THREE.Vector3();
  const addSleepers = (pts, offset = 0) => {
    const side = new THREE.Vector3();
    for (let i = 0; i < pts.length - 1; i++) {
      tangent.subVectors(pts[i + 1], pts[i]);
      const len = tangent.length();
      tangent.setY(0).normalize();
      side.crossVectors(UP, tangent).normalize().multiplyScalar(offset);
      for (let d = 0; d < len; d += 0.075) {
        sleeperFrames.push(
          pts[i]
            .clone()
            .addScaledVector(tangent, d)
            .add(side)
            .setY(pts[i].y + ((pts[i + 1].y - pts[i].y) * d) / len - 0.004),
          tangent.clone(),
        );
      }
    }
  };
  const addTrack = (pts, offset) => {
    appendRibbon(bed, pts, 0.24, offset, -0.045);
    appendRibbon(rails, pts, 0.012, offset - 0.034, 0.004);
    appendRibbon(rails, pts, 0.012, offset + 0.034, 0.004);
    addSleepers(pts, offset);
  };

  // Passenger corridors (lines the scheduled trains use) get a second main track.
  // Lines are oriented west to east (or south to north) so the second track stays on one side.
  const key = ([lon, lat]) => `${Math.round(lon * 20)},${Math.round(lat * 20)}`;
  const corridor = new Set(network.routes.flatMap((r) => r.coords.map(key)));
  const mains = [];
  for (const line of network.rails) {
    let coords = line.coords;
    const [a0, b0] = [coords[0], coords[coords.length - 1]];
    const ew = Math.abs(b0[0] - a0[0]) >= Math.abs(b0[1] - a0[1]);
    if ((ew && b0[0] < a0[0]) || (!ew && b0[1] < a0[1])) coords = [...coords].reverse();
    const pts = geo.polyline(coords, 0.16);
    if (pts.length < 2) continue;
    const mid = coords[Math.floor(coords.length / 2)];
    const inKz = geo.regionAt(mid[1], mid[0]) === 2;
    appendRibbon(bed, pts, 0.24, 0, -0.045);
    appendRibbon(rails, pts, 0.012, -0.034, 0.004);
    appendRibbon(rails, pts, 0.012, 0.034, 0.004);
    appendRibbon(inKz ? glowKz : glowForeign, pts, 0.6, 0, 0.01);
    if (inKz) addSleepers(pts);
    const share = coords.filter((c) => corridor.has(key(c))).length / coords.length;
    if (inKz && share >= 0.5) {
      addTrack(pts, MAIN2);
      mains.push(pts);
    }
  }

  // Station yards: two more tracks and a platform along the main line at every station.
  for (const station of network.stations) {
    const [sx, sz] = geo.project(station.lat, station.lon);
    let best = null;
    for (const pts of mains) {
      for (let i = 0; i < pts.length; i++) {
        const d = (pts[i].x - sx) ** 2 + (pts[i].z - sz) ** 2;
        if (!best || d < best.d) best = { d, pts, i };
      }
    }
    if (!best || best.d > 0.6) continue;
    const half = station.major ? 1.6 : 0.8;
    const run = [best.pts[best.i]];
    for (const dir of [-1, 1]) {
      let acc = 0;
      for (let k = best.i + dir; k >= 0 && k < best.pts.length && acc < half; k += dir) {
        acc += best.pts[k].distanceTo(best.pts[k - dir]);
        if (dir < 0) run.unshift(best.pts[k]);
        else run.push(best.pts[k]);
      }
    }
    if (run.length < 2) continue;
    addTrack(run, -MAIN2);
    addTrack(run, MAIN2 * 2);
    if (station.major) addTrack(run, -MAIN2 * 2);
    appendRibbon(platforms, run, 0.13, -MAIN2 * 1.5, 0.03);
  }
  const group = new THREE.Group();
  group.add(
    new THREE.Mesh(
      toGeometry(bed),
      new THREE.MeshStandardMaterial({ color: "#3b4243", roughness: 1, side: THREE.DoubleSide }),
    ),
  );
  group.add(
    new THREE.Mesh(
      toGeometry(rails),
      new THREE.MeshStandardMaterial({
        color: "#b9c6cc",
        metalness: 0.9,
        roughness: 0.3,
        emissive: "#1a2a30",
        side: THREE.DoubleSide,
      }),
    ),
  );
  group.add(
    new THREE.Mesh(
      toGeometry(platforms),
      new THREE.MeshStandardMaterial({ color: "#9aa3a6", roughness: 0.9, side: THREE.DoubleSide }),
    ),
  );
  const count = sleeperFrames.length / 2;
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.014, 0.008, 0.11),
    new THREE.MeshStandardMaterial({ color: "#4a4440", roughness: 1 }),
    count,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const x = new THREE.Vector3(1, 0, 0);
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    q.setFromUnitVectors(x, sleeperFrames[i * 2 + 1]);
    m.compose(sleeperFrames[i * 2], q, one);
    sleepers.setMatrixAt(i, m);
  }
  group.add(sleepers);

  const glowMaterial = (color, strength) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: { uColor: { value: new THREE.Color(color) }, uFar: { value: 1 }, uStrength: { value: strength } },
      vertexShader: UV_VERTEX,
      fragmentShader: `uniform vec3 uColor; uniform float uFar; uniform float uStrength; varying vec2 vUv;
        void main(){ float across = 1.0 - abs(vUv.y * 2.0 - 1.0); float a = across * across * uFar * uStrength; gl_FragColor = vec4(uColor * a, a); }`,
    });
  const glowA = new THREE.Mesh(toGeometry(glowKz), glowMaterial("#3fd6e0", 0.55));
  const glowB = new THREE.Mesh(toGeometry(glowForeign), glowMaterial("#4c7f99", 0.25));
  glowA.renderOrder = glowB.renderOrder = 2;
  group.add(glowA, glowB);
  return {
    group,
    setDistance(distance) {
      const far = THREE.MathUtils.smoothstep(distance, 6, 60);
      glowA.material.uniforms.uFar.value = far;
      glowB.material.uniforms.uFar.value = far;
    },
  };
}

/** Bright progress line for one train: done part solid, the rest dashed. */
export function createRouteGlow(scene, route) {
  const data = empty();
  appendRibbon(data, route.points, 0.7, 0, 0.02);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uProgress: { value: 0 },
      uTime: { value: 0 },
      uLength: { value: route.length },
      uNear: { value: 1 },
      uDone: { value: new THREE.Color("#38e8d4") },
      uAhead: { value: new THREE.Color("#5a9be0") },
    },
    vertexShader: UV_VERTEX,
    fragmentShader: `uniform float uProgress; uniform float uTime; uniform float uLength; uniform float uNear; uniform vec3 uDone; uniform vec3 uAhead; varying vec2 vUv;
      void main(){
        float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float core = smoothstep(0.62, 1.0, across);
        float soft = across * across;
        float s = vUv.x * uLength;
        float done = step(vUv.x, uProgress);
        float dash = step(0.45, fract(s / 1.2 - uTime * 0.6));
        vec3 col = mix(uAhead * (0.3 + 0.7 * dash), uDone, done);
        float alpha = mix(0.08 * soft + 0.3 * core * dash, 0.2 * soft + 0.75 * core, done);
        float hd = (vUv.x - uProgress) * uLength / 3.0; float head = exp(-hd * hd);
        col += uDone * head * 0.7;
        alpha += head * 0.3 * soft;
        alpha *= uNear;
        gl_FragColor = vec4(col * min(alpha, 1.6), min(alpha, 1.0));
      }`,
  });
  const mesh = new THREE.Mesh(toGeometry(data), material);
  mesh.renderOrder = 3;
  mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    update({ progress, time, cameraDistance }) {
      material.uniforms.uProgress.value = progress;
      material.uniforms.uTime.value = time;
      material.uniforms.uNear.value = THREE.MathUtils.smoothstep(cameraDistance, 4, 45) * 2.2 + 0.12;
    },
  };
}

/** Rail network, station beacons. Per-train glows are made with createRouteGlow. */
export function createTrack(scene, geo, network) {
  const net = buildNetwork(geo, network);
  scene.add(net.group);
  for (const station of network.stations) {
    const [x, z] = geo.project(station.lat, station.lon);
    const y = geo.railAt(station.lat, station.lon);
    const height = station.major ? 4.5 : 1.6;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(station.major ? 0.1 : 0.05, station.major ? 0.1 : 0.05, height, 16, 1, true),
      beamMaterial(station.major ? "#7fe9ff" : "#5bb7d6", {
        strength: station.major ? 0.85 : 0.5,
        falloff: 1.6,
        gain: 1.6,
      }),
    );
    beam.position.set(x, y + height / 2, z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(station.major ? 0.55 : 0.28, station.major ? 0.63 : 0.33, 48),
      new THREE.MeshBasicMaterial({
        color: "#7fe9ff",
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        toneMapped: false,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y - 0.03, z);
    scene.add(beam, ring);
  }
  return { setDistance: net.setDistance };
}
