  function randomLoadoutLua(cls, seed) {
    return "local cls=" + cls + " local seed=" + seed + "\n" + RANDOM_LOADOUT_BODY;
  }
  var RANDOM_LOADOUT_BODY = `local W=rawget(_G,'WEAPON') local PD=rawget(_G,'PLAYER_DATA') local pdo
for k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then pdo=v end end
if type(pdo)~='function' or type(W)~='table' then return 'random: no data' end
local skip={'knife','pickaxe','chainsaw','spear','launcher','shield','melee','katana','baton','kali','sword','hammer','fist','club','base','rpg','jokr','strela','pila','riot','dual','axe','sai'}
local prim,sec={}, {}
for k,v in pairs(W) do
  local n=tostring(k) local l=n:lower()
  if n:sub(-6)=='LootID' and type(v)=='number' and v>0 then
    if l:find('pistol',1,true) then sec[#sec+1]=v else
      local bad=false for _,s in ipairs(skip) do if l:find(s,1,true) then bad=true break end end
      if not bad then prim[#prim+1]=v end
    end
  end
end
table.sort(prim) table.sort(sec)
if #prim==0 then return 'random: no weapons' end
local x=seed
local function pick(t) x=(x*1103515245+12345)%2147483648 return t[(x%#t)+1] end
local p=pick(prim) local s=#sec>0 and pick(sec) or nil
local bak=rawget(_G,'WZM_RAND_BAK') or {} rawset(_G,'WZM_RAND_BAK',bak)
local n=0
for _,g in ipairs({3,4,6}) do
  local ok,root=pcall(pdo,0,g)
  if ok and root~=nil then
    local ok2,l=pcall(function() return root.loadouts[cls] end)
    if ok2 and l~=nil then
      local w0,w1=l.weaponSetups[0].weaponLootID,l.weaponSetups[1].weaponLootID
      local key=g..':'..cls
      if bak[key]==nil then local a1,v0=pcall(function() return w0:get() end) local a2,v1=pcall(function() return w1:get() end) if a1 and a2 then bak[key]={v0,v1} end end
      pcall(function() w0:set(p) end)
      if s then pcall(function() w1:set(s) end) end
      n=n+1
    end
  end
end
return 'random: '..n..' p='..tostring(p)..' s='..tostring(s)..' of '..#prim..'/'..#sec`;
  var RANDOM_RESTORE_LUA = `local bak=rawget(_G,'WZM_RAND_BAK') if not bak then return 'random restore: none' end
local PD=rawget(_G,'PLAYER_DATA') local pdo
for k,v in pairs(PD or {}) do if tostring(k):find('08b73907b55c4d71',1,true) then pdo=v end end
if type(pdo)~='function' then return 'random restore: no pdo' end
local n=0
for key,v in pairs(bak) do
  local g,c=key:match('(%d+):(%d+)')
  local ok,root=pcall(pdo,0,tonumber(g))
  if ok and root~=nil then pcall(function() local l=root.loadouts[tonumber(c)] l.weaponSetups[0].weaponLootID:set(v[1]) l.weaponSetups[1].weaponLootID:set(v[2]) n=n+1 end) end
end
rawset(_G,'WZM_RAND_BAK',nil)
return 'random restore: '..n`;
  try {
    crashGuard.bootResume();
  } catch (e) {
    log("rejoin check: " + e);
  }
  setInterval(() => {
    try {
      if (session.matchActive) {
        const r = state.lastReq || session.snapshot().req;
        if (r && !state.lastReq) state.lastReq = r;
        if (r && !state.markerWritten) {
          state.markerWritten = true;
          crashGuard.matchStarted(r);
        }
      } else if (state.markerWritten && session.phase === "MENU") state.markerWritten = false;
      crashGuard.tick();
    } catch (e) {
      log("guard: " + e);
    }
  }, 5e3);
  function bootToast(text2) {
    if (!frida_java_bridge_default.available) return;
    frida_java_bridge_default.perform(() => frida_java_bridge_default.scheduleOnMainThread(() => {
      try {
        const app = frida_java_bridge_default.use("android.app.ActivityThread").currentApplication();
        frida_java_bridge_default.use("android.widget.Toast").makeText(app, frida_java_bridge_default.use("java.lang.String").$new(text2), 1).show();
      } catch (e) {
        log("toast: " + e);
      }
    }));
  }
  function clearAppCache() {
    try {
      const J2 = frida_java_bridge_default;
      const app = J2.use("android.app.ActivityThread").currentApplication();
      const del = (f) => {
        const kids = f.listFiles();
        if (kids !== null) for (let i = 0; i < kids.length; i++) {
          const k = kids[i];
          if (k.isDirectory()) del(k);
          k.delete();
        }
      };
      del(app.getCacheDir());
      log("app cache cleared");
    } catch (e) {
      log("cache clear: " + e);
    }
  }
  function quitGame() {
    storage.write("wzm_planned_exit", Process.id + " " + Date.now());
    storage.write("wzm_last_exit", String(Date.now()));
    planRestart("restarting game process (planned)", false);
  }
  var restartBusy = false;
  // toLauncher: back to the start page (data pack); otherwise relaunch straight into the game
  function planRestart(why, save, toLauncher) {
    if (restartBusy) return;
    restartBusy = true;
    log(why + (save ? ", saving loadouts first" : ""));
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      armRelaunch(!toLauncher, why);
    };
    if (!save) return go();
    setTimeout(go, 5e3);
    Promise.resolve().then(() => session.saveLoadouts()).then(go, (e) => {
      log("restart save: " + e);
      go();
    });
  }
  var RESTART_ACTIVITY = "com.unity3d.services.core.media.RestartActivity";
  var LAUNCHER_ACTIVITY = "com.unity3d.services.core.media.MainActivity";
  function armRelaunch(intoGame, why) {
    // still exits after 4 s if the main thread is stuck
    setTimeout(killSelf, 4e3);
    if (!frida_java_bridge_default.available) return;
    frida_java_bridge_default.perform(() => frida_java_bridge_default.scheduleOnMainThread(() => {
      if (relaunchViaTrampoline(intoGame, why)) return;
      const J = frida_java_bridge_default;
      let armed = false, launch = null;
      try {
        const app = J.use("android.app.ActivityThread").currentApplication();
        launch = app.getPackageManager().getLaunchIntentForPackage(PKG);
        launch.addFlags(268435456 | 32768);
        let opts = null;
        if (J.use("android.os.Build$VERSION").SDK_INT.value >= 34) opts = J.use("android.app.ActivityOptions").makeBasic().setPendingIntentCreatorBackgroundActivityStartMode(1).toBundle();
        const pi = J.use("android.app.PendingIntent").getActivity.overload("android.content.Context", "int", "android.content.Intent", "int", "android.os.Bundle").call(J.use("android.app.PendingIntent"), app, 9015, launch, 201326592, opts);
        const am = J.cast(app.getSystemService("alarm"), J.use("android.app.AlarmManager"));
        am.set.overload("int", "long", "android.app.PendingIntent").call(am, 3, Number(J.use("android.os.SystemClock").elapsedRealtime()) + 2500, pi);
        armed = true;
      } catch (e) {
        log("restart alarm: " + e);
      }
      try {
        if (state.activity !== null) state.activity.finishAffinity();
      } catch (e) {
        log("restart finish: " + e);
      }
      log("restart: " + (armed ? "relaunch armed in 2.5 s" : "alarm failed, starting directly") + ", exiting");
      try {
        storage.write("wzm_prev_pid", String(Process.id));
      } catch (_) {
      }
      flushLog();
      // the old process must be gone before the alarm fires, or the start page lands in it
      setTimeout(() => restartExit(armed ? null : launch), 150);
      if (armed) setTimeout(killSelf, 450);
    }));
  }
  // r22t_9021+: foreground trampoline process, waits for us to exit then starts the launcher. Old APKs have none, returns false
  function relaunchViaTrampoline(intoGame, why) {
    const J = frida_java_bridge_default;
    let app, intent;
    try {
      app = J.use("android.app.ActivityThread").currentApplication();
      const pm = app.getPackageManager(), CN = J.use("android.content.ComponentName");
      const info = (name) => {
        try {
          return pm.getActivityInfo.overload("android.content.ComponentName", "int").call(pm, CN.$new(PKG, name), 0);
        } catch (_) {
          return null;
        }
      };
      let cn = CN.$new(PKG, RESTART_ACTIVITY);
      if (info(RESTART_ACTIVITY) === null) {
        const ui = info(LAUNCHER_ACTIVITY);
        if (ui === null || !String(ui.processName.value || "").endsWith(":ui")) throw new Error("no restart entry");
        cn = CN.$new(PKG, LAUNCHER_ACTIVITY);
      }
      intent = J.use("android.content.Intent").$new();
      intent.setComponent(cn);
      intent.putExtra.overload("java.lang.String", "int").call(intent, "wzm_pid", Process.id);
      intent.putExtra.overload("java.lang.String", "java.lang.String").call(intent, "wzm_token", String(J.use("java.util.UUID").randomUUID().toString()));
      intent.putExtra.overload("java.lang.String", "boolean").call(intent, "wzm_go", !!intoGame);
      intent.putExtra.overload("java.lang.String", "long").call(intent, "wzm_at", Date.now());
      intent.putExtra.overload("java.lang.String", "java.lang.String").call(intent, "wzm_from", "script: " + String(why || ""));
      if (restartView && !intoGame) intent.putExtra.overload("java.lang.String", "java.lang.String").call(intent, "wzm_view", restartView);
      intent.addFlags(65536);
    } catch (e) {
      log("restart: no trampoline in this package (" + String(e).slice(0, 120) + "), using the old way");
      return false;
    }
    let via = "";
    try {
      if (state.activity !== null) {
        state.activity.startActivity(intent);
        via = "activity";
      }
    } catch (e) {
      log("restart trampoline from activity: " + e);
    }
    if (!via) {
      try {
        intent.addFlags(268435456);
        app.startActivity(intent);
        via = "app";
      } catch (e) {
        log("restart trampoline: " + e);
        return false;
      }
    }
    try {
      if (state.activity !== null) state.activity.finishAffinity();
    } catch (e) {
      log("restart finish: " + e);
    }
    log("restart: " + String(intent.getComponent().getShortClassName()).replace(/^.*\./, "") + " started from " + via + (intoGame ? ", back into the game" : ", back to the launcher") + ", exiting");
    try {
      storage.write("wzm_prev_pid", String(Process.id));
    } catch (_) {
    }
    flushLog();
    setTimeout(() => restartExit(null), 150);
    setTimeout(killSelf, 450);
    return true;
  }
  function killSelf() {
    try {
      new NativeFunction(Module.getGlobalExportByName("kill"), "int", ["int", "int"])(Process.id, 9);
    } catch (_) {
    }
  }
  // separate main-thread task: start directly only if the alarm failed, exit one task later
  function restartExit(launch) {
    frida_java_bridge_default.perform(() => frida_java_bridge_default.scheduleOnMainThread(() => {
      const J = frida_java_bridge_default;
      if (launch !== null) {
        try {
          J.use("android.app.ActivityThread").currentApplication().startActivity(launch);
        } catch (e) {
          log("restart start: " + e);
        }
        setTimeout(() => restartExit(null), 400);
        return;
      }
      if (state.hardExit) killSelf();
      J.use("java.lang.System").exit(0);
    }));
  }
  // two taps to restart, avoids misclicks in a match
  var packTapAt = 0, restartView = "";
  function openLauncher() {
    if (Date.now() - packTapAt > 4e3) {
      packTapAt = Date.now();
      toast("Tap again to open the data pack page");
      return;
    }
    if (detectShell() !== "launcher") return;
    restartView = "pack";
    if (storage.write("wzm_open_launcher", "1")) relaunchGame(true);
  }
  function relaunchGame(toLauncher) {
    let save = false;
    try {
      save = state.everReady && session.phase === "MENU" && !session.snapshot().busy;
    } catch (_) {
    }
    planRestart("relaunching game process", save, toLauncher === true);
  }
