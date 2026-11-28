// Runs loader/loader.js against a fake Frida File/Script.
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const tpl = fs.readFileSync(path.join(__dirname, "..", "loader", "loader.js"), "utf8");
const FILES = "/data/user/0/com.activision.callofduty.warzone/files";
const HOT = FILES + "/wzm_hot";
const GAME = "com.activision.callofduty.warzone\0";

function run(files, opts = {}) {
  const src = tpl.replace(/^;/, "").replace("@HOT_DIR@", "wzm_hot").replace("@BUILTIN_BUILD@", "2547")
    .replace("@APK@", "r22").replace("@CHANNEL_LINE@", "");
  const fsys = Object.assign({ "/proc/self/cmdline": opts.cmdline || GAME }, files);
  const evaluated = [];
  const g = {};
  const File = function (p) { this.p = p; this.buf = ""; };
  File.readAllText = (p) => { if (!(p in fsys)) throw new Error("ENOENT"); return fsys[p]; };
  File.prototype.write = function (t) { this.buf += t; };
  File.prototype.close = function () { fsys[this.p] = this.buf; };
  const Script = {
    evaluate(name) {
      evaluated.push(name);
      if (opts.hotThrows && name === "/wzm/agent_hot.js") throw new Error("boom");
    }
  };
  new Function("globalThis", "File", "Script", "BUNDLE", src)(g, File, Script, "BUILTIN");
  return { g, fsys, evaluated };
}

const big = "x".repeat(2e5);

let r = run({});
assert.deepStrictEqual(r.evaluated, ["/wzm/agent.js"]);
assert.strictEqual(r.g.WZM_BOOT.from, "builtin");
assert.strictEqual(r.g.WZM_APK, "r22");

r = run({}, { cmdline: "com.activision.callofduty.warzone:ui\0" });
assert.deepStrictEqual(r.evaluated, [], "the :ui launcher process must not load the agent");

r = run({ [HOT + "/meta.json"]: '{"build":2556}', [HOT + "/agent.js"]: big });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent_hot.js"]);
assert.strictEqual(r.g.WZM_BOOT.build, 2556);
assert.strictEqual(r.fsys[HOT + "/boots"], "1");

r = run({ [HOT + "/meta.json"]: '{"build":2540}', [HOT + "/agent.js"]: big });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent.js"], "older hot script must be ignored");

r = run({ [HOT + "/meta.json"]: '{"build":2556}', [HOT + "/agent.js"]: big, [HOT + "/boots"]: "3" });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent.js"]);
assert.strictEqual(JSON.parse(r.fsys[HOT + "/meta.json"]).bad, 2556);

r = run({ [HOT + "/meta.json"]: '{"build":2556}', [HOT + "/agent.js"]: big }, { hotThrows: true });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent_hot.js", "/wzm/agent.js"]);
assert.strictEqual(r.g.WZM_BOOT.from, "builtin");
assert.ok(r.g.WZM_BOOT.hotError);

r = run({ [HOT + "/meta.json"]: '{"build":2556}', [HOT + "/agent.js"]: "short" });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent.js"], "truncated hot file must be ignored");

r = run({ [HOT + "/meta.json"]: "{broken" });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent.js"]);

r = run({ [FILES + "/wzm_agent_override.js"]: big });
assert.deepStrictEqual(r.evaluated, ["/wzm/agent_override.js"]);

console.log("loader cases ok");
