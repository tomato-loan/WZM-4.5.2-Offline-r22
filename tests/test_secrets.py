import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BAD = [
    re.compile(r"(?i)(token|secret|_key)[\"']?\s*[:=>]+\s*[\"'][0-9a-zA-Z]{16,}"),
    re.compile(r"(?i)(passw(or)?d|pass|授权码)[\"']?\s*[:=>]+\s*[\"'][\x21-\x7e]{6,}[\"']"),
    re.compile(r"\b70\.39\.\d+\.\d+\b"),
    re.compile(r"\b38\.76\.\d+\.\d+\b"),
    re.compile(r"BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY"),
    re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}"),
]
ALLOW = ("agent/src/vendor/", "tests/test_secrets.py")
SKIP_EXT = (".png", ".jpg", ".webp", ".woff2", ".ico")
SKIP_DIRS = ("/.git", "/dist", "/node_modules", "/out", "/cls")

hits = []
for base, _, files in os.walk(ROOT):
    if any(s in base for s in SKIP_DIRS):
        continue
    for f in files:
        p = os.path.join(base, f)
        rel = os.path.relpath(p, ROOT)
        if f.endswith((".apk", ".apks", ".jks", ".keystore", ".so", ".dex", ".jar", ".sql.gz")) or f in ("config.php", ".kspass"):
            hits.append(rel)
            continue
        if rel.endswith(SKIP_EXT) or any(a in rel for a in ALLOW):
            continue
        s = open(p, encoding="utf-8", errors="ignore").read()
        for rx in BAD:
            for m in rx.finditer(s):
                if "change-me" in m.group(0):
                    continue
                line = s[: m.start()].count("\n") + 1
                hits.append("%s:%d %s" % (rel, line, m.group(0)[:40]))
assert not hits, "\n".join(hits)
print("clean")
