  function gameStarted() {
    if (state.gameStartedAt) return true;
    if (Process.findModuleByName("libgame.so") === null) return false;
    state.gameStartedAt = Date.now();
    log("game started " + Math.round((state.gameStartedAt - state.bootStartedAt) / 1e3) + " s after script load");
    return true;
  }
  var EXIT_REASONS = { 1: "self", 2: "signal", 3: "low memory", 4: "java crash", 5: "native crash", 6: "anr", 7: "init failure", 9: "resource limit", 10: "user", 11: "user stopped", 13: "other", 14: "freezer", 16: "package updated" };
  var exitLogged = false;
  function logExitReasons() {
    if (exitLogged || !frida_java_bridge_default.available) return;
    exitLogged = true;
    frida_java_bridge_default.perform(() => {
      try {
        const J = frida_java_bridge_default;
        if (J.use("android.os.Build$VERSION").SDK_INT.value < 30) return;
        const app = J.use("android.app.ActivityThread").currentApplication();
        if (app === null) return;
        const am = J.cast(app.getSystemService("activity"), J.use("android.app.ActivityManager"));
        const list = am.getHistoricalProcessExitReasons(app.getPackageName(), 0, 5);
        const seenAt = Number(storage.read("wzm_exit_traced") || "0") || 0;
        let newest = seenAt;
        const AEI = J.use("android.app.ApplicationExitInfo");
        for (let i = 0; i < list.size(); i++) {
          const e = J.cast(list.get(i), AEI);
          const r = e.getReason(), desc = e.getDescription();
          const ago = Math.round((Date.now() - Number(e.getTimestamp())) / 1e3);
          log("last exit " + (i + 1) + ": " + (EXIT_REASONS[r] || "reason " + r) + ", status " + e.getStatus() + ", " + ago + " s ago, pss " + Math.round(Number(e.getPss()) / 1024) + " MB" + (desc ? ", " + String(desc).slice(0, 120) : ""));
          const at = Number(e.getTimestamp());
          if ((r === 4 || r === 5 || r === 6) && at > seenAt) {
            newest = Math.max(newest, at);
            if (r !== 4) logExitTrace(e, i + 1);
          }
        }
        if (newest > seenAt) {
          storage.write("wzm_exit_traced", String(newest));
          crashLogcat();
          if (Date.now() - newest < 6e5) setTimeout(() => uploadLogs("crash_prev", "", false, true), 2e3);
        }
      } catch (e) {
        log("last exit: " + e);
      }
    });
  }
  // minimal protobuf reader, only for system tombstones (tombstone.proto)
  function pbRead(get, from, to) {
    const out = [];
    let p = from;
    const varint = () => {
      let v = 0, mul = 1, b;
      do {
        if (p >= to) throw new Error("eof");
        b = get(p++);
        v += (b & 127) * mul;
        mul *= 128;
      } while (b & 128);
      return v;
    };
    while (p < to) {
      const key = varint(), f = Math.floor(key / 8), w = key & 7;
      if (w === 0) out.push({ f, v: varint() });
      else if (w === 2) {
        const len = varint();
        if (p + len > to) break;
        out.push({ f, a: p, b: p + len });
        p += len;
      } else if (w === 1) p += 8;
      else if (w === 5) p += 4;
      else throw new Error("wire " + w);
    }
    return out;
  }
  function tombstoneLines(buf, n) {
    const get = (i) => buf.charCodeAt(i) & 255;
    const str = (x) => {
      let t = "";
      for (let i = x.a; i < x.b && i - x.a < 160; i++) t += String.fromCharCode(get(i));
      return t;
    };
    const lines = [];
    try {
      const top = pbRead(get, 0, n);
      const one = (f) => top.find((x) => x.f === f);
      const tid = (one(6) || {}).v;
      const sig = one(10);
      if (sig) {
        const sf = pbRead(get, sig.a, sig.b);
        const g = (f) => sf.find((x) => x.f === f);
        lines.push("signal " + (g(2) ? str(g(2)) : "?") + " " + (g(4) ? str(g(4)) : "") + (g(9) ? " fault 0x" + g(9).v.toString(16) : ""));
      }
      if (one(14)) lines.push("abort: " + str(one(14)));
      for (const c of top.filter((x) => x.f === 15).slice(0, 2)) {
        const cf = pbRead(get, c.a, c.b).find((x) => x.f === 1);
        if (cf && cf.a !== void 0) lines.push("cause: " + str(cf));
      }
      for (const th of top.filter((x) => x.f === 16)) {
        const kv = pbRead(get, th.a, th.b);
        const k = kv.find((x) => x.f === 1), v = kv.find((x) => x.f === 2);
        if (!v || k && tid !== void 0 && k.v !== tid) continue;
        const tf = pbRead(get, v.a, v.b);
        const nm = tf.find((x) => x.f === 2);
        lines.push("thread " + (k ? k.v : "?") + " " + (nm ? str(nm) : ""));
        let fi = 0;
        for (const fr of tf.filter((x) => x.f === 4).slice(0, 16)) {
          const ff = pbRead(get, fr.a, fr.b);
          const g = (f) => ff.find((x) => x.f === f);
          const file = g(6) ? str(g(6)).replace(/^.*\//, "") : "?";
          const fn = g(4) ? str(g(4)) : "";
          lines.push("#" + String(fi++).padStart(2, "0") + " " + file + "+" + (g(1) ? g(1).v.toString(16) : "?") + (fn ? " (" + fn + "+" + (g(5) ? g(5).v : 0) + ")" : ""));
        }
        break;
      }
    } catch (err) {
      lines.push("parse stopped: " + err.message);
    }
    return lines;
  }
  // last run crashed (native/Java/ANR): upload the record once at boot, no need to wait for the lobby
  function crashLogcat() {
    try {
      const J = frida_java_bridge_default;
      const cmd = J.array("java.lang.String", ["logcat", "-d", "-b", "crash", "-v", "time", "-t", "300"]);
      const proc = J.use("java.lang.Runtime").getRuntime().exec(cmd);
      const rd = J.use("java.io.BufferedReader").$new(J.use("java.io.InputStreamReader").$new(proc.getInputStream()));
      let line, n = 0;
      while ((line = rd.readLine()) !== null && n < 60) {
        const t = String(line);
        if (!/warzone|FATAL|AndroidRuntime|Caused by|^\S*\s+\S+\s+E\/AndroidRuntime|\tat |#\d\d pc/.test(t)) continue;
        log("crash log: " + t.slice(0, 220));
        n++;
      }
      rd.close();
    } catch (e) {
      log("crash log: " + e);
    }
  }
  function logExitTrace(e, n) {
    try {
      const is = e.getTraceInputStream();
      if (is === null) return;
      const buf = frida_java_bridge_default.array("byte", new Array(65536).fill(0));
      let got = 0, k;
      while (got < 65536 && (k = is.read(buf, got, 65536 - got)) > 0) got += k;
      is.close();
      let text = "";
      for (let i = 0; i < got; i++) text += String.fromCharCode(buf[i] & 255);
      const keep = text.split("\n").filter((l) => /signal|Abort message|Cause:|#\d\d pc|^\s+at |Subject:|"main"/.test(l)).slice(0, 24);
      for (const l of keep) log("exit " + n + " trace: " + l.trim().slice(0, 200));
      if (keep.length === 0 && e.getReason() === 5) {
        const lines = tombstoneLines(text, got);
        for (const l of lines) log("exit " + n + " tombstone: " + l.slice(0, 220));
        if (lines.length === 0) log("exit " + n + " tombstone: unreadable, " + got + " bytes");
      }
    } catch (err) {
      log("exit trace: " + err);
    }
  }
  // game network callbacks: taken over after the menu shows; report WiFi only on mobile data with HD download on, real values otherwise
  var netNative = { phase: "idle", N: null, hooks: [], where: [], raw: { wifi: null, mobile: null }, pushTid: 0, tries: 0, javaTries: 0, libAt: 0, repush: null, rewrites: 0 };
  function netMap(kind, v) {
    if (netNative.phase !== "lobby" || state.cellDl !== true) return v;
    const w = netNative.raw.wifi, m = netNative.raw.mobile;
    const wifiUp = kind === "wifi" ? v[0] : !!(w && w[0]);
    const mobUp = kind === "mobile" ? v[0] : !!(m && m[0]);
    if (wifiUp || !mobUp) return v;
    return kind === "wifi" ? [true, 100, v[2], v[3]] : [false, 0, v[2], v[3]];
  }
  function jniEntry(method) {
    const spec = android_exports.getArtMethodSpec(frida_java_bridge_default.vm);
    const fn = unwrapMethodId(method.handle).add(spec.offset.jniCode).readPointer().strip();
    const mod = Process.findModuleByAddress(fn);
    const where = mod ? mod.name + "+0x" + fn.sub(mod.base).toString(16) : String(fn);
    return { fn: mod === null || /^lib(art|artbase|android_runtime)\.so$/.test(mod.name) ? null : fn, where };
  }
  function netOnEnter(kind, ctx, a) {
    if (netNative.pushTid !== 0 && ctx.threadId === netNative.pushTid) return;
    const v = [(a[2].toUInt32() & 255) !== 0, a[3].toInt32(), (a[4].toUInt32() & 255) !== 0, (a[5].toUInt32() & 255) !== 0];
    const prev = netNative.raw[kind];
    netNative.raw[kind] = v;
    const o = netMap(kind, v);
    if (o[0] !== v[0] || o[1] !== v[1] || o[2] !== v[2] || o[3] !== v[3]) {
      a[2] = ptr(o[0] ? 1 : 0);
      a[3] = ptr(o[1]);
      a[4] = ptr(o[2] ? 1 : 0);
      a[5] = ptr(o[3] ? 1 : 0);
      netNative.rewrites++;
    }
    // network changed after the lobby: push both callbacks again with the current state
    if (netNative.phase === "lobby" && (prev === null || prev[0] !== v[0]) && netNative.repush === null) {
      netNative.repush = setTimeout(() => {
        netNative.repush = null;
        netPush("network changed");
      }, 400);
    }
  }
  function netStart() {
    if (netNative.phase !== "idle" || state.disposing) return;
    const again = (ms) => setTimeout(netStart, ms);
    if (Process.findModuleByName("libgame.so") === null) return again(1e3);
    if (netNative.libAt === 0) netNative.libAt = Date.now();
    // JNI may not be fully registered right after libgame loads
    if (Date.now() - netNative.libAt < 3e3) return again(1e3);
    let ok = false;
    try {
      ok = frida_java_bridge_default.available;
    } catch (_) {
    }
    if (!ok) return ++netNative.javaTries < 30 ? again(2e3) : void 0;
    let found = 0, last = "";
    frida_java_bridge_default.perform(() => {
      const N = frida_java_bridge_default.use("com.activision.game.NetworkStateManager");
      netNative.N = N;
      netNative.where = [];
      for (const [kind, name] of [["wifi", "nativeWifiStateChanged"], ["mobile", "nativeMobileDataStateChanged"]]) {
        try {
          const e = jniEntry(N[name]);
          netNative.where.push(kind + " " + e.where);
          if (e.fn !== null) found++;
        } catch (err) {
          last = String(err).slice(0, 100);
        }
      }
    });
    if (found < 2 && ++netNative.tries < 6) {
      netNative.N = null;
      return again(2e3);
    }
    netNative.phase = "lobby";
    if (found === 2) {
      frida_java_bridge_default.perform(() => {
        const N = netNative.N;
        for (const [kind, name] of [["wifi", "nativeWifiStateChanged"], ["mobile", "nativeMobileDataStateChanged"]]) {
          try {
            const fn = jniEntry(N[name]).fn;
            netNative.hooks.push(attachAnywhere(fn, { onEnter(a) {
              netOnEnter(kind, this, a);
            } }));
          } catch (err) {
            last = String(err).slice(0, 100);
          }
        }
      });
    }
    log("net: jni " + netNative.where.join(", ") + (netNative.hooks.length === 2 ? ", native hooks on" : ", native entry not usable, java push only") + (last ? " (" + last + ")" : ""));
    netPush("menu up");
  }
  // call the native callback once to push the mapped state (a call, not a replacement)
  function netPush(why) {
    if (netNative.N === null) return;
    try {
      frida_java_bridge_default.perform(() => {
        const J = frida_java_bridge_default, N = netNative.N;
        const app = J.use("android.app.ActivityThread").currentApplication();
        const cm = J.cast(app.getSystemService("connectivity"), J.use("android.net.ConnectivityManager"));
        let wifi = false, cell = false;
        const net = cm.getActiveNetwork();
        const caps = net === null ? null : cm.getNetworkCapabilities(net);
        if (caps !== null) {
          wifi = caps.hasTransport(1);
          cell = caps.hasTransport(0);
        }
        const v4 = !!N.a(), v6 = !!N.b();
        netNative.raw.wifi = [wifi, wifi ? 100 : 0, v4, v6];
        netNative.raw.mobile = [cell, cell ? 75 : 0, v4, v6];
        const w = netMap("wifi", netNative.raw.wifi), m = netMap("mobile", netNative.raw.mobile);
        const send = (kind) => {
          const o = kind === "wifi" ? w : m;
          if (kind === "wifi") N.nativeWifiStateChanged(o[0], o[1], o[2], o[3]);
          else N.nativeMobileDataStateChanged(o[0], o[1], o[2], o[3]);
        };
        netNative.pushTid = Process.getCurrentThreadId();
        try {
          if (m[0]) {
            send("wifi");
            send("mobile");
          } else {
            send("mobile");
            send("wifi");
          }
        } finally {
          netNative.pushTid = 0;
        }
        log("net: " + why + ": real wifi " + (wifi ? "on" : "off") + ", mobile " + (cell ? "on" : "off") + "; game told wifi " + (w[0] ? "on" : "off") + ", mobile " + (m[0] ? "on" : "off") + (netNative.rewrites ? ", " + netNative.rewrites + " callbacks rewritten" : ""));
      });
    } catch (e) {
      log("net push: " + e);
    }
  }
  // APK flavour: r20 test has its own start page, r20 release and r21 use 7723
  function detectShell() {
    if (state.shell) return state.shell;
    let shell = "7723";
    try {
      frida_java_bridge_default.use("com.unity3d.services.core.media.ZipKit");
      shell = "launcher";
    } catch (_) {
    }
    state.shell = shell;
    log("shell " + shell);
    if (shell === "7723") logPackLayout();
    return shell;
  }
  // log the data dir layout, to see whether 7723 accepts the imported pack
  function logPackLayout() {
    try {
      const F = frida_java_bridge_default.use("java.io.File");
      const list = (path, depth) => {
        const dir = F.$new(path);
        const kids = dir.listFiles();
        if (kids === null) return [path + " (none)"];
        const out = [];
        for (let i = 0; i < kids.length && out.length < 40; i++) {
          const k = kids[i];
          const name = String(k.getName());
          if (k.isDirectory()) {
            const n = k.listFiles();
            out.push("  ".repeat(depth) + name + "/ " + (n === null ? 0 : n.length));
            if (depth < 1 && name !== "zone") out.push(...list(String(k.getPath()), depth + 1));
          } else out.push("  ".repeat(depth) + name + " " + k.length());
        }
        return out;
      };
      log("pack layout:\n" + list("/storage/emulated/0/Android/data/" + PKG, 0).join("\n"));
      log("prefs: " + list("/data/user/0/" + PKG + "/shared_prefs", 0).join(" | "));
    } catch (e) {
      log("pack layout: " + e);
    }
  }
  function bootstrapJava() {
    if (!frida_java_bridge_default.available || state.javaRegistering || state.disposing || state.lifecycle !== null) return;
    state.javaRegistering = true;
    frida_java_bridge_default.perform(() => {
      try {
        const app = frida_java_bridge_default.use("android.app.ActivityThread").currentApplication();
        if (app === null) return;
        registerUiClasses();
        state.app = frida_java_bridge_default.retain(app);
        const lifecycle = state.uiClasses.lifecycle.$new();
        app.registerActivityLifecycleCallbacks(lifecycle);
        state.lifecycle = frida_java_bridge_default.retain(lifecycle);
        log("activity lifecycle hook registered");
        detectShell();
        findExistingActivity();
        padInput.start();
        crashGuard.armJava();
        checkLastExit();
        setTimeout(() => checkHotUpdate(false), 15e3);
        setTimeout(fetchTexts, 2e4);
        setTimeout(fetchIcon, 22e3);
        // Catch a publish made while the game is running: look again whenever the lobby is up.
        setInterval(() => {
          if (session.phase === "MENU") maybeCheckHot("lobby");
        }, 3e4);
        // In the lobby 15 s with no floating ball: send the log.
        setInterval(() => {
          if (session.phase === "MENU" && state.ball === null) {
            if (!state.noBallSince) state.noBallSince = Date.now();
            else if (Date.now() - state.noBallSince >= 15e3) reportNoUi("lobby");
          } else state.noBallSince = 0;
        }, 5e3);
      } catch (e) {
        log("java init: " + e);
      } finally {
        state.javaRegistering = false;
      }
    });
  }
  function onReadinessChanged() {
    onUi(() => {
      if (state.disposing) return;
      if (!uiAllowed()) {
        if (state.ball !== null) state.ball.setVisibility(frida_java_bridge_default.use("android.view.View").GONE.value);
        setPanelVisible(false);
      } else if (state.ball !== null) {
        state.ball.setVisibility(frida_java_bridge_default.use("android.view.View").VISIBLE.value);
      } else if (state.pendingActivity !== null) {
        const a = state.pendingActivity;
        state.pendingActivity = null;
        showForActivity(a);
      } else findExistingActivity();
    });
  }
  function createLocalNativeRuntime() {
    return {
      now() {
        return Date.now();
      },
      arch() {
        return Process.arch;
      },
      findModule(name) {
        return Process.findModuleByName(name);
      },
      range(address) {
        return Process.findRangeByAddress(address);
      },
      hexBytes(address, n) {
        const bytes = new Uint8Array(address.readByteArray(n));
        let hex = "";
        for (const b of bytes) hex += b.toString(16).padStart(2, "0");
        return hex;
      },
      readPointer(address) {
        return address.readPointer();
      },
      writePointer(address, value) {
        address.writePointer(value);
      },
      nullPointer() {
        return ptr(0);
      },
      readUtf8: readBoundedUtf8,
      createBindings({ load, pcall, toString: toString2, source, menuProbeSource, menuRecoveryProbeSource }) {
        return {
          load: new NativeFunction(load, "int", ["pointer", "pointer", "size_t", "pointer", "pointer"]),
          pcall: new NativeFunction(pcall, "int", ["pointer", "int", "int", "int"]),
          toString: new NativeFunction(toString2, "pointer", ["pointer", "int", "pointer"]),
          fenceBuffer: Memory.allocUtf8String(source),
          menuProbeBuffer: menuProbeSource ? Memory.allocUtf8String(menuProbeSource) : null,
          menuProbeByteLength: menuProbeSource ? menuProbeSource.length : 0,
          menuRecoveryProbeBuffer: menuRecoveryProbeSource ? Memory.allocUtf8String(menuRecoveryProbeSource) : null,
          menuRecoveryProbeByteLength: menuRecoveryProbeSource ? menuRecoveryProbeSource.length : 0,
          chunkName: Memory.allocUtf8String("=wzm_standalone_fence")
        };
      },
      attach(address, callback) {
        return attachAnywhere(address, { onEnter: callback });
      }
    };
  }
  var STALL_MS = 35e3;
  var CDNI_NAMES = ["InitialState", "CacheValidation", "CheckNetworkConnection", "CheckDevNetwork", "FetchingEnvironmentConfig", "RequestManifest", "FetchingManifest", "ManifestOk", "FetchingPreloadManifest", "UpdateFileDb", "RecoverBackupShards", "PrepareDownload", "CalculateUpdateSize", "FreeDiskSpace", "CheckDiskSpace", "QosTest", "StartDownload", "Downloading", "RegisterShards", "DownloadComplete", "FinalizeFileSystemDB", "GarbageCollection", "ExitInstallStage", "EnterFrontEnd", "Idle", "ProcessOptionalDownload", "CheckOptionalProgressRecords", "OptionalDownloading", "Placeholder_0", "WaitUserInput", "UnrecoverablePrompt", "CellularDownloadChecking", "CellularOptionalDownloadChecking", "WaitDevVerifyCache"];
  // content check state machine (libgame+0x5759db8), must pass 10 before the menu; read-only
  function cdniState() {
    try {
      const g = Process.findModuleByName("libgame.so");
      return g ? g.base.add(0x5759db8).readS32() : -1;
    } catch (_) {
      return -1;
    }
  }
  // reason written at step 30 (fatal), libgame+0x575a590; read-only
  function cdniReason() {
    try {
      const g = Process.findModuleByName("libgame.so");
      if (!g || g.base.add(0x5759db8).readS32() !== 30) return "";
      const b = new Uint8Array(g.base.add(0x575a590).readByteArray(64));
      let s = "", ok = 0;
      for (const c of b) {
        if (c === 0) break;
        if (c >= 32 && c < 127) ok++;
        s += c >= 32 && c < 127 ? String.fromCharCode(c) : "?";
      }
      if (ok < 3) s = "raw " + Array.from(b.slice(0, 16), (x) => x.toString(16).padStart(2, "0")).join("");
      return ", reason " + s;
    } catch (_) {
      return "";
    }
  }
  // read-only: after a failed content check, scan anon memory for rejected requests and 403 replies. Async, chunked, max 4 each, 90 s, 1.5 GB
  var cdniDenyStarted = false;
  function cdniDenyScan(why) {
    if (cdniDenyStarted) return;
    cdniDenyStarted = true;
    const t0 = Date.now();
    const pats = ["HTTP/1.1 403", "HTTP/2 403", "AccessDenied", "GET /", "cdni.callofduty.com/"];
    const hexs = pats.map((p) => Array.from(p, (ch) => ch.charCodeAt(0).toString(16).padStart(2, "0")).join(" "));
    const got = pats.map(() => []);
    const seen = new Set();
    let rs = [];
    try {
      rs = Process.enumerateRanges({ protection: "rw-", coalesce: false }).filter((r) => r.size <= 268435456 && (!r.file || !r.file.path || r.file.path.indexOf("[anon") === 0 || r.file.path.indexOf("/dev/ashmem") === 0));
    } catch (e) {
      log("boot: cdni deny: ranges err " + String(e).slice(0, 60));
      return;
    }
    const jobs = [];
    for (const r of rs) for (let j = 0; j < hexs.length; j++) jobs.push([r, j]);
    let k = 0, bytes = 0, nr = 0;
    const full = () => got.every((g) => g.length >= 4);
    const finish = (w) => {
      let n = 0;
      for (const g of got) n += g.length;
      log("boot: cdni deny (" + why + "): " + w + ", " + nr + " ranges, " + Math.round(bytes / 1048576) + " MB, " + (Date.now() - t0) + " ms, " + n + " hits");
      for (let j = 0; j < pats.length; j++) for (let i = 0; i < got[j].length; i++) log("boot: cdni deny " + pats[j] + " " + (i + 1) + ": " + got[j][i]);
    };
    const next = () => {
      if (full()) return finish("full");
      if (Date.now() - t0 > 9e4) return finish("time");
      if (bytes > 1.5e9 * hexs.length) return finish("size");
      if (k >= jobs.length) return finish("done");
      const [r, j] = jobs[k++];
      if (j === 0) nr++;
      bytes += r.size;
      if (got[j].length >= 4) return setTimeout(next, 0);
      try {
        Memory.scan(r.base, r.size, hexs[j], {
          onMatch(addr) {
            try {
              const u = new Uint8Array(addr.sub(64).readByteArray(320));
              let s = "";
              for (const c of u) s += c >= 32 && c < 127 ? String.fromCharCode(c) : "|";
              s = s.split("||").join("|").split("||").join("|");
              if (!seen.has(s) && got[j].length < 4) {
                seen.add(s);
                got[j].push(s.slice(0, 300));
              }
            } catch (_) {
            }
            return got[j].length >= 4 ? "stop" : undefined;
          },
          onError() {
          },
          onComplete() {
            setTimeout(next, 50);
          }
        });
      } catch (_) {
        setTimeout(next, 50);
      }
    };
    log("boot: cdni deny (" + why + "): start, " + rs.length + " ranges");
    setTimeout(next, 0);
  }
  // read-only: URL strings in the download module (inline and via pointers), shows which server the game picked
  var cdniHostLogged = 0;
  function cdniHosts(why) {
    if (cdniHostLogged >= 3) return;
    cdniHostLogged++;
    const out = [];
    const seen = new Set();
    const re = /cdni|http|callofduty|shard|dev\.|prod\./i;
    const ascii = (u, i0) => {
      let s = "";
      for (let i = i0; i < u.length && s.length < 160; i++) {
        const c = u[i];
        if (c < 32 || c >= 127) break;
        s += String.fromCharCode(c);
      }
      return s;
    };
    try {
      const g = Process.findModuleByName("libgame.so");
      if (!g) return;
      const base = g.base.add(0x5759000);
      const u = new Uint8Array(base.readByteArray(0x2000));
      for (let off = 0; off < u.length && out.length < 14; off += 8) {
        const s = ascii(u, off);
        if (s.length >= 8 && re.test(s) && !seen.has(s)) {
          seen.add(s);
          out.push("+" + (0x5759000 + off).toString(16) + " " + s);
          continue;
        }
        try {
          const p = base.add(off).readPointer();
          if (p.isNull() || !Process.findRangeByAddress(p)) continue;
          const v = new Uint8Array(p.readByteArray(160));
          const t = ascii(v, 0);
          if (t.length >= 8 && re.test(t) && !seen.has(t)) {
            seen.add(t);
            out.push("*" + (0x5759000 + off).toString(16) + " " + t);
          }
        } catch (_) {
        }
      }
    } catch (e) {
      out.push("err " + String(e).slice(0, 60));
    }
    log("boot: cdni hosts (" + why + ", content " + cdniState() + "): " + (out.join("; ") || "none"));
  }
  // download URL fix: swap dev for prod in the address book and the saved fallback URLs
  var CDNI_DEV = "dev.cdni.callofduty.com", CDNI_PROD = "prod.cdni.callofduty.com";
  var cdniFixRuns = 0;
  function cdniFix(why) {
    if (cdniFixRuns >= 6) return;
    cdniFixRuns++;
    const out = [];
    try {
      const g = Process.findModuleByName("libgame.so");
      if (g) {
        const slots = [];
        for (let i = 0; i < 5; i++) slots.push(["s" + i, g.base.add(0x598fe18 + 8 + i * 0x400), 0x3f0]);
        slots.push(["b1", g.base.add(0x5991748), 0x3f0], ["b2", g.base.add(0x5991b48), 0x3f0]);
        const seen = [];
        for (const [name, p, cap] of slots) {
          let s = "";
          try { s = p.readCString(200) || ""; } catch (_) { s = "?"; }
          seen.push(name + "=" + (s || "-"));
          if (name[0] === "b" && s.indexOf(CDNI_DEV) >= 0) {
            const t = s.split(CDNI_DEV).join(CDNI_PROD);
            if (t.length < cap) {
              p.writeUtf8String(t);
              out.push(name + " fixed");
            }
          }
        }
        let flag = -1;
        try { flag = g.base.add(0x5991f48).readU8(); } catch (_) {}
        log("cdni fix (" + why + ", content " + cdniState() + "): " + seen.join(" | ") + " | switched " + flag);
      }
    } catch (e) {
      out.push("mem err " + String(e).slice(0, 60));
    }
    try {
      for (const dir of [EXT_FILES, FILES_DIR]) cdniFixDir(dir, out);
    } catch (e) {
      out.push("file err " + String(e).slice(0, 60));
    }
    if (out.length) log("cdni fix (" + why + "): " + out.join("; "));
  }
  function cdniFixDir(dir, out) {
    const opendir = libc("opendir", "pointer", ["pointer"]), readdir = libc("readdir", "pointer", ["pointer"]);
    const closedir = libc("closedir", "int", ["pointer"]), stat = libc("stat", "int", ["pointer", "pointer"]);
    const open = libc("open", "int", ["pointer", "int"]), read = libc("read", "int", ["int", "pointer", "int"]);
    const pwrite = libc("pwrite", "int", ["int", "pointer", "int", "int64"]), close = libc("close", "int", ["int"]);
    if (!opendir || !readdir || !closedir || !stat || !open || !read || !pwrite || !close) return;
    const d = opendir(Memory.allocUtf8String(dir));
    if (d.isNull()) return;
    const st = Memory.alloc(256), names = [];
    let e, n = 0;
    while (!(e = readdir(d)).isNull() && n < 400) {
      n++;
      const name = e.add(19).readCString() || "";
      if (name === "." || name === "..") continue;
      const path = dir + "/" + name;
      if (stat(Memory.allocUtf8String(path), st) !== 0) continue;
      const mode = st.add(16).readU32(), size = st.add(48).readS64().toNumber();
      if ((mode & 61440) === 32768 && size >= 512 && size <= 4096) names.push([name, size]);
    }
    closedir(d);
    const dev = Array.from(CDNI_DEV, (c) => c.charCodeAt(0));
    for (const [name, size] of names) {
      const path = Memory.allocUtf8String(dir + "/" + name);
      const h = open(path, 2);
      if (h < 0) continue;
      const buf = Memory.alloc(size), k = read(h, buf, size);
      const u = k > 0 ? new Uint8Array(buf.readByteArray(k)) : new Uint8Array(0);
      let hits = 0;
      for (let i = 0; i + dev.length <= u.length; i++) {
        let m = true;
        for (let j = 0; j < dev.length && m; j++) m = u[i + j] === dev[j];
        if (!m) continue;
        let a = i, b = i;
        while (a > 0 && u[a - 1] >= 32 && u[a - 1] < 127) a--;
        while (b < u.length && u[b] >= 32 && u[b] < 127) b++;
        let room = b;
        while (room < u.length && u[room] === 0) room++;
        let s = "";
        for (let x = a; x < b; x++) s += String.fromCharCode(u[x]);
        const t = s.split(CDNI_DEV).join(CDNI_PROD);
        out.push(name + "@" + a.toString(16) + " " + s.slice(0, 80) + " room " + (room - a));
        if (a + t.length < room) {
          const w = Memory.alloc(t.length + 1);
          w.writeUtf8String(t);
          if (pwrite(h, w, t.length + 1, a) === t.length + 1) hits++;
        }
        i = b;
      }
      close(h);
      if (hits) out.push(name + " fixed " + hits);
    }
  }
  // read-only: bot difficulty source, skills, idle bots
  var botProbe = { hooked: false, n: 0, dumped: {}, fields: null, off: -1, prev: null, idle: {}, logs: 0, t0: 0, last: 0 };
  function botLog(s) {
    if (botProbe.logs++ < 300) log("botprobe " + s);
  }
  function botFields(g) {
    if (botProbe.fields) return botProbe.fields;
    const out = [], t = g.base.add(0x7489490);
    for (let i = 0; i < 400; i++) {
      const e = t.add(i * 0x18), p = e.readPointer();
      if (p.isNull()) break;
      const nm = p.readCString(64);
      if (!nm) break;
      out.push({ nm, off: e.add(8).readU32(), mask: e.add(12).readU32() });
    }
    if (out.length) botProbe.fields = out;
    return out;
  }
  function botDump(g, ai, tag) {
    try {
      const f = botFields(g), base = ai.add(0xb258), ext = ai.add(0xc170);
      const parts = f.map((x) => {
        let v;
        if (x.off === 0xf18) v = (ext.readU32() & x.mask) ? 1 : 0;
        else if (x.off === 0x103c) v = ext.add(0x124).readS32();
        else v = Math.round(base.add(x.off).readFloat() * 1000) / 1000;
        return x.nm + "=" + v;
      });
      let line = "";
      let k = 0;
      for (const p of parts) {
        if (line.length + p.length > 760) {
          botLog("dump " + tag + " #" + k++ + " " + line);
          line = "";
        }
        line += (line ? "," : "") + p;
      }
      if (line) botLog("dump " + tag + " #" + k + " " + line);
    } catch (e) {
      botLog("dump err " + String(e).slice(0, 80));
    }
  }
  function botHook(g) {
    botProbe.hooked = true;
    const at = (n) => g.base.add(n);
    try {
      if (at(0x26b3874).readU32() !== 0x2a1903e1) throw Error("site A " + at(0x26b3874).readU32().toString(16));
      Interceptor.attach(at(0x26b3874), function () {
        const c = this.context, ai = c.x0, d = c.x25.toInt32() & 0xff;
        let m = "";
        try {
          const pm = c.x21.add(0x20f8).readPointer().add(c.x23.toInt32() * 0x240);
          m = " pm8c=" + pm.add(0x8c).readS32() + " pm1f2=" + pm.add(0x1f2).readU8() + " pmc6=" + pm.add(0xc6).readU8();
        } catch (_) {}
        botProbe.n++;
        if (botProbe.n <= 40 || botProbe.n % 100 === 0)
          botLog("reset#" + botProbe.n + " idx=" + c.x23.toInt32() + " diff=" + d + " was=" + ai.add(0xb258).readU8() + m);
        const key = "r" + d;
        if (!botProbe.dumped[key]) {
          botProbe.dumped[key] = true;
          setTimeout(() => botDump(g, ai, "diff" + d), 60);
        }
      });
      if (at(0x26ab608).readU32() !== 0xaa1403e0) throw Error("site B");
      Interceptor.attach(at(0x26ab608), function () {
        botProbe.gsc = (botProbe.gsc || 0) + 1;
      });
      if (at(0x265e5b4).readU32() !== 0xf0027148) throw Error("site C " + at(0x265e5b4).readU32().toString(16));
      Interceptor.attach(at(0x265e5b4), {
        onEnter(a) {
          let s = "?";
          try {
            s = (a[0].readCString(48) || "").replace(/[^\x20-\x7e].*$/, "");
          } catch (_) {}
          const m = botProbe.names || (botProbe.names = {});
          m[s] = (m[s] || 0) + 1;
          if (m[s] === 1) botLog("gsc difficulty name " + JSON.stringify(s));
          const w = globalThis.__wzmWantDiff, nm = ["recruit", "regular", "hardened", "veteran"][w];
          if (!nm || s === nm || !/^(recruit|regular|hardened|veteran)$/.test(s)) return;
          if (botProbe.diffPtr === undefined) {
            const names = [];
            for (let i = 0; i < 5; i++) {
              try { names.push(at(0x7489410 + i * 8).readPointer().readCString(24)); } catch (_) { names.push("?"); }
            }
            botProbe.diffPtr = Memory.allocUtf8String(nm);
            botLog("gsc difficulty table " + JSON.stringify(names) + " target " + nm);
          }
          if (botProbe.diffPtr) {
            a[0] = botProbe.diffPtr;
            botProbe.swap = (botProbe.swap || 0) + 1;
          }
        }
      });
      botLog("hooks on");
    } catch (e) {
      botLog("hook err " + String(e).slice(0, 80));
    }
  }
  function botSnap(g) {
    const cap = Math.min(g.base.add(0x54cafa8).readPointer().readS32(), 20), arr = g.base.add(0x54cafb0).readPointer();
    const gs = g.base.add(0x54bfb78).readPointer().readPointer(), rows = [];
    for (let i = 0; i < cap; i++) {
      const c = arr.add(i * 8).readPointer();
      if (c.isNull() || c.add(8).readU8() !== 7) continue;
      const gc = gs.add(i * 0x31270);
      rows.push({ slot: i, flag: c.add(0xb668).readU32(), ai: c.add(0x6c0).readPointer(), team: gc.add(0x7f20).readU8(), buf: new Float32Array(gc.readByteArray(0x800)) });
    }
    return rows;
  }
  function botPickOrigin(a, b) {
    let best = -1, score = 0;
    const cands = [];
    for (let o = 0; o + 12 <= 0x800; o += 4) {
      let ok = 0, moved = 0, n = 0;
      for (const r of b) {
        const p = a.find((x) => x.slot === r.slot);
        if (!p) continue;
        n++;
        const i = o / 4, v = [r.buf[i], r.buf[i + 1], r.buf[i + 2]], w = [p.buf[i], p.buf[i + 1], p.buf[i + 2]];
        if (!v.every((x) => isFinite(x) && Math.abs(x) < 1e5) || v.every((x) => x === 0)) continue;
        if (!v.some((x) => Math.abs(x) > 50)) continue;
        ok++;
        const d = Math.hypot(v[0] - w[0], v[1] - w[1], v[2] - w[2]);
        if (d > 1 && d < 1500) moved++;
      }
      if (!n) continue;
      const s = ok / n + moved / n;
      if (ok / n >= 0.8 && moved / n >= 0.25) cands.push([o, s]);
      if (ok / n >= 0.8 && moved / n >= 0.25 && s > score) {
        score = s;
        best = o;
      }
    }
    cands.sort((x, y) => y[1] - x[1]);
    botLog("origin pick " + (best < 0 ? "none" : "+" + best.toString(16)) + " top " + cands.slice(0, 6).map((x) => "+" + x[0].toString(16) + ":" + x[1].toFixed(2)).join(","));
    return best;
  }
  function botProbeTick() {
    try {
      if (typeof session === "undefined") return;
      if (session.phase !== "PLAYING") {
        botProbe.prev = null;
        botProbe.t0 = 0;
        return;
      }
      const g = Process.findModuleByName("libgame.so");
      if (!g) return;
      if (!botProbe.hooked) botHook(g);
      const now = Date.now();
      if (!botProbe.t0) botProbe.t0 = now;
      if (now - botProbe.t0 < 15e3) return;
      const rows = botSnap(g);
      if (!botProbe.dumped.v) {
        const vet = rows.find((r) => r.flag === 2 && !r.ai.isNull() && r.ai.add(0xb258).readU8() === 3);
        if (vet) {
          botProbe.dumped.v = true;
          botLog("fields " + botFields(g).length);
          botDump(g, vet.ai, "veteran");
        }
      }
      if (botProbe.off < 0) {
        if (botProbe.prev) botProbe.off = botPickOrigin(botProbe.prev, rows);
        botProbe.prev = rows;
        if (botProbe.off < 0) return;
      }
      const i = botProbe.off / 4;
      for (const r of rows) {
        if (r.flag !== 2) continue;
        const pos = [r.buf[i], r.buf[i + 1], r.buf[i + 2]];
        const st = botProbe.idle[r.slot] || (botProbe.idle[r.slot] = { pos, since: now, on: false });
        const d = Math.hypot(pos[0] - st.pos[0], pos[1] - st.pos[1], pos[2] - st.pos[2]);
        if (d > 24) {
          if (st.on) botLog("idle end slot " + r.slot + " team " + r.team + " after " + Math.round((now - st.since) / 1e3) + "s");
          st.pos = pos;
          st.since = now;
          st.on = false;
        } else if (!st.on && now - st.since >= 8e3) {
          st.on = true;
          botLog("idle slot " + r.slot + " team " + r.team + " diff " + r.ai.add(0xb258).readU8() + " raw " + Array.from(r.buf.slice(0x10, 0x16)).map((x) => Math.round(x)).join("/"));
        }
      }
      if (now - botProbe.last >= 60e3) {
        botProbe.last = now;
        const on = rows.filter((r) => r.flag === 2 && botProbe.idle[r.slot] && botProbe.idle[r.slot].on);
        botLog("idle now " + on.length + " (team1 " + on.filter((r) => r.team === 1).length + ", team2 " + on.filter((r) => r.team === 2).length + ") resets " + botProbe.n + " gsc " + (botProbe.gsc || 0) + " swap " + (botProbe.swap || 0) + " names " + JSON.stringify(botProbe.names || {}));
      }
    } catch (e) {
      botLog("tick err " + String(e).slice(0, 80));
    }
  }
  setInterval(botProbeTick, 2e3);

  // raw keymap files, used to restore their encoding
  var kmDumped = false, kmTimer = null;
  function kmDump() {
    if (kmDumped || typeof session === "undefined" || session.phase !== "MENU") return;
    kmDumped = true;
    if (kmTimer !== null) clearInterval(kmTimer);
    onJavaThread(() => {
      try {
        const F = J.use("java.io.File"), enc = J.use("java.util.Base64").getEncoder(), Files = J.use("java.nio.file.Files");
        const dirs = F.$new("/sdcard/Android/data/" + PKG + "/files/Library/SaveGame").listFiles();
        if (dirs === null) return log("keymap raw: no SaveGame");
        for (let i = 0; i < dirs.length; i++) {
          const d = dirs[i];
          if (!d.isDirectory()) continue;
          const fl = d.listFiles();
          if (fl === null) continue;
          for (let k = 0; k < fl.length; k++) {
            const f = fl[k], name = String(f.getName());
            if (!/^(default_auto|custom_presets_config|local_presets_config|controller)\.json$/.test(name) || f.length() > 65536) continue;
            const s = String(enc.encodeToString(Files.readAllBytes(f.toPath())));
            const tag = d.getName() + "/" + name;
            log("keymap raw " + tag + " len " + f.length() + " mtime " + f.lastModified());
            for (let x = 0; x < s.length; x += 760) log("keymap b64 " + tag + " +" + x + " " + s.slice(x, x + 760));
          }
        }
      } catch (e) {
        log("keymap raw err " + String(e).slice(0, 120));
      }
    });
  }
  if (TEST_FLOW) kmTimer = setInterval(kmDump, 15e3);
  var stallStageAt = 0, hangProbed = false;
  var hookInstalledAt = 0;
  var stallStage = "";
  var storageChecked = false;
  // read-only: bytes in/out per open TCP connection and time since last receive
  function tcpTraffic() {
    const out = [];
    try {
      const gso = new NativeFunction(Module.findGlobalExportByName("getsockopt"), "int", ["int", "int", "int", "pointer", "pointer"]);
      const gpn = new NativeFunction(Module.findGlobalExportByName("getpeername"), "int", ["int", "pointer", "pointer"]);
      const info = Memory.alloc(256), il = Memory.alloc(4), sa = Memory.alloc(128), sl = Memory.alloc(4);
      for (let fd = 3; fd < 2048 && out.length < 12; fd++) {
        il.writeU32(256);
        if (gso(fd, 6, 11, info, il) !== 0 || info.readU8() !== 1) continue;
        sl.writeU32(128);
        if (gpn(fd, sa, sl) !== 0) continue;
        const fam = sa.readU16(), port = sa.add(2).readU8() << 8 | sa.add(3).readU8();
        let ip = "?";
        if (fam === 2) ip = [0, 1, 2, 3].map((i) => sa.add(4 + i).readU8()).join(".");
        else if (fam === 10) {
          const b = [];
          for (let i = 0; i < 16; i++) b.push(sa.add(8 + i).readU8());
          ip = b.slice(0, 12).join(",") === "0,0,0,0,0,0,0,0,0,0,255,255" ? b.slice(12).join(".") : b.map((x) => x.toString(16).padStart(2, "0")).join("").replace(/(.{4})/g, "$1:").slice(0, -1);
        }
        let s = ip + ":" + port;
        if (il.readU32() >= 136) s += " rx " + Math.round(info.add(128).readU64().toNumber() / 1024) + "K tx " + Math.round(info.add(120).readU64().toNumber() / 1024) + "K idle " + Math.round(info.add(52).readU32() / 1e3) + "s retr " + info.add(100).readU32();
        out.push(s);
      }
    } catch (e) {
      out.push("err " + e);
    }
    return out.length ? out.join(", ") : "no tcp";
  }
  function freeStorageGB() {
    const buf = Memory.alloc(128);
    const fn = new NativeFunction(Module.getGlobalExportByName("statvfs"), "int", ["pointer", "pointer"]);
    if (fn(Memory.allocUtf8String("/storage/emulated/0"), buf) !== 0) return -1;
    return buf.readU64().toNumber() * buf.add(32).readU64().toNumber() / 1073741824;
  }
  // boot stall: record where each game thread sits
  // bytes written by this process (wchar in /proc/self/io), -1 if unreadable
  function procCpuMs() {
    try {
      const s = File.readAllText("/proc/self/stat");
      const f = s.slice(s.lastIndexOf(")") + 2).split(" ");
      return (parseInt(f[11], 10) + parseInt(f[12], 10)) * 10;
    } catch (_) {
      return -1;
    }
  }
  function procWriteBytes() {
    try {
      const m = /wchar:\s*(\d+)/.exec(File.readAllText("/proc/self/io"));
      return m ? parseInt(m[1], 10) : -1;
    } catch (_) {
      return -1;
    }
  }
  // on a stall, sample running threads outside libgame to tell spinning from working
  var busySampled = false;
  function sampleBusyThreads(why) {
    if (busySampled) return;
    busySampled = true;
    const seen = {};
    let round = 0;
    const tick = () => {
      round++;
      try {
        for (const t of Process.enumerateThreads()) {
          if (t.state !== "running") continue;
          const m = Process.findModuleByAddress(t.context.pc);
          if (m === null || m.name === "libgame.so") continue;
          const key = (t.name || t.id) + "";
          (seen[key] = seen[key] || []).push(symAt(m, t.context.pc));
        }
      } catch (e) {
        log("busy sample: " + e);
        return;
      }
      if (round < 5) {
        setTimeout(tick, 400);
        return;
      }
      const lines = Object.keys(seen).slice(0, 20).map((k) => k + " " + seen[k].length + "/5: " + seen[k].join(" "));
      log("busy threads (" + why + ", " + lines.length + "):" + (lines.length ? "" : " none"));
      for (const l of lines) log("  " + l);
    };
    tick();
  }
  var stuckDumps = 0;
  // stack of another thread: copy the stack once, then pick return addresses. Gadget FUZZY scans live stacks and crashes if the thread exits
  function peerFrames(t, n) {
    const out = [t.context.lr];
    let buf;
    try {
      buf = t.context.sp.readByteArray(16384);
    } catch (_) {
      return out;
    }
    const dv = new DataView(buf);
    for (let i = 0; i + 8 <= buf.byteLength && out.length < n; i += 8) {
      const hi = dv.getUint32(i + 4, true);
      if (hi === 0 || hi > 0xff) continue;
      const p = ptr(hi).shl(32).or(dv.getUint32(i, true));
      if (Process.findModuleByAddress(p) === null) continue;
      try {
        const ins = p.sub(4).readU32();
        if ((ins & 0xfc000000) >>> 0 === 0x94000000 || (ins & 0xfffffc1f) >>> 0 === 0xd63f0000) out.push(p);
      } catch (_) {
      }
    }
    return out;
  }
  // boot stall evidence: main thread alive, fg/bg, game window state, content check step; read-only
  function windowProbe(why) {
    let main = false;
    try {
      main = Process.enumerateThreads().some((t) => t.name === "WZM_Main");
    } catch (_) {
    }
    const head = "window probe (" + why + "): main " + main + ", content " + cdniState() + cdniReason();
    if (cdniState() === 4 || cdniState() === 30) {
      cdniHosts("probe " + why);
      cdniDenyScan("probe " + why);
    }
    if (!frida_java_bridge_default.available) {
      log(head + ", no java");
      return;
    }
    frida_java_bridge_default.perform(() => {
      const parts = [];
      try {
        const info = frida_java_bridge_default.use("android.app.ActivityManager$RunningAppProcessInfo").$new();
        frida_java_bridge_default.use("android.app.ActivityManager").getMyMemoryState(info);
        parts.push("importance " + info.importance.value);
      } catch (e) {
        parts.push("importance ?");
      }
      try {
        frida_java_bridge_default.choose(GAME_ACTIVITY, {
          onMatch(a) {
            let s = "activity finishing " + a.isFinishing() + " focus " + a.hasWindowFocus();
            try {
              s += " resumed " + a.mResumed.value + " stopped " + a.mStopped.value;
            } catch (_) {
            }
            try {
              const v = a.getWindow().peekDecorView();
              s += v === null ? " decor none" : " attached " + v.isAttachedToWindow() + " vis " + v.getWindowVisibility() + " " + v.getWidth() + "x" + v.getHeight();
            } catch (_) {
            }
            parts.push(s);
          },
          onComplete() {
          }
        });
      } catch (e) {
        parts.push("activity " + e);
      }
      log(head + ", " + (parts.join(", ") || "no activity"));
    });
  }
  function dumpStuckThreads(why) {
    if (stuckDumps >= (TEST ? 8 : 2)) return;
    stuckDumps++;
    try {
      const g = Process.findModuleByName("libgame.so");
      const lo = g ? g.base : null, hi = g ? g.base.add(g.size) : null;
      const at = (p) => {
        try {
          if (lo && p.compare(lo) >= 0 && p.compare(hi) < 0) return "g+" + p.sub(lo).toString(16);
          const m = Process.findModuleByAddress(p);
          return symAt(m, p);
        } catch (_) {
          return "?";
        }
      };
      const lines = [];
      for (const t of Process.enumerateThreads()) {
        let bt = [];
        try {
          bt = peerFrames(t, 16);
        } catch (_) {
        }
        const pc = at(t.context.pc), fr = bt.map(at);
        const key = t.id === Process.id || /WZM_Main|Present|RenderThread/.test(t.name || "");
        if (!key && !(pc + fr.join(" ")).includes("g+")) continue;
        if (t.id === Process.id) t.name = "main";
        lines.push((t.name || t.id) + " " + t.state + " pc " + pc + " | " + fr.join(" "));
        if (lines.length >= 40) break;
      }
      log("stuck threads (" + why + ", " + lines.length + "):");
      for (const l of lines) log("  " + l);
    } catch (e) {
      log("stuck threads: " + e);
    }
  }
  function symAt(m, p) {
    if (!m) return p.toString();
    const base = m.name.replace(/\.so$/, "") + "+" + p.sub(m.base).toString(16);
    if (!/^lib(c|netd_client|ssl|crypto|curl)/.test(m.name)) return base;
    try {
      const n = DebugSymbol.fromAddress(p).name;
      return n ? base + "(" + n + ")" : base;
    } catch (_) {
      return base;
    }
  }
  // TCP connections of this process: fd state peer
  function netSnapshot() {
    const out = [];
    try {
      const gso = new NativeFunction(Module.findGlobalExportByName("getsockopt"), "int", ["int", "int", "int", "pointer", "pointer"]);
      const gpn = new NativeFunction(Module.findGlobalExportByName("getpeername"), "int", ["int", "pointer", "pointer"]);
      const info = Memory.alloc(256), il = Memory.alloc(4), sa = Memory.alloc(128), sl = Memory.alloc(4);
      const ST = ["?", "EST", "SYN_SENT", "SYN_RECV", "FIN_WAIT1", "FIN_WAIT2", "TIME_WAIT", "CLOSE", "CLOSE_WAIT", "LAST_ACK", "LISTEN", "CLOSING"];
      for (let fd = 3; fd < 2048 && out.length < 40; fd++) {
        il.writeU32(256);
        if (gso(fd, 6, 11, info, il) !== 0) continue;
        const st = ST[info.readU8()] || String(info.readU8());
        sl.writeU32(128);
        let peer = "-";
        if (gpn(fd, sa, sl) === 0) {
          const fam = sa.readU16(), port = sa.add(2).readU8() << 8 | sa.add(3).readU8();
          if (fam === 2) peer = [0, 1, 2, 3].map((i) => sa.add(4 + i).readU8()).join(".") + ":" + port;
          else if (fam === 10) {
            const b = [];
            for (let i = 0; i < 16; i++) b.push(sa.add(8 + i).readU8());
            peer = (b.slice(0, 12).join(",") === "0,0,0,0,0,0,0,0,0,0,255,255" ? b.slice(12).join(".") : b.map((x) => x.toString(16).padStart(2, "0")).join("").replace(/(.{4})/g, "$1:").slice(0, -1)) + ":" + port;
          }
        }
        out.push(fd + " " + st + " " + peer);
      }
    } catch (e) {
      out.push("err " + e);
    }
    return out.length ? out.join(", ") : "none";
  }
  var LUA_BOOT_STALL = "local o={}\nlocal W=rawget(_G,'_WZM')\nif not W then return 'stall: no _WZM' end\no[#o+1]='play='..tostring(W.play)..' groups='..tostring(W.n)..' err='..tostring(W.playerr)\nif W.keep then\n local p={}\n for f in pairs(W.keep) do p[#p+1]=tostring(f._name)..'='..tostring(f._state) end\n o[#o+1]='fences '..table.concat(p,',')\nend\nlocal L=rawget(_G,'LUI')\nif L and type(L.FlowManager)=='table' then\n for k,v in pairs(L.FlowManager) do\n  if type(v)=='table' and #v>0 then\n   local top=v[#v]\n   local nm=type(top)=='table' and (top.name or top.menuName or top.id) or top\n   o[#o+1]='FM.'..tostring(k)..'#'..#v..' top='..tostring(nm)\n  end\n end\nend\nif L and L.primaryRoot then\n local ids,n={},0\n local function walk(e,d)\n  if n>=300 or d>8 then return end\n  n=n+1\n  if d<=5 and #ids<45 then ids[#ids+1]=d..':'..tostring(e.id) end\n  local ok,c=pcall(e.getFirstChild,e)\n  while ok and c do walk(c,d+1) ok,c=pcall(c.getNextSibling,c) end\n end\n pcall(walk,L.primaryRoot,0)\n o[#o+1]='tree '..n..' '..table.concat(ids,' ')\nend\nlocal s=table.concat(o,' | ')\nreturn #s>1800 and s:sub(1,1800) or s";
  function askStallLua() {
    const buf = Memory.allocUtf8String(LUA_BOOT_STALL);
    bootOneShot = {
      buf,
      len: LUA_BOOT_STALL.length,
      done: (r) => {
        log("stall lua: " + (r.ok ? r.text : "load " + r.loadCode + " pcall " + r.pcallCode + " " + (r.text || r.error || "")));
        setTimeout(() => log("stall net: tcp " + netSnapshot()), 0);
      }
    };
  }
  var LUA_FENCES_SETTLED = "local W=rawget(_G,'_WZM')\nif not W or not W.keep or (W.n or 0)==0 then return 'pending: no groups' end\nlocal n,p=0,{}\nfor f in pairs(W.keep) do\n n=n+1\n local ok,s=pcall(f.State,f) if not ok then s=f._state end\n if s~=0 then p[#p+1]=tostring(f._name)..'='..tostring(s) end\nend\nif #p==0 then return 'settled '..n end\nreturn 'pending '..#p..'/'..n..': '..table.concat(p,','):sub(1,300)";
  var HANG_STAGES = ["WAIT_LUI_FRAME", "FENCE_PENDING", "WAIT_MAINMENU_PLAY_BUTTON", "LUI_ACTIVE_OUTSIDE_MAINMENU"];
  // any pre-menu phase stuck over 20 s: snapshot all threads and the mode switch handshake (read-only, once per process)
  function hangProbe() {
    hangProbed = true;
    try {
      const g = Process.findModuleByName("libgame.so");
      if (g === null) return;
      const lo = g.base, hi = g.base.add(g.size);
      const at = (p) => {
        try {
          if (p.compare(lo) >= 0 && p.compare(hi) < 0) return "g+" + p.sub(lo).toString(16);
          const m = Process.findModuleByAddress(p);
          return symAt(m, p);
        } catch (_) {
          return "?";
        }
      };
      const rd = (off, kind) => {
        try {
          const p = g.base.add(off);
          return kind === "u8" ? p.readU8() : kind === "s32" ? p.readS32() : p.readPointer().toString();
        } catch (e) {
          return "?";
        }
      };
      let obj = "?";
      try {
        const o = g.base.add(0xcdcd770).readPointer();
        obj = o.isNull() ? "null" : "+1c=" + o.add(0x1c).readS32();
      } catch (_) {
      }
      log("hang probe: stage " + state.bootStage + ", kind " + rd(0xcdcd768, "u8") + ", sub " + rd(0xcdcd770, "p") + " (" + obj + "), req " + rd(0xcdcd778, "u8") + ", mode cur " + rd(0xc115ea8, "s32") + " want " + rd(0xc115eb0, "s32"));
      const lines = [];
      for (const t of Process.enumerateThreads()) {
        let fr = [];
        try {
          fr = peerFrames(t, 24).map(at);
        } catch (_) {
        }
        const pc = at(t.context.pc);
        const name = t.id === Process.id ? "main" : t.name || String(t.id);
        if (!(pc + fr.join(" ")).includes("g+") && !/^(main|WZM|Render|Present)/.test(name)) continue;
        lines.push(name + " " + t.state + " pc " + pc + " | " + fr.join(" "));
      }
      for (let i = 0; i < lines.length; i += 6) log("hang probe threads " + (i / 6 + 1) + ":\n" + lines.slice(i, i + 6).join("\n"));
      flushLog();
    } catch (e) {
      log("hang probe: " + e);
    }
  }
  // lobby fps: refresh rate the game asks for + 10 s main thread sampling, to find who caps it (test channel, once per process)
  var lobbyFpsDone = false;
  function lobbyFpsProbe() {
    if (lobbyFpsDone || session.phase !== "MENU" || !frida_java_bridge_default.available) return;
    lobbyFpsDone = true;
    frida_java_bridge_default.perform(() => {
      try {
        const S = frida_java_bridge_default.use("android.view.Surface");
        for (const ov of S.setFrameRate.overloads) {
          ov.implementation = function(...args) {
            log("fps probe: Surface.setFrameRate(" + args.slice(0, 3).join(", ") + ") phase " + session.phase);
            return ov.call(this, ...args);
          };
        }
      } catch (e) {
        log("fps probe: " + e);
      }
    });
    const hist = {};
    let n = 0;
    const iv = setInterval(() => {
      try {
        const g = Process.findModuleByName("libgame.so");
        for (const t of Process.enumerateThreads()) {
          if (t.name !== "WZM_Main") continue;
          const k = peerFrames(t, 3).map((p) => {
            if (g && p.compare(g.base) >= 0 && p.compare(g.base.add(g.size)) < 0) return "g+" + p.sub(g.base).toString(16);
            const m = Process.findModuleByAddress(p);
            return m ? m.name.replace(/\.so$/, "") + "+" + p.sub(m.base).toString(16) : "?";
          }).join(" ");
          hist[k] = (hist[k] || 0) + 1;
        }
      } catch (_) {
      }
      if (++n < 10 && session.phase === "MENU") return;
      clearInterval(iv);
      const top = Object.entries(hist).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => v + "x " + k);
      log("fps probe: lobby main thread " + n + " samples: " + top.join(" ; "));
      try {
        const g = Process.getModuleByName("libgame.so"), cap = g.base.add(0x54d7150).readPointer();
        const skip = g.base.add(0xbeaede8).readPointer();
        log("fps probe: lobby cap used " + g.base.add(0x56268c8).readS32() + ", config cap " + (cap.isNull() ? "null" : cap.readS32()) + ", sleep skip " + (skip.isNull() ? "null" : skip.add(0x28).readU8()));
      } catch (e) {
        log("fps probe cap: " + e);
      }
    }, 1e3);
  }
  // gamepad: counters only, did buttons/sticks reach the game and did it take them (CModule, no JS)
  var PAD_JNI = [
    ["key", "onKeyDownNative", "(JLandroid/view/KeyEvent;)Z", 0x5495db8],
    ["key", "onKeyUpNative", "(JLandroid/view/KeyEvent;)Z", 0x5495dd0],
    ["motion", "onTouchEventNative", "(JLandroid/view/MotionEvent;IIIIIJJIIIIIIFF)Z", 0x5495da0]
  ];
  var PAD_C = `#include <gum/guminterceptor.h>
extern volatile gint64 wzm_pc[8];
typedef gpointer (*ObjClassFn) (gpointer, gpointer);
typedef gpointer (*MethodIdFn) (gpointer, gpointer, const char *, const char *);
typedef gint (*CallIntFn) (gpointer, gpointer, gpointer, ...);
typedef void (*DelRefFn) (gpointer, gpointer);
typedef guint8 (*ExcCheckFn) (gpointer);
typedef void (*ExcClearFn) (gpointer);
static gint key_source (gpointer env, gpointer ev) {
  gpointer * fn = *(gpointer **) env;
  if (ev == NULL) return -1;
  if (wzm_pc[6] == 0) {
    gpointer cls = ((ObjClassFn) fn[31]) (env, ev);
    gpointer mid = cls != NULL ? ((MethodIdFn) fn[33]) (env, cls, "getSource", "()I") : NULL;
    if (((ExcCheckFn) fn[228]) (env)) { ((ExcClearFn) fn[17]) (env); mid = NULL; }
    if (cls != NULL) ((DelRefFn) fn[23]) (env, cls);
    wzm_pc[7] = (gint64) (gsize) mid;
    wzm_pc[6] = mid != NULL ? 1 : -1;
  }
  if (wzm_pc[6] != 1) return -1;
  gint s = ((CallIntFn) fn[49]) (env, ev, (gpointer) (gsize) wzm_pc[7]);
  if (((ExcCheckFn) fn[228]) (env)) { ((ExcClearFn) fn[17]) (env); return -1; }
  return s;
}
static gboolean is_stick (gint s) { return (s & 0x1000010) == 0x1000010; }
static gboolean is_pad (gint s) { return (s & 0x401) == 0x401 || is_stick (s); }
void key_enter (GumInvocationContext * ic) {
  gint * slot = GUM_IC_GET_INVOCATION_DATA (ic, gint);
  gint s = key_source (gum_invocation_context_get_nth_argument (ic, 0), gum_invocation_context_get_nth_argument (ic, 3));
  *slot = (s >= 0 && is_pad (s)) ? 0 : -1;
  if (*slot == 0) wzm_pc[0]++;
}
void key_leave (GumInvocationContext * ic) {
  gint * slot = GUM_IC_GET_INVOCATION_DATA (ic, gint);
  if (*slot == 0 && ((gsize) gum_invocation_context_get_return_value (ic) & 0xff) != 0) wzm_pc[1]++;
}
void motion_enter (GumInvocationContext * ic) {
  gint * slot = GUM_IC_GET_INVOCATION_DATA (ic, gint);
  *slot = is_stick ((gint) (gsize) gum_invocation_context_get_nth_argument (ic, 7)) ? 2 : 4;
  wzm_pc[*slot]++;
}
void motion_leave (GumInvocationContext * ic) {
  gint * slot = GUM_IC_GET_INVOCATION_DATA (ic, gint);
  if (((gsize) gum_invocation_context_get_return_value (ic) & 0xff) != 0) wzm_pc[*slot + 1]++;
}
`;
  var padProbe = { state: "idle", cells: null, cm: null, prev: null, quiet: 0 };
  function padJni(mod, name, sig, slotOff) {
    const end = mod.base.add(mod.size);
    const slot = mod.base.add(slotOff);
    try {
      if (slot.readPointer().readCString() === name && slot.add(8).readPointer().readCString() === sig) {
        let fn = slot.add(16).readPointer();
        const ins = Instruction.parse(fn);
        if (ins.mnemonic === "b") fn = ptr(ins.opStr.replace("#", ""));
        if (fn.compare(mod.base) >= 0 && fn.compare(end) < 0) return fn;
      }
    } catch (_) {
    }
    throw new Error(name + " not at its registry slot");
  }
  function padProbeKick() {
    if (padProbe.state !== "idle") return;
    padProbe.state = "arming";
    try {
      const mod = Process.getModuleByName("libgame.so");
      const fns = PAD_JNI.map(([k, name, sig, off]) => [k, padJni(mod, name, sig, off)]);
      padProbe.cells = Memory.alloc(64);
      for (let i = 0; i < 8; i++) padProbe.cells.add(i * 8).writeS64(0);
      padProbe.cm = new CModule(PAD_C, { wzm_pc: padProbe.cells });
      frida_java_bridge_default.scheduleOnMainThread(() => {
        try {
          for (const [k, fn] of fns) Interceptor.attach(fn, k === "key" ? { onEnter: padProbe.cm.key_enter, onLeave: padProbe.cm.key_leave } : { onEnter: padProbe.cm.motion_enter, onLeave: padProbe.cm.motion_leave });
          padProbe.state = "on";
          log("pad probe: on");
          setInterval(padProbeTick, 1e4);
        } catch (e) {
          padProbe.state = "off";
          log("pad probe: " + e);
        }
      });
    } catch (e) {
      padProbe.state = "off";
      log("pad probe: " + e);
    }
  }
  function padProbeTick() {
    const cur = [];
    for (let i = 0; i < 6; i++) cur.push(Number(padProbe.cells.add(i * 8).readS64()));
    const prev = padProbe.prev || [0, 0, 0, 0, 0, 0];
    padProbe.prev = cur;
    const d = cur.map((v, i) => v - prev[i]);
    if (d[0] + d[2] === 0 && ++padProbe.quiet % 6 !== 0) return;
    padProbe.quiet = 0;
    const hint = d[0] > 0 && d[1] === 0 ? ", game refused pad keys" : d[2] > 0 && d[3] === 0 ? ", game refused sticks" : "";
    log("pad probe: keys " + d[0] + "/" + d[1] + ", sticks " + d[2] + "/" + d[3] + ", touch " + d[4] + "/" + d[5] + " (in/taken), phase " + session.phase + hint);
  }
  function stallWatchdog() {
    if (state.everReady) {
      if (state.stallCountCleared !== true) {
        state.stallCountCleared = true;
        storage.write("wzm_stall_count", "0");
      }
      return;
    }
    const st = state.bootStage;
    // unpacking the data pack or sitting on the start page: check space once, no upload, no restart
    if (st === "WAIT_LIBGAME") {
      state.unpackSeenAt = Date.now();
      if (!storageChecked && state.bootStartedAt && Date.now() - state.bootStartedAt > 6e4 && storage.read("wzm_launcher_ui") !== "1") {
        storageChecked = true;
        try {
          const gb = freeStorageGB();
          log("unpacking, free storage " + gb.toFixed(1) + " GB");
          if (gb >= 0 && gb < 4) bootToast(trf("Only {1} GB of storage left. Unpacking the data pack will fail. Free up 15 GB or more, then open the game again.", gb.toFixed(1)));
        } catch (e) {
          log("storage check: " + e);
        }
      }
      return;
    }
    // restart the timer when moving from engine wait to hooking
    if (st !== stallStage) {
      if (stallStage === "WAIT_ENGINE" && hookInstalledAt > 0) hookInstalledAt = 0;
      stallStage = st || "";
      stallStageAt = Date.now();
    }
    // no menu after 45 s: upload the log once, covers "connecting to server" hangs too
    if (!state.earlyStallSent && state.bootStartedAt && Date.now() - Math.max(state.bootStartedAt, state.unpackSeenAt || 0) > 25e3) {
      const first = !!state.unpackSeenAt || storage.read("wzm_menu_ok") !== "1";
      state.earlyStallSent = true;
      log("boot not ready 25 s after script load at " + (st || "none") + "; tcp " + netSnapshot());
      windowProbe("25 s");
      cacheCensus("25 s");
      dumpStuckThreads("25 s");
      if (st === "WAIT_LUI_FRAME") sampleBusyThreads("25 s");
      if (!first) try {
        uploadLogs("boot_stall", String(st || "none"), true, true);
      } catch (e) {
        log("stall upload: " + e);
      }
    }
    if (!st || st === "WAIT_15S" || st === "WAIT_LIBGAME" || st === "NATIVE_UNSUPPORTED") return;
    if (st === "WAIT_ENGINE" && Date.now() - Math.max(state.bootStartedAt, state.unpackSeenAt || 0) < 12e4) return;
    if (hookInstalledAt === 0) hookInstalledAt = Date.now();
    if (HANG_STAGES.includes(st) && !hangProbed && Date.now() - stallStageAt > 2e4) hangProbe();
    if (st === "WAIT_MAINMENU_PLAY_BUTTON" && !state.stallLuaAsked && Date.now() - stallStageAt > 2e4) {
      state.stallLuaAsked = true;
      askStallLua();
    }
    // first boot (fresh unpack or never reached the menu) builds caches: wait 180 s, no restart. After a crash wait 90 s
    const firstRun = !!state.unpackSeenAt || storage.read("wzm_menu_ok") !== "1";
    if (firstRun && !state.firstRunToast) {
      state.firstRunToast = true;
      log("boot: first run, waiting while the game is busy (up to 15 min)");
      bootToast(tr("First launch is preparing graphics. Some phones need 5 to 10 minutes. Please do not exit."));
    }
    let limit = st === "WAIT_LUI_FRAME" ? STALL_MS + (state.engineLate ? 2e4 : 0) : 6e4;
    // first boot: 180 s while unpacking, otherwise relaunch once after 90 s
    if (firstRun) limit = state.unpackSeenAt ? 18e4 : 9e4;
    else if (state.prevAbnormal) limit = Math.max(limit, 9e4);
    if (hookInstalledAt < 0) return;
    // every 10 s check CPU time, bytes written and content check step; any change counts as working
    const now = Date.now();
    if (!state.actSampleAt || now - state.actSampleAt >= 1e4) {
      const w = procWriteBytes(), c = procCpuMs();
      const k = now - state.bootStartedAt > 25e3 ? cdniState() : -1;
      if (!state.actSampleAt) state.actAt = now;
      else if (w >= 0 && w - state.actW >= 1048576 || c >= 0 && c - state.actC >= 1500 || k !== state.actK) state.actAt = now;
      if (k !== state.actK && k >= 0) log("boot: content check at " + k + " " + (CDNI_NAMES[k] || "?") + cdniReason());
      if (k !== state.actK && k === 30) setTimeout(() => cdniDenyScan("step 30"), 2e3);
      if (k !== state.actK && (k === 4 || k === 5 || k === 30)) cdniHosts("step " + k);
      if (k !== state.actK && (k === 30 || k >= 10 && k !== 24 && k !== 31 && !state.cdniFixOk)) {
        if (k !== 30) state.cdniFixOk = true;
        cdniFix("step " + k);
      }
      state.actW = w;
      state.actC = c;
      state.actK = k;
      state.actSampleAt = now;
    }
    if (state.actK >= 0 && state.actK < 10 && (state.bootNetLogs || 0) < 60 && now - (state.bootNetAt || 0) >= 1e4) {
      state.bootNetAt = now;
      state.bootNetLogs = (state.bootNetLogs || 0) + 1;
      log("boot wait: step " + state.actK + " " + CDNI_NAMES[state.actK] + ", " + Math.round((now - state.bootStartedAt) / 1e3) + " s, " + tcpTraffic());
    }
    if (firstRun) {
      const waited = now - hookInstalledAt;
      const mins = Math.floor(waited / 6e4);
      if (mins >= 1 && mins !== state.waitToastMin) {
        state.waitToastMin = mins;
        log("boot: first run " + mins + " min, cpu " + Math.round(state.actC / 1e3) + " s, written " + Math.round(state.actW / 1048576) + " MB, idle " + Math.round((now - state.actAt) / 1e3) + " s");
        bootToast(trf("First launch is preparing graphics, {1} min so far. Some phones need 5 to 10 minutes. Please do not exit.", mins));
      }
      if (waited < 9e5 && (waited < limit || now - state.actAt < 6e4)) return;
      log("boot: first run " + (waited >= 9e5 ? "over 15 min" : "idle for 60 s") + " at " + st);
      windowProbe("stall");
    }
    if (!firstRun) {
      const waited = now - hookInstalledAt;
      // steps 2-8 wait on Activision's content server, a restart only waits again, allow 5 min
      const netWait = state.actK >= 2 && state.actK <= 8;
      const cap = netWait ? 3e5 : 18e4;
      if (netWait && !state.netWaitToast && waited >= limit) {
        state.netWaitToast = true;
        log("boot: waiting for the content server at step " + state.actK + " " + CDNI_NAMES[state.actK]);
        bootToast(tr("Checking game content. On a slow network this takes 1 to 3 minutes. Please do not exit."));
      }
      if (waited < limit || waited < cap && (netWait || now - state.actAt < 6e4)) return;
      log("boot: no progress at " + st + " for " + Math.round((now - state.actAt) / 1e3) + " s, cpu " + Math.round(state.actC / 1e3) + " s, step " + state.actK);
      windowProbe("stall");
    }
    hookInstalledAt = -1;
    cacheCensus("stall");
    dumpStuckThreads("stall " + st);
    if (st === "WAIT_LUI_FRAME") sampleBusyThreads("stall");
    const n = parseInt(storage.read("wzm_stall_count") || "0", 10) || 0;
    if (n >= 3) {
      log("boot stall at " + st + ": giving up after " + n + " automatic restarts" + (firstRun ? " (first run)" : ""));
      storage.write("wzm_stall_count", "0");
      if (BOOT_INFO.from === "hot") storage.write(HOT_NAME + "/boots", "0");
      bootToast(tr("Startup got stuck. Close the game fully, wait 10 seconds, then open it again."));
      return;
    }
    storage.write("wzm_stall_count", String(n + 1));
    // The game stuck before the menu: that is not the hot script's fault, so it does not
    // count toward rolling the script back.
    if (BOOT_INFO.from === "hot") storage.write(HOT_NAME + "/boots", "0");
    log("boot stall at " + st + " (" + Math.round(limit / 1e3) + " s): automatic restart " + (n + 1));
    bootToast(trf("Startup got stuck, restarting (attempt {1})", n + 1));
    if (n < 3) {
      try {
        uploadLogs("boot_stall", st, true, true);
      } catch (_) {
      }
      setTimeout(relaunchGame, 4e3);
    } else relaunchGame();
  }
  // run in order, ms apart, all on the script thread; one failing step doesn't stop the rest
  function menuQueue(steps) {
    let i = 0;
    const next = () => {
      if (i >= steps.length || state.disposing) return;
      const [ms, fn] = steps[i++];
      setTimeout(() => {
        try {
          fn();
        } catch (e) {
          log("menu step " + i + ": " + e);
        }
        next();
      }, ms);
    };
    next();
  }
  function beginNativeBoot() {
    if (state.nativeSupervisor !== null) return;
    try {
      state.nativeSupervisor = createNativeBootSupervisor({
        runtime: createLocalNativeRuntime(),
        fenceSource: FENCE_LUA_SOURCE,
        fenceByteLength: FENCE_SOURCE_BYTE_LENGTH,
        startMs: state.bootStartedAt,
        minDelayMs: MIN_NATIVE_DELAY_MS,
        // Wait until the game itself is past its startup (no official-service lookups for
        // 8 s and libgame loaded for 20 s) before hooking the menu, at most 60 s extra.
        canInstall() {
          const now = Date.now();
          if (!state.engineSeenAt) {
            if (Process.findModuleByName("libgame.so") === null) return true;
            state.engineSeenAt = now;
            state.engineLate = state.lastDeadDnsAt > 0;
          }
          if (state.waitEngineSince === undefined) state.waitEngineSince = now;
          if (now - state.waitEngineSince > 6e4) return true;
          if (state.lastDeadDnsAt && now - state.lastDeadDnsAt < 8e3) return false;
          return !state.engineLate || now - state.engineSeenAt >= 2e4;
        },
        fingerprint: GAME_FINGERPRINT,
        menuProbeSource: MAINMENU_PROBE,
        menuRecoveryProbeSource: MAINMENU_RECOVERY_PROBE,
        // Once the offline session owns the menu (like the Mac watch.py detaching
        // after boot), the boot fence stops re-running; the keeper takes over.
        isNativeMatchPending() {
          return session.phase !== "IDLE";
        },
        isNativeMatchObserved() {
          return false;
        },
        notifyMatchUiContinuity(visible) {
          state.menuContinuity = visible;
          onReadinessChanged();
        },
        onVerifiedLuiFrame() {
        },
        onLuiReset() {
        },
        notifyStage(stage) {
          state.bootStage = stage;
        },
        notifyReady(ready) {
          state.nativeReady = ready;
          if (ready && !state.everReady) {
            state.everReady = true;
            // inside the game's main-thread frame hook: no hooking, no unhooking, no Java, queue everything
            menuQueue([
              [0, () => {
                bootReached();
                setTimeout(() => log("menu net: tcp " + netSnapshot()), 2e3);
                cdniAfterMenu();
                // remember the first successful menu, later boots are normal
                if (storage.read("wzm_menu_ok") !== "1") storage.write("wzm_menu_ok", "1");
              }],
              [1400, armCrashWitness],
              [300, armGearSlotGuard],
              [300, () => {
                armErrorMute();
                armStaleSceneGuard();
                markHealthy();
              }],
              [300, () => {
                installFrameCounters();
                crashGuard.armNative();
              }],
              [300, installModeGuard],
              [300, () => gfxLive.start(effectiveGfx(null))],
              [400, () => session.prepareMenu({ classIndex: state.classIndex, map: MAPS[state.mapIndex].native, gfx: { ...state.gfx } })]
            ]);
          }
          onReadinessChanged();
        },
        log: (m) => log("[boot] " + m)
      });
      state.nativeBootTimer = setInterval(() => {
        if (state.disposing || state.nativeSupervisor === null) return;
        try {
          state.nativeSupervisor.tick();
        } catch (e) {
          log("boot tick: " + e);
        }
        stallWatchdog();
      }, 1e3);
      log("native boot supervisor staged");
    } catch (e) {
      state.bootStage = "NATIVE_UNSUPPORTED";
      log("native supervisor unavailable: " + e);
    }
  }
  // Official services are gone. With a VPN on, lookups for them can hang during startup
  // and the menu never draws. Until the main menu is ready they fail at once, the same
  // as having no network. After that nothing is touched.
  var CDNI_HOST = /(^|\.)cdni\.callofduty\.com/i;
  var LIVE_CDN = /^(cod-assets\.cdn|prod\.cdni)\.callofduty\.com/i;
  var DEAD_HOSTS = /demonware\.net|callofduty\.com|activision\.com|cod\.qq\.com|codefusion|atvi/i;
  var BOOT_DONE_STAGES = { MAINMENU_FENCE_READY: 1, LUI_ACTIVE_OUTSIDE_MAINMENU: 1, IN_MATCH_NATIVE_LUI_FRAME: 1, FENCE_LUA_EXECUTED: 1 };
  function installBootDnsGuard() {
    try {
      const gai = Module.findGlobalExportByName("getaddrinfo");
      if (gai === null) {
        log("boot dns: getaddrinfo not found");
        return;
      }
      let n = 0, blocked = 0, cdniHits = 0;
      Interceptor.attach(gai, {
        onEnter(a) {
          this.host = "";
          try {
            this.host = a[0].isNull() ? "" : (a[0].readCString(96) || "").replace(/[^\x21-\x7e].*$/, "");
          } catch (_) {
          }
          this.t = Date.now();
          this.block = false; // 9002+: no blocking, other official domains are only logged
          this.cdni = false; // 2515: cdni loopback caused more black screens, back to logging only
          if (this.cdni) {
            let v6 = false;
            try {
              v6 = !a[2].isNull() && a[2].add(4).readS32() === 10;
            } catch (_) {
            }
            this.keep = Memory.allocUtf8String(v6 ? "::1" : "127.0.0.1");
            a[0] = this.keep;
            if (++cdniHits <= 12) log("boot dns: cdni " + this.host + " -> " + (v6 ? "::1" : "127.0.0.1"));
          }
          if (this.block) {
            this.keep = Memory.allocUtf8String("invalid.");
            a[0] = this.keep;
          }
        },
        onLeave(r) {
          if (this.block) {
            r.replace(ptr(8));
            blocked++;
            state.lastDeadDnsAt = Date.now();
            if (blocked <= 12) log("boot dns: failed fast " + this.host);
            return;
          }
          if (state.everReady) return;
          n++;
          if (n <= 80) log("boot dns: " + this.host + (this.cdni ? " (loopback)" : "") + " " + (Date.now() - this.t) + " ms rc " + r.toInt32());
        }
      });
      log("boot dns observe only (" + BUILD + ")");
    } catch (e) {
      log("boot dns guard: " + e);
    }
  }
  // black screen fix: an interrupted content index swap leaves a .tmp and every later boot hangs.
  // if the main file exists and there's no .bak, move the .tmp to files/wzm_bak/ (never delete).
  var EXT_FILES = "/storage/emulated/0/Android/data/" + PKG + "/files";
  var CDNI_LEFTOVERS = ["cdni.ipid", "307159b538a300e6dhf24aa86d390d8gf1d81075"];
  function libc(name, ret, args) {
    const p = Module.findGlobalExportByName(name);
    return p === null ? null : new NativeFunction(p, ret, args);
  }
  // read-only: content cache files (name, size, mtime), compare stalled vs healthy devices
  function cacheCensus(why) {
    try {
      const opendir = libc("opendir", "pointer", ["pointer"]), readdir = libc("readdir", "pointer", ["pointer"]);
      const closedir = libc("closedir", "int", ["pointer"]), stat = libc("stat", "int", ["pointer", "pointer"]);
      if (!opendir || !readdir || !closedir || !stat) return;
      const st = Memory.alloc(256);
      const list = (dir, keep) => {
        const d = opendir(Memory.allocUtf8String(dir));
        if (d.isNull()) return "none";
        const out = [];
        let e, n = 0;
        while (!(e = readdir(d)).isNull() && n < 400) {
          n++;
          const name = e.add(19).readCString() || "";
          if (name === "." || name === ".." || !keep(name)) continue;
          if (out.length >= 40) continue;
          if (stat(Memory.allocUtf8String(dir + "/" + name), st) !== 0) {
            out.push(name + ":?");
            continue;
          }
          const mode = st.add(16).readU32(), size = st.add(48).readS64().toNumber(), mt = st.add(88).readS64().toNumber();
          out.push(name + ((mode & 61440) === 16384 ? "/" : ":" + size) + "@" + Math.round((Date.now() / 1e3 - mt) / 60) + "m");
        }
        closedir(d);
        return n + " entries | " + out.join(",");
      };
      const cdn = (n) => /cdni|307159|manifest|config|\.ipid|\.tmp|\.bak|xpak|\.db$/i.test(n);
      log("cache census " + why + " ext: " + list(EXT_FILES, cdn).slice(0, 800));
      log("cache census " + why + " int: " + list(FILES_DIR, cdn).slice(0, 800));
      log("cache census " + why + " ext top: " + list(EXT_FILES, () => true).slice(0, 800));
      const ipid = EXT_FILES + "/cdni.ipid";
      const fd = libc("open", "int", ["pointer", "int"]), rd = libc("read", "int", ["int", "pointer", "int"]), cl = libc("close", "int", ["int"]);
      if (fd && rd && cl) {
        const h = fd(Memory.allocUtf8String(ipid), 0);
        if (h >= 0) {
          const b = Memory.alloc(64), k = rd(h, b, 64);
          cl(h);
          if (k > 0) log("cache census " + why + " ipid head: " + Array.from(new Uint8Array(b.readByteArray(k)), (x) => x.toString(16).padStart(2, "0")).join(""));
        }
      }
    } catch (e) {
      log("cache census: " + e);
    }
  }
  function cleanCdniLeftovers() {
    try {
      const access = libc("access", "int", ["pointer", "int"]);
      const rename = libc("rename", "int", ["pointer", "pointer"]);
      const mkdir = libc("mkdir", "int", ["pointer", "int"]);
      if (!access || !rename || !mkdir) return;
      const has = (p) => access(Memory.allocUtf8String(p), 0) === 0;
      let moved = 0;
      for (const base of CDNI_LEFTOVERS) {
        const main = EXT_FILES + "/" + base, tmp = main + ".tmp";
        if (!has(tmp)) continue;
        if (!has(main) || has(main + ".bak")) {
          log("cdni leftover " + base + ".tmp kept (main " + has(main) + ", bak " + has(main + ".bak") + ")");
          continue;
        }
        mkdir(Memory.allocUtf8String(EXT_FILES + "/wzm_bak"), 448);
        const rc = rename(Memory.allocUtf8String(tmp), Memory.allocUtf8String(EXT_FILES + "/wzm_bak/" + base + ".tmp." + Date.now()));
        log("cdni leftover " + base + ".tmp moved rc " + rc);
        if (rc === 0) moved++;
      }
      if (moved > 0) storage.write("wzm_cdni_fix", String(Date.now()));
    } catch (e) {
      log("cdni leftover: " + e);
    }
  }
  // log the game's reads/writes on these files during boot, next step is finding why it writes .tmp
  function watchCdniFiles() {
    try {
      let n = 0;
      const want = (p) => p.indexOf("/files/cdni") >= 0 || p.indexOf("/files/307159") >= 0;
      const hook = (name, pathArg, extra) => {
        const f = Module.findGlobalExportByName(name);
        if (f === null) return;
        cdniHooks.push(Interceptor.attach(f, {
          onEnter(a) {
            if (state.everReady || n >= 60) return;
            let p = "";
            try {
              p = a[pathArg].readCString(200) || "";
            } catch (_) {
              return;
            }
            if (!want(p)) return;
            n++;
            log("cdni io " + name + " " + p.slice(p.lastIndexOf("/") + 1) + (extra ? " " + extra(a) : "") + " stage " + state.bootStage);
          }
        }));
      };
      setTimeout(unwatchCdniFiles, 18e4);
      hook("openat", 1, (a) => "flags 0x" + a[2].toInt32().toString(16));
      hook("rename", 0, (a) => {
        try {
          const t = a[1].readCString(200) || "";
          return "-> " + t.slice(t.lastIndexOf("/") + 1);
        } catch (_) {
          return "";
        }
      });
      hook("unlink", 0, null);
    } catch (e) {
      log("cdni watch: " + e);
    }
  }
  var cdniHooks = [];
  function unwatchCdniFiles() {
    for (const h of cdniHooks.splice(0)) {
      try {
        h.detach();
      } catch (_) {
      }
    }
  }
  function cdniAfterMenu() {
    unwatchCdniFiles();
    try {
      const at = storage.read("wzm_cdni_fix");
      if (!at) return;
      log("cdni fix: menu reached " + Math.round((Date.now() - Number(at)) / 1e3) + " s after cleanup");
      removeFile(FILES_DIR + "/wzm_cdni_fix");
    } catch (_) {
    }
  }
  function sysProp(k) {
    try {
      const f = new NativeFunction(Module.findGlobalExportByName("__system_property_get"), "int", ["pointer", "pointer"]);
      const buf = Memory.alloc(96);
      f(Memory.allocUtf8String(k), buf);
      return buf.readCString() || "";
    } catch (_) {
      return "";
    }
  }
  // mainland China, HK, Macau, Taiwan time zones get Simplified Chinese, others English; unknown zone means Chinese
  function deviceLang() {
    const tz = sysProp("persist.sys.timezone");
    return tz === "" || /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar|Hong_Kong|Macau|Macao|Taipei)|PRC|ROC|Hongkong)$/.test(tz) ? "zh" : "en";
  }
  function socLine() {
    const soc = [sysProp("ro.soc.manufacturer"), sysProp("ro.soc.model")].filter(Boolean).join(" ");
    const board = sysProp("ro.board.platform") || sysProp("ro.hardware");
    return "soc " + (soc || "?") + (board ? " (" + board + ")" : "") + ", gpu " + (sysProp("ro.hardware.egl") || "?");
  }
  // read the interface list only, no Java, safe very early in boot
  function bootNet() {
    const out = { wifi: false, cell: false, ifs: [] };
    try {
      const gi = new NativeFunction(Module.findGlobalExportByName("getifaddrs"), "int", ["pointer"]);
      const fi = new NativeFunction(Module.findGlobalExportByName("freeifaddrs"), "void", ["pointer"]);
      const pp = Memory.alloc(8);
      if (gi(pp) !== 0) return out;
      const head = pp.readPointer();
      for (let p = head; !p.isNull(); p = p.readPointer()) {
        const sa = p.add(24).readPointer();
        if (sa.isNull()) continue;
        const fam = sa.readU16();
        if (fam !== 2 && fam !== 10) continue;
        const name = p.add(8).readPointer().readCString() || "";
        if (/^wlan/.test(name)) out.wifi = true;
        else if (/^(rmnet|ccmni|seth_|pdp|v4-rmnet|v4-ccmni)/.test(name)) out.cell = true;
        else continue;
        if (!out.ifs.includes(name)) out.ifs.push(name);
      }
      fi(head);
    } catch (e) {
      out.err = String(e);
    }
    return out;
  }
  var bootTrace = { fails: 0, net: null };
  // launcher and restart trampoline records (WZM_BOOT), only lines added since the last read
  function logBootTrail() {
    try {
      const trail = storage.read("wzm_boot.log") || "";
      const seen = parseInt(storage.read("wzm_boot.seen") || "0", 10) || 0;
      const fresh = trail.slice(trail.length >= seen ? seen : 0).trim();
      if (fresh) log("launcher boot trail:\n" + fresh.split("\n").slice(-30).join("\n"));
      storage.write("wzm_boot.seen", String(trail.length));
    } catch (e) {
      log("launcher boot trail: " + e);
    }
  }
  function bootWatch() {
    const prev = storage.read("wzm_boot_trace") || "";
    bootTrace.fails = prev ? (parseInt(storage.read("wzm_boot_fails") || "0", 10) || 0) + 1 : 0;
    storage.write("wzm_boot_fails", String(bootTrace.fails));
    if (prev) log("previous launch never reached the menu (" + bootTrace.fails + " in a row): " + prev.slice(0, 600));
    const bbPrev = storage.read("wzm_blackbox") || "";
    if (bbPrev.trim()) {
      log("blackbox from last run:\n" + bbPrev.trim().slice(-3e3));
      storage.write("wzm_blackbox.last", bbPrev.slice(-1e4));
      storage.write("wzm_blackbox", "");
    }
    logBootTrail();
    const net = bootTrace.net = bootNet();
    log("boot net: wifi " + (net.wifi ? "on" : "off") + ", mobile " + (net.cell ? "on" : "off") + (net.ifs.length ? " (" + net.ifs.join(",") + ")" : "") + (net.err ? ", " + net.err : "") + " | " + socLine() + " | tz " + (sysProp("persist.sys.timezone") || "?") + ", ui " + state.lang);
    storage.write("wzm_boot_trace", JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), wifi: net.wifi, mobile: net.cell }));
  }
  // start working once the menu shows (as in r19: before the menu the script only waits for the first frame)
  // log a line when the game's online state word (g+0x67efe20) changes, with the network at that time, to trace the "connection interrupted" banner
  function netStateWatch() {
    const g = Process.findModuleByName("libgame.so");
    if (g === null) return;
    const p = g.base.add(0x67efe20);
    let last = -1, n = 0;
    state.netStateTimer = setInterval(() => {
      let v;
      try {
        v = p.readU32();
      } catch (_) {
        return;
      }
      if (v === last) return;
      if (last !== -1 && n < 60) {
        n++;
        log("net state " + last + " -> " + v + " (phase " + session.phase + ", " + "wifi " + (netNative.raw.wifi && netNative.raw.wifi[0] ? "on" : "off") + ", mobile " + (netNative.raw.mobile && netNative.raw.mobile[0] ? "on" : "off") + ")");
      }
      last = v;
    }, 1e3);
  }
  function bootReached() {
    storage.write("wzm_boot_trace", "");
    storage.write("wzm_boot_fails", "0");
    armComErrorWitness();
    armExitWitness();
    setTimeout(logExitReasons, 3e3);
    setTimeout(netStart, 4e3);
    setTimeout(netStateWatch, 5e3);
    setTimeout(() => cacheCensus("menu"), 8e3);
    setTimeout(() => noticeCheck("boot"), 12e3);
    setTimeout(() => onJavaThread(flushPending), 6e4);
    if (TEST_FLOW) setTimeout(lobbyFpsProbe, 2e4);
  }
  rpc.exports = {
    init(stage) {
      state.bootStartedAt = Date.now();
      log("gadget init stage=" + stage);
      try {
        bootWatch();
      } catch (e) {
        log("boot watch: " + e);
      }
      // 2516: before the menu keep only the first-frame hook, no file or DNS hooks
      log("boot: no io/dns hooks before menu (" + BUILD + ")");
      beginNativeBoot();
      state.bootTimer = setInterval(() => {
        if (Date.now() - state.bootStartedAt < UI_AFTER_MS) return;
        // the game isn't up yet while 7723 downloads/unpacks or the start page shows, leave Java alone
        if (!gameStarted()) return;
        if (state.lifecycle === null && Date.now() - state.lastBootstrapAttemptAt >= 5e3) {
          state.lastBootstrapAttemptAt = Date.now();
          bootstrapJava();
        }
        if (state.lifecycle !== null) {
          clearInterval(state.bootTimer);
          state.bootTimer = null;
        }
      }, 500);
    },
    dispose() {
      state.disposing = true;
      if (state.bootTimer !== null) clearInterval(state.bootTimer);
      if (state.nativeBootTimer !== null) clearInterval(state.nativeBootTimer);
      if (state.nativeSupervisor !== null) state.nativeSupervisor.dispose();
    }
  };
})();
