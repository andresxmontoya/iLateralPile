"""Build one self-contained HTML file (CSS, KaTeX fonts and all scripts inlined) that runs by double-click.
Usage: python tools/build_single.py [output.html]   (default: iLateralPile-single.html in the current folder)"""
import base64, pathlib, re, sys

W = pathlib.Path(__file__).resolve().parents[1] / "web"
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "iLateralPile-single.html")
html = (W / "iLateralPile.html").read_text(encoding="utf-8")


def css(m):
    p = W / m.group(1)
    text = p.read_text(encoding="utf-8")
    base = p.parent
    text = re.sub(r"url\((?:'|\")?([^)'\"]+\.woff2)(?:'|\")?\)",
                  lambda f: "url(data:font/woff2;base64," + base64.b64encode((base / f.group(1)).read_bytes()).decode() + ")", text)
    return "<style>" + text + "</style>"


html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
html = re.sub(r'<script src="([^"]+)"></script>',
              lambda m: "<script>" + (W / m.group(1)).read_text(encoding="utf-8").replace("</script>", "<\\/script>") + "</script>", html)
out.write_text(html, encoding="utf-8")
print("wrote", out, round(out.stat().st_size / 1e6, 2), "MB")
