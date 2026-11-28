"""Build the real-data RT site and a self-contained offline copy."""
from pathlib import Path
import base64
import json

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
payload = {name: json.loads((dist / f"{name}-real.json").read_text())
           for name in ("hvac", "metropt", "registry", "wheels")}
template = (root / "index.real.template.html").read_text()
inline = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
html = template.replace("__DATA__", inline)
(dist / "index.html").write_text(html)
offline = html
for photo in (dist / "wheel-samples").glob("*.jpg"):
    encoded = base64.b64encode(photo.read_bytes()).decode("ascii")
    offline = offline.replace("wheel-samples/" + photo.name, "data:image/jpeg;base64," + encoded)
(root / "RT-demo.html").write_text(offline)
print(f"Built real-data hosted and offline RT: {len(html):,} and {len(offline):,} bytes")
