import * as THREE from "three";
import { UV_VERTEX, beamMaterial } from "./materials.js";

/** Flat ribbon following the route. uv.x = fraction of length, uv.y = across. */
function ribbon(route, width, offset = 0, yLift = 0, step = 1) {
  const pts = route.points;
  const positions = [];
  const uvs = [];
  const indices = [];
  const side = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  let row = 0;
  for (let i = 0; i < pts.length; i += step) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    tangent.subVectors(b, a).setY(0).normalize();
    side.crossVectors(up, tangent).normalize();
    const p = pts[i];
    for (const s of [-1, 1]) {
      positions.push(p.x + side.x * (offset + (s * width) / 2), p.y + yLift, p.z + side.z * (offset + (s * width) / 2));
      uvs.push(route.cumulative[i] / route.length, s < 0 ? 0 : 1);
    }
    if (row > 0) {
      const k = row * 2;
      indices.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
    row++;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createTrack(scene, route) {
  const group = new THREE.Group();

  const bed = new THREE.Mesh(
    ribbon(route, 0.24, 0, -0.045),
    new THREE.MeshStandardMaterial({ color: "#2b3236", roughness: 1, side: THREE.DoubleSide }),
  );
  const railMaterial = new THREE.MeshStandardMaterial({
    color: "#b9c6cc",
    metalness: 0.9,
    roughness: 0.3,
    emissive: "#1a2a30", side: THREE.DoubleSide,
  });
  const railL = new THREE.Mesh(ribbon(route, 0.012, -0.034, 0.004), railMaterial);
  const railR = new THREE.Mesh(ribbon(route, 0.012, 0.034, 0.004), railMaterial);
  group.add(bed, railL, railR);

  // Sleepers, one instance every 6 cm of track.
  const spacing = 0.06;
  const count = Math.floor(route.length / spacing);
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.014, 0.008, 0.11),
    new THREE.MeshStandardMaterial({ color: "#4a4440", roughness: 1 }),
    count,
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const x = new THREE.Vector3(1, 0, 0);
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    route.pointAt(i * spacing, p);
    route
      .tangentAt(i * spacing, t)
      .setY(0)
      .normalize();
    q.setFromUnitVectors(x, t);
    p.y -= 0.004;
    m.compose(p, q, one);
    sleepers.setMatrixAt(i, m);
  }
  group.add(sleepers);

  // Glowing progress line: bright where the train has passed, dashed ahead.
  const glowMaterial = new THREE.ShaderMaterial({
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
      uAhead: { value: new THREE.Color("#4a86c8") },
    },
    vertexShader: UV_VERTEX,
    fragmentShader: `uniform float uProgress; uniform float uTime; uniform float uLength; uniform float uNear; uniform vec3 uDone; uniform vec3 uAhead; varying vec2 vUv;
      void main(){
        float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float core = smoothstep(0.62, 1.0, across);
        float soft = across * across;
        float s = vUv.x * uLength;
        float done = step(vUv.x, uProgress);
        float dash = step(0.45, fract(s / 0.9 - uTime * 0.6));
        vec3 col = mix(uAhead * (0.25 + 0.75 * dash), uDone, done);
        float alpha = mix(0.06 * soft + 0.22 * core * dash, 0.16 * soft + 0.55 * core, done);
        float hd = (vUv.x - uProgress) * uLength / 2.5; float head = exp(-hd * hd);
        col += uDone * head * 0.6;
        alpha += head * 0.25 * soft;
        alpha *= uNear;
        gl_FragColor = vec4(col * min(alpha, 1.6), min(alpha, 1.0));
      }`,
  });
  const glow = new THREE.Mesh(ribbon(route, 0.55, 0, 0.012, 2), glowMaterial);
  glow.renderOrder = 2;
  group.add(glow);

  // Station beacons.
  for (const station of route.stations) {
    const height = station.terminal ? 4.2 : 1.6;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(station.terminal ? 0.09 : 0.05, station.terminal ? 0.09 : 0.05, height, 16, 1, true),
      beamMaterial(station.terminal ? "#7fe9ff" : "#5bb7d6", { strength: station.terminal ? 0.9 : 0.55, falloff: 1.6, gain: 1.6 }),
    );
    beam.position.copy(station.position).add(new THREE.Vector3(0, height / 2, 0));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(station.terminal ? 0.5 : 0.28, station.terminal ? 0.58 : 0.33, 48),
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
    ring.position.copy(station.position).add(new THREE.Vector3(0, 0.02, 0));
    group.add(beam, ring);
  }

  scene.add(group);
  return {
    group,
    update({ progress, time, cameraDistance }) {
      glowMaterial.uniforms.uProgress.value = progress;
      glowMaterial.uniforms.uTime.value = time;
      glowMaterial.uniforms.uNear.value = THREE.MathUtils.smoothstep(cameraDistance, 4, 45) * 2.4 + 0.12;
    },
  };
}
