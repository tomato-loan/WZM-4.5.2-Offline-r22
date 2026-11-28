#!/usr/bin/env python3
"""Concatenate agent/src into one Frida script."""
import argparse
import base64
import hashlib
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = os.path.join(ROOT, "agent")
DEX = os.path.join(ROOT, "native-ui", "out", "classes.dex")


def modules():
    with open(os.path.join(AGENT, "modules.txt"), encoding="utf-8") as f:
        return [x.strip() for x in f if x.strip() and not x.startswith("#")]


def concat():
    return "".join(open(os.path.join(AGENT, "src", m), encoding="utf-8").read() for m in modules())


def sub_once(pattern, repl, s):
    out, n = re.subn(pattern, lambda _: repl, s, count=1)
    if n != 1:
        sys.exit("pattern not found: " + pattern)
    return out


def put(s, name, value):
    key = '"__WZM_%s__"' % name
    if s.count(key) != 1:
        sys.exit("placeholder missing or repeated: " + key)
    return s.replace(key, '"%s"' % value)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("build", type=int)
    ap.add_argument("-o", "--out")
    ap.add_argument("--version", default="r22")
    ap.add_argument("--site", default=os.environ.get("WZM_SITE", "https://wzm.tomato.loan"))
    ap.add_argument("--token", default=os.environ.get("WZM_LOG_TOKEN", ""))
    ap.add_argument("--device-secret", default=os.environ.get("WZM_DEVICE_SECRET", ""))
    ap.add_argument("--dex", default=DEX, help="native panel dex from native-ui/build.sh")
    ap.add_argument("--no-token", action="store_true", help="keep secret placeholders (tests)")
    a = ap.parse_args()

    if not a.no_token and not (a.token and a.device_secret):
        sys.exit("set WZM_LOG_TOKEN and WZM_DEVICE_SECRET (same values as the server config)")
    if not os.path.isfile(a.dex):
        sys.exit("no dex at %s, run native-ui/build.sh first" % a.dex)

    dex = open(a.dex, "rb").read()
    ball = open(os.path.join(AGENT, "assets", "ball.jpg"), "rb").read()

    s = concat()
    s = sub_once(r'var VERSION = "[^"]*";', 'var VERSION = "%s";' % a.version, s)
    s = sub_once(r"var BUILD = \d+;", "var BUILD = %d;" % a.build, s)
    s = put(s, "SITE", a.site.rstrip("/"))
    s = put(s, "NUI_DEX", base64.b64encode(dex).decode())
    s = put(s, "NUI_SHA", hashlib.sha256(dex).hexdigest())
    s = put(s, "BALL_JPG", base64.b64encode(ball).decode())
    if not a.no_token:
        s = put(s, "LOG_TOKEN", a.token)
        s = put(s, "DEVICE_SECRET", a.device_secret)

    out = a.out or os.path.join(ROOT, "dist", "agent-%d.js" % a.build)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(s)
    print(out)


if __name__ == "__main__":
    main()
