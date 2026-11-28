  // entry.js
  // VERSION is the label shown on the panel and stays "r20". BUILD is the script version:
  // hot updates compare BUILD only, so every publish bumps BUILD and leaves VERSION alone.
  var VERSION = "r22";
  // APK version, written by the loader since r21
  var APK = typeof globalThis.WZM_APK === "string" ? globalThis.WZM_APK : VERSION;
  var BUILD = 2556;
  // test APK only: hot updates from hot/test/, data in wzm_hot_test
  var TEST = globalThis.WZM_CHANNEL === "test";
  // both channels run the same match flow, the channel only picks hot update and data dirs
  var TEST_FLOW = false;
  var HOT_NAME = TEST ? "wzm_hot_test" : "wzm_hot";
  var HOT_URL = TEST ? "/hot/test/" : "/hot/";
  var PKG = "com.activision.callofduty.warzone";
  var GAME_ACTIVITY = "com.activision.game.MainActivity";
  var FILES_DIR = "/data/user/0/" + PKG + "/files";
  var UI_AFTER_MS = 2e4;
  var MAINMENU_PROBE = "local W=rawget(_G,'_WZM'); local L=rawget(_G,'LUI'); if W and W.play == true and L and L.primaryRoot then return 'MAINMENU_READY' end return 'WAIT_MAINMENU'";
  var MAINMENU_RECOVERY_PROBE = `local L=rawget(_G,'LUI')
local root=L and L.primaryRoot
if not root then return 'WAIT_MAINMENU' end
local remaining=512
local function hasPlay(e,d)
  if not e or d>12 or remaining<=0 then return false end
  remaining=remaining-1
  if tostring(e.id)=='xhash: #x0d6362796dd5f31d1' then return true end
  local c=e:getFirstChild()
  while c and remaining>0 do
    remaining=remaining-1
    if hasPlay(c,d+1) then return true end
    c=c:getNextSibling()
  end
  return false
end
local ok,found=pcall(hasPlay,root,0)
return ok and found and 'MAINMENU_PLAY_PRESENT' or 'WAIT_MAINMENU'`;
  var androidLog = null;
  try {
    const w = Module.findGlobalExportByName("__android_log_write");
    if (w) androidLog = new NativeFunction(w, "int", ["int", "pointer", "pointer"]);
  } catch (_) {
  }
  var LOG_TAG = Memory.allocUtf8String("WZM");
  var logFile = null;
  function openLog() {
    if (logFile !== null) return logFile;
    try {
      logFile = new File(FILES_DIR + "/wzm_offline.log", "a");
    } catch (_) {
      logFile = false;
    }
    return logFile;
  }
  var logBuf = [], logTimer = null;
  function flushLog() {
    if (logTimer !== null) {
      clearTimeout(logTimer);
      logTimer = null;
    }
    if (!logBuf.length) return;
    const text2 = logBuf.join("");
    logBuf = [];
    try {
      const f = openLog();
      if (f) {
        f.write(text2);
        f.flush();
      }
    } catch (_) {
    }
  }
  function log(message) {
    const text2 = String(message).slice(0, 900);
    try {
      if (androidLog) androidLog(4, LOG_TAG, Memory.allocUtf8String(text2));
    } catch (_) {
    }
    logBuf.push((/* @__PURE__ */ new Date()).toISOString().slice(11, 23) + " " + text2 + "\n");
    if (logBuf.length > 200) flushLog();
    else if (logTimer === null) logTimer = setTimeout(flushLog, 1e3);
  }
  // black box: flush to disk on process exit or a fatal game error, written to the log next boot
  var BLACKBOX = FILES_DIR + "/wzm_blackbox";
  var bb = { exited: false, errors: 0, comHook: null };
  function bbWrite(line) {
    try {
      const f = new File(BLACKBOX, "a");
      f.write((/* @__PURE__ */ new Date()).toISOString() + " " + line + "\n");
      f.close();
    } catch (_) {
    }
  }
  function bbFrames(ctx) {
    try {
      return Thread.backtrace(ctx, Backtracer.FUZZY).slice(0, 10).map((p) => {
        const m = Process.findModuleByAddress(p);
        return symAt(m, p);
      }).join(" ");
    } catch (e) {
      return String(e);
    }
  }
  function bbWhere() {
    let th = "?";
    try {
      th = File.readAllText("/proc/self/task/" + Process.getCurrentThreadId() + "/comm").trim();
    } catch (_) {
    }
    let at = "";
    try {
      at = "phase " + session.phase + ", boot " + state.bootStage + ", menu " + !!state.everReady + ", restart " + !!restartBusy + ", thermal " + perf.thermal;
    } catch (_) {
    }
    return "thread " + th + (at ? ", " + at : "");
  }
  function exitSeen(what, frames) {
    if (bb.exited) return;
    bb.exited = true;
    const line = what + ", " + bbWhere() + " | " + frames;
    bbWrite(line);
    log("exit witness: " + line);
    flushLog();
  }
  function armExitWitness() {
    if (bb.exitArmed) return;
    bb.exitArmed = true;
    for (const n of ["exit", "_exit", "abort"]) {
      const a = Module.findGlobalExportByName(n);
      if (a === null) continue;
      try {
        Interceptor.attach(a, { onEnter(args) {
          exitSeen(n + (n === "abort" ? "" : " " + args[0].toInt32()), bbFrames(this.context));
        } });
      } catch (e) {
        log("exit witness " + n + ": " + e);
      }
    }
    const pe = Module.findGlobalExportByName("pthread_exit");
    if (pe !== null) {
      try {
        Interceptor.attach(pe, { onEnter() {
          if (Process.getCurrentThreadId() === globalThis.__wzmMainTid) exitSeen("main thread exit", bbFrames(this.context));
        } });
      } catch (e) {
        log("exit witness pthread_exit: " + e);
      }
    }
    const k = Module.findGlobalExportByName("kill");
    if (k !== null) {
      try {
        Interceptor.attach(k, { onEnter(args) {
          if (args[0].toInt32() === Process.id && args[1].toInt32() === 9) exitSeen("kill self", bbFrames(this.context));
        } });
      } catch (e) {
        log("exit witness kill: " + e);
      }
    }
    if (!frida_java_bridge_default.available) return;
    frida_java_bridge_default.perform(() => {
      try {
        const J = frida_java_bridge_default, Rt = J.use("java.lang.Runtime"), P = J.use("android.os.Process");
        const Log = J.use("android.util.Log"), Ex = J.use("java.lang.Exception");
        const stack = () => String(Log.getStackTraceString(Ex.$new())).split("\n").slice(2, 12).map((l) => l.trim().replace(/^at /, "")).join(" < ");
        Rt.exit.implementation = function(code) {
          exitSeen("java exit " + code, stack());
          return this.exit(code);
        };
        Rt.halt.implementation = function(code) {
          exitSeen("java halt " + code, stack());
          return this.halt(code);
        };
        P.killProcess.implementation = function(pid) {
          if (pid === Process.id) exitSeen("java killProcess", stack());
          return this.killProcess(pid);
        };
        const A = J.use("android.app.Activity");
        let finishes = 0;
        for (const m of ["finish", "finishAffinity", "finishAndRemoveTask"]) {
          const ov = A[m].overload();
          ov.implementation = function() {
            if (++finishes <= 8) {
              const line = "activity " + m + " " + this.getClass().getName() + ", " + bbWhere() + " | " + stack();
              bbWrite(line);
              log("finish witness: " + line);
              flushLog();
            }
            return ov.call(this);
          };
        }
      } catch (e) {
        log("exit witness java: " + e);
      }
    });
  }
  // the game's own error entry 0x3a55cc4(code, fmt, ...): hooked only after a slow menu or once in the menu
  function armComErrorWitness() {
    if (bb.comHook !== null) return;
    const g = Process.findModuleByName("libgame.so");
    if (g === null) return;
    try {
      bb.comHook = attachAnywhere(g.base.add(0x3a55cc4), function(a) {
        if (++bb.errors > 8) return;
        let fmt = "?";
        try {
          fmt = a[1].readCString(80);
        } catch (_) {
        }
        bbWrite("game error " + a[0].toInt32() + " " + JSON.stringify(fmt) + " 0x" + (a[2].toUInt32() >>> 0).toString(16) + ", " + bbWhere() + " | " + bbFrames(this.context));
      });
    } catch (e) {
      bb.comHook = false;
      log("game error witness: " + e);
    }
  }
  log("==== WZM offline " + APK + " agent loaded, pid " + Process.id);
  if (globalThis.WZM_BOOT && globalThis.WZM_BOOT.hotError) log("hot script failed to load, running built-in " + BUILD + ": " + String(globalThis.WZM_BOOT.hotError).slice(0, 300));
  var guardTimer = setInterval(() => {
    try {
      if (nullGuard.armed) return clearInterval(guardTimer);
      if (typeof session === "undefined" || !["MENU", "HOSTING", "PARTY", "AI", "PLAYING"].includes(session.phase)) return;
      clearInterval(guardTimer);
      armRenderListFault(Process.getModuleByName("libgame.so"), "after menu");
    } catch (e) {
      clearInterval(guardTimer);
      log("null guard: " + e);
    }
  }, 1e3);
  try {
    const st = File.readAllText("/proc/self/stat").split(") ")[1].split(" ");
    const ts = Memory.alloc(16);
    new NativeFunction(Module.getGlobalExportByName("clock_gettime"), "int", ["int", "pointer"])(7, ts);
    const up = ts.readS64().toNumber() + ts.add(8).readS64().toNumber() / 1e9;
    const age = up - parseInt(st[19], 10) / 100;
    let lastExit = 0;
    try {
      lastExit = parseInt(File.readAllText(FILES_DIR + "/wzm_last_exit") || "0", 10) || 0;
    } catch (_) {
    }
    log("process age at agent load " + age.toFixed(1) + " s" + (lastExit ? ", " + Math.round((Date.now() - lastExit) / 1e3) + " s since last exit from panel" : ""));
    setTimeout(() => {
      const pe = (storage.read("wzm_planned_exit") || "").split(" ");
      const gap = pe.length === 2 ? Date.now() - Number(pe[1]) : NaN;
      if (gap >= 0 && gap < 18e4) log("auto restart: back " + Math.round(gap / 1e3) + " s after the planned exit" + (gap > 4e4 ? " (probably opened by hand)" : ""));
      storage.write("wzm_planned_exit", "");
    }, 0);
  } catch (e) {
    log("process age: " + e);
  }
  var storage = {
    read(name) {
      try {
        return File.readAllText(FILES_DIR + "/" + name);
      } catch (_) {
        return null;
      }
    },
    write(name, text2) {
      try {
        const f = new File(FILES_DIR + "/" + name, "w");
        f.write(text2);
        f.flush();
        f.close();
        return true;
      } catch (e) {
        log("storage write " + name + ": " + e);
        return false;
      }
    }
  };
