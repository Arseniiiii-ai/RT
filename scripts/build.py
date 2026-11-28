from pathlib import Path
import json
root=Path(__file__).resolve().parents[1]
data=json.loads((root/'dist/data.json').read_text())
html=(root/'index.template.html').read_text().replace('__DATA__',json.dumps(data,ensure_ascii=False))
(root/'dist/index.html').write_text(html)
offline=html.replace('<script src="engine.js"></script>','<script>'+(root/'dist/engine.js').read_text()+'</script>')
(root/'RT-demo.html').write_text(offline)
print('Built hosted and offline versions.')
