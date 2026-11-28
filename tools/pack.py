#!/usr/bin/env python3
"""Pack agent + loader into libgadget.script.so, or unpack one."""
import sys

HEAD = "var BUNDLE = `"


def esc(s):
    return s.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${")


def unesc(s):
    out, i = [], 0
    while i < len(s):
        if s[i] == "\\" and i + 1 < len(s) and s[i + 1] in "\\`":
            out.append(s[i + 1])
            i += 2
        elif s.startswith("\\${", i):
            out.append("${")
            i += 3
        else:
            out.append(s[i])
            i += 1
    return "".join(out)


def find_bundle(s):
    j = s.index(HEAD) + len(HEAD)
    k = j
    while True:
        k = s.index("`", k)
        n, t = 0, k - 1
        while s[t] == "\\":
            n += 1
            t -= 1
        if n % 2 == 0:
            return j, k
        k += 1


def loader_source(path, build, channel):
    s = open(path, encoding="utf-8").read()
    test = channel == "test"
    s = s.replace("@HOT_DIR@", "wzm_hot_test" if test else "wzm_hot")
    s = s.replace("@BUILTIN_BUILD@", str(build))
    s = s.replace("@APK@", "r22t" if test else "r22")
    s = s.replace("@CHANNEL_LINE@", '\nglobalThis.WZM_CHANNEL = "test";' if test else "")
    if "@" in s.split("// loader.js", 1)[1].split("var source", 1)[0]:
        sys.exit("unfilled placeholder in " + path)
    return s


def pack(agent, loader, out, build, channel):
    a = open(agent, encoding="utf-8").read()
    if "var BUILD = %d;" % build not in a:
        sys.exit("BUILD in %s is not %d" % (agent, build))
    if unesc(esc(a)) != a:
        sys.exit("escape round trip failed")
    body = "// loader_bundle.js\n" + HEAD + esc(a) + "`" + loader_source(loader, build, channel)
    hdr = "\U0001f4e6\n%d /loader.js\n\u2704\n" % len(body.encode("utf-8"))
    with open(out, "w", encoding="utf-8", newline="") as f:
        f.write(hdr + body)
    print(out)


def unpack(src, out):
    s = open(src, encoding="utf-8").read()
    j, k = find_bundle(s)
    open(out, "w", encoding="utf-8").write(unesc(s[j:k]))
    open(out + ".loader", "w", encoding="utf-8").write(s[k + 1:])


if __name__ == "__main__":
    if len(sys.argv) == 7 and sys.argv[1] == "pack":
        pack(sys.argv[2], sys.argv[3], sys.argv[4], int(sys.argv[5]), sys.argv[6])
    elif len(sys.argv) == 4 and sys.argv[1] == "unpack":
        unpack(sys.argv[2], sys.argv[3])
    else:
        sys.exit("usage: pack.py pack <agent.js> <loader.js> <out.so> <build> <prod|test>\n"
                 "       pack.py unpack <libgadget.script.so> <agent.js>")
