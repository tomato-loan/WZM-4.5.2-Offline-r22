import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
seen = set()
n = 0
for i, line in enumerate(open(os.path.join(ROOT, "server", "site", "texts.txt"), encoding="utf-8"), 1):
    line = line.rstrip("\n")
    if not line.strip() or line.startswith("#"):
        continue
    assert "=" in line, "line %d has no '='" % i
    k, v = line.split("=", 1)
    assert k.strip() and v.strip(), "line %d is empty on one side" % i
    assert k not in seen, "duplicate key on line %d" % i
    seen.add(k)
    ph = lambda s: set(re.findall(r"\{\d\}", s))
    assert ph(v) <= ph(k), "unknown placeholder on line %d" % i
    n += 1
assert n > 300
print(n, "entries")
