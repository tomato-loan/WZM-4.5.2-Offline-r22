import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bundle  # noqa: E402
from fixtures import FAKE_DEX  # noqa: E402

mods = bundle.modules()
for m in mods:
    assert os.path.isfile(os.path.join(ROOT, "agent", "src", m)), "missing module " + m
assert len(mods) == len(set(mods)), "duplicate module"
assert mods[0] == "prelude.js" and mods[-1] == "entry/boot.js"

env = {k: v for k, v in os.environ.items() if not k.startswith("WZM_")}
cmd = [sys.executable, os.path.join(ROOT, "tools", "bundle.py")]
with tempfile.TemporaryDirectory() as d:
    out = os.path.join(d, "agent.js")
    subprocess.run(cmd + ["2999", "-o", out, "--token", "t0ken", "--device-secret", "s3cret",
                          "--site", "https://example.com/", "--dex", FAKE_DEX], check=True, capture_output=True, env=env)
    s = open(out, encoding="utf-8").read()
    assert s.count("var BUILD = 2999;") == 1
    assert 'var VERSION = "r22";' in s
    assert 'var SITE = "https://example.com";' in s
    assert 'var LOG_TOKEN = "t0ken";' in s
    assert 'var DEVICE_SECRET = "s3cret";' in s
    assert "__WZM_" not in s.replace("__WZM_CLASS_INDEX__", "")
    assert s.startswith("(() => {") and s.rstrip().endswith("})();")
    subprocess.run(["node", "--check", out], check=True)

    r = subprocess.run(cmd + ["3000", "-o", out, "--dex", FAKE_DEX], capture_output=True, env=env)
    assert r.returncode != 0, "bundle must refuse to build without secrets"
    r = subprocess.run(cmd + ["3000", "-o", out, "--no-token", "--dex", os.path.join(d, "none.dex")],
                       capture_output=True, env=env)
    assert r.returncode != 0, "bundle must refuse to build without the panel dex"
print("modules", len(mods))
