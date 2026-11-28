  var pickHook = false;
  function installPickHook() {
    if (pickHook) return;
    pickHook = true;
    try {
      const A = frida_java_bridge_default.use("android.app.Activity");
      const ovs = A.dispatchActivityResult.overloads;
      for (const ov of ovs) {
        ov.implementation = function (...a) {
          if (a[1] === 0x5A7C && nui.cls !== null) {
            try {
              if (nui.cls.onActivityResult(a[1], a[2], a[3])) return;
            } catch (e) {
              log("community pick result: " + e);
            }
          }
          return ov.apply(this, a);
        };
      }
      log("community: pick hook on (" + ovs.length + ")");
    } catch (e) {
      log("community pick hook: " + e);
    }
  }
  var nui = { cls: null, err: "", sent: "", timer: null, quiet: 0 };
  function nuiLoad() {
    if (nui.cls !== null) return nui.cls;
    if (nui.err) throw new Error(nui.err);
    const J2 = frida_java_bridge_default;
    try {
      const File_ = J2.use("java.io.File");
      const dir = File_.$new(HOT_DIR + "/ui");
      dir.mkdirs();
      const name = "wzm_ui_" + NUI_SHA.slice(0, 16) + ".dex";
      const path = HOT_DIR + "/ui/" + name;
      const f = File_.$new(path);
      if (!f.isFile() || nuiFileSha(f) !== NUI_SHA) {
        const B64 = J2.use("android.util.Base64");
        const bytes = B64.decode.overload("java.lang.String", "int").call(B64, NUI_DEX, 0);
        if (sha256Hex(bytes) !== NUI_SHA) throw new Error("embedded dex sha256 mismatch");
        if (f.exists()) {
          f.setWritable(true, true);
          f.delete();
        }
        const tmp = File_.$new(path + ".tmp");
        tmp.delete();
        const os = J2.use("java.io.FileOutputStream").$new(tmp);
        os.write(bytes);
        os.close();
        if (!tmp.renameTo(f)) throw new Error("dex rename failed");
        const old = dir.listFiles();
        for (let i = 0; old !== null && i < old.length; i++) {
          const n = String(old[i].getName());
          if (n !== name && n.startsWith("wzm_ui_")) {
            old[i].setWritable(true, true);
            old[i].delete();
          }
        }
      }
      // Android 14+ refuses to load a writable dex.
      f.setReadOnly();
      const app = state.app || J2.use("android.app.ActivityThread").currentApplication();
      const loader = J2.use("dalvik.system.DexClassLoader").$new(path, app.getCodeCacheDir().getAbsolutePath(), null, app.getClassLoader());
      const cls = J2.ClassFactory.get(loader).use("wzm.ui.Ui");
      log("native ui: dex " + NUI_SHA.slice(0, 12) + " loaded, api " + cls.version());
      nui.cls = cls;
      return cls;
    } catch (e) {
      nui.err = String(e);
      throw e;
    }
  }
  function nuiFileSha(file) {
    try {
      return sha256Hex(frida_java_bridge_default.use("java.nio.file.Files").readAllBytes(file.toPath()));
    } catch (_) {
      return "";
    }
  }
  function nuiCall(fn) {
    if (!state.nuiOn || nui.cls === null) return;
    try {
      frida_java_bridge_default.perform(fn);
    } catch (e) {
      log("native ui: " + e);
    }
  }
  // QQ group avatar = the floating ball picture (icon.txt one if downloaded, else the built-in one).
  function groupImg() {
    try {
      if (frida_java_bridge_default.use("java.io.File").$new(BALL_ICON_FILE).exists()) return BALL_ICON_FILE;
    } catch (_) {
    }
    return nuiImg("ball_b" + BUILD);
  }
  function nuiImg(name) {
    return FILES_DIR + "/wzm_cache/" + name + ".png";
  }
  function nuiRow(r) {
    const dk = r.key.replace(/^g\./, "").replace(/^adv\d+$/, "adv");
    const desc = DESC[r.key] || DESC[dk] || r.note || "";
    const o = { key: r.key, label: tr(r.label), desc: desc ? tr(desc) : "" };
    if (r.gfx && r.gfx.key !== "on") o.gfx = true;
    if (r.stepper) {
      o.t = "step";
      o.min = r.min;
      o.max = r.max;
      if (r.fmt) {
        const m = String(r.fmt(1)).match(/^(-?\d+)(\D*)$/);
        if (m) {
          o.mul = Number(m[1]);
          o.unit = m[2];
        }
      }
    } else {
      o.t = "opt";
      o.opts = r.options.map((x) => tr(x));
    }
    return o;
  }
  function nuiAct(label, buttons, desc, info) {
    const o = { t: "act", label: tr(label), desc: tr(desc), btns: buttons.map(([l, tag]) => [tr(l), tag]) };
    if (info) o.info = info;
    return o;
  }
  function nuiSpec() {
    if (OPTION_ROWS === null) OPTION_ROWS = optionRows();
    const rows = (page) => OPTION_ROWS.filter((r) => r.page === page);
    const gfx = rows("gfx");
    const acts = [nuiAct("Logs", [["Upload", "btn:upload"], ["Export", "btn:export"]], "Upload sends this session's log to the developer. Export saves a copy you can forward.")];
    if (detectShell() === "launcher") acts.push(nuiAct("Data pack", [["Open pack page", "btn:pack"]], "Closes the game and opens the data pack page, where you can import your own zip."));
    acts.push(nuiAct("Script", [["Check", "btn:check"]], "New versions download in the background and apply on the next launch.", "hot"));
    const people = PEOPLE.map((p) => ({
      name: tr(p.name),
      role: tr(p.role),
      bio: tr(p.bio),
      img: nuiImg(p.id),
      links: p.links.map(([icon, label, tag]) => ({ label: tr(label), tag, icon: nuiImg("icon_" + icon) }))
    }));
    return {
      v: 1,
      brand: "WZM",
      apk: APK,
      langLabel: zhOn() ? "EN" : "\u4e2d",
      labelW: 240,
      tab: state.tab,
      nav: PAGES.map(([id, label]) => ({ id, label: tr(label) })),
      pages: {
        match: [{ t: "group", rows: rows("match").map(nuiRow) }],
        gfx: GFX_SUBTABS.map((s) => ({ t: "group", title: tr(s.label), rows: gfx.filter((r) => r.sub === s.id).map(nuiRow) })).filter((g) => g.rows.length),
        tools: [{ t: "group", rows: rows("tools").map(nuiRow) }, { t: "group", rows: acts }],
        about: [
          { t: "title", text: tr("WZM Offline") },
          { t: "para", text: tr("Since the official servers closed, this build keeps Call of Duty: Warzone Mobile playable offline. Local matches, custom graphics, and every operator skin and weapon camo unlocked.") },
          { t: "info", id: "ver" },
          { t: "section", text: tr("Authors") },
          { t: "people", items: people },
          { t: "section", text: tr("QQ group") },
          { t: "people", items: [{ name: tr(GROUP.name), role: tr(GROUP.role), bio: tr(GROUP.bio), img: groupImg(), links: GROUP.links.map(([icon, label, tag]) => ({ label: tr(label), tag, icon: nuiImg("icon_" + icon) })) }] },
          { t: "section", text: tr("Supporters") },
          { t: "sponsors", text: tr("Thanks to everyone who charges me on Bilibili. The list updates every hour."), label: tr("Support on Bilibili"), tag: "link:charge", loading: tr("Loading\u2026"), empty: tr("No one on the list yet."), failed: tr("The list could not load.") },
          { t: "section", text: tr("Tips") },
          { t: "tips", items: TIPS.map((x) => tr(x)) },
          { t: "section", text: tr("Notice") },
          { t: "para", tone: "muted", text: tr("Free to share, not for sale. Call of Duty belongs to Activision. This project has no connection to Activision and is shared for learning only.") }
        ]
      },
      ballFile: BALL_ICON_FILE,
      ballB64: BALL_JPG,
      ball: { idle: ballIdle(), concealed: ballConcealed() },
      labels: communityLabels(),
      community: communitySpec(),
      state: nuiState()
    };
  }
  function nuiState() {
    if (OPTION_ROWS === null) OPTION_ROWS = optionRows();
    const vals = {};
    for (const r of OPTION_ROWS) {
      try {
        vals[r.key] = Number(r.get());
      } catch (_) {
      }
    }
    const [label, hex] = phaseLook();
    const tone = hex === C.red ? "red" : hex === C.green ? "green" : "accent";
    const restart = !!session.nextPlayRestarts && !session.matchActive;
    const pl = session.matchActive ? "In match" : restart ? "Restart game" : "Play";
    const h = fx.hot;
    const banner = { show: h.state === "downloading" || h.state === "ready" };
    if (banner.show) {
      const pct = h.state === "ready" ? 100 : h.size > 0 ? Math.min(99, Math.floor((h.got || 0) * 100 / h.size)) : 0;
      banner.text = tr(h.state === "ready" ? "Script " + h.build + " downloaded. Restart the game to use it." : "New script " + h.build + ", downloading " + pct + "%");
      banner.pct = pct;
      banner.tone = h.state === "ready" ? "green" : "accent";
    }
    const map = MAPS[state.mapIndex], mode = MODES[state.modeIndex];
    return {
      vals,
      inMatch: !!session.matchActive,
      gfxOn: !!state.gfx.on,
      phase: { text: tr(label), tone },
      play: { text: tr(pl), tone: restart ? "red" : "accent", on: session.phase === "MENU" },
      banner,
      txt: {
        hot: tr(hotLabel()),
        ver: tr("Version") + " " + APK + "    " + tr("Script") + " " + BUILD + (BOOT_INFO.from === "hot" ? "" : "  " + tr("Built-in")),
        foot: [mode && mode.mapLabel ? tr(mode.mapLabel) : map ? tr(map.label) : "", mode ? tr(mode.label) : "", tr(DIFFICULTIES[state.difficultyIndex] || "")].filter(Boolean).join("    ")
      },
      ball: { idle: ballIdle(), concealed: ballConcealed() },
      optAsk: brAsk()
    };
  }
  // battle royale is still experimental: say so before it's picked
  function brAsk() {
    const i = MODES.findIndex((m) => m.id === "br"), zh = zhOn();
    if (i < 0) return {};
    return { ["mode:" + i]: zh ? {
      title: "\u5927\u9003\u6740\uff08\u5b9e\u9a8c\uff09",
      text: "\u8be5\u6a21\u5f0f\u4ec5\u4f9b\u5c1d\u9c9c\uff0c\u6ca1\u6709\u505a\u4efb\u4f55\u4f18\u5316\u548c\u6d4b\u8bd5\uff0c\u53ef\u80fd\u95ea\u9000\u3002\n\u76ee\u524d\u4e0d\u652f\u6301\u6dfb\u52a0\u4eba\u673a\uff0c\u5c40\u5185\u5f00\u7bb1\u5b50\u4f1a\u95ea\u9000\uff0c\u5730\u56fe\u53ea\u6709\u5f17\u5c14\u4e39\u65af\u514b\u3002",
      ok: "\u7ee7\u7eed"
    } : {
      title: "Battle Royale (Test)",
      text: "A preview only. Nothing here has been tuned or tested, and the game may close.\nBots are not supported, opening a supply box closes the game, and Verdansk is the only map.",
      ok: "Continue"
    } };
  }
  function nuiRefresh(force) {
    if (!state.panelShown && !force) return;
    const s = JSON.stringify(nuiState());
    if (s === nui.sent && !force) return;
    nui.sent = s;
    nuiCall(() => nui.cls.update(s));
  }
  function nuiBall() {
    nuiCall(() => nui.cls.update(JSON.stringify({ ball: { idle: ballIdle(), concealed: ballConcealed() } })));
  }
  function nuiBuild(activity) {
    const J2 = frida_java_bridge_default;
    const U = nuiLoad();
    const t0 = Date.now();
    state.activity = activity;
    OPTION_ROWS = null;
    const err = String(U.attach(activity, JSON.stringify(nuiSpec())) || "");
    if (err) {
      nui.err = "attach: " + err;
      state.activity = null;
      return false;
    }
    state.nuiOn = true;
    nui.sent = "";
    state.ball = J2.retain(U.ballView());
    state.panel = J2.retain(U.panelView());
    state.ballImage = J2.retain(U.ballImage());
    state.panelShown = false;
    state.ballHidden = ballConcealed();
    state.ui = { native: true };
    const decor = J2.cast(activity.getWindow().getDecorView(), J2.use("android.view.ViewGroup"));
    attachFpsView(activity, decor);
    applyRefreshRate(activity);
    setTimeout(() => onUi(() => {
      if (state.activity !== null) installPresentCounter(state.activity);
    }), 3e3);
    if (!state.ballWatch) {
      let lastMatch = session.matchActive;
      state.ballWatch = setInterval(() => {
        if (session.matchActive === lastMatch) return;
        lastMatch = session.matchActive;
        if (state.ballMode !== 1) return;
        if (state.nuiOn) nuiBall();
        else onUi(() => {
          if (!lastMatch) state.ballHidden = false;
          applyBallLook();
          if (!lastMatch && !state.panelShown) scheduleBallHide();
        });
      }, 1e3);
    }
    nuiPollStart();
    nuiFetchImages();
    const m = activity.getResources().getDisplayMetrics();
    log("UI attached (" + m.widthPixels.value + "x" + m.heightPixels.value + ") ball=true native " + (Date.now() - t0) + " ms");
    return true;
  }
  function nuiPollStart() {
    if (nui.timer !== null) return;
    const tick = () => {
      nui.timer = null;
      if (!state.nuiOn || state.disposing || nui.cls === null) return;
      let got = false;
      try {
        frida_java_bridge_default.perform(() => {
          const s = nui.cls.poll();
          if (s === null) return;
          got = true;
          for (const ev of String(s).split("\n")) nuiEvent(ev);
        });
      } catch (e) {
        log("native ui poll: " + e);
      }
      nui.quiet = got ? 0 : nui.quiet + 1;
      nui.timer = setTimeout(tick, state.panelShown || nui.quiet < 20 ? 50 : 200);
    };
    nui.timer = setTimeout(tick, 50);
  }
  function nuiEvent(ev) {
    if (!ev) return;
    if (ev.startsWith("log:")) {
      log(ev.slice(4));
      return;
    }
    if (ev.startsWith("km:")) {
      keymapEvent(ev.slice(3));
      return;
    }
    if (ev.startsWith("gun:")) {
      gunEvent(ev.slice(4));
      return;
    }
    if ((state.tapLogN = (state.tapLogN || 0) + 1) <= 200) log("tap: " + ev);
    if (ev.startsWith("notice:ack:")) {
      storage.write("wzm_notice_read", ev.slice(11));
      return;
    }
    if (ev.startsWith("community:")) {
      if (ev === "community:open") {
        state.communityOpen = true;
        installPickHook();
      } else if (ev === "community:close") state.communityOpen = false;
      else if (ev === "community:log") communityLog();
      return;
    }
    if (ev.startsWith("cfg:")) {
      applySharedConfig(ev.slice(4));
      return;
    }
    try {
      if (ev === "panel:1" || ev === "panel:0") nuiPanelChanged(ev === "panel:1");
      else if (ev.startsWith("nav:")) state.tab = ev.slice(4);
      else if (ev === "lang") onUi(() => onAction("lang"));
      else onAction(ev);
    } catch (e) {
      log("tap " + ev + ": " + e + " " + (e.stack || ""));
      toast(("Error (" + ev + "): " + e).slice(0, 200));
      try {
        refreshUi(true);
      } catch (_) {
      }
    }
  }
  function nuiPanelChanged(shown) {
    state.panelShown = shown;
    if (!shown) return;
    state.ballHidden = false;
    nuiRefresh(false);
    noticeCheck("panel");
    if (fx.hot.state === "ready") toast("Script " + fx.hot.build + " is ready. Restart the game to use it.");
    else maybeCheckHot("panel");
    if (!state.diagDone) onUi(diagPanel);
  }
  function nuiFetchImages() {
    const J2 = frida_java_bridge_default;
    try {
      const bf = nuiImg("ball_b" + BUILD);
      if (!J2.use("java.io.File").$new(bf).exists()) {
        J2.use("java.io.File").$new(FILES_DIR + "/wzm_cache").mkdirs();
        const bytes = J2.use("android.util.Base64").decode.overload("java.lang.String", "int").call(J2.use("android.util.Base64"), BALL_JPG, 0);
        const os = J2.use("java.io.FileOutputStream").$new(bf);
        os.write(bytes);
        os.close();
      }
    } catch (e) {
      log("builtin ball file: " + e);
    }
    const want = [];
    for (const p of PEOPLE) {
      want.push([p.id, p.photo]);
      for (const [icon] of p.links) want.push(["icon_" + icon, SITE + "/about/icons/" + icon + ".png"]);
    }
    const missing = want.filter(([n]) => !J2.use("java.io.File").$new(nuiImg(n)).exists());
    if (!missing.length) return;
    onJavaThread(() => {
      let got = 0;
      for (const [n, url] of missing) {
        try {
          const r = http("GET", url, null, {}, 2097152);
          if (r.code !== 200 || r.data === null) continue;
          J2.use("java.io.File").$new(FILES_DIR + "/wzm_cache").mkdirs();
          const os = J2.use("java.io.FileOutputStream").$new(nuiImg(n));
          os.write(r.data);
          os.close();
          got++;
        } catch (e) {
          log("image download " + n + ": " + e);
        }
      }
      if (got) nuiCall(() => nui.cls.update("{\"imgs\":true}"));
    });
  }
  function buildUi(activity) {
    if (!nui.err) {
      try {
        if (nuiBuild(activity)) return;
      } catch (e) {
        if (!nui.err) nui.err = String(e);
      }
      log("native ui: fallback " + nui.err);
      state.nuiOn = false;
      try {
        if (nui.cls !== null) nui.cls.detach();
      } catch (_) {
      }
    }
    legacyBuildUi(activity);
  }
  function refreshUi(force) {
    if (state.nuiOn) return nuiRefresh(force);
    return legacyRefreshUi(force);
  }
  function setPanelVisible(show) {
    if (!state.nuiOn) return legacySetPanelVisible(show);
    if (state.panel === null) return;
    show = !!show;
    if (show) nuiRefresh(true);
    state.panelShown = show;
    nuiCall(() => nui.cls.update(show ? "{\"panel\":true}" : "{\"panel\":false}"));
  }
  function applyBallLook() {
    if (state.nuiOn) return nuiBall();
    return legacyApplyBallLook();
  }
  function scheduleBallHide() {
    if (state.nuiOn) return;
    return legacyScheduleBallHide();
  }
  function showBall() {
    if (state.nuiOn) return nuiBall();
    return legacyShowBall();
  }
  function detachUi() {
    if (!state.nuiOn) return legacyDetachUi();
    detachFpsView();
    state.nuiOn = false;
    try {
      nui.cls.detach();
    } catch (e) {
      log("native ui detach: " + e);
    }
    nui.sent = "";
    state.ball = null;
    state.ballImage = null;
    state.panel = null;
    state.ui = {};
    state.activity = null;
    state.drag = null;
    state.ballDrag = null;
  }
  function registerUiClasses() {
    if (state.uiClassReady) return;
    const OnClickListener = frida_java_bridge_default.use("android.view.View$OnClickListener");
    const OnTouchListener = frida_java_bridge_default.use("android.view.View$OnTouchListener");
    const callbacks = frida_java_bridge_default.use("android.app.Application$ActivityLifecycleCallbacks");
    const click = frida_java_bridge_default.registerClass({
      name: "com.wzm.offline.internal.R7Click",
      implements: [OnClickListener],
      methods: { onClick(view) {
        let tag = "";
        try {
          tag = String(view.getTag());
          if ((state.tapLogN = (state.tapLogN || 0) + 1) <= 200) log("tap: " + tag);
          onAction(tag);
        } catch (e) {
          log("tap " + tag + ": " + e + " " + (e.stack || ""));
          toast(("Error (" + tag + "): " + e).slice(0, 200));
          try {
            refreshUi(false);
          } catch (_) {
          }
        }
      } }
    });
    const drag = frida_java_bridge_default.registerClass({
      name: "com.wzm.offline.internal.R7PanelDrag",
      implements: [OnTouchListener],
      methods: { onTouch(_v, ev) {
        if (state.panel === null) return false;
        try {
          const a = ev.getActionMasked();
          if (a === 0) {
            state.drag = {
              x: ev.getRawX(),
              y: ev.getRawY(),
              tx: state.panel.getTranslationX(),
              ty: state.panel.getTranslationY()
            };
            return true;
          }
          if (a === 2 && state.drag !== null) {
            state.panel.setTranslationX(state.drag.tx + ev.getRawX() - state.drag.x);
            state.panel.setTranslationY(state.drag.ty + ev.getRawY() - state.drag.y);
            return true;
          }
          if (a === 1 || a === 3) {
            state.drag = null;
            return true;
          }
        } catch (e) {
          log("drag: " + e);
        }
        return false;
      } }
    });
    const ballDrag = frida_java_bridge_default.registerClass({
      name: "com.wzm.offline.internal.R7BallDrag",
      implements: [OnTouchListener],
      methods: { onTouch(_v, ev) {
        const ball = state.ball;
        if (ball === null || state.activity === null) return false;
        try {
          const a = ev.getActionMasked();
          if (a === 0) {
            state.ballDrag = {
              x: ev.getRawX(),
              y: ev.getRawY(),
              tx: ball.getTranslationX(),
              ty: ball.getTranslationY(),
              moved: false,
              wasHidden: !!state.ballHidden
            };
            if (ballTimer !== null) {
              clearTimeout(ballTimer);
              ballTimer = null;
            }
            if (!state.ballHidden) {
              ball.setScaleX(0.9);
              ball.setScaleY(0.9);
            }
            return true;
          }
          if (a === 2 && state.ballDrag !== null) {
            const dx = ev.getRawX() - state.ballDrag.x, dy = ev.getRawY() - state.ballDrag.y;
            if (Math.abs(dx) + Math.abs(dy) > dp(8)) {
              if (!state.ballDrag.moved && state.ballHidden) {
                state.ballHidden = false;
                ball.setAlpha(ballIdle());
              }
              state.ballDrag.moved = true;
            }
            if (!state.ballDrag.moved) return true;
            const decor = state.activity.getWindow().getDecorView();
            const x = Math.max(-ball.getLeft(), Math.min(decor.getWidth() - ball.getLeft() - ball.getWidth(), state.ballDrag.tx + dx));
            const y = Math.max(-ball.getTop(), Math.min(decor.getHeight() - ball.getTop() - ball.getHeight(), state.ballDrag.ty + dy));
            ball.setTranslationX(x);
            ball.setTranslationY(y);
            return true;
          }
          if (a === 1 || a === 3) {
            ball.setScaleX(1);
            ball.setScaleY(1);
            const moved = state.ballDrag !== null && state.ballDrag.moved;
            const wasHidden = state.ballDrag !== null && state.ballDrag.wasHidden;
            state.ballDrag = null;
            if (!moved && a === 1 && !wasHidden) {
              ball.setScaleX(0.86);
              ball.setScaleY(0.86);
              ball.animate().scaleX(1).scaleY(1).setDuration(250).setInterpolator(interp(0.05, 0.7, 0.1, 1)).start();
            }
            if (moved) {
              const decor = state.activity.getWindow().getDecorView();
              const center = ball.getLeft() + ball.getTranslationX() + ball.getWidth() / 2;
              const target = center < decor.getWidth() / 2 ? -ball.getLeft() + dp(6) : decor.getWidth() - ball.getLeft() - ball.getWidth() - dp(6);
              ball.animate().translationX(target).setDuration(220).setInterpolator(interp(0.2, 0, 0, 1)).start();
              if (!state.panelShown) scheduleBallHide();
            } else if (a === 1) {
              if (wasHidden) showBall();
              else onAction("toggle");
            } else if (!state.panelShown) scheduleBallHide();
            return true;
          }
        } catch (e) {
          log("ball: " + e);
        }
        return false;
      } }
    });
    const methods = {
      onActivityPreCreated() {
      },
      onActivityPostCreated() {
      },
      onActivityPreStarted() {
      },
      onActivityPostStarted() {
      },
      onActivityPreResumed() {
      },
      onActivityPostResumed() {
      },
      onActivityPrePaused() {
      },
      onActivityPostPaused() {
      },
      onActivityPreStopped() {
      },
      onActivityPostStopped() {
      },
      onActivityPreSaveInstanceState() {
      },
      onActivityPostSaveInstanceState() {
      },
      onActivityPreDestroyed() {
      },
      onActivityPostDestroyed() {
      },
      onActivityCreated() {
      },
      onActivityStarted() {
      },
      onActivityStopped() {
      },
      onActivitySaveInstanceState() {
      },
      onActivityResumed(activity) {
        scheduleActivity(activity);
      },
      onActivityPaused(activity) {
        try {
          if (state.communityOpen) log("activity paused (community open, panel kept)");
        } catch (_) {
        }
      },
      onActivityDestroyed(activity) {
        forgetActivity(activity);
      }
    };
    const reflected = callbacks.class.getMethods();
    for (let i = 0; i < reflected.length; i++) {
      const name = String(reflected[i].getName());
      if (name.startsWith("onActivity") && !Object.prototype.hasOwnProperty.call(methods, name))
        methods[name] = function() {
        };
    }
    const lifecycle = frida_java_bridge_default.registerClass({
      name: "com.wzm.offline.internal.R7Lifecycle",
      implements: [callbacks],
      methods
    });
    const tap = frida_java_bridge_default.registerClass({
      name: "com.wzm.offline.internal.R7Tap",
      implements: [OnTouchListener],
      methods: { onTouch(v, ev) {
        try {
          const a = ev.getActionMasked();
          if (a === 0) {
            if ((state.tapLogN = (state.tapLogN || 0) + 1) <= 40) log("tap down: " + String(v.getTag()));
            state.tapDown = { x: ev.getRawX(), y: ev.getRawY(), moved: false };
            v.setPressed(true);
            return true;
          }
          if (a === 2) {
            const t = state.tapDown;
            if (t && Math.abs(ev.getRawX() - t.x) + Math.abs(ev.getRawY() - t.y) > dp(14)) {
              t.moved = true;
              v.setPressed(false);
            }
            return true;
          }
          if (a === 1) {
            const t = state.tapDown;
            state.tapDown = null;
            v.setPressed(false);
            if (t && !t.moved) {
              let tag = String(v.getTag());
              if (tag.startsWith("sel:")) {
                const w = v.getWidth(), x = ev.getX();
                const right = w - dp(4);
                if (x > right - dp(70) && x <= right + dp(4)) tag = (x < right - dp(30) ? "dec:" : "inc:") + tag.slice(4);
              }
              log("tap: " + tag);
              try {
                onAction(tag);
              } catch (e) {
                log("tap " + tag + ": " + e + " " + (e.stack || ""));
                toast(("Error (" + tag + "): " + e).slice(0, 200));
                try {
                  refreshUi();
                } catch (_) {
                }
              }
            }
            return true;
          }
          if (a === 3) {
            state.tapDown = null;
            v.setPressed(false);
            return true;
          }
        } catch (e) {
          log("tap: " + e);
        }
        return false;
      } }
    });
    state.uiClasses = { click, tap, drag, ballDrag, lifecycle };
    state.uiClassReady = true;
  }
  function uiAllowed() {
    return state.nativeReady || state.menuContinuity || state.everReady;
  }
  function showForActivity(activity) {
    if (state.disposing) return;
    try {
      if (!state.uiClassReady) {
        state.pendingActivity = frida_java_bridge_default.retain(activity);
        return;
      }
      if (String(activity.getClass().getName()) !== GAME_ACTIVITY || activity.isFinishing()) return;
      if (!uiAllowed()) {
        state.pendingActivity = frida_java_bridge_default.retain(activity);
        return;
      }
      if (state.ball !== null && state.activity !== null && state.activity.equals(activity)) return;
      detachUi();
      state.pendingActivity = null;
      buildUi(frida_java_bridge_default.retain(activity));
    } catch (e) {
      log("UI attach failed: " + e + " " + (e.stack || ""));
      detachUi();
      reportNoUi("attach");
    }
  }
  // The panel failed to appear: send the log once per script version so the cause can be read.
  // is the game in the foreground (no frames in background)
  globalThis.wzmForeground = () => {
    let fg = true;
    try {
      frida_java_bridge_default.performNow(() => {
        const info = frida_java_bridge_default.use("android.app.ActivityManager$RunningAppProcessInfo").$new();
        frida_java_bridge_default.use("android.app.ActivityManager").getMyMemoryState(info);
        fg = info.importance.value <= 200;
      });
    } catch (_) {
    }
    return fg;
  };
  function reportNoUi(why) {
    const key = "wzm_noui_build";
    if (storage.read(key) === String(BUILD)) return;
    storage.write(key, String(BUILD));
    log("no floating ball (" + why + "), uploading log");
    toast("Panel failed to load, log sent automatically");
    setTimeout(() => uploadLogs("noui", "", true, true), 3e3);
  }
  function scheduleActivity(activity) {
    const retained = frida_java_bridge_default.retain(activity);
    frida_java_bridge_default.scheduleOnMainThread(() => showForActivity(retained));
  }
  function forgetActivity(activity) {
    const past = frida_java_bridge_default.retain(activity);
    frida_java_bridge_default.scheduleOnMainThread(() => {
      if (state.pendingActivity !== null && state.pendingActivity.equals(past)) state.pendingActivity = null;
      if (state.activity !== null && state.activity.equals(past)) detachUi();
    });
  }
  function findExistingActivity() {
    try {
      frida_java_bridge_default.choose(GAME_ACTIVITY, {
        onMatch(a) {
          if (!a.isFinishing()) scheduleActivity(a);
        },
        onComplete() {
        }
      });
    } catch (e) {
      log("activity lookup: " + e);
    }
  }
