import os
import re
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "server", "site")
html = open(os.path.join(SITE, "index.html"), encoding="utf-8").read()


class P(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids, self.refs, self.stack = set(), [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            assert a["id"] not in self.ids, "duplicate id " + a["id"]
            self.ids.add(a["id"])
        for k in ("src", "href"):
            if a.get(k, "").startswith("/"):
                self.refs.append(a[k].split("?")[0])
        if a.get("srcset"):
            self.refs += [x.split()[0] for x in a["srcset"].split(",")]
        if tag not in ("img", "meta", "link", "br", "input"):
            self.stack.append(tag)

    def handle_endtag(self, tag):
        assert self.stack and self.stack[-1] == tag, "unbalanced </%s>" % tag
        self.stack.pop()


p = P()
p.feed(html)
assert not p.stack, "unclosed tags: %s" % p.stack
for need in ("dl", "track", "bars", "sheet", "sheet-x", "pans", "ver", "toast", "source"):
    assert need in p.ids, "missing #" + need
for r in p.refs:
    f = os.path.join(SITE, r.split("?")[0].lstrip("/"))
    assert os.path.isfile(f) or os.path.isfile(os.path.join(f, "index.html")), "missing file " + r
for bad in ("3.10", "ProjectWZM", "data-v="):
    assert bad not in html, "3.10 leftovers: " + bad
assert "github.com/tomato-loan/WZM-4.5.2-Offline-r22" in html
for f in ("version.txt", "pack.txt", "icon.txt", "download.txt", "texts.txt", "api/log.php", "api/v1/index.php"):
    assert os.path.isfile(os.path.join(SITE, f)), f
ver = open(os.path.join(SITE, "version.txt"), encoding="utf-8").read()
assert re.search(r"^脚本版本=\d+$", ver, re.M) and re.search(r"^显示版本=\S+$", ver, re.M)
print(len(p.refs), "refs ok")
