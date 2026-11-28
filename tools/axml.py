"""Minimal binary AndroidManifest.xml helpers: string pool and chunk index remapping."""
import struct

ANDROID_NS = "http://schemas.android.com/apk/res/android"
LAUNCHER = "com.unity3d.services.core.media.MainActivity"

ATTR_THEME, ATTR_NAME, ATTR_EXPORTED = 0x01010000, 0x01010003, 0x01010010
ATTR_PROCESS, ATTR_EXCLUDE_RECENTS, ATTR_CONFIG = 0x01010011, 0x01010017, 0x0101001F
T_REF, T_STRING, T_INT_HEX, T_BOOL = 0x01, 0x03, 0x11, 0x12
NO_INDEX = 0xFFFFFFFF


def read_pool(d, off):
    typ, hsz, size, count, styles, flags, s_start, st_start = struct.unpack_from("<HHIIIIII", d, off)
    assert typ == 1 and styles == 0 and not flags & 0x100, "only UTF-16 pools without styles are supported"
    offs = struct.unpack_from("<%dI" % count, d, off + hsz)
    out = []
    for o in offs:
        p = off + s_start + o
        n = struct.unpack_from("<H", d, p)[0]
        p += 2
        if n & 0x8000:
            n = ((n & 0x7FFF) << 16) | struct.unpack_from("<H", d, p)[0]
            p += 2
        out.append(d[p:p + n * 2].decode("utf-16-le", "surrogatepass"))
    return out, size


def write_pool(strings):
    offs, data = [], bytearray()
    for s in strings:
        b = s.encode("utf-16-le", "surrogatepass")
        n = len(b) // 2
        offs.append(len(data))
        data += struct.pack("<H", n) if n < 0x8000 else struct.pack("<HH", 0x8000 | (n >> 16), n & 0xFFFF)
        data += b + b"\0\0"
    while len(data) % 4:
        data += b"\0"
    hsz = 28
    s_start = hsz + 4 * len(strings)
    body = struct.pack("<%dI" % len(strings), *offs) + bytes(data)
    return struct.pack("<HHIIIIII", 1, hsz, hsz + len(body), len(strings), 0, 0, s_start, 0) + body


def remap_chunk(c, fix):
    c = bytearray(c)
    typ, hsz = struct.unpack_from("<HH", c, 0)
    struct.pack_into("<I", c, 12, fix(struct.unpack_from("<I", c, 12)[0]))  # comment
    if typ in (0x100, 0x101, 0x103):
        a, b = struct.unpack_from("<II", c, hsz)
        struct.pack_into("<II", c, hsz, fix(a), fix(b))
    elif typ == 0x102:
        ns, name, a_start, a_size, a_count = struct.unpack_from("<IIHHH", c, hsz)
        struct.pack_into("<II", c, hsz, fix(ns), fix(name))
        for i in range(a_count):
            p = hsz + a_start + i * a_size
            ans, aname, raw, _, _, dtype, data = struct.unpack_from("<IIIHBBI", c, p)
            struct.pack_into("<III", c, p, fix(ans), fix(aname), fix(raw))
            if dtype == T_STRING:
                struct.pack_into("<I", c, p + 16, fix(data))
    elif typ == 0x104:
        data, _, _, dtype, val = struct.unpack_from("<IHBBI", c, hsz)
        struct.pack_into("<I", c, hsz, fix(data))
        if dtype == T_STRING:
            struct.pack_into("<I", c, hsz + 8, fix(val))
    return bytes(c)
