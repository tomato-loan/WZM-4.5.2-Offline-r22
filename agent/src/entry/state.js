  var prefs = (() => {
    try {
      return JSON.parse(storage.read("wzm_prefs.json") || "{}");
    } catch (_) {
      return {};
    }
  })();

  var state = {
    bootStartedAt: 0,
    bootTimer: null,
    nativeBootTimer: null,
    nativeSupervisor: null,
    bootStage: "WAIT_15S",
    nativeReady: false,
    everReady: false,
    menuContinuity: false,
    lifecycle: null,
    app: null,
    uiClasses: null,
    uiClassReady: false,
    javaRegistering: false,
    lastBootstrapAttemptAt: 0,
    pendingActivity: null,
    activity: null,
    panel: null,
    ball: null,
    ui: {},
    drag: null,
    ballDrag: null,
    mapIndex: clampIndex(prefs.mapIndex, MAPS.length, 0),
    modeIndex: modeFromPrefs(prefs),
    difficultyIndex: clampIndex(prefs.difficultyIndex, DIFFICULTIES.length, 3),
    enemies: clampInt(prefs.enemies, 0, 10, 5),
    classIndex: clampInt(prefs.classIndex, 0, 4, 0),
    friends: clampInt(prefs.friends, 0, 9, 0),
    thirdPerson: prefs.thirdPerson === true,
    lang: deviceLang(),
    fpsOverlay: prefs.fpsOverlayV2 !== false,
    highRefresh: prefs.highRefreshV2 !== false,
    ballMode: clampInt(prefs.ballMode, 0, 2, 0),
    ballAlpha: clampInt(prefs.ballAlpha, 2, 10, 9),
    padMode: clampInt(prefs.padMode, 0, 1, 0),
    cellDl: prefs.cellDl !== false,
    padKeep: clampInt(prefs.padKeep, 0, 1, 1),
    autoRejoin: false,
    randomLoadout: prefs.randomLoadout === true,
    fpsView: null,
    lastReq: null,
    wasInMatch: false,
    gfx: sanitizeGfx(prefs.gfx),
    tab: "match",
    subTab: "display",
    selMatch: null,
    selGfx: null,
    lastMap: null,
    statusText: "Waiting for the main menu\u2026",
    disposing: false
  };
  function modeFromPrefs(p) {
    const legacy = ["tdm", "domination", "hardpoint", "kill_confirmed", "sd", "frontline"];
    const id = typeof p.modeId === "string" ? p.modeId : legacy[p.modeIndex];
    const i = MODES.findIndex((m) => m.id === id);
    return i < 0 ? MODES.findIndex((m) => m.id === "tdm") : i;
  }
  function clampIndex(v, n, d) {
    return Number.isInteger(v) && v >= 0 && v < n ? v : d;
  }
  function clampInt(v, lo, hi, d) {
    return Number.isInteger(v) && v >= lo && v <= hi ? v : d;
  }
  function readTail(path, maxBytes) {
    try {
      const t = File.readAllText(path);
      return t.length > maxBytes ? "\u2026(earlier lines cut)\u2026\n" + t.slice(t.length - maxBytes) : t;
    } catch (e) {
      return "(could not read " + path + ": " + e + ")";
    }
  }
  function exportLogs() {
    if (!frida_java_bridge_default.available) {
      setStatus("Export failed: Java not ready");
      return;
    }
    frida_java_bridge_default.perform(() => {
      try {
        const Build = frida_java_bridge_default.use("android.os.Build");
        const VERSION_ = frida_java_bridge_default.use("android.os.Build$VERSION");
        const model = String(Build.MANUFACTURER.value) + " " + String(Build.MODEL.value);
        const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
        const name = "WZM_logs_" + String(Build.MODEL.value).replace(/[^A-Za-z0-9]+/g, "_") + "_" + stamp + ".txt";
        let logcat = "";
        try {
          const Runtime2 = frida_java_bridge_default.use("java.lang.Runtime");
          const String_ = frida_java_bridge_default.use("java.lang.String");
          const cmd = frida_java_bridge_default.array("java.lang.String", ["logcat", "-d", "-v", "time", "-t", "12000", "--pid", String(Process.id)]);
          const proc = Runtime2.getRuntime().exec(cmd);
          const reader = frida_java_bridge_default.use("java.io.BufferedReader").$new(frida_java_bridge_default.use("java.io.InputStreamReader").$new(proc.getInputStream()));
          const sb = frida_java_bridge_default.use("java.lang.StringBuilder").$new();
          let line, n = 0;
          const NOISE = /VideoCapabilities|AudioCapabilities|cr_VAUtil|AdrenoVK|qdgralloc|BufferQueue|BLASTBuffer|ANDR-VIVO-PERF|VSPA|HWUI|I\/Surface|LayerState|ImeTracker|getRealid|AudioStreamBuilder|AudioTrack|ViewRootImpl|InsetsController|Choreographer|VRI\[/;
          while ((line = reader.readLine()) !== null && n < 12e3) {
            if (NOISE.test(String(line))) continue;
            sb.append(line);
            sb.append(String_.$new("\n"));
            n++;
          }
          reader.close();
          logcat = String(sb.toString());
        } catch (e) {
          logcat = "(logcat unavailable: " + e + ")";
        }
        let snap = {};
        try {
          snap = session.snapshot();
        } catch (_) {
        }
        const header = [
          "WZM offline log export",
          "agent " + VERSION + ", pid " + Process.id + ", " + (/* @__PURE__ */ new Date()).toISOString(),
          "device " + model + " (" + String(Build.DEVICE.value) + "), Android " + String(VERSION_.RELEASE.value) + " (API " + VERSION_.SDK_INT.value + "), ABI " + String(Build.SUPPORTED_ABIS.value[0]) + ", " + socLine(),
          "boot stage " + state.bootStage + ", session phase " + session.phase + ", graphics " + (gfxLive.started ? gfxLive.status() : "not started"),
          "session " + JSON.stringify(snap).slice(0, 600),
          "prefs " + JSON.stringify({
            mapIndex: state.mapIndex,
            modeIndex: state.modeIndex,
            enemies: state.enemies,
            friends: state.friends,
            classIndex: state.classIndex,
            gfx: state.gfx
          })
        ].join("\n");
        const lc = logcat.length > 4e4 ? logcat.slice(logcat.length - 4e4) : logcat;
        const body = header + "\n\n===== game process logcat (filtered) =====\n" + lc + "\n\n===== agent log (files/wzm_offline.log) =====\n" + readTail(FILES_DIR + "/wzm_offline.log", 6e5) + "\n";
        const LIMIT = 15e4;
        const text2 = body.length > LIMIT ? header + "\n\n\u2026(older lines cut)\u2026\n" + body.slice(body.length - (LIMIT - header.length - 40)) : body;
        const app = frida_java_bridge_default.use("android.app.ActivityThread").currentApplication();
        log("logs ready to share (" + text2.length + " chars)");
        let savedTo = "";
        try {
          const CV = frida_java_bridge_default.use("android.content.ContentValues").$new();
          const put = CV.put.overload("java.lang.String", "java.lang.String");
          put.call(CV, "_display_name", name);
          put.call(CV, "mime_type", "text/plain");
          put.call(CV, "relative_path", "Download/");
          const resolver = app.getContentResolver();
          const uri = resolver.insert(frida_java_bridge_default.use("android.provider.MediaStore$Downloads").getContentUri("external"), CV);
          if (uri === null) throw new Error("MediaStore insert returned null");
          const os = resolver.openOutputStream(uri);
          os.write(frida_java_bridge_default.use("java.lang.String").$new(text2).getBytes("UTF-8"));
          os.flush();
          os.close();
          savedTo = "Download/" + name;
          log("logs saved to " + savedTo);
        } catch (e) {
          log("save to Download failed: " + e);
          try {
            const dir = app.getExternalFilesDir(null);
            const f = frida_java_bridge_default.use("java.io.File").$new(dir, name);
            const fos = frida_java_bridge_default.use("java.io.FileOutputStream").$new(f);
            const raw = frida_java_bridge_default.use("java.lang.String").$new(text2).getBytes("UTF-8");
            fos.write(raw, 0, raw.length);
            fos.close();
            savedTo = String(f.getAbsolutePath());
          } catch (e2) {
            log("save fallback failed: " + e2);
          }
        }
        frida_java_bridge_default.scheduleOnMainThread(() => {
          try {
            const Intent = frida_java_bridge_default.use("android.content.Intent");
            const send = Intent.$new("android.intent.action.SEND");
            send.setType("text/plain");
            send.putExtra.overload("java.lang.String", "java.lang.String").call(send, "android.intent.extra.SUBJECT", jstr(name));
            send.putExtra.overload("java.lang.String", "java.lang.String").call(send, "android.intent.extra.TEXT", jstr(text2));
            const chooser = Intent.createChooser(send, jstr("Send WZM logs"));
            const ctx = state.activity !== null ? state.activity : app;
            if (state.activity === null) chooser.addFlags(268435456);
            ctx.startActivity(chooser);
            setStatus(savedTo ? "Logs saved to " + savedTo : "Logs ready: pick an app to send them (WhatsApp, Telegram, email\u2026).");
          } catch (e) {
            log("share sheet: " + e);
            setStatus("Share failed: " + String(e).slice(0, 120));
          }
        });
      } catch (e) {
        log("export failed: " + e);
        setStatus("Export failed: " + String(e).slice(0, 120));
      }
    });
  }
  function savePrefs() {
    try {
      savePrefsRaw();
    } catch (e) {
      log("savePrefs: " + e);
    }
  }
  function savePrefsRaw() {
    storage.write("wzm_prefs.json", JSON.stringify({
      mapIndex: state.mapIndex,
      modeId: MODES[state.modeIndex].id,
      difficultyIndex: state.difficultyIndex,
      classIndex: state.classIndex,
      enemies: state.enemies,
      friends: state.friends,
      thirdPerson: state.thirdPerson,
      lang: state.lang,
      fpsOverlayV2: state.fpsOverlay,
      highRefreshV2: state.highRefresh,
      ballMode: state.ballMode,
      ballAlpha: state.ballAlpha,
      padMode: state.padMode,
      cellDl: state.cellDl,
      padKeep: state.padKeep,
      autoRejoin: state.autoRejoin,
      randomLoadout: state.randomLoadout,
      gfx: state.gfx
    }, (k, v) => typeof v === "bigint" ? Number(v) : v));
  }
  // The menu can start in Warzone mode (10), for example after the app cache was cleared.
  // Switching the Gear Up tab to Multiplayer then asks for mode 11 and the front-end reload hangs
  // offline. In the menu we switch the mode bytes directly instead (the same forced switch the
  // match start uses) so the reload never runs.
  var modeKept = 0;
  function installModeGuard() {
    const base = Process.getModuleByName("libgame.so").base;
    const cur = base.add(0xc115ea8), pend = base.add(0xc115eb0);
    const table = () => base.add(0x54d9b30).readPointer();
    const hashOf = (i) => table().add(i * 424).readU64().and(uint64("0x7fffffffffffffff"));
    const force = (why) => {
      cur.writeU8(11);
      pend.writeU8(11);
      log("mode guard: menu set to multiplayer (" + why + ")");
    };
    const menuIdle = () => !session.matchActive && session.phase !== "RETURNING";
    Interceptor.attach(base.add(0x3ab285c), { onEnter(a) {
      try {
        if (!menuIdle()) return;
        const c = cur.readU8();
        const req = uint64(a[0].toString()).and(uint64("0x7fffffffffffffff"));
        if (c === 10 && req.equals(hashOf(11))) {
          a[0] = ptr(hashOf(10).toString());
          force("gear up tab");
        } else if (c === 11 && !req.equals(hashOf(11))) {
          // Gear Up switching to the Warzone tab asks for a mode change, the frontend reload needs network and hangs on the connect page offline
          a[0] = ptr(hashOf(11).toString());
          if (modeKept++ < 5) log("mode guard: stayed in multiplayer (request " + req.toString(16) + ")");
        }
      } catch (e) {
        log("mode guard hook: " + e);
      }
    } });
    log("mode guard on, menu mode " + cur.readU8());
    // Open Gear Up on Multiplayer, which is what matches use. Same write the tab guard
    // makes, done up front so the page does not start on Battle Royale.
    try {
      if (menuIdle() && cur.readU8() === 10) force("menu ready");
    } catch (e) {
      log("mode guard start: " + e);
    }
  }
  var gfxLive = createGfxLive({ log: (m) => log("[gfx] " + m) });
  var camera = createThirdPerson({ log: (m) => log("[cam] " + m) });
  function effectiveGfx(map) {
    const g = { ...state.gfx };
    if (map === "mp_mgl_wz2_sierra") g.tex = "Game default";
    return g;
  }
  // per-frame match events: at most 1 line per kind per 2 s, keeps logging off the game thread
  var NOISY_EVENTS = { strtRespQueued: 1, actualProtectedWrapperEnter: 1, actualProtectedWrapperReturned: 1, actualProtectedWrapperHookInstalled: 1, oobCmd: 1, oobCmdForced: 1, libc__longjmp: 1, libc_siglongjmp: 1, libc_pthread_exit: 1, ui: 1, dnsLookup: 1 };
  var noisyRate = {};
  var DROP_EVENTS = { localHostPacketRouted: 1, reliableType: 1, svClientMessage: 1, clientSequenced: 1, serverPacketToClient: 1, serverTransmit: 1, file_open: 1, zone_lookup: 1, ddlIndex: 1 };
  var CAPPED_EVENTS = { loopbackForced: 1, svDropHeld: 1, svTransition: 1, svStartElapsed: 1, teamByte: 1, gamestateSent: 1, clientEnterWorld: 1, teamAssign: 1, veteranEnforced: 1, nativeAiDifficultyBefore: 1, bothSidesVeteran: 1, bothSidesConnectionGuard: 1, state4Exit: 1, playerUpdate: 1, partyMember: 1, spawnState: 1, menuSend: 1 };
  var cappedSeen = {};
  // in a match, official domains fail fast so the game thread doesn't wait for timeouts
  var matchDns = { armed: false, blocked: 0 };
  function armMatchDnsBlock() {
    if (matchDns.armed) return;
    matchDns.armed = true;
    try {
      const gai = Module.findGlobalExportByName("getaddrinfo");
      if (gai === null) return;
      Interceptor.attach(gai, {
        onEnter(a) {
          this.block = false;
          if (!session.matchActive) return;
          let h = "";
          try {
            h = a[0].isNull() ? "" : a[0].readCString(96) || "";
          } catch (_) {
          }
          if (!DEAD_HOSTS.test(h) || LIVE_CDN.test(h)) return;
          this.block = true;
          this.keep = Memory.allocUtf8String("invalid.");
          a[0] = this.keep;
          if (++matchDns.blocked <= 8) log("match dns: failed fast " + h.replace(/[^\x21-\x7e].*$/, ""));
        },
        onLeave(r) {
          if (this.block) r.replace(ptr(8));
        }
      });
      log("match dns block armed");
    } catch (e) {
      log("match dns block: " + e);
    }
  }
  var session = createMacSession({
    log: (m) => log("[session] " + m),
    status: (text2) => setStatus(text2),
    event: (stage, p) => {
      const s = p && (p.s || p.k || p.kind);
      if (["state", "luaCacheServed", "gfxFixed640Stats"].includes(s)) return;
      if (stage === "host") armMatchDnsBlock();
      if (DROP_EVENTS[s] || stage.startsWith("lua_") && (s === "ready" || s === "lua_result")) return;
      if (CAPPED_EVENTS[s]) {
        const c = cappedSeen[s] = (cappedSeen[s] || 0) + 1;
        if (c > 3 && c % 100 !== 0) return;
        if (c > 3) p = Object.assign({ n: c }, p);
      }
      if (NOISY_EVENTS[s]) {
        const now = Date.now(), r = noisyRate[s] || (noisyRate[s] = { at: 0, skip: 0 });
        if (now - r.at < 2e3) {
          r.skip++;
          return;
        }
        r.at = now;
        if (r.skip) p = Object.assign({ skipped: r.skip }, p);
        r.skip = 0;
      }
      log("[" + stage + "] " + JSON.stringify(p).slice(0, s === "matchProbe" || s === "slotCensus" || s === "grpWatch" || s === "grpMap" || s === "zoneFd" || s === "zoneList" || s === "luaDump" || s === "botInjectError" || stage === "lua_watch" || stage === "menu_watch" ? 4e3 : 300));
    },
    storage,
    relaunch: relaunchGame,
    exitGame: quitGame,
    onWorld() {
    },
    beforeMatch(o) {
      state.lastMap = o.map;
      const applyGfx = () => {
        try {
          gfxLive.start(effectiveGfx(o.map));
        } catch (e) {
          log("gfx start: " + e);
        }
      };
      applyGfx();
      camera.set(state.thirdPerson);
    }
  });
