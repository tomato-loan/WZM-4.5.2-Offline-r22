(() => {
  try {
    if (File.readAllText("/proc/self/cmdline").split("\0")[0].indexOf(":") >= 0) {
      const b = globalThis.WZM_BOOT || {};
      if (b.from === "hot") {
        const f = new File("/data/user/0/com.activision.callofduty.warzone/files/" + (globalThis.WZM_CHANNEL === "test" ? "wzm_hot_test" : "wzm_hot") + "/boots", "w");
        f.write("0");
        f.close();
      }
      return;
    }
  } catch (_) {
  }
  var __defProp = Object.defineProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };

