"""Build the real-data RT site and a self-contained offline copy."""
from pathlib import Path
import base64
import json
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
subprocess.run([sys.executable, str(root / 'scripts/build_operations_data.py')], check=True)
payload = {name: json.loads((dist / f"{name}-real.json").read_text())
           for name in ("hvac", "metropt", "registry", "wheels", "operations")}
template = (root / "index.real.template.html").read_text()
inline = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
html = template.replace("__DATA__", inline)
html = html.replace('__OPS_CSS__', (root/'operations.css').read_text())
html = html.replace('__OPS_JS__', (root/'operations.js').read_text())
html = html.replace('__OPS_HTML__', (root/'operations.html').read_text())
(dist / "index.html").write_text(html)
offline = html
for photo in (dist / "wheel-samples").glob("*.jpg"):
    encoded = base64.b64encode(photo.read_bytes()).decode("ascii")
    offline = offline.replace("wheel-samples/" + photo.name, "data:image/jpeg;base64," + encoded)
(root / "RT-demo.html").write_text(offline)
print(f"Built real-data hosted and offline RT: {len(html):,} and {len(offline):,} bytes")
