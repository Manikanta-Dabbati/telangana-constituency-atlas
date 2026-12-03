"""Make a standalone offline release from the atlas web files."""
import argparse
import re
from pathlib import Path
from urllib.parse import quote

parser = argparse.ArgumentParser()
parser.add_argument("output", type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parent / "dist"

def read(name):
    return (root / name).read_text(encoding="utf-8-sig")

def content(name):
    text = read(name)
    if name in ("sources-admin.html", "sources-census.html"):
        return re.search(r"<body>.*?</a>(.*?)</body>", text, re.S)[1]
    return re.search(r"<h1>Map data and credits</h1>(.*?)</html>", text, re.S)[1].replace(
        '<p><a href="sources-admin.html">Mandal and village data</a></p>', "")

page = read("index.html")
page = page.replace('href="icon.svg"', 'href="data:image/svg+xml,' + quote(read("icon.svg"), safe="") + '"')
page = page.replace('<link rel="stylesheet" href="style.css">', "<style>" + read("style.css") + "</style>")
scripts = []
def collect(match):
    source = read(match[1])
    assert "</script" not in source.lower()
    scripts.append("<script>" + source + "</script>")
    return ""
page = re.sub(r'<script defer src="([^"]+)"></script>', collect, page)
page = page.replace(' <a href="sources-admin.html">Administrative layer sources</a>', "")
page = page.replace(' <a href="sources-census.html">Census sources and scenario method</a>', "")
page = page.replace('<a href="sources.html" target="_blank" rel="noopener">Full credits and geographic sources</a> · ', '')
credits = '<details><summary>Full credits and geographic sources</summary>' + content("sources-census.html") + content("sources-admin.html") + content("sources.html") + "</details>"
page = page.replace('</p></div></dialog>', '</p>'+credits+'</div></dialog>')
page = page.replace("</body>", "\n".join(scripts) + "</body>")
args.output.write_text(page, encoding="utf-8")
assert not re.search(r'(?:src|href)="(?:data/|[^"/]+[.](?:js|html|css)")', page)
print(f"{args.output.name}: {args.output.stat().st_size:,} bytes")
