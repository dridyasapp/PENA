"""Ambil teks halaman website perusahaan untuk pencarian existing practice.

Dijalankan oleh GitHub Actions (.github/workflows/fetch-website.yml) atau manual:
    python scripts/fetch_website.py
Hanya memakai pustaka standar Python. Konfigurasi ada di config/website.json.
Hasil: data/website/index.json (isi website memang publik, jadi aman di repo public).
"""
import json
import re
import sys
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config" / "website.json"
OUT = ROOT / "data" / "website" / "index.json"
UA = "Mozilla/5.0 (compatible; ESG-Rating-Analyzer/1.0; +https://github.com)"


class TextParser(HTMLParser):
    SKIP = {"script", "style", "noscript", "svg", "header", "footer", "nav", "form"}

    def __init__(self):
        super().__init__()
        self.parts, self.links, self.title, self._skip, self._in_title = [], [], "", 0, False

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self._skip += 1
        if tag == "title":
            self._in_title = True
        if tag == "a":
            href = dict(attrs).get("href")
            if href:
                self.links.append(href)
        if tag in {"p", "li", "h1", "h2", "h3", "h4", "br", "div", "td"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skip:
            self._skip -= 1
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title:
            self.title += data
        elif not self._skip:
            self.parts.append(data)

    def text(self):
        t = re.sub(r"[ \t\r\f\v]+", " ", "".join(self.parts))
        return re.sub(r"\n\s*\n+", "\n", t).strip()


def fetch(url):
    req = Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    with urlopen(req, timeout=30) as res:
        if "html" not in res.headers.get("Content-Type", ""):
            return None
        return res.read().decode(res.headers.get_content_charset() or "utf-8", errors="replace")


def main():
    cfg = json.loads(CONFIG.read_text(encoding="utf-8"))
    base = cfg["base"].rstrip("/")
    host = urlparse(base).netloc
    keywords = [k.lower() for k in cfg.get("keywords", [])]
    limit = int(cfg.get("maxPages", 25))
    queue = [urljoin(base + "/", p.lstrip("/")) for p in cfg.get("paths", ["/"])]
    seen, pages = set(), []
    while queue and len(pages) < limit:
        url = queue.pop(0).split("#")[0]
        if url in seen:
            continue
        seen.add(url)
        try:
            html = fetch(url)
        except Exception as exc:  # noqa: BLE001 - lanjutkan ke halaman berikutnya
            print(f"Lewati {url}: {exc}", file=sys.stderr)
            continue
        if not html:
            continue
        parser = TextParser()
        parser.feed(html)
        text = parser.text()
        if len(text) > 80:
            pages.append({"url": url, "title": parser.title.strip(), "text": text[:20000]})
            print(f"OK {url} ({len(text)} karakter)")
        for href in parser.links:
            nxt = urljoin(url, href).split("#")[0]
            if urlparse(nxt).netloc == host and nxt not in seen and any(k in nxt.lower() for k in keywords):
                if not re.search(r"\.(pdf|jpg|jpeg|png|zip|docx?|xlsx?)$", nxt, re.I):
                    queue.append(nxt)
        time.sleep(1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"base": base, "fetchedAt": datetime.now(timezone.utc).isoformat(), "pages": pages}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(pages)} halaman disimpan ke {OUT.relative_to(ROOT)}")
    if not pages:
        sys.exit("Tidak ada halaman yang berhasil diambil. Cek alamat di config/website.json.")


if __name__ == "__main__":
    main()
