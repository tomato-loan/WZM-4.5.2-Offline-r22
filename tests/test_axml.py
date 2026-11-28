import os
import struct
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import axml  # noqa: E402

strings = ["name", "process", axml.ANDROID_NS, axml.LAUNCHER, "activity", "x" * 40000]
pool = axml.write_pool(strings)
back, size = axml.read_pool(pool, 0)
assert back == strings and size == len(pool) and size % 4 == 0
print("ok")
