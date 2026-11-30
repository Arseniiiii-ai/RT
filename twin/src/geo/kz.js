import * as THREE from "three";

/**
 * Kazakhstan geography for the 3D scene, built from dist/network-kz.json:
 * relief (AWS Terrain Tiles), land and water mask and borders (Natural Earth),
 * rail lines (Natural Earth) and train routes routed on those lines.
 * Equirectangular projection, north is -z, 16 world units per degree of latitude.
 */
const SCALE = 16;
const LAT_C = 48;
const LON_C = 66.5;
const COS = Math.cos((LAT_C * Math.PI) / 180);
/** World units per metre of elevation (vertical exaggeration about 7x). */
const VERTICAL = 1.15 / 1000;
const RAIL_LIFT = 0.07;

function decode(base64, Type) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Type(bytes.buffer);
}

export function createGeo(network) {
  const g = network.grid;
  const heights = decode(g.height_m_int16_le, Int16Array);
  const region = decode(g.region_u8, Uint8Array);
  const { cols, rows, step, lon0, lat1 } = g;

  const project = (lat, lon) => [(lon - LON_C) * COS * SCALE, -(lat - LAT_C) * SCALE];
  const unproject = (x, z) => [LAT_C - z / SCALE, x / (COS * SCALE) + LON_C];

  const cell = (lat, lon) => [(lon - lon0) / step, (lat1 - lat) / step];
  const at = (c, r) => {
    const cc = Math.max(0, Math.min(cols - 1, c));
    const rr = Math.max(0, Math.min(rows - 1, r));
    return rr * cols + cc;
  };

  /** Ground height in world units at a grid node: land is never below 0.02, water sinks under the water plane. */
  function nodeHeight(c, r) {
    const i = at(c, r);
    if (region[i] === 0) return -0.35;
    return Math.max(0.02, heights[i] * VERTICAL);
  }

  /** Bilinear ground height (world units). */
  function groundAt(lat, lon) {
    const [fc, fr] = cell(lat, lon);
    const c = Math.floor(fc);
    const r = Math.floor(fr);
    const tx = fc - c;
    const ty = fr - r;
    const h00 = nodeHeight(c, r);
    const h10 = nodeHeight(c + 1, r);
    const h01 = nodeHeight(c, r + 1);
    const h11 = nodeHeight(c + 1, r + 1);
    return (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
  }

  /** Track height: ground, never below a dry embankment over water and lowlands. */
  const railAt = (lat, lon) => Math.max(0.03, groundAt(lat, lon)) + RAIL_LIFT;

  const regionAt = (lat, lon) => {
    const [fc, fr] = cell(lat, lon);
    return region[at(Math.round(fc), Math.round(fr))];
  };

  /** Densified world-space polyline for [lon, lat] coordinates. */
  function polyline(coords, spacing = 0.18) {
    const out = [];
    for (let i = 0; i < coords.length - 1; i++) {
      const [lonA, latA] = coords[i];
      const [lonB, latB] = coords[i + 1];
      const [ax, az] = project(latA, lonA);
      const [bx, bz] = project(latB, lonB);
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / spacing));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        const lat = latA + (latB - latA) * t;
        const lon = lonA + (lonB - lonA) * t;
        out.push(new THREE.Vector3(ax + (bx - ax) * t, railAt(lat, lon), az + (bz - az) * t));
      }
    }
    const [lonE, latE] = coords[coords.length - 1];
    const [ex, ez] = project(latE, lonE);
    out.push(new THREE.Vector3(ex, railAt(latE, lonE), ez));
    return out;
  }

  /**
   * Route along real rail geometry with arc-length lookups.
   * stations: [{id, name, lat, lon}] are attached at their nearest route point.
   */
  function buildRoute(coords, stations = []) {
    const points = polyline(coords);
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
      pointAt(s - 0.06, ta);
      pointAt(s + 0.06, tb);
      return target.subVectors(tb, ta).normalize();
    }
    const placed = stations.map((station) => {
      const [x, z] = project(station.lat, station.lon);
      let best = 0;
      let bestD = Infinity;
      points.forEach((p, i) => {
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      return { ...station, position: points[best].clone(), s: cumulative[best], fraction: cumulative[best] / length };
    });
    return { points, cumulative, length, pointAt, tangentAt, stations: placed };
  }

  return {
    project,
    unproject,
    groundAt,
    railAt,
    regionAt,
    polyline,
    buildRoute,
    grid: { cols, rows, step, lon0, lat1, heights, region },
    nodeHeight,
  };
}

/** World-space direction of geographic north. */
export const NORTH = new THREE.Vector3(0, 0, -1);
