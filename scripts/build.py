"""Build RT: the 3D trip twin (main page) and the data and model lab.

Outputs
  dist/index.html        3D twin of the KZ network, loads dist/twin.js
  dist/twin.js           bundled app (three.js included), made by esbuild
  dist/lab.html          data sources, model metrics, registry, compressor, wheels
  RT-demo.html           3D twin as ONE offline file (no server, no internet)
  RT-lab-offline.html    lab as one offline file with embedded photos
"""

import base64
import json
import shutil
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
subprocess.run([sys.executable, str(root / "scripts/build_operations_data.py")], check=True)

bundle = dist / "twin.js"
if shutil.which("npm"):
    subprocess.run(["npm", "run", "--silent", "build:twin"], cwd=root, check=True)
elif not bundle.exists():
    sys.exit("npm is required to bundle the 3D twin (npm install && npm run build)")


def inline_json(obj):
    """Serialize data for safe embedding inside an HTML script tag."""
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")


def fill(template, **values):
    """Replace every __KEY__ placeholder and fail loudly if one is missing."""
    for key, value in values.items():
        marker = f"__{key}__"
        if marker not in template:
            sys.exit(f"build: placeholder {marker} not found")
        template = template.replace(marker, value)
    return template


# ---------- 3D twin ----------
operations = json.loads((dist / "operations-real.json").read_text())
network_path = dist / "network-kz.json"
if not network_path.exists():
    sys.exit("dist/network-kz.json missing: run scripts/download_open_data.py and scripts/build_geo.py")
network = json.loads(network_path.read_text())
twin = (root / "twin/index.html").read_text().replace("/*__CSS__*/", (root / "twin/styles.css").read_text())
twin = twin.replace(
    "<!--DATA-->",
    f'<script id="rt-data" type="application/json">{inline_json({"operations": operations, "network": network})}</script>',
)
code = bundle.read_text().replace("</script", "<\\/script")
hosted = fill(twin.replace("<!--APP-->", '<script src="twin.js"></script>'), LAB_HREF="lab.html")
offline = fill(twin.replace("<!--APP-->", f"<script>{code}</script>"), LAB_HREF="RT-lab-offline.html")
(dist / "index.html").write_text(hosted)
(root / "RT-demo.html").write_text(offline)

# ---------- lab ----------
payload = {
    name: json.loads((dist / f"{name}-real.json").read_text()) for name in ("hvac", "metropt", "registry", "wheels")
}
lab_template = fill((root / "lab.template.html").read_text(), DATA=inline_json(payload))
lab = fill(lab_template, TWIN_HREF="index.html")
lab_offline = fill(lab_template, TWIN_HREF="RT-demo.html")
for photo in (dist / "wheel-samples").glob("*.jpg"):
    encoded = base64.b64encode(photo.read_bytes()).decode("ascii")
    lab_offline = lab_offline.replace("wheel-samples/" + photo.name, "data:image/jpeg;base64," + encoded)
(dist / "lab.html").write_text(lab)
(root / "RT-lab-offline.html").write_text(lab_offline)

print(
    f"3D twin: dist/index.html {len(hosted):,} B + twin.js {bundle.stat().st_size:,} B · offline RT-demo.html {len(offline):,} B"
)
print(f"Lab: dist/lab.html {len(lab):,} B · offline RT-lab-offline.html {len(lab_offline):,} B")
