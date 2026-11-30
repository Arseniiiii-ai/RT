import * as THREE from "three";

/**
 * Approximate geometry of the Astana to Almaty line from public station
 * coordinates. Reference points help reading the map. They are not a claim
 * about the stops of train No. 3/4.
 */
export const STATIONS = [
  { id: "astana", name: "Нұрлы жол", sub: "Астана · отпр. 13:10", lat: 51.106, lon: 71.535, terminal: true, city: 1.0 },
  { lat: 50.86, lon: 72.05 },
  { id: "osakarovka", name: "Осакаровка", lat: 50.56, lon: 72.57, city: 0.12 },
  { lat: 50.18, lon: 72.95 },
  { id: "karaganda", name: "Қарағанды", lat: 49.8, lon: 73.105, city: 0.8 },
  { lat: 49.05, lon: 72.98 },
  { id: "agadyr", name: "Ағадыр", lat: 48.255, lon: 72.86, city: 0.08 },
  { lat: 47.7, lon: 73.12 },
  { id: "moiynty", name: "Мойынты", lat: 47.215, lon: 73.36, city: 0.06 },
  { lat: 46.65, lon: 73.5 },
  { id: "saryshagan", name: "Сарышаған", lat: 46.12, lon: 73.62, city: 0.1 },
  { lat: 45.3, lon: 73.48 },
  { lat: 44.4, lon: 73.58 },
  { id: "shu", name: "Шу", lat: 43.6, lon: 73.76, city: 0.22 },
  { lat: 43.45, lon: 74.5 },
  { id: "otar", name: "Отар", lat: 43.535, lon: 75.21, city: 0.06 },
  { lat: 43.5, lon: 76.0 },
  { lat: 43.4, lon: 76.62 },
  { id: "almaty2", name: "Алматы-2", sub: "приб. 08:30 · +1 сут", lat: 43.27, lon: 76.94, terminal: true, city: 1.0 },
];

/** Rough outline of Lake Balkhash (lat, lon). Visual context only. */
const BALKHASH = [
  [46.05, 73.78],
  [46.35, 73.84],
  [46.62, 74.08],
  [46.82, 74.6],
  [46.86, 75.05],
  [46.72, 75.6],
  [46.58, 76.3],
  [46.48, 77.1],
  [46.38, 77.9],
  [46.45, 78.6],
  [46.62, 79.15],
  [46.48, 79.28],
  [46.22, 78.8],
  [46.08, 78.1],
  [46.12, 77.3],
  [46.2, 76.5],
  [46.15, 75.8],
  [46.05, 75.2],
  [45.92, 74.6],
  [45.88, 74.12],
];

const LAT0 = 47.2;
const LON0 = 74.2;
const SCALE = 16; // world units per degree of latitude
const COS0 = Math.cos((LAT0 * Math.PI) / 180);

function rawProject(lat, lon) {
  return [(lon - LON0) * COS0 * SCALE, -(lat - LAT0) * SCALE];
}

// Rotate the map so the trip reads left to right on a wide screen.
const first = rawProject(STATIONS[0].lat, STATIONS[0].lon);
const last = rawProject(STATIONS[STATIONS.length - 1].lat, STATIONS[STATIONS.length - 1].lon);
const ANGLE = -Math.atan2(last[1] - first[1], last[0] - first[0]);
const CA = Math.cos(ANGLE);
const SA = Math.sin(ANGLE);
const CX = (first[0] + last[0]) / 2;
const CZ = (first[1] + last[1]) / 2;
const rot = (x, z) => [x * CA - z * SA, x * SA + z * CA];
const [OX, OZ] = rot(CX, CZ);

export function project(lat, lon) {
  const [px, pz] = rawProject(lat, lon);
  const [x, z] = rot(px, pz);
  return [x - OX, z - OZ];
}

export function unproject(x, z) {
  const wx = x + OX;
  const wz = z + OZ;
  const px = wx * CA + wz * SA;
  const pz = -wx * SA + wz * CA;
  return [-(pz / SCALE) + LAT0, px / (COS0 * SCALE) + LON0];
}

/** World-space direction of geographic north (unit vector in xz). */
export const NORTH = (() => {
  const a = project(47, 74);
  const b = project(48, 74);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return new THREE.Vector3((b[0] - a[0]) / len, 0, (b[1] - a[1]) / len);
})();

// Hash-based value noise, deterministic and dependency free.
function hash(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(x * f, y * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return sum;
}
function ridged(x, y, octaves = 5) {
  let sum = 0;
  let amp = 0.55;
  let f = 1;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(noise(x * f, y * f) * 2 - 1);
    sum += amp * n * n;
    f *= 2.1;
    amp *= 0.5;
  }
  return sum;
}
const gauss = (v) => Math.exp(-0.5 * v * v);
const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b);

function pointInPolygon(lat, lon, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i];
    const [yj, xj] = poly[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function distToPolygon(lat, lon, poly) {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ay, ax] = poly[j];
    const [by, bx] = poly[i];
    const dx = bx - ax;
    const dy = by - ay;
    const t = Math.max(0, Math.min(1, ((lon - ax) * dx + (lat - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(lon - (ax + t * dx), lat - (ay + t * dy)));
  }
  return best;
}

/** Smooth large-scale ground level that the track follows. */
export function roadLevel(lat, lon) {
  return 0.55 * gauss((lat - 49.1) / 1.3) * gauss((lon - 73.4) / 1.6) + 0.06;
}

/**
 * Stylized relief in world units (vertical exaggeration about 6x).
 * Mountain noise is only evaluated where its envelope is non-negligible.
 */
export function naturalHeight(lat, lon, lake = isLake(lat, lon)) {
  let h = roadLevel(lat, lon) + (fbm(lon * 1.7, lat * 1.7) - 0.5) * 0.55;
  h += 0.7 * gauss((lat - 49.2) / 1.0) * gauss((lon - 73.7) / 1.4) * (fbm(lon * 4, lat * 4, 3) - 0.35);
  const chuIli = 1.5 * gauss((lat - 44.3) / 0.4) * gauss((lon - 75.4) / 0.8);
  if (chuIli > 1e-3) h += chuIli * ridged(lon * 2.2, lat * 2.2, 4);
  const alatau = 6.2 * gauss((lat - 42.93) / 0.17) * smooth(75.1, 75.9, lon) * (1 - smooth(78.9, 79.8, lon));
  if (alatau > 1e-3) h += alatau * (0.45 + 0.75 * ridged(lon * 3.1, lat * 3.1));
  const alaToo = 4.8 * gauss((lat - 42.68) / 0.2) * smooth(72.4, 73.1, lon) * (1 - smooth(75.4, 76.2, lon));
  if (alaToo > 1e-3) h += alaToo * (0.45 + 0.7 * ridged(lon * 3.3 + 7, lat * 3.3));
  const hills = 1.1 * gauss((lat - 50.9) / 0.5) * gauss((lon - 75.6) / 0.6);
  if (hills > 1e-3) h += hills * ridged(lon * 3, lat * 3, 3);
  if (lake) {
    const depth = smooth(0, 0.08, distToPolygon(lat, lon, BALKHASH));
    h = h * (1 - depth) - 0.25 * depth;
  }
  return h;
}

export function isLake(lat, lon) {
  return pointInPolygon(lat, lon, BALKHASH);
}

export function lakeOutline() {
  return BALKHASH.map(([lat, lon]) => project(lat, lon));
}

/**
 * Build the route centre line in world space. Returns a dense, evenly spaced
 * polyline and helpers for arc-length lookups (cheap per-frame queries).
 */
export function buildRoute() {
  const control = STATIONS.map((s) => {
    const [x, z] = project(s.lat, s.lon);
    return new THREE.Vector3(x, roadLevel(s.lat, s.lon) + 0.06, z);
  });
  const curve = new THREE.CatmullRomCurve3(control, false, "centripetal", 0.5);
  curve.arcLengthDivisions = 4000;
  const SAMPLES = 3000;
  const points = curve.getSpacedPoints(SAMPLES);
  // Re-level each point on the smooth ground model.
  for (const p of points) {
    const [lat, lon] = unproject(p.x, p.z);
    p.y = roadLevel(lat, lon) + 0.06;
  }
  const cumulative = [0];
  for (let i = 1; i < points.length; i++) cumulative.push(cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
  const length = cumulative[cumulative.length - 1];

  function pointAt(s, target = new THREE.Vector3()) {
    const d = Math.max(0, Math.min(length, s));
    let lo = 0;
    let hi = cumulative.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cumulative[mid] <= d) lo = mid;
      else hi = mid;
    }
    const span = cumulative[hi] - cumulative[lo] || 1;
    return target.lerpVectors(points[lo], points[hi], (d - cumulative[lo]) / span);
  }

  const ta = new THREE.Vector3();
  const tb = new THREE.Vector3();
  function tangentAt(s, target = new THREE.Vector3()) {
    pointAt(s - 0.05, ta);
    pointAt(s + 0.05, tb);
    return target.subVectors(tb, ta).normalize();
  }

  const stations = STATIONS.filter((s) => s.id).map((s) => {
    const [x, z] = project(s.lat, s.lon);
    let best = 0;
    let bestD = Infinity;
    points.forEach((p, i) => {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return { ...s, position: points[best].clone(), s: cumulative[best] };
  });

  return { points, cumulative, length, pointAt, tangentAt, stations };
}
