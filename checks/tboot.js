// Gate 3: compare a new build with the last release. node tboot.js new.js old.js build [extra_hooks]
"use strict";
const fs = require("fs"), vm = require("vm");
const [src, old] = [process.argv[2], process.argv[3]].map((f) => fs.readFileSync(f, "utf8"));
const build = process.argv[4];
const extraHooks = parseInt(process.argv[5] || "0", 10);
let pass = 0, fail = 0;
const ok = (n, c) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + n); };
const hooks = (s) => (s.match(/Interceptor\.(attach|replace)\(/g) || []).length;
const count = (s, k) => s.split(k).length;
const body = (re) => (src.match(re) || [""])[0];

ok("build " + build, new RegExp("  var BUILD = " + build + ";").test(src));
ok("syntax", (() => { try { new vm.Script(src); return true; } catch (e) { console.log(e.message); return false; } })());
// new static hooks must be declared on the command line
ok("static hooks " + hooks(old) + " + " + extraHooks, hooks(src) === hooks(old) + extraHooks);
const tcp = body(/function tcpTraffic\(\) \{[\s\S]*?\n  \}\n/);
ok("tcpTraffic read-only", tcp.length > 500 && !/\.write(?!U32\(256\)|U32\(128\))[A-Z]|setsockopt|close\(|connect\(|send\(/.test(tcp));
ok("boot wait bounded", /state\.actK >= 0 && state\.actK < 10 && \(state\.bootNetLogs \|\| 0\) < 60 && now - \(state\.bootNetAt \|\| 0\) >= 1e4/.test(src));
ok("restart logic unchanged", count(src, "relaunchGame") === count(old, "relaunchGame") && count(src, "STALL_MS") === count(old, "STALL_MS"));
ok("lua ascii", !/[^\x00-\x7f]/.test((src.match(/var LUA_[A-Z0-9_]+ = ".*";/g) || []).join("")));
ok("no placeholders", !/"__WZM_(SITE|LOG_TOKEN|DEVICE_SECRET|NUI_DEX|NUI_SHA|BALL_JPG)__"/.test(src));
ok("native dex matches sha", (() => {
  const dex = (src.match(/var NUI_DEX = "([^"]+)"/) || [])[1];
  const sha = (src.match(/var NUI_SHA = "([0-9a-f]{64})"/) || [])[1];
  return !!dex && !!sha && require("crypto").createHash("sha256").update(Buffer.from(dex, "base64")).digest("hex") === sha;
})());
console.log(fail ? "FAIL " + fail : "ALL PASS " + pass);
process.exit(fail ? 1 : 0);
