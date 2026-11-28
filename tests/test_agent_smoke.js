// Evaluates the bundled agent with every Frida global stubbed out.
// Catches load-time ReferenceError/TypeError, not game behaviour.
const fs = require("fs");
const vm = require("vm");
const path = require("path");
const { execFileSync } = require("child_process");

const out = path.join(require("os").tmpdir(), "wzm_smoke_agent.js");
const dex = execFileSync("python3", ["-c", "import sys; sys.path.insert(0, sys.argv[1]); from fixtures import FAKE_DEX; print(FAKE_DEX)", __dirname]).toString().trim();
execFileSync("python3", [path.join(__dirname, "..", "tools", "bundle.py"), "2999", "-o", out, "--token", "t", "--device-secret", "s", "--dex", dex]);
const code = fs.readFileSync(out, "utf8");

function stub(name) {
  const fn = function () {};
  return new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return (h) => (h === "number" ? 0 : "");
      if (k === "then") return undefined;
      if (k === Symbol.iterator) return function* () {};
      if (k === "length" || k === "size") return 0;
      if (k === "toString" || k === "toJSON") return () => "";
      if (k === "valueOf") return () => 0;
      if (k === "available") return false;
      return stub(name + "." + String(k));
    },
    apply() { return stub(name + "()"); },
    construct() { return stub("new " + name); }
  });
}

const timers = [];
const ctx = {
  console: { log() {}, warn() {}, error() {} },
  setTimeout: (f) => { timers.push(f); return timers.length; },
  setInterval: (f) => { timers.push(f); return timers.length; },
  clearTimeout() {}, clearInterval() {}, setImmediate: (f) => timers.push(f),
  Date, Math, JSON, Promise, Error, TypeError, RangeError, Object, Array, String, Number, Boolean,
  RegExp, Map, Set, WeakMap, Symbol, Uint8Array, Int32Array, Uint32Array, Float32Array, Float64Array,
  DataView, ArrayBuffer, TextEncoder, TextDecoder, parseInt, parseFloat, isNaN, encodeURIComponent,
  decodeURIComponent, escape, unescape, BigInt, Reflect, Proxy
};
for (const g of ["Process", "Module", "Memory", "Interceptor", "NativePointer", "NativeFunction",
  "NativeCallback", "ptr", "int64", "uint64", "Int64", "UInt64", "File", "Script", "Thread",
  "Stalker", "rpc", "send", "recv", "hexdump", "Socket", "Backtracer", "DebugSymbol", "Instruction",
  "Arm64Writer", "Arm64Relocator", "Kernel", "ObjC", "Swift", "SqliteDatabase", "Checksum", "ApiResolver",
  "NULL", "CModule", "MemoryAccessMonitor", "SystemFunction", "Frida", "Java"]) ctx[g] = stub(g);
ctx.globalThis = ctx;
// main game process, so the prelude does not return early
ctx.File = new Proxy(stub("File"), { get: (t, k) => (k === "readAllText" ? () => "com.activision.callofduty.warzone\0" : t[k]) });

let err = null;
try {
  vm.runInNewContext(code, ctx, { timeout: 10000, filename: "agent.js" });
} catch (e) { err = e; }
if (err && !/stub|Proxy/.test(String(err.stack))) {
  console.error(err && err.stack || err);
  process.exit(1);
}
let ran = 0, failed = 0;
for (const f of timers.slice(0, 200)) {
  try { f(); ran++; } catch (e) {
    if (e instanceof ReferenceError) { console.error("timer ReferenceError:", e.message); failed++; }
  }
}
if (failed) process.exit(1);
console.log("loaded, " + ran + " timers ran" + (err ? " (stopped at a stub: " + String(err.message).slice(0, 60) + ")" : ""));
