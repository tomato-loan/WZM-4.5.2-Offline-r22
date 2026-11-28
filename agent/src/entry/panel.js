  var GFX_SUBTABS = [
    { id: "display", label: "Display", sections: ["DISPLAY"] },
    { id: "quality", label: "Quality", sections: ["ANTI-ALIASING & SHARPNESS", "TEXTURES & DETAIL"] },
    { id: "effects", label: "Effects", sections: ["LIGHTING & EFFECTS", "ACCESSIBILITY"] },
    { id: "advanced", label: "Advanced", sections: ["ADVANCED (UNLABELLED GAME SETTINGS \u2014 MAY CRASH)"] }
  ];
  function gfxRows() {
    const rows = [{ key: "on", sub: "display", label: "Graphics Override", toggle: true, live: true }];
    for (const s of GFX_SPEC) {
      const sub = GFX_SUBTABS.find((t) => t.sections.includes(s.section));
      rows.push({ key: s.key, sub: sub ? sub.id : "advanced", label: s.label, toggle: !!s.toggle, options: s.options, live: s.live, note: s.note, spec: s });
    }
    return rows;
  }
  function optionRows() {
    const rows = [
      { key: "map", page: "match", label: "Map", options: MAPS.map((m) => m.label), get: () => state.mapIndex, set: (i) => {
        state.mapIndex = i;
        kcFix("map");
      } },
      { key: "mode", page: "match", label: "Mode", options: MODES.map((m) => m.label), get: () => state.modeIndex, set: (i) => {
        state.modeIndex = i;
        kcFix("mode");
      } },
      { key: "diff", page: "match", label: "Difficulty", options: DIFFICULTIES.slice(), get: () => state.difficultyIndex, set: (i) => state.difficultyIndex = i },
      { key: "class", page: "match", label: "Class", options: ["1", "2", "3", "4", "5"], get: () => state.classIndex, set: (i) => state.classIndex = i },
      { key: "camera", page: "match", label: "Camera", options: ["First person", "Third person"], get: () => state.thirdPerson ? 1 : 0, set: (i) => {
        state.thirdPerson = i === 1;
        camera.set(state.thirdPerson);
      } },
      { key: "enemies", page: "match", label: "Enemies", stepper: true, min: 0, max: 10, get: () => state.enemies, set: (v) => {
        state.enemies = v;
      } },
      { key: "allies", page: "match", label: "Allies", stepper: true, min: 0, max: 9, get: () => state.friends, set: (v) => {
        state.friends = v;
      } },
      { key: "fpsview", page: "tools", label: "FPS counter", options: ["Off", "On"], get: () => state.fpsOverlay ? 1 : 0, set: (i) => setFpsOverlay(i === 1) },
      { key: "refresh", page: "tools", label: "High refresh rate", options: ["Off", "On"], get: () => state.highRefresh ? 1 : 0, set: (i) => {
        state.highRefresh = i === 1;
        if (state.activity !== null) applyRefreshRate(state.activity);
      } },
      { key: "ballmode", page: "tools", label: "Floating ball", options: ["Show", "Hide in match", "Always hide"], get: () => state.ballMode, set: (i) => {
        state.ballMode = i;
        onUi(applyBallLook);
      } },
      { key: "ballalpha", page: "tools", label: "Ball opacity", stepper: true, min: 2, max: 10, fmt: (v) => v * 10 + "%", get: () => state.ballAlpha, set: (v) => {
        state.ballAlpha = v;
        onUi(applyBallLook);
      } },
      { key: "celldl", page: "gfx", sub: "display", label: "HD models on mobile data", options: ["Off", "On"], get: () => state.cellDl ? 1 : 0, set: (i) => {
        state.cellDl = i === 1;
        cellular.done = false;
        cellular.check();
        if (netNative.phase === "lobby") setTimeout(() => netPush("hd download " + (state.cellDl ? "on" : "off")), 0);
      } },
    ];
    for (const r of gfxRows()) {
      rows.push({
        key: "g." + r.key,
        page: "gfx",
        sub: r.sub,
        label: r.label,
        gfx: r,
        risky: !!r.note && /Experimental|crash|flicker/i.test(r.note) || r.sub === "advanced",
        options: r.toggle ? ["Off", "On"] : r.options,
        get: () => r.toggle ? state.gfx[r.key] ? 1 : 0 : Math.max(0, r.options.indexOf(state.gfx[r.key])),
        set: (i) => {
          const v = r.toggle ? i === 1 : r.options[i];
          if (session.matchActive && GFX_HOLD_KEYS.includes(r.key) && state.gfx[r.key] !== v) toast(tr("Saved. It takes effect when you are back in the lobby."));
          state.gfx[r.key] = v;
          gfxChanged();
        }
      });
    }
    return rows;
  }
  function kcBlocked() {
    const map = MAPS[state.mapIndex], mode = MODES[state.modeIndex];
    return KC_BLOCK && !!map && !!mode && mode.native === KC_MODE && map.native !== KC_MAP;
  }
  function kcFix(changed) {
    if (!kcBlocked()) return false;
    const from = MAPS[state.mapIndex].native;
    if (changed === "mode") {
      state.mapIndex = Math.max(0, MAPS.findIndex((m) => m.native === KC_MAP));
      toast("Kill Confirmed runs on Nuketown only for now. Switched to Nuketown.");
    } else {
      state.modeIndex = Math.max(0, MODES.indexOf(KC_FALLBACK));
      toast("Kill Confirmed runs on Nuketown only for now. Switched to Team Deathmatch.");
    }
    log("kc: panel " + changed + " on " + from + ", now " + MAPS[state.mapIndex].native + " / " + MODES[state.modeIndex].label);
    return true;
  }
  var OPTION_ROWS = null;
  function rowsFor(page) {
    if (OPTION_ROWS === null) OPTION_ROWS = optionRows();
    return OPTION_ROWS.filter((r) => r.page === page);
  }
  function findRow(key) {
    if (OPTION_ROWS === null) OPTION_ROWS = optionRows();
    return OPTION_ROWS.find((r) => r.key === key);
  }
  var DESC = {
    on: "When off, everything follows the game's own graphics settings. Changed during a match, it takes effect back in the lobby.",
    res: "Sharper at higher values, but uses more battery and runs hotter. Changed during a match, it takes effect back in the lobby.",
    dynamic: "When the phone struggles, the game drops the resolution and the picture turns blurry. Changed during a match, it takes effect back in the lobby.",
    preset: "The game's internal render level. Native keeps the most detail. Changed during a match, it takes effect back in the lobby.",
    fps: "Frames per second. Higher feels smoother but heats the phone faster.",
    aa: "Removes jagged edges. SMAA looks best.",
    smaa: "How fine the edge smoothing is. Low is already the top level on mobile.",
    temporal: "Blends recent frames to smooth edges, can leave trails in motion. Best left off.",
    upscaler: "CAS makes the picture crisper. FSR 1 is for upscaling low resolutions.",
    sharpen: "Sharpening strength. Too high and edges start to glow.",
    tex: "Texture detail, applied when a map loads. The highest level can flash grey patches.",
    detail: "How detailed distant objects are, applied when a map loads.",
    filter: "Keeps the ground sharp when seen at an angle. 16x is the clearest.",
    refl: "Reflections on water and floors. Experimental: patches of colour on Crash.",
    shadows: "How far shadows reach and how many layers they use. Experimental.",
    ao: "Shading in corners and gaps. Experimental: Global Illumination crashes matches.",
    aoq: "Quality of the setting above. Turn that one on first.",
    blur: "Smearing when you turn quickly.",
    colorblind: "A colour filter over the whole screen for colour-blind players.",
    adv: "A game setting with no public name. Changing it may crash; Game default leaves it alone.",
    padkeep: "After a death the game sometimes switches back to touch. This turns controller mode back on during a match.",
    celldl: "Lets the game fetch HD character and weapon models on mobile data. Uses data.",
    map: "Nuketown and Crash are the most stable. Verdansk is huge and loads slowly.",
    mode: "Team Deathmatch is the most tested. Kill Confirmed runs on Nuketown only for now.",
    diff: "How well the bots aim and move.",
    class: "Which Gear Up loadout you spawn with.",
    random: "Spawn with one of your five loadouts, picked at random each match.",
    camera: "Switches right away, even in the middle of a match.",
    enemies: "0 to 10. More bots need a stronger phone.",
    allies: "Bots on your side. Set both to 0 to walk the map alone.",
    fpsview: "Shows the frame rate in the top left corner.",
    refresh: "Switches the screen to its highest refresh rate. Use with Uncapped in Graphics.",
    ballmode: "Hidden, it stays where it was. Tap that spot twice to open the panel.",
    ballalpha: "Lower is more see-through. 20% at the lowest.",
    padmode: "Game handles it passes the controller straight to the game. Try Script handles it only if the controller acts up.",
    rejoin: "After a freeze or crash, the game goes back to your last match.",
  };
  function labelBlock(label, desc) {
    const J2 = frida_java_bridge_default;
    const box = vbox();
    const lab = plain(label, 14, C.text);
    lab.setSingleLine(true);
    lab.setEllipsize(J2.use("android.text.TextUtils$TruncateAt").END.value);
    box.addView(lab, LP(MATCH_W, WRAP));
    if (desc) {
      const d = plain(desc, 12, C.muted);
      d.setMaxLines(3);
      d.setLineSpacing(dp(2), 1);
      box.addView(d, margins(LP(MATCH_W, WRAP), 0, 5, 0, 0));
    }
    return box;
  }
  function settingRow(parent, r) {
    const J2 = frida_java_bridge_default;
    const row = hbox();
    row.setMinimumHeight(dp(56));
    row.setPadding(0, dp(8), 0, dp(8));
    const dk = r.key.replace(/^g\./, "").replace(/^adv\d+$/, "adv");
    const labBox = labelBlock(r.label, DESC[r.key] || DESC[dk] || r.note || "");
    row.addView(labBox, margins(LP(dp(250), WRAP), 0, 0, 16, 0));
    const entry = { row: J2.retain(row), shown: -1, chips: [] };
    if (r.stepper) {
      const minus = pill("\u2212", "step:" + r.key + ":-1", C.chip, C.text, 16);
      const plus = pill("+", "step:" + r.key + ":1", C.chip, C.text, 16);
      const val = plain("", 15, C.text, "sans-serif-medium", 0);
      val.setGravity(17);
      row.addView(minus, LP(dp(40), dp(32)));
      row.addView(val, LP(dp(r.fmt ? 56 : 44), WRAP));
      row.addView(plus, LP(dp(40), dp(32)));
      entry.val = J2.retain(val);
    } else {
      const scroll = J2.use("android.widget.HorizontalScrollView").$new(state.activity);
      scroll.setHorizontalScrollBarEnabled(false);
      scroll.setOverScrollMode(2);
      const strip = hbox();
      r.options.forEach((o, i) => {
        const c = pillParts(o, "opt:" + r.key + ":" + i, C.chip, C.sub, 13);
        strip.addView(c.box, margins(LP(WRAP, dp(32)), 0, 0, 6, 0));
        entry.chips.push(J2.retain(c.tv));
      });
      scroll.addView(strip);
      row.addView(scroll, LP(0, WRAP, 1));
    }
    parent.addView(row, margins(LP(MATCH_W, WRAP), 0, 0, 0, 0));
    return entry;
  }
  function paintRow(r, entry, force) {
    const v = r.get();
    if (r.stepper) {
      if (entry.shown !== v || force) entry.val.setText(frida_java_bridge_default.use("java.lang.String").$new(r.fmt ? r.fmt(v) : String(v)));
      entry.shown = v;
      return;
    }
    if (entry.shown === v && !force) return;
    const animate = !force && entry.shown !== -1;
    const TD = frida_java_bridge_default.use("android.graphics.drawable.TransitionDrawable");
    entry.chips.forEach((c, i) => {
      const on = i === v;
      if (animate && i !== v && i !== entry.shown) return;
      if (animate) {
        // Fade the fill between off and on, and give the new pick a small pop.
        const td = TD.$new([rounded(on ? C.chip : C.chipOn, 8), rounded(on ? C.chipOn : C.chip, 8)]);
        td.setCrossFadeEnabled(true);
        c.setBackground(ripple(td));
        td.startTransition(160);
        if (on) {
          c.setScaleX(0.92);
          c.setScaleY(0.92);
          c.animate().scaleX(1).scaleY(1).setDuration(220).setInterpolator(interp(0.05, 0.7, 0.1, 1)).start();
        }
      } else c.setBackground(ripple(rounded(on ? C.chipOn : C.chip, 8)));
      c.setTextColor(color(on ? C.onAccent : C.sub));
    });
    entry.shown = v;
  }
  function sectionTitle(parent, label, first) {
    const t = plain(label, 12, C.muted, "sans-serif-medium", 0);
    parent.addView(t, margins(LP(WRAP, WRAP), 0, first ? 6 : 22, 0, 8));
  }
  function card(parent) {
    const c = vbox();
    parent.addView(c, LP(MATCH_W, WRAP));
    return c;
  }
  function divider(parent) {
    const v = frida_java_bridge_default.use("android.view.View").$new(state.activity);
    v.setBackgroundColor(color(C.line));
    parent.addView(v, LP(MATCH_W, 1));
  }
  function rowsInCard(p, title, first, rows, ui) {
    if (!rows.length) return;
    sectionTitle(p.body, title, first);
    const c = card(p.body);
    rows.forEach((r) => {
      divider(c);
      ui.opts[r.key] = settingRow(c, r);
    });
  }
  function page() {
    const J2 = frida_java_bridge_default;
    const scroll = J2.use("android.widget.ScrollView").$new(state.activity);
    scroll.setVerticalScrollBarEnabled(false);
    scroll.setOverScrollMode(2);
    const body = vbox();
    body.setPadding(dp(22), dp(10), dp(22), dp(18));
    scroll.addView(body);
    return { scroll, body };
  }
  function buildMatchPage(ui) {
    const p = page();
    for (const r of rowsFor("match")) ui.opts[r.key] = settingRow(p.body, r);
    return p.scroll;
  }
  function buildGfxPage(ui) {
    const p = page();
    const rows = rowsFor("gfx");
    GFX_SUBTABS.forEach((s, i) => {
      const list = rows.filter((r) => r.sub === s.id);
      if (!list.length) return;
      sectionTitle(p.body, s.label, i === 0);
      for (const r of list) ui.opts[r.key] = settingRow(p.body, r);
    });
    return p.scroll;
  }
  function actionRow(parent, label, buttons, desc) {
    const row = hbox();
    row.setMinimumHeight(dp(56));
    row.setPadding(0, dp(8), 0, dp(8));
    row.addView(labelBlock(label, desc || ""), margins(LP(dp(250), WRAP), 0, 0, 16, 0));
    const out = {};
    for (const [text2, tag] of buttons) {
      const b = pill(text2, tag, C.chip, C.text, 13);
      row.addView(b, margins(LP(WRAP, dp(32)), 0, 0, 8, 0));
      out[tag] = frida_java_bridge_default.retain(b);
    }
    parent.addView(row, LP(MATCH_W, WRAP));
    return { row, out };
  }
  function buildToolsPage(ui) {
    const p = page();
    for (const r of rowsFor("tools")) ui.opts[r.key] = settingRow(p.body, r);
    actionRow(p.body, "Logs", [["Upload", "btn:upload"], ["Export", "btn:export"]], "Upload sends this session's log to the developer. Export saves a copy you can forward.");
    if (detectShell() === "launcher") actionRow(p.body, "Data pack", [["Open pack page", "btn:pack"]], "Closes the game and opens the data pack page, where you can import your own zip.");
    const a = actionRow(p.body, "Script", [["Check", "btn:check"]], "New versions download in the background and apply on the next launch.");
    const hv = plain("", 13, C.sub);
    a.row.addView(hv, margins(LP(WRAP, WRAP), 4, 0, 0, 0));
    ui.hotText = frida_java_bridge_default.retain(hv);
    return p.scroll;
  }
  function remoteImage(name, url, round) {
    const J2 = frida_java_bridge_default;
    const iv = J2.use("android.widget.ImageView").$new(state.activity);
    if (round) {
      const bg = J2.use("android.graphics.drawable.GradientDrawable").$new();
      bg.setShape(1);
      bg.setColor(color(C.chip));
      iv.setBackground(bg);
      iv.setClipToOutline(true);
      iv.setScaleType(J2.use("android.widget.ImageView$ScaleType").CENTER_CROP.value);
    } else iv.setScaleType(J2.use("android.widget.ImageView$ScaleType").FIT_CENTER.value);
    const keep = J2.retain(iv);
    const path = FILES_DIR + "/wzm_cache/" + name + ".png";
    const BF = J2.use("android.graphics.BitmapFactory");
    const show = () => {
      try {
        const bmp = BF.decodeFile(path);
        if (bmp !== null) keep.setImageBitmap(bmp);
      } catch (e) {
        log("image " + name + ": " + e);
      }
    };
    if (J2.use("java.io.File").$new(path).exists()) show();
    else onJavaThread(() => {
      try {
        const r = http("GET", url, null, {}, 2097152);
        if (r.code !== 200 || r.data === null) return;
        J2.use("java.io.File").$new(FILES_DIR + "/wzm_cache").mkdirs();
        const os = J2.use("java.io.FileOutputStream").$new(path);
        os.write(r.data);
        os.close();
        onUi(show);
      } catch (e) {
        log("image download " + name + ": " + e);
      }
    });
    return iv;
  }
  function groupAvatar() {
    const J2 = frida_java_bridge_default;
    const iv = J2.use("android.widget.ImageView").$new(state.activity);
    const bg = J2.use("android.graphics.drawable.GradientDrawable").$new();
    bg.setShape(1);
    bg.setColor(color(C.chip));
    iv.setBackground(bg);
    iv.setClipToOutline(true);
    iv.setScaleType(J2.use("android.widget.ImageView$ScaleType").CENTER_CROP.value);
    try {
      if (state.ballBitmap) iv.setImageBitmap(state.ballBitmap);
    } catch (e) {
      log("group avatar: " + e);
    }
    return iv;
  }
  function socialButton(icon, label, tag) {
    const inner = hbox();
    inner.setGravity(17);
    inner.setPadding(dp(12), 0, dp(14), 0);
    inner.setBackground(ripple(rounded(C.chip, 8)));
    inner.addView(remoteImage("icon_" + icon, SITE + "/about/icons/" + icon + ".png", false), LP(dp(16), dp(16)));
    inner.addView(plain(label, 13, C.text, "sans-serif-medium", 0), margins(LP(WRAP, WRAP), 8, 0, 0, 0));
    return tappable(inner, tag);
  }
  function personCard(parent, p, first) {
    const card = vbox();
    card.setPadding(dp(16), dp(16), dp(16), dp(14));
    card.setBackground(rounded(C.card, 12));
    const head = hbox();
    head.addView(p === GROUP ? groupAvatar() : remoteImage(p.id, p.photo, true), LP(dp(52), dp(52)));
    const names = vbox();
    names.addView(plain(p.name, 16, C.text, "sans-serif-medium", 0), LP(WRAP, WRAP));
    names.addView(plain(p.role, 12, C.muted), margins(LP(WRAP, WRAP), 0, 5, 0, 0));
    head.addView(names, margins(LP(0, WRAP, 1), 14, 0, 0, 0));
    card.addView(head, LP(MATCH_W, WRAP));
    const bio = plain(p.bio, 13, C.sub);
    bio.setLineSpacing(dp(3), 1);
    card.addView(bio, margins(LP(MATCH_W, WRAP), 0, 12, 0, 0));
    const scroll = frida_java_bridge_default.use("android.widget.HorizontalScrollView").$new(state.activity);
    scroll.setHorizontalScrollBarEnabled(false);
    scroll.setOverScrollMode(2);
    const links = hbox();
    for (const [icon, text2, tag] of p.links) links.addView(socialButton(icon, text2, tag), margins(LP(WRAP, dp(34)), 0, 0, 8, 0));
    scroll.addView(links);
    card.addView(scroll, margins(LP(MATCH_W, WRAP), 0, 14, 0, 0));
    parent.addView(card, margins(LP(0, WRAP, 1), first ? 0 : 6, 0, first ? 6 : 0, 0));
  }
  var PEOPLE = [
    { id: "author", name: "Pixel Gamer 4k", role: "Original author", photo: SITE + "/about/author.png", bio: "Original author of the WZM offline build. The reverse engineering, offline launch, local hosting and more all come from his work.", links: [["x", "@4k_isn", "link:x"]] },
    { id: "tomato", name: "\u756a\u8304\u9171\u8bf6", role: "Chinese edition", photo: SITE + "/about/tomato_192.png", bio: "Looks after this edition: hot updates, experimental features, crash recovery and the translation.", links: [["qq", "3758208070", "copy:qq"], ["bilibili", "Bilibili", "link:bili"]] }
  ];
  var LINKS = { x: "https://x.com/4k_isn", bili: "https://b23.tv/s2fNWzc", group: "https://qm.qq.com/q/hPdS5cKQMw", charge: "https://space.bilibili.com/3546919997541068" };
  var QQ_GROUP = "1135093006";
  var GROUP = { id: "qqgroup", name: "WZM Offline group", role: "QQ group " + QQ_GROUP, bio: "Ask questions, report bugs and hear about new versions first.", links: [["qq", "Copy group number", "copy:group"], ["qq", "Join group", "link:group"]] };
  var TIPS = [
    "Pick a map, mode and bots in Match, then tap Play. The first load takes about 30 seconds.",
    "Change loadouts in the game's Gear Up. After a match, Play turns into Exit game. Reopen the game to play again.",
    "If the game freezes or closes, logs upload on the next launch. You can also send them from Tools.",
    "New versions show at the top of this panel and apply after you restart the game."
  ];
  function buildAboutPage(ui) {
    const p = page();
    p.body.addView(plain("WZM Offline", 20, C.text, "sans-serif-medium", 0), margins(LP(WRAP, WRAP), 0, 6, 0, 0));
    const intro = plain("Since the official servers closed, this build keeps Call of Duty: Warzone Mobile playable offline. Local matches, custom graphics, and every operator skin and weapon camo unlocked.", 13, C.sub);
    intro.setLineSpacing(dp(3), 1);
    p.body.addView(intro, margins(LP(MATCH_W, WRAP), 0, 8, 0, 0));
    const ver = plain("", 12, C.muted);
    p.body.addView(ver, margins(LP(WRAP, WRAP), 0, 8, 0, 0));
    ui.aboutVer = frida_java_bridge_default.retain(ver);
    sectionTitle(p.body, "Authors", false);
    const pair = hbox();
    pair.setGravity(48);
    PEOPLE.forEach((x, i) => personCard(pair, x, i === 0));
    p.body.addView(pair, LP(MATCH_W, WRAP));
    sectionTitle(p.body, "QQ group", false);
    const gpair = hbox();
    personCard(gpair, GROUP, true);
    p.body.addView(gpair, LP(MATCH_W, WRAP));
    sectionTitle(p.body, "Tips", false);
    TIPS.forEach((t, i) => {
      const row = hbox();
      row.setGravity(48);
      row.addView(plain(String(i + 1), 13, C.accent, "sans-serif-medium", 0), LP(dp(22), WRAP));
      const tv = plain(t, 13, C.sub);
      tv.setLineSpacing(dp(3), 1);
      row.addView(tv, LP(0, WRAP, 1));
      p.body.addView(row, margins(LP(MATCH_W, WRAP), 0, i ? 10 : 0, 0, 0));
    });
    sectionTitle(p.body, "Notice", false);
    const note = plain("Free to share, not for sale. Call of Duty belongs to Activision. This project has no connection to Activision and is shared for learning only.", 12, C.muted);
    note.setLineSpacing(dp(3), 1);
    p.body.addView(note, LP(MATCH_W, WRAP));
    return p.scroll;
  }
  try {
    const n = applyTexts(storage.read("wzm_texts.txt"));
    if (n) log("texts.txt: " + n + " lines applied");
  } catch (e) {
    log("texts.txt apply: " + e);
  }
  var PAGES = [["match", "Match"], ["gfx", "Graphics"], ["tools", "Tools"], ["about", "About"]];
  function legacyBuildUi(activity) {
    const J2 = frida_java_bridge_default;
    state.activity = activity;
    OPTION_ROWS = null;
    const FLP = J2.use("android.widget.FrameLayout$LayoutParams");
    const View = J2.use("android.view.View");
    const metrics = activity.getResources().getDisplayMetrics();
    const screenW = Number(metrics.widthPixels.value), screenH = Number(metrics.heightPixels.value);
    const ui = { opts: {}, nav: {}, pages: {} };
    const panel = vbox();
    panel.setBackground(rounded(C.panel, 14, C.line, 1));
    panel.setElevation(dp(18));
    panel.setClickable(true);
    panel.setVisibility(View.GONE.value);
    const head = hbox();
    head.setPadding(dp(22), 0, dp(6), 0);
    head.setTag(J2.use("java.lang.String").$new("drag"));
    head.setOnTouchListener(state.uiClasses.drag.$new());
    head.addView(plain("WZM", 17, C.text, "sans-serif-medium", 0), LP(WRAP, WRAP));
    head.addView(plain(APK, 12, C.muted, "sans-serif-medium", 0), margins(LP(WRAP, WRAP), 8, 3, 0, 0));
    const dot = View.$new(activity);
    head.addView(dot, margins(LP(dp(7), dp(7)), 14, 0, 7, 0));
    ui.phase = plain("", 12, C.sub);
    head.addView(ui.phase, LP(WRAP, WRAP));
    head.addView(J2.use("android.widget.Space").$new(activity), LP(0, 1, 1));
    const lang = plain(zhOn() ? "EN" : "\u4e2d", 13, C.sub, "sans-serif-medium", 0);
    lang.setGravity(17);
    head.addView(tappable(lang, "lang"), LP(dp(44), dp(44)));
    const close = plain("\u2715", 15, C.sub);
    close.setGravity(17);
    head.addView(tappable(close, "close"), LP(dp(44), dp(44)));
    panel.addView(head, LP(MATCH_W, dp(54)));
    panel.addView(hairline(), LP(MATCH_W, 1));
    const banner = hbox();
    banner.setPadding(dp(22), dp(10), dp(22), dp(10));
    banner.setBackgroundColor(color(C.card));
    ui.bannerText = plain("", 13, C.text);
    banner.addView(ui.bannerText, LP(0, WRAP, 1));
    const track = J2.use("android.widget.FrameLayout").$new(activity);
    track.setBackground(rounded(C.chip, 3));
    ui.bannerFill = View.$new(activity);
    ui.bannerFill.setBackground(rounded(C.accent, 3));
    track.addView(ui.bannerFill, FLP.$new(0, dp(6)));
    banner.addView(track, margins(LP(dp(200), dp(6)), 16, 0, 0, 0));
    banner.setVisibility(View.GONE.value);
    panel.addView(banner, LP(MATCH_W, WRAP));
    ui.banner = banner;
    const body = hbox();
    body.setGravity(48);
    const nav = vbox();
    nav.setPadding(dp(10), dp(12), dp(10), dp(12));
    // One highlight that slides between tabs instead of each tab repainting its own fill.
    const navFrame = J2.use("android.widget.FrameLayout").$new(activity);
    const navInk = View.$new(activity);
    navInk.setBackground(rounded(C.chip, 8));
    const inkLp = FLP.$new(MATCH_W, dp(40));
    inkLp.setMargins(dp(10), dp(12), dp(10), 0);
    navFrame.addView(navInk, inkLp);
    ui.navInk = J2.retain(navInk);
    ui.navOrder = PAGES.map((x) => x[0]);
    for (const [id, label] of PAGES) {
      const item = plain(label, 14, C.sub);
      item.setGravity(16);
      item.setPadding(dp(14), 0, dp(10), 0);
      nav.addView(tappable(item, "nav:" + id), margins(LP(MATCH_W, dp(40)), 0, 0, 0, 4));
      ui.nav[id] = J2.retain(item);
    }
    navFrame.addView(nav, FLP.$new(MATCH_W, WRAP));
    // The nav scrolls when the update banner leaves too little height for all tabs.
    const navScroll = J2.use("android.widget.ScrollView").$new(activity);
    navScroll.setVerticalScrollBarEnabled(false);
    navScroll.setOverScrollMode(2);
    navScroll.setFillViewport(true);
    navScroll.addView(navFrame, FLP.$new(MATCH_W, WRAP));
    body.addView(navScroll, LP(dp(124), MATCH_W));
    body.addView(hairline(true), LP(1, MATCH_W));
    const holder = J2.use("android.widget.FrameLayout").$new(activity);
    const builders = { match: buildMatchPage, gfx: buildGfxPage, tools: buildToolsPage, about: buildAboutPage };
    for (const [id] of PAGES) {
      const pv = builders[id](ui);
      pv.setVisibility(View.GONE.value);
      holder.addView(pv, FLP.$new(MATCH_W, MATCH_W));
      ui.pages[id] = J2.retain(pv);
    }
    body.addView(holder, LP(0, MATCH_W, 1));
    panel.addView(body, LP(MATCH_W, 0, 1));
    panel.addView(hairline(), LP(MATCH_W, 1));
    const foot = hbox();
    foot.setPadding(dp(22), 0, dp(14), 0);
    foot.addView(J2.use("android.widget.Space").$new(activity), LP(0, 1, 1));
    ui.play = plain("Play", 15, "#16181B", "sans-serif-medium", 0);
    ui.play.setGravity(17);
    ui.play.setBackground(ripple(rounded(C.chipOn, 10)));
    ui.playBox = tappable(ui.play, "play");
    foot.addView(ui.playBox, margins(LP(dp(164), dp(42)), 12, 0, 0, 0));
    panel.addView(foot, LP(MATCH_W, dp(62)));
    const pw = Math.min(screenW - dp(40), dp(1020)), ph = screenH - dp(28);
    const panelLayout = FLP.$new(pw, ph);
    panelLayout.gravity.value = 17;
    const decor = J2.cast(activity.getWindow().getDecorView(), J2.use("android.view.ViewGroup"));
    const ball = ballView(activity);
    ball.setElevation(dp(20));
    ball.setAlpha(ballConcealed() ? 0 : ballIdle());
    ball.setOnTouchListener(state.uiClasses.ballDrag.$new());
    const size = dp(46);
    const ballLayout = FLP.$new(size, size);
    ballLayout.gravity.value = 48 | 8388611;
    ballLayout.leftMargin.value = dp(10);
    ballLayout.topMargin.value = Math.round(screenH * 0.42);
    ball.setFocusable(false);
    decor.addView(ball, ballLayout);
    // Touch-only overlay: none of it may take key focus, or a gamepad's buttons and sticks
    // go to the panel instead of the game's surface.
    panel.setFocusable(false);
    panel.setDescendantFocusability(393216);
    decor.addView(panel, panelLayout);
    attachFpsView(activity, decor);
    applyRefreshRate(activity);
    setTimeout(() => onUi(() => {
      if (state.activity !== null) installPresentCounter(state.activity);
    }), 3e3);
    state.panel = J2.retain(panel);
    state.ball = J2.retain(ball);
    state.panelShown = false;
    state.ballHidden = ballConcealed();
    scheduleBallHide();
    if (!state.ballWatch) {
      // toggle "hide in match" on match enter/exit
      let lastMatch = session.matchActive;
      state.ballWatch = setInterval(() => {
        if (session.matchActive === lastMatch) return;
        lastMatch = session.matchActive;
        if (state.ballMode === 1) onUi(() => {
          if (!lastMatch) state.ballHidden = false;
          applyBallLook();
          if (!lastMatch && !state.panelShown) scheduleBallHide();
        });
      }, 1e3);
    }
    ui.dot = J2.retain(dot);
    for (const k of ["phase", "play", "playBox", "banner", "bannerText", "bannerFill"]) ui[k] = J2.retain(ui[k]);
    state.ui = ui;
    state.paintedPage = null;
    try {
      refreshUi(true);
    } catch (e) {
      log("first paint: " + e + " " + (e.stack || ""));
    }
    log("UI attached (" + screenW + "x" + screenH + ") ball=" + (state.ball !== null));
  }
  var BALL_JPG = "__WZM_BALL_JPG__";
  // The floating button is the user's picture, cropped to a circle with a thin light rim.
  function ballView(activity) {
    try {
      return ballImageView(activity);
    } catch (e) {
      log("ball image view failed, using text ball: " + e);
      const J2 = frida_java_bridge_default;
      const t = plain("WZ", 12, "#FFFFFF", "sans-serif-medium", 1);
      t.setGravity(17);
      const bg = J2.use("android.graphics.drawable.GradientDrawable").$new();
      bg.setShape(1);
      bg.setColor(color("#EB141619"));
      bg.setStroke(dp(1), color("#40FFFFFF"));
      t.setBackground(bg);
      return t;
    }
  }
  function ballImageView(activity) {
    const J2 = frida_java_bridge_default;
    const iv = J2.use("android.widget.ImageView").$new(activity);
    try {
      if (!state.ballBitmap) {
        try {
          const f = J2.use("java.io.File").$new(BALL_ICON_FILE);
          if (f.exists()) {
            const bmp = J2.use("android.graphics.BitmapFactory").decodeFile(BALL_ICON_FILE);
            if (bmp !== null) state.ballBitmap = J2.retain(bmp);
          }
        } catch (e) {
          log("ball icon file: " + e);
        }
      }
      if (!state.ballBitmap) {
        const bytes = J2.use("android.util.Base64").decode.overload("java.lang.String", "int").call(J2.use("android.util.Base64"), BALL_JPG, 0);
        const bmp = J2.use("android.graphics.BitmapFactory").decodeByteArray(bytes, 0, bytes.length);
        if (bmp === null) throw new Error("bitmap decode returned null");
        state.ballBitmap = J2.retain(bmp);
      }
      iv.setImageBitmap(state.ballBitmap);
      state.ballImage = J2.retain(iv);
    } catch (e) {
      log("ball image: " + e);
    }
    iv.setScaleType(J2.use("android.widget.ImageView$ScaleType").CENTER_CROP.value);
    const bg = J2.use("android.graphics.drawable.GradientDrawable").$new();
    bg.setShape(1);
    bg.setColor(color("#FF1E2226"));
    iv.setBackground(bg);
    try {
      iv.setClipToOutline(true);
      const rim = J2.use("android.graphics.drawable.GradientDrawable").$new();
      rim.setShape(1);
      rim.setColor(0);
      rim.setStroke(dp(1.5), color("#B3FFFFFF"));
      iv.setForeground(rim);
    } catch (e) {
      log("ball rim: " + e);
    }
    // ImageView declares its own setAlpha(int), which hides View.setAlpha(float) from the bridge;
    // the rest of the code treats the ball as a plain View.
    return J2.cast(iv, J2.use("android.view.View"));
  }
  function legacyDetachUi() {
    detachFpsView();
    for (const v of [state.ball, state.panel]) {
      if (v === null) continue;
      try {
        const parent = v.getParent();
        if (parent !== null) frida_java_bridge_default.cast(parent, frida_java_bridge_default.use("android.view.ViewGroup")).removeView(v);
      } catch (e) {
        log("detach: " + e);
      }
    }
    state.ball = null;
    state.ballImage = null;
    state.panel = null;
    state.ui = {};
    state.activity = null;
    state.drag = null;
    state.ballDrag = null;
  }
  function phaseLook() {
    const p = session.phase;
    if (p === "FAILED") return ["Error", C.red];
    if (session.matchActive) return ["In match", C.accent];
    if (p === "MENU") return [session.snapshot().busy === "unlock" ? "Unlocking" : "Ready", C.green];
    return ["Starting", C.amber];
  }
  function paintBanner(ui) {
    const h = fx.hot, View = frida_java_bridge_default.use("android.view.View");
    const show = h.state === "downloading" || h.state === "ready";
    ui.banner.setVisibility(show ? View.VISIBLE.value : View.GONE.value);
    if (!show) return;
    let pct = 100;
    if (h.state === "downloading") pct = h.size > 0 ? Math.min(99, Math.floor((h.got || 0) * 100 / h.size)) : 0;
    const btxt = h.state === "ready" ? "Script " + h.build + " downloaded. Restart the game to use it." : "New script " + h.build + ", downloading " + pct + "%";
    if (ui.bannerShown !== btxt) {
      ui.bannerShown = btxt;
      ui.bannerText.setText(jtext(btxt));
    }
    const lp = ui.bannerFill.getLayoutParams();
    lp.width.value = Math.round(dp(200) * pct / 100);
    ui.bannerFill.setLayoutParams(lp);
    const fill = h.state === "ready" ? C.green : C.accent;
    if (ui.bannerFillHex !== fill) {
      ui.bannerFillHex = fill;
      ui.bannerFill.setBackground(rounded(fill, 3));
    }
  }
  function hotLabel() {
    const h = fx.hot;
    if (h.state === "checking") return "Checking\u2026";
    if (h.state === "downloading") return "Downloading script " + h.build + "\u2026";
    if (h.state === "ready") return "Script " + h.build + " ready, restart to apply";
    if (h.state === "failed") return "Check failed";
    if (h.state === "latest") return tr("Up to date") + "  " + APK + "  " + tr("Script") + " " + BUILD;
    return APK + "  " + tr("Script") + " " + BUILD;
  }
  function legacyRefreshUi(force) {
    const ui = state.ui;
    if (!ui || !ui.opts) return;
    // Hidden panel: nothing to paint. Opening it repaints whatever changed meanwhile.
    if (!state.panelShown && !force) return;
    const View = frida_java_bridge_default.use("android.view.View");
    const pageChanged = state.paintedPage !== state.tab;
    if (pageChanged || force) {
      for (const [id] of PAGES) {
        const on = id === state.tab;
        ui.pages[id].setVisibility(on ? View.VISIBLE.value : View.GONE.value);
        ui.nav[id].setTextColor(color(on ? C.text : C.sub));
        face(ui.nav[id], on ? "sans-serif-medium" : "sans-serif", 0);
        if (on && ui.title) {
          const lab = (PAGES.find((x) => x[0] === id) || [id, id])[1];
          ui.title.setText(frida_java_bridge_default.use("java.lang.String").$new(zhOn() ? tr(lab) : String(lab).toUpperCase()));
        }
        if (on && ui.navInk) {
          const y = ui.navOrder.indexOf(id) * dp(44);
          if (state.paintedPage === null || state.paintedPage === void 0 || force) ui.navInk.setTranslationY(y);
          else ui.navInk.animate().translationY(y).setDuration(240).setInterpolator(interp(0.2, 0, 0, 1)).start();
        }
        if (on && pageChanged && state.paintedPage !== null && state.paintedPage !== void 0 && !force) {
          const pv = ui.pages[id];
          pv.setAlpha(0);
          pv.setTranslationY(dp(14));
          pv.animate().alpha(1).translationY(0).setDuration(220).setInterpolator(interp(0.05, 0.7, 0.1, 1)).withLayer().start();
        }
      }
      state.paintedPage = state.tab;
    }
    for (const key of Object.keys(ui.opts)) {
      const r = findRow(key);
      if (!r) continue;
      if (r.page !== state.tab && !force) continue;
      paintRow(r, ui.opts[key], force || pageChanged);
      if (r.gfx) ui.opts[key].row.setAlpha(state.gfx.on || r.gfx.key === "on" ? 1 : 0.4);
    }
    if (ui.hotText) ui.hotText.setText(jtext(hotLabel()));
    if (ui.banner) paintBanner(ui);
    if (ui.aboutVer) ui.aboutVer.setText(jtext(tr("Version") + " " + APK + "    " + tr("Script") + " " + BUILD + (BOOT_INFO.from === "hot" ? "" : "  " + tr("Built-in"))));
    const [label, hex] = phaseLook();
    if (ui.paintedLabel !== label) {
      ui.paintedLabel = label;
      ui.phase.setText(jtext(label));
    }
    if (ui.paintedPhase !== hex) {
      ui.paintedPhase = hex;
      const dotBg = frida_java_bridge_default.use("android.graphics.drawable.GradientDrawable").$new();
      dotBg.setShape(1);
      dotBg.setColor(color(hex));
      ui.dot.setBackground(dotBg);
    }
    ui.playBox.setVisibility(View.VISIBLE.value);
    {
      const restart = !!session.nextPlayRestarts;
      const pl = session.matchActive ? "In match" : restart ? "Restart game" : "Play";
      if (ui.playLabel !== pl) {
        ui.playLabel = pl;
        ui.play.setText(jtext(pl));
      }
      const playFill = restart && !session.matchActive ? C.red : C.chipOn;
      if (ui.playFill !== playFill) {
        ui.playFill = playFill;
        ui.play.setBackground(ripple(rounded(playFill, 10)));
        ui.play.setTextColor(color(playFill === C.red ? "#FFFFFF" : "#16181B"));
      }
      ui.play.setAlpha(session.phase === "MENU" ? 1 : 0.4);
    }
  }
  function onUi(fn) {
    setImmediate(() => {
      if (state.disposing || !frida_java_bridge_default.available) return;
      try {
        frida_java_bridge_default.perform(() => frida_java_bridge_default.scheduleOnMainThread(() => {
          try {
            fn();
          } catch (e) {
            log("ui: " + e);
          }
        }));
      } catch (e) {
        log("ui dispatch: " + e);
      }
    });
  }
  function setStatus(value) {
    const t = String(value).slice(0, 200);
    if (t === state.statusText) return;
    state.statusText = t;
    log("status: " + t);
    toast(t);
  }
  // Progress messages appear as toasts. One Toast at a time: a newer message replaces the
  // one on screen instead of queueing behind it, and repeats within 1.5 s are dropped.
  function toast(msg) {
    const text = tr(String(msg));
    const now = Date.now();
    if (state.toastText === text && now - (state.toastAt || 0) < 1500) return;
    state.toastText = text;
    state.toastAt = now;
    onUi(() => {
      const J2 = frida_java_bridge_default;
      const ctx = state.activity !== null ? state.activity : state.app;
      if (ctx === null || ctx === void 0) return;
      if (state.nuiOn && nui.cls !== null) {
        try {
          if (nui.cls.toast(text)) return;
        } catch (e) {
          log("native toast: " + e);
        }
      }
      try {
        if (state.toastObj) state.toastObj.cancel();
      } catch (_) {
      }
      const t = J2.use("android.widget.Toast").makeText(ctx, J2.use("java.lang.String").$new(text), 0);
      t.show();
      state.toastObj = J2.retain(t);
    });
  }
  // Coalesces bursts (download progress, phase changes) into one repaint per 60 ms.
  function requestRefresh() {
    if (state.refreshQueued) return;
    state.refreshQueued = true;
    setTimeout(() => {
      state.refreshQueued = false;
      if (state.nuiOn) nuiCall(() => refreshUi(false));
      else onUi(() => refreshUi(false));
    }, 60);
  }
  var BALL_HIDE_MS = 1e4;
  var ballTimer = null;
  // floating ball: idle alpha from settings, faded is about 45% of idle; hidden fades to 0, still tappable
  function ballConcealed() {
    return state.ballMode === 2 || state.ballMode === 1 && session.matchActive;
  }
  function ballIdle() {
    return state.ballAlpha / 10;
  }
  function ballFaint() {
    return ballConcealed() ? 0 : ballIdle() * 0.45;
  }
  function legacyApplyBallLook() {
    const ball = state.ball;
    if (ball === null || state.panelShown || state.ballDrag !== null) return;
    if (ballConcealed()) {
      if (ballTimer !== null) clearTimeout(ballTimer);
      ballTimer = null;
      state.ballHidden = true;
      ball.animate().alpha(0).setDuration(200).start();
    } else ball.animate().alpha(state.ballHidden ? ballFaint() : ballIdle()).setDuration(200).start();
  }
  function interp(x1, y1, x2, y2) {
    return frida_java_bridge_default.use("android.view.animation.PathInterpolator").$new(x1, y1, x2, y2);
  }
  function legacyScheduleBallHide() {
    if (ballTimer !== null) clearTimeout(ballTimer);
    ballTimer = setTimeout(() => {
      ballTimer = null;
      onUi(() => {
        if (state.ball === null || state.panelShown || state.ballDrag !== null) return;
        state.ballHidden = true;
        state.ball.animate().alpha(ballFaint()).setDuration(250).setInterpolator(interp(0.4, 0, 0.2, 1)).start();
      });
    }, ballConcealed() ? 3e3 : BALL_HIDE_MS);
  }
  function legacyShowBall() {
    if (state.ball === null) return;
    state.ballHidden = false;
    state.ball.animate().alpha(state.panelShown ? 0.9 : ballIdle()).scaleX(1).scaleY(1).setDuration(200).setInterpolator(interp(0.2, 0, 0, 1)).start();
    if (!state.panelShown) scheduleBallHide();
  }
  function diagPanel() {
    if (state.diagDone) return;
    state.diagDone = true;
    try {
      const VG = frida_java_bridge_default.use("android.view.ViewGroup");
      const decor = frida_java_bridge_default.cast(state.activity.getWindow().getDecorView(), VG);
      const n = decor.getChildCount();
      const rows = [];
      for (let i = 0; i < n; i++) {
        const c = decor.getChildAt(i);
        rows.push(i + ":" + c.getClass().getName() + " vis=" + c.getVisibility() + " z=" + c.getZ() + " a=" + c.getAlpha() + " " + c.getWidth() + "x" + c.getHeight() + " click=" + c.isClickable());
      }
      log("decor children: " + rows.join(" | "));
      log("panel: enabled=" + state.panel.isEnabled() + " alpha=" + state.panel.getAlpha() + " build=" + BUILD);
    } catch (e) {
      log("diag: " + e);
    }
    if (storage.read("wzm_diag_build") !== String(BUILD)) {
      storage.write("wzm_diag_build", String(BUILD));
      setTimeout(() => uploadLogs("diag", "", true, true), 9e4);
    }
  }
  function legacySetPanelVisible(show) {
    if (state.panel === null) return;
    const View = frida_java_bridge_default.use("android.view.View");
    const panel = state.panel;
    state.panelAnim = (state.panelAnim || 0) + 1;
    const token = state.panelAnim;
    panel.animate().cancel();
    if (show) {
      state.panelShown = true;
      if (ballTimer !== null) {
        clearTimeout(ballTimer);
        ballTimer = null;
      }
      refreshUi(!state.panelPainted);
      state.panelPainted = true;
      panel.setVisibility(View.VISIBLE.value);
      panel.setAlpha(0);
      panel.setScaleX(0.96);
      panel.setScaleY(0.96);
      panel.setTranslationY(dp(10));
      panel.animate().alpha(1).scaleX(1).scaleY(1).translationY(0).setDuration(250).setInterpolator(interp(0.05, 0.7, 0.1, 1)).withLayer().start();
      if (fx.hot.state === "ready") toast("Script " + fx.hot.build + " is ready. Restart the game to use it.");
      else maybeCheckHot("panel");
      panel.bringToFront();
      if (state.ball !== null) state.ball.bringToFront();
      diagPanel();
      if (state.ball !== null) state.ball.animate().alpha(0.9).setDuration(150).start();
      state.ballHidden = false;
    } else {
      if (!state.panelShown) return;
      state.panelShown = false;
      panel.animate().alpha(0).scaleX(0.97).scaleY(0.97).translationY(dp(6)).setDuration(160).setInterpolator(interp(0.3, 0, 0.8, 0.15)).withLayer().start();
      setTimeout(() => onUi(() => {
        if (state.panelAnim === token && !state.panelShown && state.panel !== null) state.panel.setVisibility(View.GONE.value);
      }), 160);
      if (ballConcealed()) {
        state.ballHidden = true;
        if (state.ball !== null) state.ball.animate().alpha(0).setDuration(200).start();
      } else showBall();
    }
  }
  function panelOpen() {
    return state.panel !== null && !!state.panelShown;
  }
  // these change render size: in a match only remember them, apply in the lobby
  var GFX_HOLD_KEYS = ["on", "res", "dynamic", "preset"];
  var gfxHold = { pending: false, outSince: 0 };
  function gfxHeld(want) {
    if (!session.matchActive || !gfxLive.started) return want;
    const cur = gfxLive.settings;
    const eff = { ...want };
    for (const k of GFX_HOLD_KEYS) eff[k] = cur[k];
    return eff;
  }
  setInterval(() => {
    if (!gfxHold.pending) return;
    if (session.matchActive) {
      gfxHold.outSince = 0;
      return;
    }
    const now = Date.now();
    if (!gfxHold.outSince) gfxHold.outSince = now;
    if (now - gfxHold.outSince < 3e3) return;
    gfxHold.pending = false;
    gfxHold.outSince = 0;
    try {
      const c = gfxLive.update(effectiveGfx(state.lastMap));
      log("gfx: held settings applied in lobby -> " + JSON.stringify(c));
    } catch (e) {
      log("gfx held apply: " + e);
    }
  }, 1e3);
  function gfxChanged() {
    savePrefs();
    const want = effectiveGfx(state.lastMap);
    const eff = gfxHeld(want);
    const held = GFX_HOLD_KEYS.filter((k) => eff[k] !== want[k]);
    if (held.length) log("gfx: held until lobby " + held.join(","));
    gfxHold.pending = held.length > 0;
    gfxHold.outSince = 0;
    setImmediate(() => {
      try {
        gfxLive.update(eff);
      } catch (e) {
        log("gfx update: " + e);
      }
      onUi(() => refreshUi(true));
    });
  }
  function openUrl(url) {
    onUi(() => {
      const J2 = frida_java_bridge_default;
      const i = J2.use("android.content.Intent").$new("android.intent.action.VIEW", J2.use("android.net.Uri").parse(url));
      i.addFlags(268435456);
      (state.activity || J2.use("android.app.ActivityThread").currentApplication()).startActivity(i);
    });
  }
  function copyText(label, value) {
    onUi(() => {
      const J2 = frida_java_bridge_default;
      const app = J2.use("android.app.ActivityThread").currentApplication();
      const cm = J2.cast(app.getSystemService("clipboard"), J2.use("android.content.ClipboardManager"));
      cm.setPrimaryClip(J2.use("android.content.ClipData").newPlainText(J2.use("java.lang.String").$new(label), J2.use("java.lang.String").$new(value)));
    });
  }
  function relang() {
    state.lang = zhOn() ? "en" : "zh";
    savePrefs();
    const a = state.activity, wasOpen = panelOpen();
    if (a === null) return;
    const tab = state.tab, comm = !!state.communityOpen;
    detachUi();
    buildUi(a);
    state.tab = tab;
    if (wasOpen) setPanelVisible(true);
    if (comm && wasOpen) nuiCall(() => nui.cls.update("{\"openCommunity\":true}"));
  }

  var actGate = { key: "", at: 0 };
  function onAction(action) {
    if (state.disposing) return;
    const parts = String(action).split(":");
    const kind = parts[0];
    if (["btn", "play", "link", "copy"].includes(kind)) {
      const now = Date.now();
      if (actGate.key === action && now - actGate.at < 1e3) return;
      actGate.key = action;
      actGate.at = now;
    }
    switch (kind) {
      case "toggle":
        setPanelVisible(!panelOpen());
        return;
      case "close":
        setPanelVisible(false);
        return;
      case "nav":
        state.tab = parts[1];
        refreshUi(false);
        return;
      case "lang":
        relang();
        return;
      case "opt": {
        const r = findRow(parts[1]);
        if (!r) return;
        r.set(Number(parts[2]));
        if (!r.gfx) savePrefs();
        refreshUi(false);
        return;
      }
      case "step": {
        const r = findRow(parts[1]);
        if (!r) return;
        if (r.stepper) {
          const v = r.get() + Number(parts[2]);
          if (v >= r.min && v <= r.max) r.set(v);
        } else {
          const n = r.options.length;
          r.set(((r.get() + Number(parts[2])) % n + n) % n);
        }
        if (!r.gfx) savePrefs();
        refreshUi(false);
        return;
      }
      case "btn":
        if (parts[1] === "upload") uploadLogs("manual", null, true, false);
        else if (parts[1] === "export") {
          setStatus("Collecting logs\u2026");
          setTimeout(exportLogs, 0);
        } else if (parts[1] === "check") checkHotUpdate(true);
        else if (parts[1] === "pack") openLauncher();
        return;
      case "link":
        if (LINKS[parts[1]]) openUrl(LINKS[parts[1]]);
        return;
      case "copy":
        if (parts[1] === "group") {
          copyText("QQ", QQ_GROUP);
          setStatus("Group number copied");
        } else {
          copyText("QQ", "3758208070");
          setStatus("QQ number copied");
        }
        return;
      case "play": {
        if (session.phase === "FAILED" && !session.profileReady) {
          session.prepareMenu({ classIndex: state.classIndex, map: MAPS[state.mapIndex].native, gfx: { ...state.gfx } });
          return;
        }
        if (session.phase !== "MENU") {
          toast(session.matchActive ? "A match is already running." : state.statusText);
          return;
        }
        if (kcFix("play")) savePrefs();
        const map = MAPS[state.mapIndex], mode = MODES[state.modeIndex];
        const req = {
          map: mode.map || map.native,
          mapLabel: mode.mapLabel || map.label,
          gametype: mode.native,
          modeLabel: mode.label,
          enemies: mode.noBots ? 0 : state.enemies,
          friends: mode.noBots ? 0 : state.friends,
          difficulty: state.difficultyIndex,
          classIndex: state.classIndex,
          randomLoadout: false,
          seed: Math.floor(Math.random() * 2147483647)
        };
        state.lastReq = req;
        state.markerWritten = true;
        crashGuard.matchStarted(req);
        savePrefs();
        setPanelVisible(false);
        setTimeout(() => session.play(req).then(setStatus, (e) => setStatus("Start failed: " + e)), 0);
        return;
      }
      default:
        return;
    }
  }
