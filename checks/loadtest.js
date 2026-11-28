// Gate 2: run the top level with every Frida API stubbed to accept anything, catches load-time throws
"use strict";
const fs = require("fs"), vm = require("vm");
const file = process.argv[2];
const handler = {
  get(t, k) {
    if (k === Symbol.toPrimitive) return () => 0;
    if (k === "then") return undefined;
    if (k === "toString" || k === "valueOf") return () => "";
    if (k === Symbol.iterator) return function* () {};
    if (k === "length") return 0;
    return any();
  },
  apply() { return any(); },
  construct() { return any(); },
  has() { return true; }
};
function any() { return new Proxy(function () {}, handler); }
const names = ["Process", "Module", "Memory", "Interceptor", "NativeFunction", "NativeCallback", "NativePointer", "ptr", "NULL", "File", "Java", "ObjC", "Thread", "Backtracer", "DebugSymbol", "CModule", "Stalker", "Script", "rpc", "send", "recv", "Frida", "Int64", "UInt64", "SocketListener", "Socket", "Kernel", "hexdump", "WeakRef", "MemoryAccessMonitor", "ArrayBuffer"];
const ctx = { console: { log() {}, warn() {}, error() {} }, setTimeout: () => 0, setInterval: () => 0, clearTimeout() {}, clearInterval() {}, setImmediate: () => 0, Date, Math, JSON, Promise, Error, TypeError, Object, Array, String, Number, Boolean, RegExp, Map, Set, WeakMap, Symbol, parseInt, parseFloat, isNaN, Uint8Array, Int32Array, Uint32Array, DataView, BigInt, Reflect, Proxy };
for (const n of names) if (!(n in ctx)) ctx[n] = any();
ctx.ArrayBuffer = ArrayBuffer;
// main process: no colon in cmdline, otherwise the script returns on its first line
ctx.File = new Proxy(function () {}, Object.assign({}, handler, { get(t, k) { return k === "readAllText" ? () => "com.activision.callofduty.warzone\0" : handler.get(t, k); } }));
ctx.globalThis = ctx;
ctx.WZM_BOOT = { from: "hot", build: 1 };
vm.createContext(ctx);
try {
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file, timeout: 20000 });
  console.log("LOAD OK");
} catch (e) {
  console.log("LOAD THROW: " + (e && e.stack ? e.stack.split("\n").slice(0, 4).join(" | ") : e));
  process.exit(1);
}
