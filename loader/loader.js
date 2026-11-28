;

// loader.js
(function () {
try {
  if (File.readAllText("/proc/self/cmdline").split("\0")[0].indexOf(":") >= 0) return;
} catch (_) {
}
var FILES = "/data/user/0/com.activision.callofduty.warzone/files";
var OVERRIDE = FILES + "/wzm_agent_override.js";
var HOT = FILES + "/@HOT_DIR@";
var BUILTIN_BUILD = @BUILTIN_BUILD@;
globalThis.WZM_APK = "@APK@";@CHANNEL_LINE@
var source = BUNDLE;
var name = "/wzm/agent.js";
var boot = { from: "builtin", build: BUILTIN_BUILD };
function readText(path) {
  try {
    return File.readAllText(path);
  } catch (_) {
    return null;
  }
}
function writeText(path, text) {
  try {
    const f = new File(path, "w");
    f.write(text);
    f.close();
  } catch (_) {
  }
}
var dev = readText(OVERRIDE);
if (dev && dev.length > 1e4) {
  source = dev;
  name = "/wzm/agent_override.js";
  boot.from = "override";
} else {
  try {
    const meta = JSON.parse(readText(HOT + "/meta.json") || "{}");
    const boots = parseInt(readText(HOT + "/boots") || "0", 10) || 0;
    // 2511-2525 were r21 pre-release tests, never load them
    if (Number.isInteger(meta.build) && meta.build > BUILTIN_BUILD && meta.build !== meta.bad && !(meta.version === "r20" && meta.build >= 2511)) {
      if (boots >= 3) {
        meta.bad = meta.build;
        meta.badAt = Date.now();
        writeText(HOT + "/meta.json", JSON.stringify(meta));
        writeText(HOT + "/boots", "0");
      } else {
        const hot = readText(HOT + "/agent.js");
        if (hot && hot.length > 1e5) {
          writeText(HOT + "/boots", String(boots + 1));
          source = hot;
          name = "/wzm/agent_hot.js";
          boot = { from: "hot", build: meta.build };
        }
      }
    }
  } catch (_) {
  }
}
globalThis.WZM_BOOT = boot;
try {
  Script.evaluate(name, source);
} catch (e) {
  if (boot.from === "hot") {
    writeText(HOT + "/boots", "9");
    globalThis.WZM_BOOT = { from: "builtin", build: BUILTIN_BUILD, hotError: String(e) };
    Script.evaluate("/wzm/agent.js", BUNDLE);
  } else throw e;
}

})();
