#!/usr/bin/env python3
"""Add android:process=":ui" to the launcher activity, leave every other field as is.

usage: mf_ui.py <AndroidManifest.xml> <out>
"""
import struct
import sys

from axml import read_pool, write_pool, remap_chunk, ANDROID_NS, LAUNCHER, ATTR_NAME, ATTR_PROCESS, T_STRING, NO_INDEX

PROCESS = ":ui"


def patch(d):
    typ, hsz, total = struct.unpack_from("<HHI", d, 0)
    assert typ == 3 and total == len(d)
    off = hsz
    strings, psize = read_pool(d, off)
    off += psize
    typ, rh, rsz = struct.unpack_from("<HHI", d, off)
    assert typ == 0x180
    resmap = list(struct.unpack_from("<%dI" % ((rsz - rh) // 4), d, off + rh))
    off += rsz
    chunks = []
    while off < len(d):
        _, _, sz = struct.unpack_from("<HHI", d, off)
        chunks.append(d[off:off + sz])
        off += sz
    assert PROCESS not in strings, "already patched"

    # "process" must sit inside the resource map range, later indices shift by one
    k = len(resmap)
    if ATTR_PROCESS not in resmap:
        fix = lambda i: i if i == NO_INDEX or i < k else i + 1
        strings = strings[:k] + ["process"] + strings[k:]
        resmap.append(ATTR_PROCESS)
        chunks = [remap_chunk(c, fix) for c in chunks]
    strings.append(PROCESS)
    proc_sid = len(strings) - 1
    ns = strings.index(ANDROID_NS)
    rid_name, rid_proc = resmap.index(ATTR_NAME), resmap.index(ATTR_PROCESS)
    want = strings.index(LAUNCHER, len(resmap))

    hit = 0
    for i, c in enumerate(chunks):
        if struct.unpack_from("<H", c, 0)[0] != 0x102 or strings[struct.unpack_from("<I", c, 20)[0]] != "activity":
            continue
        a_start, a_size, a_count = struct.unpack_from("<HHH", c, 24)
        attrs = [c[16 + a_start + j * a_size:16 + a_start + (j + 1) * a_size] for j in range(a_count)]
        names = [struct.unpack_from("<I", a, 4)[0] for a in attrs]
        if not any(struct.unpack_from("<I", a, 4)[0] == rid_name and struct.unpack_from("<I", a, 8)[0] == want for a in attrs):
            continue
        assert rid_proc not in names, "launcher already has a process"
        assert a_size >= 20
        new = struct.pack("<IIIHBBI", ns, rid_proc, proc_sid, 8, 0, T_STRING, proc_sid) + b"\0" * (a_size - 20)
        attrs.append(new)
        # attributes with resource ids stay sorted by id
        attrs.sort(key=lambda a: resmap[struct.unpack_from("<I", a, 4)[0]] if struct.unpack_from("<I", a, 4)[0] < len(resmap) else 0xFFFFFFFF)
        head = bytearray(c[:16 + a_start])
        struct.pack_into("<H", head, 28, a_count + 1)
        # recompute id/class/style indices after sorting (1-based, 0 = none)
        old_ids = struct.unpack_from("<HHH", c, 30)
        def moved(ix):
            if ix == 0:
                return 0
            target = c[16 + a_start + (ix - 1) * a_size:16 + a_start + ix * a_size]
            return attrs.index(target) + 1
        struct.pack_into("<HHH", head, 30, *[moved(x) for x in old_ids])
        body = bytes(head) + b"".join(attrs)
        body += b"\0" * (-len(body) % 4)
        body = bytearray(body)
        struct.pack_into("<I", body, 4, len(body))
        chunks[i] = bytes(body)
        hit += 1
    assert hit == 1, "found %d launcher activities" % hit

    rm = struct.pack("<HHI", 0x180, 8, 8 + 4 * len(resmap)) + struct.pack("<%dI" % len(resmap), *resmap)
    body = write_pool(strings) + rm + b"".join(chunks)
    return struct.pack("<HHI", 3, 8, 8 + len(body)) + body


if __name__ == "__main__":
    src = open(sys.argv[1], "rb").read()
    out = patch(src)
    open(sys.argv[2], "wb").write(out)
    print("manifest", len(src), "->", len(out))
