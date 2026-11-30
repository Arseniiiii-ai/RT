import * as THREE from "three";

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

const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);

/**
 * Terrain mesh with one vertex per grid node of the real relief.
 * Kazakhstan is in full colour, neighbours are dimmed, water sits under a water plane.
 * Ground under every mapped rail line is lowered so trains never clip into hills.
 */
function buildTerrain(geo, network) {
  const { cols, rows, step, lon0, lat1, heights, region } = geo.grid;
  const count = cols * rows;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const y = new Float32Array(count);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) y[r * cols + c] = geo.nodeHeight(c, r);
  }

  // Embankment: lower the four corners of every cell a rail passes through.
  for (const line of network.rails) {
    for (const p of geo.polyline(line.coords, 0.5)) {
      const [lat, lon] = geo.unproject(p.x, p.z);
      const fc = (lon - lon0) / step;
      const fr = (lat1 - lat) / step;
      const ground = Math.max(0.03, geo.groundAt(lat, lon)) - 0.025;
      for (const [dc, dr] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const c = Math.floor(fc) + dc;
        const r = Math.floor(fr) + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const i = r * cols + c;
        if (region[i] !== 0) y[i] = Math.min(y[i], ground);
      }
    }
  }

  const north = new THREE.Color("#4a5a3a");
  const steppe = new THREE.Color("#66674a");
  const desert = new THREE.Color("#8a7a58");
  const rock = new THREE.Color("#6d6c6a");
  const snow = new THREE.Color("#dfe7ee");
  const foreign = new THREE.Color("#1b262b");
  const water = new THREE.Color("#0b2531");
  const c = new THREE.Color();
  const [xMin, zMax] = geo.project(lat1 - (rows - 1) * step, lon0);
  const [xMax, zMin] = geo.project(lat1, lon0 + (cols - 1) * step);
  for (let r = 0; r < rows; r++) {
    const lat = lat1 - r * step;
    for (let col = 0; col < cols; col++) {
      const lon = lon0 + col * step;
      const i = r * cols + col;
      const [x, z] = geo.project(lat, lon);
      positions.set([x, y[i], z], i * 3);
      const elev = heights[i];
      const reg = region[i];
      if (reg === 0) {
        c.copy(water);
      } else {
        const tint = 0.5 + 0.5 * Math.sin(lat * 7.3 + lon * 2.9) * Math.cos(lon * 5.1 - lat * 1.7);
        c.copy(desert).lerp(steppe, smooth(43.5, 47.5, lat));
        c.lerp(north, smooth(49, 53, lat) * 0.85);
        c.lerp(desert, tint * 0.12);
        c.lerp(rock, smooth(900, 2200, elev));
        c.lerp(snow, smooth(2800, 3800, elev));
        if (reg === 1) c.lerp(foreign, 0.62);
      }
      colors.set([c.r, c.g, c.b], i * 3);
    }
  }
  const index = new Uint32Array((cols - 1) * (rows - 1) * 6);
  let k = 0;
  for (let r = 0; r < rows - 1; r++) {
    for (let col = 0; col < cols - 1; col++) {
      const a = r * cols + col;
      const b = a + 1;
      const d = a + cols;
      const e = d + 1;
      index.set([a, d, b, b, d, e], k);
      k += 6;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.0 });
  const bounds = { xMin, xMax, zMin, zMax };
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
        float contour = rtLine(vWPos.y * 2.2, 1.2) * step(0.06, vWPos.y);
        float major = rtLine(vWPos.y * 0.55, 1.5) * step(0.06, vWPos.y);
        float gx = rtLine((vWPos.x / ${(16 * Math.cos((48 * Math.PI) / 180)).toFixed(5)} + 66.5) / 5.0, 1.0);
        float gz = rtLine((48.0 - vWPos.z / 16.0) / 5.0, 1.0);
        gl_FragColor.rgb += vec3(0.16, 0.62, 0.62) * (contour * 0.035 + major * 0.07);
        gl_FragColor.rgb += vec3(0.35, 0.65, 0.75) * max(gx, gz) * 0.05;`,
      )
      .replace("#include <fog_fragment>", `#include <fog_fragment>\n${EDGE_FADE(bounds)}`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  return { mesh, bounds };
}

/** Glowing outline of Kazakhstan, draped over the relief. */
function buildBorder(geo, network) {
  const group = new THREE.Group();
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(0.45, 1.5, 1.6),
    transparent: true,
    opacity: 0.7,
    toneMapped: false,
  });
  for (const ring of network.border) {
    const pts = geo.polyline(ring, 0.25).map((p) => {
      const [lat, lon] = geo.unproject(p.x, p.z);
      return new THREE.Vector3(p.x, Math.max(0.05, geo.groundAt(lat, lon)) + 0.12, p.z);
    });
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material));
  }
  return group;
}

/** GLSL that fades a fragment into the fog colour near the map edges (needs vWPos). */
const EDGE_FADE = (b) => `
  float rtEdge = clamp(min(min(vWPos.x - (${b.xMin.toFixed(2)}), (${b.xMax.toFixed(2)}) - vWPos.x), min(vWPos.z - (${b.zMin.toFixed(2)}), (${b.zMax.toFixed(2)}) - vWPos.z)) / 34.0, 0.0, 1.0);
  gl_FragColor.rgb = mix(fogColor, gl_FragColor.rgb, rtEdge * rtEdge);`;

function buildWater(bounds) {
  const w = bounds.xMax - bounds.xMin;
  const d = bounds.zMax - bounds.zMin;
  const geometry = new THREE.PlaneGeometry(w, d);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({
    color: "#0f3f55",
    emissive: "#04202b",
    metalness: 0.55,
    roughness: 0.22,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWPos;")
      .replace("#include <fog_fragment>", `#include <fog_fragment>\n${EDGE_FADE(bounds)}`);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set((bounds.xMin + bounds.xMax) / 2, -0.12, (bounds.zMin + bounds.zMax) / 2);
  return mesh;
}

function buildSky() {
  const geometry = new THREE.SphereGeometry(1100, 32, 16);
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
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.9 + 0.08);
    positions.set(
      [Math.sin(phi) * Math.cos(theta) * 900, Math.cos(phi) * 900, Math.sin(phi) * Math.sin(theta) * 900],
      i * 3,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 1.6,
      sizeAttenuation: false,
      color: "#dbe8ff",
      fog: false,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
}

function buildCityLights(geo, stations) {
  const positions = [];
  const colors = [];
  const warm = new THREE.Color("#ffc47a");
  const white = new THREE.Color("#dff3ff");
  const c = new THREE.Color();
  for (const station of stations) {
    const weight = station.major ? 1 : 0.25;
    const n = Math.round(30 + weight * 360);
    const spread = 0.35 + weight * 1.1;
    const [sx, sz] = geo.project(station.lat, station.lon);
    for (let i = 0; i < n; i++) {
      const r = spread * Math.sqrt(-2 * Math.log(Math.random() + 1e-6)) * 0.6;
      const a = Math.random() * Math.PI * 2;
      const x = sx + Math.cos(a) * r;
      const z = sz + Math.sin(a) * r;
      const [lat, lon] = geo.unproject(x, z);
      positions.push(x, Math.max(0.04, geo.groundAt(lat, lon)) + 0.05, z);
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
      size: 0.12,
      map: DOT,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
}

/**
 * Static world plus a day/night control: `setDaylight(0..1)` blends sky,
 * lights and fog between night (0) and day (1) for the scenario clock.
 */
export function createWorld(scene, geo, network) {
  const fogNight = BG.clone();
  const fogDay = new THREE.Color("#3d6178");
  scene.background = BG.clone();
  scene.fog = new THREE.FogExp2(BG.clone(), 0.0022);

  const hemi = new THREE.HemisphereLight("#7fa6cc", "#10171b", 1.9);
  const sun = new THREE.DirectionalLight("#b8d2ff", 3.0);
  sun.position.set(-120, 160, -60);
  const fill = new THREE.DirectionalLight("#3fd0c0", 0.35);
  fill.position.set(160, 50, 120);
  scene.add(hemi, sun, fill);

  const terrain = buildTerrain(geo, network);
  const sky = buildSky();
  const stars = buildStars();
  const cities = buildCityLights(geo, network.stations);
  scene.add(terrain.mesh, buildWater(terrain.bounds), buildBorder(geo, network), sky, stars, cities);

  const skyNight = { top: new THREE.Color("#020910"), horizon: new THREE.Color("#0f2e3b") };
  const skyDay = { top: new THREE.Color("#1f4f7d"), horizon: new THREE.Color("#6f97b3") };
  return {
    bounds: terrain.bounds,
    setDaylight(day) {
      const d = THREE.MathUtils.clamp(day, 0, 1);
      sky.material.uniforms.uTop.value.copy(skyNight.top).lerp(skyDay.top, d);
      sky.material.uniforms.uHorizon.value.copy(skyNight.horizon).lerp(skyDay.horizon, d);
      scene.fog.color.copy(fogNight).lerp(fogDay, d);
      scene.background.copy(scene.fog.color);
      hemi.intensity = 2.5 + d * 0.5;
      hemi.color.set(d > 0.5 ? "#cfe3ff" : "#7fa6cc");
      sun.intensity = 3.5 + d * 1.2;
      sun.color.set(d > 0.5 ? "#fff1dc" : "#b8d2ff");
      stars.material.opacity = 0.9 * (1 - d);
      cities.material.opacity = 1 - d * 0.85;
    },
  };
}
