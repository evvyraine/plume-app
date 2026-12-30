"""Bundle a production build as a standalone HTML with embedded ASR and fonts."""
import base64
import json
from pathlib import Path
import re
import subprocess

root = Path(__file__).resolve().parent
subprocess.run(["npm", "run", "build"], cwd=root, check=True)
dist = root / "dist"


def encoded(name):
    return base64.b64encode((dist / name).read_bytes()).decode("ascii")


html = (dist / "index.html").read_text()
css = next((dist / "assets").glob("*.css")).read_text()
js = next((dist / "assets").glob("*.js")).read_text()
resources = {f: encoded(f) for f in ["tinyasr.wasm", "tinytranslate.wasm", "silero_vad.onnx.gz", "tinypar.tpar.gz"]}
for font in ("latin.woff2", "cyrillic.woff2"):
    css = css.replace("../" + font, "data:font/woff2;base64," + encoded(font))
html = re.sub(r"<link [^>]+>|<script [^>]+></script>", "", html)
html = html.replace("</head>", "<style>" + css + "</style></head>")
js = js.replace("</script", r"<\/script")
html = html.replace("</body>", "<script>window.resources=" + json.dumps(resources)
                    + "</script><script type=module>" + js + "</script></body>")
notices = ["THIRD-PARTY.txt", "LICENSE", "Remix-LICENSE.txt", "FONT-LICENSE", "ZIP-LICENSE", "NOTICE.txt"]
html += "\n<!--" + "".join((dist / f).read_text() for f in notices).replace("--", "–") + "-->"
(root / "Plume.html").write_text(html)
