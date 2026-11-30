"""Build dist/network-kz.json: relief, borders, water, rail network, train routes, weather.

Inputs are the raw downloads made by scripts/download_open_data.py plus the
hand-curated data/geo/stations.json and data/network/trains.json.
Train routes are shortest paths on the Natural Earth rail graph between the
listed via-stations, so every route lies on a real mapped railway line.
"""

import base64
import heapq
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
GEO = RAW / "geo"
LON0, LON1, LAT0, LAT1 = 45.0, 88.0, 40.0, 56.0
STEP = 0.08
ZOOM = 5
RAIL_BOX = (44.0, 39.0, 90.0, 57.0)
SNAP_DEG = 0.06


def grid_shape():
    """Grid columns and rows covering the bounding box at STEP degrees."""
    return round((LON1 - LON0) / STEP) + 1, round((LAT1 - LAT0) / STEP) + 1


def to_px(lon, lat):
    """Grid pixel coordinates (column, row from the north edge)."""
    return (lon - LON0) / STEP, (LAT1 - lat) / STEP


def rings_of(geometry):
    """Outer and inner rings of a Polygon or MultiPolygon."""
    if geometry is None:
        return []
    polys = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    return [ring for poly in polys for ring in poly]


def outer_rings(geometry):
    """Outer rings only, used for rasterising filled areas."""
    if geometry is None:
        return []
    polys = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
    return [poly[0] for poly in polys]


def touches_box(ring, box=(LON0 - 2, LAT0 - 2, LON1 + 2, LAT1 + 2)):
    """True if any vertex of the ring lies in the (padded) box."""
    return any(box[0] <= x <= box[2] and box[1] <= y <= box[3] for x, y in ring)


def simplify(points, tol):
    """Douglas-Peucker simplification in degrees."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = points[a]
        bx, by = points[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1e-12
        best, index = 0.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > best:
                best, index = d, i
        if best > tol:
            keep[index] = True
            stack += [(a, index), (index, b)]
    return [p for p, k in zip(points, keep) if k]


def haversine(a, b):
    """Great-circle distance in km between (lon, lat) points."""
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def build_masks(cols, rows):
    """Region grid: 0 water, 1 foreign land, 2 Kazakhstan."""
    region = Image.new("L", (cols, rows), 0)
    draw = ImageDraw.Draw(region)
    countries = json.loads((GEO / "ne_10m_admin_0_countries.geojson").read_text())
    kz_rings = []
    for feature in countries["features"]:
        is_kz = feature["properties"].get("ADM0_A3") == "KAZ"
        for ring in outer_rings(feature["geometry"]):
            if touches_box(ring):
                draw.polygon([to_px(x, y) for x, y in ring], fill=2 if is_kz else 1)
        if is_kz:
            kz_rings = [r for r in rings_of(feature["geometry"]) if len(r) > 20]
    lakes = json.loads((GEO / "ne_10m_lakes.geojson").read_text())
    for feature in lakes["features"]:
        for ring in outer_rings(feature["geometry"]):
            if touches_box(ring) and len(ring) > 12:
                draw.polygon([to_px(x, y) for x, y in ring], fill=0)
    border = [simplify([(round(x, 4), round(y, 4)) for x, y in ring], 0.02) for ring in kz_rings]
    return region, border


def carve_rail_corridor(region, rails):
    """Keep every grid node around a mapped railway dry.

    The grid is 0.08 degrees and lake outlines are coarse, so tracks that run
    along a shore (Balkhash at Saryshagan) would otherwise sit on water nodes
    and the 3D train would look like it crosses the lake. Each node of the
    cells a rail passes through, plus a one-cell margin, becomes land. Its
    value is taken from the nearest land neighbours (Kazakhstan or foreign).
    """
    cols, rows = region.size
    px = region.load()
    wet = set()
    for line in rails:
        for (x0, y0), (x1, y1) in zip(line, line[1:]):
            n = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) / 0.02))
            for k in range(n + 1):
                c, r = to_px(x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n)
                for dc in (-1, 0, 1, 2):
                    for dr in (-1, 0, 1, 2):
                        cc, rr = int(c) + dc, int(r) + dr
                        if 0 <= cc < cols and 0 <= rr < rows and px[cc, rr] == 0:
                            wet.add((cc, rr))
    for cc, rr in wet:
        near = [
            px[cc + dc, rr + dr]
            for dc in range(-3, 4)
            for dr in range(-3, 4)
            if 0 <= cc + dc < cols and 0 <= rr + dr < rows and px[cc + dc, rr + dr] in (1, 2)
        ]
        px[cc, rr] = max(set(near), key=near.count) if near else 2
    return len(wet)


def build_heights(cols, rows):
    """Elevation in metres per grid node, bilinear from Terrarium tiles (Web Mercator)."""
    n = 2**ZOOM
    tiles = {}
    for path in GEO.glob(f"terrarium_{ZOOM}_*_*.png"):
        _, _, x, y = path.stem.split("_")
        tiles[(int(x), int(y))] = Image.open(path).convert("RGB").load()

    def elevation(px, py):
        tx, ty = int(px // 256), int(py // 256)
        pix = tiles.get((tx, ty))
        if pix is None:
            return 0.0
        r, g, b = pix[int(px % 256), int(py % 256)]
        return r * 256 + g + b / 256 - 32768

    heights = []
    for row in range(rows):
        lat = LAT1 - row * STEP
        lr = math.radians(lat)
        my = (1 - math.log(math.tan(lr) + 1 / math.cos(lr)) / math.pi) / 2 * n * 256
        for col in range(cols):
            lon = LON0 + col * STEP
            mx = (lon + 180) / 360 * n * 256
            x0, y0 = math.floor(mx - 0.5), math.floor(my - 0.5)
            fx, fy = mx - 0.5 - x0, my - 0.5 - y0
            e = (
                elevation(x0, y0) * (1 - fx) * (1 - fy)
                + elevation(x0 + 1, y0) * fx * (1 - fy)
                + elevation(x0, y0 + 1) * (1 - fx) * fy
                + elevation(x0 + 1, y0 + 1) * fx * fy
            )
            heights.append(max(-200, min(8000, round(e))))
    return heights


def smooth_line(points, sigma=0.12, step=0.01):
    """Gaussian smoothing along the line (degrees), endpoints anchored so junctions stay connected.

    Trains are drawn about 30x longer than real, so a consist covers ~100 km of
    track. Without smoothing every small bend turns into a visible zigzag.
    """
    dense = [points[0]]
    for (ax, ay), (bx, by) in zip(points, points[1:]):
        n = max(1, int(math.hypot(bx - ax, by - ay) / step))
        dense += [(ax + (bx - ax) * k / n, ay + (by - ay) * k / n) for k in range(1, n + 1)]
    along = [0.0]
    for (ax, ay), (bx, by) in zip(dense, dense[1:]):
        along.append(along[-1] + math.hypot(bx - ax, by - ay))
    total = along[-1]
    if total < sigma:
        return points
    reach = int(3 * sigma / step) + 1
    out = []
    for i, (x, y) in enumerate(dense):
        anchor = min(1.0, min(along[i], total - along[i]) / (3 * sigma))
        if anchor <= 0:
            out.append((x, y))
            continue
        sx = sy = sw = 0.0
        for j in range(max(0, i - reach), min(len(dense), i + reach + 1)):
            w = math.exp(-0.5 * ((along[j] - along[i]) / sigma) ** 2)
            sx += w * dense[j][0]
            sy += w * dense[j][1]
            sw += w
        out.append((x + (sx / sw - x) * anchor, y + (sy / sw - y) * anchor))
    return out


def build_rails():
    """Rail lines in the box, simplified, with Natural Earth electrification code."""
    data = json.loads((GEO / "ne_10m_railroads.geojson").read_text())
    lines = []
    box = RAIL_BOX
    for feature in data["features"]:
        geometry = feature["geometry"]
        parts = geometry["coordinates"] if geometry["type"] == "MultiLineString" else [geometry["coordinates"]]
        for part in parts:
            if not any(box[0] <= x <= box[2] and box[1] <= y <= box[3] for x, y in part):
                continue
            pts = simplify(smooth_line([(x, y) for x, y in part]), 0.003)
            pts = [(round(x, 4), round(y, 4)) for x, y in pts]
            if len(pts) >= 2:
                lines.append({"electric": feature["properties"].get("electric"), "coords": pts})
    return lines


def build_graph(lines):
    """Undirected graph on rail vertices with endpoint snapping across small gaps."""
    nodes, index, adj = [], {}, []

    def node(pt):
        key = (round(pt[0], 4), round(pt[1], 4))
        if key not in index:
            index[key] = len(nodes)
            nodes.append(key)
            adj.append({})
        return index[key]

    def link(a, b):
        d = haversine(nodes[a], nodes[b])
        adj[a][b] = adj[b][a] = min(d, adj[a].get(b, d))

    for line in lines:
        ids = [node(p) for p in line["coords"]]
        for a, b in zip(ids, ids[1:]):
            if a != b:
                link(a, b)
    # Snap dangling ends to the closest vertex of another line (Natural Earth has small gaps).
    cell = {}
    for i, (x, y) in enumerate(nodes):
        cell.setdefault((int(x / SNAP_DEG), int(y / SNAP_DEG)), []).append(i)
    for i, (x, y) in enumerate(nodes):
        if len(adj[i]) != 1:
            continue
        best, best_d = None, SNAP_DEG
        cx, cy = int(x / SNAP_DEG), int(y / SNAP_DEG)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in cell.get((cx + dx, cy + dy), []):
                    if j == i or j in adj[i]:
                        continue
                    d = math.hypot(nodes[j][0] - x, nodes[j][1] - y)
                    if d < best_d:
                        best, best_d = j, d
        if best is not None:
            link(i, best)
    return nodes, adj


def nearest_node(nodes, adj, lon, lat):
    """Closest connected rail vertex to a station."""
    best, best_d = None, 1e9
    for i, (x, y) in enumerate(nodes):
        if len(adj[i]) == 0:
            continue
        d = (x - lon) ** 2 * math.cos(math.radians(lat)) ** 2 + (y - lat) ** 2
        if d < best_d:
            best, best_d = i, d
    return best, math.sqrt(best_d)


def shortest(adj, start, goal):
    """Dijkstra path as node ids."""
    dist, prev, heap = {start: 0.0}, {}, [(0.0, start)]
    while heap:
        d, u = heapq.heappop(heap)
        if u == goal:
            break
        if d > dist.get(u, 1e18):
            continue
        for v, w in adj[u].items():
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v], prev[v] = nd, u
                heapq.heappush(heap, (nd, v))
    if goal not in dist:
        return None
    path = [goal]
    while path[-1] != start:
        path.append(prev[path[-1]])
    return path[::-1]


def compact_weather(path):
    """Hourly weather per station, rounded to keep the page small."""
    raw = json.loads(path.read_text())
    out = {"retrieved_utc": raw["retrieved_utc"], "source": raw["source"], "stations": {}}
    for station in raw["stations"]:
        h = station["hourly"]
        out["times"] = h["time"]
        out["stations"][station["id"]] = {
            "t": [None if v is None else round(v, 1) for v in h["temperature_2m"]],
            "wind": [None if v is None else round(v, 1) for v in h["wind_speed_10m"]],
            "gust": [None if v is None else round(v, 1) for v in h["wind_gusts_10m"]],
            "snow": [None if v is None else round(v, 2) for v in h["snowfall"]],
            "code": h["weather_code"],
        }
    return out


def main():
    """Assemble the network file."""
    cols, rows = grid_shape()
    region, border = build_masks(cols, rows)
    heights = build_heights(cols, rows)
    rails = build_rails()
    print(f"rail corridor: {carve_rail_corridor(region, [r['coords'] for r in rails])} water nodes made dry")
    region_bytes = region.tobytes()
    height_bytes = b"".join(int(h).to_bytes(2, "little", signed=True) for h in heights)
    nodes, adj = build_graph(rails)
    stations = json.loads((ROOT / "data/geo/stations.json").read_text())["stations"]
    by_id = {s["id"]: s for s in stations}
    spec = json.loads((ROOT / "data/network/trains.json").read_text())

    routes = []
    for train in spec["trains"]:
        coords, km, via_km = [], 0.0, [0]
        for a, b in zip(train["via"], train["via"][1:]):
            na, da = nearest_node(nodes, adj, by_id[a]["lon"], by_id[a]["lat"])
            nb, db = nearest_node(nodes, adj, by_id[b]["lon"], by_id[b]["lat"])
            if max(da, db) > 0.35:
                sys.exit(f"station {a if da > db else b} is {max(da, db):.2f} deg from any rail")
            path = shortest(adj, na, nb)
            if path is None:
                sys.exit(f"no rail path {a} -> {b} for train {train['id']}")
            pts = [nodes[i] for i in path]
            km += sum(haversine(p, q) for p, q in zip(pts, pts[1:]))
            coords += pts if not coords else pts[1:]
            via_km.append(round(km))
        routes.append({"id": train["id"], "km": round(km), "via_km": via_km, "coords": coords})
        print(f"train {train['number']:5s} {train['via'][0]:>10s}->{train['via'][-1]:10s} {round(km):5d} km, {len(coords)} pts")

    out = {
        "bbox": [LON0, LAT0, LON1, LAT1],
        "grid": {
            "cols": cols,
            "rows": rows,
            "step": STEP,
            "lon0": LON0,
            "lat1": LAT1,
            "height_m_int16_le": base64.b64encode(height_bytes).decode(),
            "region_u8": base64.b64encode(region_bytes).decode(),
        },
        "border": border,
        "rails": rails,
        "stations": stations,
        "routes": routes,
        "trains": spec,
        "weather": {
            "now": compact_weather(RAW / "weather/forecast.json"),
            "blizzard_2026_03": compact_weather(RAW / "weather/archive_2026-03.json"),
        },
    }
    target = ROOT / "dist/network-kz.json"
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"grid {cols}x{rows}, rails {len(rails)} lines, {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
