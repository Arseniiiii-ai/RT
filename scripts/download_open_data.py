"""Download open geodata and weather used by the Kazakhstan network view.

Sources (all public, attribution in data/geo/ATTRIBUTION.txt):
  Natural Earth 1:10m vectors   country border, lakes, railroads, populated places (public domain)
  AWS Terrain Tiles (Terrarium) elevation, zoom 5 (Mapzen/AWS open data, see attribution)
  Open-Meteo                    hourly weather: ERA5 archive and the current forecast (CC BY 4.0)

Raw downloads go to data/raw/ (ignored by git). Run scripts/build_geo.py next.
"""

import json
import math
import sys
import time
import urllib.parse
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
UA = {"User-Agent": "rt-rail-twin-build/1.0"}

NATURAL_EARTH = {
    "countries": "ne_10m_admin_0_countries.geojson",
    "lakes": "ne_10m_lakes.geojson",
    "railroads": "ne_10m_railroads.geojson",
    "places": "ne_10m_populated_places_simple.geojson",
}
NE_BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
BBOX = (45.0, 40.0, 88.0, 56.0)  # lon_min, lat_min, lon_max, lat_max
ZOOM = 5


def fetch(url, target, retries=3):
    """Download url to target unless it already exists."""
    if target.exists() and target.stat().st_size > 0:
        return target
    target.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as response:
                target.write_bytes(response.read())
            return target
        except Exception as error:
            print(f"  retry {attempt + 1}: {error}", file=sys.stderr)
            time.sleep(2 + attempt * 3)
    raise SystemExit(f"failed to download {url}")


def tile_range():
    """Terrarium tiles covering the Kazakhstan bounding box at ZOOM."""
    n = 2**ZOOM

    def tx(lon):
        return int((lon + 180) / 360 * n)

    def ty(lat):
        r = math.radians(lat)
        return int((1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * n)

    return range(tx(BBOX[0]), tx(BBOX[2]) + 1), range(ty(BBOX[3]), ty(BBOX[1]) + 1)


def weather(stations, base, params, out):
    """Hourly weather for every station in one multi-coordinate request."""
    query = urllib.parse.urlencode(
        {
            **params,
            "latitude": ",".join(f"{s['lat']:.3f}" for s in stations),
            "longitude": ",".join(f"{s['lon']:.3f}" for s in stations),
            "timezone": "Asia/Almaty",
        }
    )
    url = f"{base}?{query}"
    out.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as response:
        payload = json.loads(response.read())
    payload = payload if isinstance(payload, list) else [payload]
    result = {
        "retrieved_utc": datetime.now(timezone.utc).isoformat(timespec="minutes"),
        "source": base,
        "params": params,
        "stations": [{"id": s["id"], **p} for s, p in zip(stations, payload)],
    }
    out.write_text(json.dumps(result, ensure_ascii=False))
    return out


def main():
    """Download vectors, elevation tiles and weather."""
    for name, filename in NATURAL_EARTH.items():
        print("natural earth", name)
        fetch(NE_BASE + filename, RAW / "geo" / filename)
    xs, ys = tile_range()
    print(f"terrain tiles z{ZOOM}: x {xs.start}..{xs.stop - 1}, y {ys.start}..{ys.stop - 1}")
    for x in xs:
        for y in ys:
            fetch(TERRAIN.format(z=ZOOM, x=x, y=y), RAW / "geo" / f"terrarium_{ZOOM}_{x}_{y}.png")

    stations = json.loads((ROOT / "data/geo/stations.json").read_text())["stations"]
    hourly = "temperature_2m,wind_speed_10m,wind_gusts_10m,snowfall,precipitation,weather_code"
    common = {"hourly": hourly, "wind_speed_unit": "ms"}
    print("open-meteo forecast (now)")
    weather(
        stations,
        "https://api.open-meteo.com/v1/forecast",
        {**common, "past_days": 1, "forecast_days": 3},
        RAW / "weather/forecast.json",
    )
    print("open-meteo ERA5 archive: blizzard 9-13 March 2026")
    weather(
        stations,
        "https://archive-api.open-meteo.com/v1/archive",
        {**common, "start_date": "2026-03-09", "end_date": "2026-03-13"},
        RAW / "weather/archive_2026-03.json",
    )
    print("done", date.today())


if __name__ == "__main__":
    main()
