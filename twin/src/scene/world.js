import * as THREE from "three";
import { isLake, lakeOutline, naturalHeight, roadLevel, unproject } from "../geo/route.js";

export const BG = new THREE.Color("#06141b");

function dotTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
export const DOT = dotTexture();

/** Spatial hash of route points so terrain can be flattened along the track. */
function routeIndex(points, cell = 3) {
  const map = new Map();
  for (let i = 0; i < points.length; i += 4) {
    const p = points[i];
    const key = Math.floor(p.x / cell) * 4096 + Math.floor(p.z / cell);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(p);
  }
  return (x, z) => {
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = map.get((cx + dx) * 4096 + cz + dz);
        if (!list) continue;
        for (const p of list) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
      }
    }
    return Math.sqrt(best);
  };
}

function buildTerrain(route) {
  const W = 236;
  const D = 160;
  const SX = 380;
  const SZ = 258;
  const geometry = new THREE.PlaneGeometry(W, D, SX, SZ);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const distance = routeIndex(route.points);
  const c = new THREE.Color();
  const steppeA = new THREE.Color("#25392f");
  const steppeB = new THREE.Color("#344a39");
  const sand = new THREE.Color("#55503a");
  const rock = new THREE.Color("#5a6169");
  const snow = new THREE.Color("#a9b9c7");
  const lakeBed = new THREE.Color("#0b1d24");
  const gravel = new THREE.Color("#20282b");

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const [lat, lon] = unproject(x, z);
    const lake = isLake(lat, lon);
    const d = distance(x, z);
    // Flatten the relief into an embankment along the track.
    const k = 1 - THREE.MathUtils.smoothstep(d, 0.3, 1.9);
    const h = THREE.MathUtils.lerp(naturalHeight(lat, lon, lake), roadLevel(lat, lon) - 0.03, k);
    pos.setY(i, h);

    const tint = (Math.sin(lat * 9.1 + lon * 3.7) * 0.5 + 0.5) * 0.6 + 0.2;
    c.copy(steppeA).lerp(steppeB, tint);
    const sandy = Math.exp(-0.5 * ((lat - 45.0) / 0.45) ** 2) * Math.exp(-0.5 * ((lon - 76.0) / 1.2) ** 2);
    c.lerp(sand, Math.min(1, sandy * 1.4));
    if (h > 0.9) c.lerp(rock, Math.min(1, (h - 0.9) / 1.4));
    if (h > 3.3) c.lerp(snow, Math.min(1, (h - 3.3) / 0.9));
    if (lake) c.copy(lakeBed);
    if (d < 0.35) c.lerp(gravel, 0.7);
    const edge = Math.min(1, Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z)) / 26);
    c.lerp(BG, 1 - edge);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0.02 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWPos;\nfloat rtLine(float v, float w){ float f = fract(v); float d = min(f, 1.0 - f); float fw = fwidth(v); return (1.0 - smoothstep(0.0, fw * w, d)) * (1.0 - smoothstep(0.18, 0.45, fw)); }",
      )
      .replace(
        "#include <opaque_fragment>",
        `#include <opaque_fragment>
        float contour = rtLine(vWPos.y * 2.6, 1.3);
        float major = rtLine(vWPos.y * 0.65, 1.6);
        float grid = max(rtLine(vWPos.x / 8.0, 1.0), rtLine(vWPos.z / 8.0, 1.0));
        float edge = clamp(min(118.0 - abs(vWPos.x), 80.0 - abs(vWPos.z)) / 26.0, 0.0, 1.0);
        gl_FragColor.rgb += vec3(0.16, 0.62, 0.62) * (contour * 0.045 + major * 0.09) * edge;
        gl_FragColor.rgb += vec3(0.25, 0.55, 0.65) * grid * 0.035 * edge;`,
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = false;
  return mesh;
}

function buildLake() {
  const outline = lakeOutline();
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geometry = new THREE.ShapeGeometry(shape, 8);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color: "#0e4257",
    emissive: "#05202b",
    metalness: 0.55,
    roughness: 0.18,
    transparent: true,
    opacity: 0.94,
  });
  const lake = new THREE.Mesh(geometry, material);
  lake.position.y = -0.02;
  const shore = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(outline.map(([x, z]) => new THREE.Vector3(x, 0.0, z))),
    new THREE.LineBasicMaterial({ color: "#3fb6c9", transparent: true, opacity: 0.55 }),
  );
  const group = new THREE.Group();
  group.add(lake, shore);
  return group;
}

function buildSky() {
  const geometry = new THREE.SphereGeometry(700, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTop: { value: new THREE.Color("#020910") }, uHorizon: { value: new THREE.Color("#0f2e3b") } },
    vertexShader:
      "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader:
      "uniform vec3 uTop; uniform vec3 uHorizon; varying vec3 vDir; void main(){ float h = clamp(vDir.y * 2.2, 0.0, 1.0); gl_FragColor = vec4(mix(uHorizon, uTop, pow(h, 0.6)), 1.0); }",
  });
  return new THREE.Mesh(geometry, material);
}

function buildStars() {
  const count = 1800;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random();
    const v = Math.random() * 0.9 + 0.08;
    const theta = u * Math.PI * 2;
    const phi = Math.acos(v);
    positions.set(
      [Math.sin(phi) * Math.cos(theta) * 600, Math.cos(phi) * 600, Math.sin(phi) * Math.sin(theta) * 600],
      i * 3,
    );
    const b = 0.35 + Math.random() * 0.65;
    colors.set([b * 0.85, b * 0.92, b], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 1.6,
      sizeAttenuation: false,
      vertexColors: true,
      fog: false,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
}

function buildCityLights(route) {
  const positions = [];
  const colors = [];
  const warm = new THREE.Color("#ffc47a");
  const white = new THREE.Color("#dff3ff");
  const c = new THREE.Color();
  for (const station of route.stations) {
    if (!station.city) continue;
    const n = Math.round(40 + station.city * 520);
    const spread = 0.25 + station.city * 1.1;
    for (let i = 0; i < n; i++) {
      const r = spread * Math.sqrt(-2 * Math.log(Math.random() + 1e-6)) * 0.6;
      const a = Math.random() * Math.PI * 2;
      const x = station.position.x + Math.cos(a) * r;
      const z = station.position.z + Math.sin(a) * r;
      const [lat, lon] = unproject(x, z);
      positions.push(x, Math.max(naturalHeight(lat, lon), station.position.y - 0.08) + 0.05, z);
      c.copy(warm)
        .lerp(white, Math.random() * 0.35)
        .multiplyScalar(0.7 + Math.random() * 0.9);
      colors.push(c.r, c.g, c.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.1,
      map: DOT,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
}

export function createWorld(scene, route) {
  scene.background = BG;
  scene.fog = new THREE.FogExp2(BG, 0.0042);

  const hemi = new THREE.HemisphereLight("#7fa6cc", "#10171b", 1.9);
  const moon = new THREE.DirectionalLight("#b8d2ff", 3.0);
  moon.position.set(-60, 90, -40);
  const fill = new THREE.DirectionalLight("#3fd0c0", 0.35);
  fill.position.set(80, 30, 70);
  scene.add(hemi, moon, fill);

  scene.add(buildTerrain(route), buildLake(), buildSky(), buildStars(), buildCityLights(route));
}
