  // notices and community: network only after the menu, the community layer is created by the native panel on demand
  var DEVICE_SECRET = "__WZM_DEVICE_SECRET__";
  var notice = { data: null, at: 0, busy: false, tries: 0, shown: 0, pending: false };
  function deviceModel() {
    try {
      const B = J.use("android.os.Build");
      const brand = String(B.MANUFACTURER.value || "").trim(), model = String(B.MODEL.value || "").trim();
      return (model.toLowerCase().startsWith(brand.toLowerCase()) ? model : brand + " " + model).slice(0, 60);
    } catch (_) {
      return "";
    }
  }
  function deviceSoc() {
    try {
      const B = J.use("android.os.Build");
      const soc = String(B.SOC_MODEL.value || "").trim();
      if (soc && soc.toLowerCase() !== "unknown") return soc.slice(0, 20);
    } catch (_) {
    }
    return (sysProp("ro.soc.model") || sysProp("ro.board.platform") || "").slice(0, 20);
  }
  function deviceInfo() {
    try {
      const B = J.use("android.os.Build");
      return { brand: String(B.MANUFACTURER.value || "").trim().slice(0, 24), model: String(B.MODEL.value || "").trim().slice(0, 32), soc: deviceSoc() };
    } catch (_) {
      return { brand: "", model: "", soc: "" };
    }
  }
  function communityDevice() {
    try {
      const J2 = frida_java_bridge_default, Str = J2.use("java.lang.String");
      const did = deviceId(), model = deviceModel(), ts = Math.floor(Date.now() / 1e3);
      const mac = J2.use("javax.crypto.Mac").getInstance("HmacSHA256");
      mac.init(J2.use("javax.crypto.spec.SecretKeySpec").$new(Str.$new(DEVICE_SECRET).getBytes("UTF-8"), "HmacSHA256"));
      const d = mac.doFinal(Str.$new(did + "|" + model + "|" + ts).getBytes("UTF-8"));
      let sig = "";
      for (let i = 0; i < d.length; i++) sig += ((d[i] & 255) + 256).toString(16).slice(1);
      return JSON.stringify({ did, model, ts, sig, lang: zhOn() ? "zh" : "en" });
    } catch (e) {
      log("community device: " + e);
      return "";
    }
  }
  function communitySpec() {
    return { lang: zhOn() ? "zh" : "en", build: APK + "." + BUILD, test: !!TEST, dev: deviceInfo(), device: communityDevice() };
  }
  // feedback with log: upload this session's log and hand the server's log id to the panel
  function communityLog() {
    if (fx.upload.state === "busy") {
      nuiCall(() => nui.cls.update(JSON.stringify({ logErr: zhOn() ? "\u65e5\u5fd7\u6b63\u5728\u4e0a\u4f20\uff0c\u7a0d\u540e\u518d\u8bd5" : "Log upload in progress, try again soon" })));
      return;
    }
    fx.upload.state = "busy";
    onJavaThread(() => {
      let out;
      try {
        fx.upload.id = "";
        uploadLogsNow("feedback", null, true);
        out = fx.upload.id ? { logId: fx.upload.id } : { logErr: "HTTP " + fx.upload.code };
      } catch (e) {
        log("feedback log: " + e);
        out = { logErr: String(e).slice(0, 80) };
      }
      fx.upload.state = "idle";
      nuiCall(() => nui.cls.update(JSON.stringify(out)));
    });
  }
  // apply a shared graphics config: only keys this panel has, only values in range
  function applySharedConfig(json) {
    let cfg;
    try {
      cfg = JSON.parse(json);
    } catch (_) {
      return;
    }
    let n = 0, plain = false;
    for (const key of Object.keys(cfg)) {
      const r = findRow(key);
      if (!r || r.page !== "gfx") continue;
      const v = Number(cfg[key]);
      if (!Number.isInteger(v)) continue;
      if (r.stepper ? v < r.min || v > r.max : v < 0 || v >= r.options.length) continue;
      try {
        r.set(v);
        n++;
        if (!r.gfx) plain = true;
      } catch (e) {
        log("apply config " + key + ": " + e);
      }
    }
    if (plain) savePrefs();
    log("shared config applied: " + n + " item(s)");
    refreshUi(true);
  }
  // keymap sharing: pack these files from the most recently edited account dir as is, back up before applying
  var KM_FILES = /^(default_auto|custom_presets_config|local_presets_config|controller)\.json$/;
  var KM_BACKUP = FILES_DIR + "/wzm_km_backup.json";
  function kmDir() {
    const dirs = J.use("java.io.File").$new("/sdcard/Android/data/" + PKG + "/files/Library/SaveGame").listFiles();
    if (dirs === null) return null;
    let best = null, at = -1;
    for (let i = 0; i < dirs.length; i++) {
      const fl = dirs[i].isDirectory() ? dirs[i].listFiles() : null;
      if (fl === null) continue;
      for (let k = 0; k < fl.length; k++) {
        if (!KM_FILES.test(String(fl[k].getName()))) continue;
        const m = Number(fl[k].lastModified());
        if (m > at) {
          at = m;
          best = dirs[i];
        }
      }
    }
    return best;
  }
  function kmRead(dir) {
    const enc = J.use("java.util.Base64").getEncoder(), Files = J.use("java.nio.file.Files");
    const out = {}, fl = dir.listFiles();
    for (let k = 0; fl !== null && k < fl.length; k++) {
      const f = fl[k], name = String(f.getName());
      if (KM_FILES.test(name) && f.length() > 0 && f.length() <= 65536) out[name] = String(enc.encodeToString(Files.readAllBytes(f.toPath())));
    }
    return out;
  }
  function kmWrite(dir, files) {
    const dec = J.use("java.util.Base64").getDecoder(), F = J.use("java.io.File"), FOS = J.use("java.io.FileOutputStream");
    for (const name of Object.keys(files)) {
      const tmp = F.$new(dir, name + ".wzm");
      const o = FOS.$new(tmp);
      o.write.overload("[B").call(o, dec.decode(files[name]));
      o.getFD().sync();
      o.close();
      if (!tmp.renameTo(F.$new(dir, name))) throw new Error("rename " + name);
    }
  }
  function kmReply(o) {
    nuiCall(() => nui.cls.update(JSON.stringify(o)));
  }
  function keymapEvent(cmd) {
    const zh = zhOn();
    onJavaThread(() => {
      try {
        const dir = kmDir(), B64 = J.use("java.util.Base64"), JStr = J.use("java.lang.String");
        if (cmd === "snap") {
          const files = dir === null ? {} : kmRead(dir), n = Object.keys(files).length;
          if (!n) return kmReply({ keymap: { err: zh ? "\u6ca1\u8bfb\u5230\u952e\u4f4d\u3002\u5148\u5728\u6e38\u620f\u8bbe\u7f6e\u91cc\u4fdd\u5b58\u4e00\u6b21\u952e\u4f4d\u518d\u6765\u3002" : "No controls found. Save your controls in game settings first." } });
          const data = String(B64.getEncoder().encodeToString(JStr.$new(JSON.stringify(files)).getBytes("UTF-8")));
          log("keymap snap " + dir.getName() + ", " + n + " file(s), " + data.length + " b64");
          return kmReply({ keymap: { data, fmt: "wzm-km1", files: n } });
        }
        if (typeof session === "undefined" || session.phase !== "MENU") return kmReply({ toast: zh ? "\u56de\u5230\u5927\u5385\u518d\u64cd\u4f5c\u952e\u4f4d" : "Do this in the lobby" });
        if (dir === null) return kmReply({ toast: zh ? "\u6ca1\u627e\u5230\u952e\u4f4d\u5b58\u6863\uff0c\u5148\u5728\u6e38\u620f\u8bbe\u7f6e\u91cc\u4fdd\u5b58\u4e00\u6b21\u952e\u4f4d" : "No saved controls yet. Save them once in game settings" });
        const bkFile = J.use("java.io.File").$new(KM_BACKUP);
        if (cmd === "restore") {
          let bk = null;
          try {
            bk = JSON.parse(File.readAllText(KM_BACKUP));
          } catch (_) {
          }
          if (!bk || !bk.files || !Object.keys(bk.files).length) return kmReply({ toast: zh ? "\u6ca1\u6709\u53ef\u4ee5\u8fd8\u539f\u7684\u5907\u4efd" : "No backup to restore" });
          kmWrite(dir, bk.files);
          bkFile.delete();
          log("keymap restored " + Object.keys(bk.files).length + " file(s) to " + dir.getName());
          return kmReply({ toast: zh ? "\u5df2\u8fd8\u539f\uff0c\u91cd\u542f\u6e38\u620f\u540e\u751f\u6548" : "Restored. Restart the game to use it" });
        }
        if (!cmd.startsWith("apply:")) return;
        let files = null;
        try {
          files = JSON.parse(String(JStr.$new(B64.getDecoder().decode(cmd.slice(6)), "UTF-8")));
        } catch (_) {
        }
        const names = files && typeof files === "object" ? Object.keys(files).filter((n) => KM_FILES.test(n) && typeof files[n] === "string" && files[n].length > 0 && files[n].length <= 9e4) : [];
        if (!names.length) return kmReply({ toast: zh ? "\u8fd9\u4efd\u952e\u4f4d\u7684\u683c\u5f0f\u4e0d\u5bf9" : "These controls are in an unknown format" });
        const pick = {};
        for (const n of names) pick[n] = files[n];
        if (!bkFile.isFile()) {
          const f = new File(KM_BACKUP, "w");
          f.write(JSON.stringify({ dir: String(dir.getName()), at: Date.now(), files: kmRead(dir) }));
          f.close();
        }
        kmWrite(dir, pick);
        log("keymap applied " + names.join(" ") + " to " + dir.getName());
        kmReply({ toast: zh ? "\u5df2\u5957\u7528\uff0c\u91cd\u542f\u6e38\u620f\u540e\u751f\u6548" : "Applied. Restart the game to use it" });
      } catch (e) {
        log("keymap " + cmd.slice(0, 8) + ": " + e);
        kmReply({ toast: (zh ? "\u952e\u4f4d\u64cd\u4f5c\u5931\u8d25\uff1a" : "Controls failed: ") + String(e).slice(0, 60) });
      }
    });
  }
  function gunEvent(cmd) {
    const zh = zhOn();
    const say = (a, b) => zh ? a : b;
    const where = (i, w) => say("\u80cc\u5305 " + (i + 1) + (w ? " \u526f\u6b66\u5668" : " \u4e3b\u6b66\u5668"), "loadout " + (i + 1) + (w ? " secondary" : " primary"));
    const ERR = {
      lobby: say("\u56de\u5230\u5927\u5385\u518d\u64cd\u4f5c", "Do this in the lobby"),
      nobackup: say("\u6ca1\u6709\u53ef\u4ee5\u64a4\u9500\u7684\u5957\u7528", "Nothing to undo"),
      empty: say("\u8fd9\u4e2a\u4f4d\u7f6e\u6ca1\u6709\u67aa", "No weapon in this slot"),
      read: say("\u6ca1\u8bfb\u5230\u80cc\u5305\uff0c\u8fdb\u4e00\u6b21\u914d\u88c5\u9875\u518d\u6765", "Loadouts not ready. Open Gear Up once and try again"),
      bad: say("\u8fd9\u628a\u67aa\u7684\u6570\u636e\u4e0d\u5bf9", "This build has bad data"),
      write: say("\u5199\u5165\u5931\u8d25\uff0c\u80cc\u5305\u6ca1\u6709\u6539\u52a8", "Write failed, nothing changed")
    };
    if (typeof session === "undefined" || !session.gun) return;
    session.gun(cmd).then((r) => {
      if (r.err) return kmReply({ gun: { err: r.err }, toast: ERR[r.err] || r.err });
      if (r.applied) return kmReply({ gun: r, toast: say("\u5df2\u5957\u7528\u5230", "Applied to ") + where(r.applied.i, r.applied.w) + (r.applied.skipped ? say("\uff0c\u8df3\u8fc7 " + r.applied.skipped + " \u9879\u4e0d\u53ef\u7528\u5916\u89c2", ", skipped " + r.applied.skipped + " unavailable looks") : "") });
      if (r.undone) return kmReply({ gun: r, toast: say("\u5df2\u6362\u56de", "Restored ") + where(r.undone.i, r.undone.w) + say("\u539f\u6765\u7684\u67aa", "") });
      kmReply({ gun: r });
    }, (e) => {
      log("gun " + cmd.slice(0, 10) + ": " + e);
      kmReply({ gun: { err: "fail" }, toast: say("\u64cd\u4f5c\u5931\u8d25\uff1a", "Failed: ") + String(e).slice(0, 60) });
    });
  }
  function communityLabels() {
    const zh = zhOn();
    return {
      notice: zh ? "\u516c\u544a" : "Announcement",
      ok: zh ? "\u55ef\u5450" : "Got it",
      noNotice: zh ? "\u6682\u65f6\u6ca1\u6709\u516c\u544a" : "No announcements yet",
      community: zh ? "\u793e\u533a" : "Community",
      communityInMatch: zh ? "\u5bf9\u5c40\u4e2d\u5148\u4e0d\u6253\u5f00\u793e\u533a\uff0c\u56de\u5230\u5927\u5385\u518d\u770b" : "The community opens back in the lobby.",
      loadFail: zh ? "\u793e\u533a\u6ca1\u6709\u52a0\u8f7d\u51fa\u6765" : "Community did not load",
      loadFailSub: zh ? "\u68c0\u67e5\u4e00\u4e0b\u7f51\u7edc\u518d\u8bd5" : "Check the network and try again",
      retry: zh ? "\u91cd\u8bd5" : "Retry",
      close: zh ? "\u5173\u95ed" : "Close",
      webFail: zh ? "\u8fd9\u53f0\u624b\u673a\u7684 WebView \u4e0d\u53ef\u7528" : "WebView is unavailable on this phone"
    };
  }
  function noticeTime(ts) {
    const t = new Date(ts * 1e3), p = (n) => String(n).padStart(2, "0");
    return t.getFullYear() + "-" + p(t.getMonth() + 1) + "-" + p(t.getDate()) + " " + p(t.getHours()) + ":" + p(t.getMinutes());
  }
  function noticeReadId() {
    return parseInt(storage.read("wzm_notice_read") || "0", 10) || 0;
  }
  function noticeCheck(why) {
    if (state.disposing) return;
    if (!state.nuiOn) {
      if (why === "boot" && notice.tries++ < 12) setTimeout(() => noticeCheck("boot"), 1e4);
      return;
    }
    if (notice.busy) return;
    if (why !== "boot" && Date.now() - notice.at < 6e5) {
      noticePush(false);
      return;
    }
    notice.busy = true;
    notice.at = Date.now();
    onJavaThread(() => {
      try {
        const r = http("GET", SITE + "/api/v1/notice/latest", null, { Accept: "application/json" }, 262144);
        if (r.code === 200 && r.data !== null) {
          const j = JSON.parse(utf8(r.data));
          if (j && j.ok) notice.data = j.data || null;
        } else log("notice: http " + r.code);
      } catch (e) {
        log("notice: " + e);
      }
      notice.busy = false;
      noticePush(true);
    });
  }
  // newest unread notice pops once per launch; in a match it waits for the lobby
  function noticePush(fresh) {
    const n = notice.data;
    if (!n || !n.id || !state.nuiOn) return;
    const unread = n.id > noticeReadId();
    let popup = false;
    if (unread && fresh && notice.shown !== n.id) {
      if (session.matchActive || session.phase !== "MENU") notice.pending = true;
      else {
        popup = true;
        notice.shown = n.id;
        notice.pending = false;
      }
    }
    const msg = JSON.stringify({ notice: { id: n.id, time: noticeTime(n.time), text: String(n.content || ""), unread, popup } });
    nuiCall(() => nui.cls.update(msg));
    if (popup) log("notice " + n.id + " shown");
  }
  setInterval(() => {
    if (!state.nuiOn) return;
    if (notice.pending && !session.matchActive && session.phase === "MENU") noticePush(true);
    if (state.communityOpen && session.matchActive) {
      state.communityOpen = false;
      nuiCall(() => nui.cls.update("{\"community\":false}"));
    }
  }, 2e3);
