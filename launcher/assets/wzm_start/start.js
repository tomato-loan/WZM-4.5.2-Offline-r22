(function () {
  "use strict";

  var DEFAULTS = { 数据包至少GB: 10, 最低内存GB: 4, 最低安卓: 13 };

  // title follows the current step; heads and steps line up one to one
  var PHASES = {
    script: {
      steps: ["读取当前版本", "查询服务器版本", "下载新脚本"],
      heads: ["正在读取当前版本", "正在查询服务器版本", "正在下载新脚本"],
      done: "脚本检查完成"
    },
    resource: {
      steps: ["校验本地资源", "连接资源服务器", "读取资源清单", "更新资源", "进入大厅"],
      heads: ["正在校验本地资源", "正在连接资源服务器", "正在读取资源清单", "正在更新资源", "正在进入大厅"],
      done: "资源已就绪"
    },
    pack: {
      steps: ["校验本地数据包", "选择数据包", "导入并复核", "进入大厅"],
      heads: ["正在校验本地数据包", "数据包", "正在导入数据包", "正在进入大厅"],
      done: "数据包已就绪"
    }
  };

  var S = {
    phase: "script",
    step: 0,
    mode: "idle",
    needsRestart: false,
    ready: false,
    info: {},
    pack: DEFAULTS,
    packInfo: null,
    manifest: null,
    installed: 0,
    startedAt: Date.now(),
    pending: {},
    cellArmed: false,
    backAt: 0
  };

  function $(id) { return document.getElementById(id); }

  // ---------- language ----------
  // decided on every open from the phone time zone: mainland China, HK, Macau, Taiwan get Simplified Chinese, others English.
  // Chinese is the source text, English is looked up at display time; sentences with numbers go through PATTERNS.
  var ZH_TZ = /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar|Hong_Kong|Macau|Macao|Taipei)|PRC|ROC|Hongkong)$/;
  var TZ = (function () {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; }
  })();
  var EN = TZ !== "" && !ZH_TZ.test(TZ);

  var EN_TEXT = {
    "读取当前版本": "Read current version", "查询服务器版本": "Check server version", "下载新脚本": "Download new script",
    "正在读取当前版本": "Reading current version", "正在查询服务器版本": "Checking server version", "正在下载新脚本": "Downloading new script",
    "脚本检查完成": "Script check complete",
    "校验本地资源": "Verify local files", "连接资源服务器": "Connect to file server", "读取资源清单": "Read file list",
    "更新资源": "Update files", "进入大厅": "Enter lobby",
    "正在校验本地资源": "Verifying local files", "正在连接资源服务器": "Connecting to file server", "正在读取资源清单": "Reading file list",
    "正在更新资源": "Updating files", "正在进入大厅": "Entering lobby", "资源已就绪": "Files ready",
    "校验本地数据包": "Verify data pack", "选择数据包": "Choose data pack", "导入并复核": "Import and verify",
    "正在校验本地数据包": "Verifying data pack", "数据包": "Data pack", "正在导入数据包": "Importing data pack", "数据包已就绪": "Data pack ready",
    "检查脚本更新": "Checking for script updates", "资源需要更新": "Files need updating", "系统版本不支持": "Android version not supported",
    "退出": "Exit", "重试": "Retry", "继续下载": "Resume download", "直接下载": "Download", "导入数据包": "Import data pack",
    "暂停": "Pause", "取消": "Cancel", "下载数据包": "Download data pack", "重新检查": "Check again", "重启应用": "Restart app",
    "正在查询服务器版本": "Checking server version",
    "暂时连不上更新服务器，先用当前脚本": "Update server unreachable. Using the current script.",
    "暂用当前脚本": "Using current script", "脚本已是最新": "Script is up to date", "新脚本已下载": "New script downloaded",
    "脚本更新未完成，先用当前脚本": "Script update incomplete. Using the current script.",
    "正在准备下载": "Preparing download", "正在下载数据包": "Downloading data pack", "正在校验数据包": "Verifying data pack",
    "正在解压数据包": "Unpacking data pack", "数据包已安装": "Data pack installed", "请选择 .zip 数据包": "Choose a .zip data pack",
    "没有选择文件": "No file chosen", "正在读取压缩包": "Reading archive",
    "正在读取压缩包，这个文件来源较慢，请稍等": "Reading archive. This location is slow, please wait.",
    "导入完成": "Import complete", "已暂停，下次可以接着下载": "Paused. You can resume later.", "已取消导入": "Import cancelled",
    "正在处理数据，可以点暂停后再退出": "Working on files. Tap Pause before exiting.", "再按一次退出": "Press back again to exit",
    "出现异常，请重试": "Something went wrong. Try again.", "系统里没有可用的文件选择器": "No file picker is available on this phone.",
    "无法启动游戏": "Could not start the game.", "无法创建更新目录": "Could not create the update folder.",
    "校验失败，本次更新已放弃": "Checksum failed. Update discarded.", "更新写入失败": "Could not save the update.",
    "网络中断，脚本更新未完成": "Network lost. Script update incomplete.",
    "连接资源服务器失败，请检查网络后重试": "Could not reach the file server. Check your network and try again.",
    "只能导入 .zip 格式的数据包": "Only .zip data packs can be imported.", "这个文件不是有效的 zip 压缩包": "This file is not a valid zip archive.",
    "无法读取所选文件": "Could not read the chosen file.", "压缩包里没有找到 files 文件夹": "No files folder found in the archive.",
    "资源服务器没有返回清单": "The file server returned no file list.", "无法获取数据包大小": "Could not get the data pack size.",
    "网络不稳定，下载已暂停，点击重试会从断点继续": "Unstable network. Download paused; Retry resumes where it stopped.",
    "读取数据包失败，请重试": "Could not read the data pack. Try again.",
    "下载文件损坏，已删除，点击重试将重新下载": "Download was corrupted and removed. Retry downloads it again.",
    "解压失败，点击重试": "Unpacking failed. Tap Retry.", "导入中断，请重新选择文件重试": "Import interrupted. Choose the file again.",
    "解压中断，可点击重试继续": "Unpacking interrupted. Tap Retry to continue.",
    "补齐文件": "Restore files", "已暂停，下次会接着补齐": "Paused. Restore continues next time.", "正在对照资源清单": "Comparing with the file list", "正在补齐缺失文件": "Restoring missing files",
    "缺失文件已补齐": "Missing files restored", "当前是移动数据，再点一次开始补齐": "You are on mobile data. Tap again to start.",
    "资源不完整，正在对照资源服务器的清单": "Files incomplete. Comparing with the server file list.",
    "数据包文件头损坏": "A file header in the data pack is damaged.", "数据包压缩格式不支持": "This data pack uses an unsupported compression format.",
    "网络不稳定，补齐中断，点击重试会接着补": "Unstable network. Restore paused; Retry continues where it stopped.",
    "有文件不在资源服务器的数据包里，请重新导入完整的数据包": "Some files are not in the server data pack. Import a complete data pack."
  };

  // title when a step fails
  var EN_FAIL = {
    "读取当前版本": "Version check failed", "查询服务器版本": "Server check failed", "下载新脚本": "Script download failed",
    "校验本地资源": "File check failed", "连接资源服务器": "Server connection failed", "读取资源清单": "File list failed",
    "更新资源": "Update failed", "进入大厅": "Could not enter lobby", "校验本地数据包": "Pack check failed",
    "选择数据包": "No data pack chosen", "导入并复核": "Import failed"
  };

  // order matters: longer sentences first
  var PATTERNS = [
    [/^剩余 --$/, function () { return "-- left"; }],
    [/^剩余 (\d+) 秒$/, function (m) { return m[1] + " s left"; }],
    [/^剩余 (\d+) 分 (\d+) 秒$/, function (m) { return m[1] + " min " + m[2] + " s left"; }],
    [/^剩余 (\d+) 小时 (\d+) 分$/, function (m) { return m[1] + " h " + m[2] + " min left"; }],
    [/^当前系统版本过低，需要 Android (\d+) 及以上$/, function (m) { return "This Android version is too old. Android " + m[1] + " or later is required."; }],
    [/^当前脚本 (\d+)（测试通道(，在线页面)?）$/, function (m) { return "Current script " + m[1] + " (test channel" + (m[2] ? ", online page" : "") + ")"; }],
    [/^当前脚本 (\d+)$/, function (m) { return "Current script " + m[1]; }],
    [/^脚本已是最新 (\d+)$/, function (m) { return "Script " + m[1] + " is up to date"; }],
    [/^正在下载脚本 (\d+)(.*)$/, function (m) { return "Downloading script " + m[1] + m[2]; }],
    [/^脚本 (\d+) 已下载，重启后生效$/, function (m) { return "Script " + m[1] + " downloaded. Applies after restart."; }],
    [/^脚本 (\d+) 已下载，进入大厅时生效$/, function (m) { return "Script " + m[1] + " downloaded. Applies when you enter the lobby."; }],
    [/^脚本 (\d+) 已就绪，重启后生效$/, function (m) { return "Script " + m[1] + " is ready. Applies after restart."; }],
    [/^本地资源完整，共 (.+)$/, function (m) { return "Local files complete, " + m[1]; }],
    [/^资源不完整，已下载 (.+)，还需 (.+)$/, function (m) { return "Files incomplete. " + m[1] + " downloaded, " + m[2] + " to go."; }],
    [/^资源不完整，需要下载数据包 (.+)$/, function (m) { return "Files incomplete. Data pack download: " + m[1]; }],
    [/^当前是移动数据，数据包约 (.+)，再点一次开始下载$/, function (m) { return "You are on mobile data and the pack is about " + m[1] + ". Tap again to start."; }],
    [/^(正在下载数据包|正在校验数据包|正在解压数据包)  (.+)$/, function (m) { return tx(m[1]) + "  " + m[2]; }],
    [/^本地数据包完整，共 (.+)$/, function (m) { return "Data pack complete, " + m[1]; }],
    [/^本地数据包不完整，目前 (.+)$/, function (m) { return "Data pack incomplete, " + m[1] + " so far"; }],
    [/^正在导入数据包，(.+)$/, function (m) { return "Importing data pack, " + m[1]; }],
    [/^数据包已导入，共 (.+)$/, function (m) { return "Data pack imported, " + m[1]; }],
    [/^资源已就绪，共 (.+)$/, function (m) { return "Files ready, " + m[1]; }],
    [/^导入后仍不完整，目前 (.+)，请换一个完整的数据包$/, function (m) { return "Still incomplete after import (" + m[1] + "). Use a complete data pack."; }],
    [/^缺少 (\d+) 个文件，共 (.+)$/, function (m) { return m[1] + " files missing, " + m[2]; }],
    [/^仍缺少 (\d+) 个文件$/, function (m) { return "Still missing " + m[1] + " files"; }],
    [/^写入失败：(.+)$/, function (m) { return "Could not write " + m[1]; }],
    [/^(正在补齐缺失文件)  (.+)$/, function (m) { return tx(m[1]) + "  " + m[2]; }],
    [/^资源仍不完整，目前 (.+)$/, function (m) { return "Files still incomplete, " + m[1] + " so far"; }],
    [/^下载失败 HTTP (\d+)$/, function (m) { return "Download failed (HTTP " + m[1] + ")."; }],
    [/^资源服务器 HTTP (\d+)$/, function (m) { return "File server error (HTTP " + m[1] + ")."; }],
    [/^存储空间不足，需要约 ([\d.]+) GB 可用空间（下载完解压，解压后自动删除压缩包）$/, function (m) { return "Not enough storage. About " + m[1] + " GB free is needed (the archive is deleted after unpacking)."; }],
    [/^存储空间不足，需要约 ([\d.]+) GB 可用空间$/, function (m) { return "Not enough storage. About " + m[1] + " GB free is needed."; }],
    [/^解压需要约 ([\d.]+) GB 可用空间，请清理后重试$/, function (m) { return "Unpacking needs about " + m[1] + " GB free. Free up space and try again."; }],
    [/^解压失败：(.+)，点击重试$/, function (m) { return "Unpacking failed: " + m[1] + ". Tap Retry."; }],
    [/^(.+)，正在复核$/, function (m) { return tx(m[1]) + ", verifying"; }],
    [/^(.+)失败$/, function (m) { return EN_FAIL[m[1]] || tx(m[1]) + " failed"; }]
  ];

  function tx(s) {
    s = s == null ? "" : String(s);
    if (!EN || s === "") return s;
    if (Object.prototype.hasOwnProperty.call(EN_TEXT, s)) return EN_TEXT[s];
    for (var i = 0; i < PATTERNS.length; i++) {
      var m = PATTERNS[i][0].exec(s);
      if (m) return PATTERNS[i][1](m);
    }
    return s;
  }

  function applyLang() {
    document.documentElement.lang = EN ? "en" : "zh-CN";
    document.body.classList.toggle("en", EN);
    $("title").textContent = tx($("title").textContent);
    ["btnMain", "btnSide"].forEach(function (id) { $(id).textContent = tx($(id).textContent); });
  }

  function native() { return window.wzmNative; }
  function call(name) {
    var a = Array.prototype.slice.call(arguments, 1);
    try { return native()[name].apply(native(), a); } catch (e) { return null; }
  }

  // ---------- format ----------

  function gb(n) { return (n / 1073741824).toFixed(n >= 10737418240 ? 1 : 2) + " GB"; }
  function size(n) {
    if (n >= 1073741824) return gb(n);
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
    return Math.max(0, Math.round(n / 1024)) + " KB";
  }
  function speed(bps) { return bps > 0 ? (bps / 1048576).toFixed(1) + " MB/s" : "-- MB/s"; }
  function eta(sec) {
    if (sec == null || sec < 0) return "剩余 --";
    if (sec < 60) return "剩余 " + Math.max(1, Math.round(sec)) + " 秒";
    var m = Math.floor(sec / 60);
    if (m < 60) return "剩余 " + m + " 分 " + String(Math.round(sec % 60)).padStart(2, "0") + " 秒";
    return "剩余 " + Math.floor(m / 60) + " 小时 " + (m % 60) + " 分";
  }
  function mmss(ms) {
    var s = Math.floor(ms / 1000);
    var h = Math.floor(s / 3600);
    var t = String(Math.floor(s / 60) % 60).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
    return h > 0 ? h + ":" + t : t;
  }

  // ---------- view ----------

  function toast(msg) {
    var t = $("toast");
    t.textContent = tx(msg);
    t.classList.add("show");
    clearTimeout(toast.h);
    toast.h = setTimeout(function () { t.classList.remove("show"); }, 2400);
  }

  function status(msg, isError) {
    var el = $("status");
    el.textContent = tx(msg);
    el.classList.toggle("error", !!isError);
  }

  function rate(items) {
    var el = $("rate");
    el.innerHTML = "";
    (items || []).forEach(function (txt) {
      var s = document.createElement("span");
      s.textContent = tx(txt);
      el.appendChild(s);
    });
  }

  function bar(pct) {
    var t = document.querySelector(".track");
    if (pct == null) {
      t.classList.add("busy");
      return;
    }
    t.classList.remove("busy");
    $("bar").style.width = Math.max(0, Math.min(100, pct)) + "%";
  }

  function button(id, label, opts) {
    var b = $(id);
    opts = opts || {};
    var wasHidden = b.classList.contains("hidden");
    if (opts.hidden) {
      b.classList.add("hidden");
      return;
    }
    b.textContent = tx(label);
    b.disabled = !!opts.disabled;
    b.classList.remove("hidden");
    if (wasHidden) {
      b.classList.remove("enter");
      void b.offsetWidth;
      b.classList.add("enter");
    }
  }

  function enterPhase(name) {
    var p = PHASES[name];
    S.phase = name;
    S.step = 0;
    S.ready = false;
    S.doneTitle = "";
    S.titleOverride = "";
    S.startedAt = Date.now();
    $("title").textContent = tx(p.heads[0]);
    var ol = $("steps");
    ol.innerHTML = "";
    p.steps.forEach(function (label) {
      var li = document.createElement("li");
      li.className = "step";
      li.textContent = tx(label);
      ol.appendChild(li);
    });
    [$("title"), ol].forEach(function (el) {
      el.classList.remove("swap");
      void el.offsetWidth;
      el.classList.add("swap");
    });
    rate([]);
    status("");
    bar(0);
    renderSteps();
  }

  function renderSteps(failAt) {
    var els = document.querySelectorAll("#steps .step");
    for (var i = 0; i < els.length; i++) {
      els[i].classList.toggle("done", S.ready || i < S.step);
      els[i].classList.toggle("active", !S.ready && i === S.step && failAt !== i);
      els[i].classList.toggle("fail", failAt === i);
    }
    setTitle(headline(failAt));
  }

  function headline(failAt) {
    var p = PHASES[S.phase];
    if (S.titleOverride) return S.titleOverride;
    if (S.ready) return S.doneTitle || p.done;
    if (failAt != null) return p.steps[failAt] + "失败";
    if (S.phase === "resource" && S.step === 3 && (S.mode === "choice" || S.mode === "pick")) return "资源需要更新";
    return p.heads[S.step] || p.heads[0];
  }

  // swap only when the text changed, reusing the phase fade
  function setTitle(text) {
    var el = $("title");
    text = tx(text);
    if (el.textContent === text) return;
    el.textContent = text;
    el.classList.remove("swap");
    void el.offsetWidth;
    el.classList.add("swap");
  }

  function gotoStep(i) { S.step = i; renderSteps(); }

  function fail(msg, retry) {
    S.mode = "error";
    S.retry = retry;
    status(msg, true);
    rate([]);
    if (document.querySelector(".track").classList.contains("busy")) bar(0);
    renderSteps(S.step);
  }

  // ---------- bridge ----------

  function sync(name) {
    var r = call(name);
    try { return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }

  function httpGet(url, timeout) {
    return new Promise(function (resolve) {
      S.pending[url] = resolve;
      if (call("httpGet", url, timeout || 10000) === null && !native()) resolve(null);
    });
  }

  window.__wzmEvent = function (ev) {
    if (!ev) return;
    if (ev.t === "http") {
      var r = S.pending[ev.url];
      delete S.pending[ev.url];
      if (r) r(ev);
      return;
    }
    if (ev.t === "back") { onBack(); return; }
    if (ev.t === "cancelled") { onCancelled(); return; }
    if (ev.t === "busy") return;
    if (ev.t === "view") { if (ev.view === "pack") openPack(); return; }
    var h = HANDLERS[ev.t];
    if (h) h(ev);
  };

  // ---------- script update ----------

  function boot() {
    enterPhase("script");
    S.info = sync("appInfo") || {};
    var st = sync("scriptState") || {};
    S.installed = Math.max(st.installed || 0, st.builtin || 0);
    var minSdk = DEFAULTS["最低安卓"] + 20;
    if (S.info.sdkInt && S.info.sdkInt < minSdk) {
      S.titleOverride = "系统版本不支持";
      fail("当前系统版本过低，需要 Android " + DEFAULTS["最低安卓"] + " 及以上");
      button("btnMain", "退出", {});
      S.retry = function () { call("exitApp"); };
      return;
    }
    if (S.info.view === "pack") { openPack(); return; }
    status("当前脚本 " + S.installed + (S.info.channel === "test" ? "（测试通道" + (S.info.page === "remote" ? "，在线页面" : "") + "）" : ""));
    bar(12);
    setTimeout(function () {
      gotoStep(1);
      queryServer(0);
    }, 260);
    httpGet(S.info.pack).then(function (ev) {
      if (ev && ev.code === 200) S.pack = parsePack(ev.body);
    });
  }

  function queryServer(tries) {
    S.mode = "busy";
    status("正在查询服务器版本");
    bar(null);
    httpGet(S.info.manifest + "?t=" + Date.now()).then(function (ev) {
      var m = null;
      if (ev && ev.code === 200) {
        try { m = JSON.parse(ev.body); } catch (e) { m = null; }
      }
      if (!m || !(m.build > 0)) {
        if (tries < 1) { setTimeout(function () { queryServer(tries + 1); }, 1200); return; }
        toast("暂时连不上更新服务器，先用当前脚本");
        bar(100);
        S.doneTitle = "暂用当前脚本";
        S.ready = true;
        renderSteps();
        setTimeout(enterResource, 500);
        return;
      }
      S.manifest = m;
      gotoStep(2);
      if (m.build > S.installed && /^[A-Za-z0-9._-]+$/.test(m.file || "") && /^[a-f0-9]{64}$/.test(m.sha256 || "")) {
        startScriptDownload();
      } else {
        status("脚本已是最新 " + S.installed);
        bar(100);
        S.doneTitle = "脚本已是最新";
        S.ready = true;
        renderSteps();
        setTimeout(enterResource, 500);
      }
    });
  }

  function startScriptDownload() {
    var m = S.manifest;
    var url = S.info.manifest.replace(/[^/]*$/, "") + m.file;
    S.mode = "busy";
    status("正在下载脚本 " + m.build);
    bar(0);
    call("downloadScript", url, m.sha256, m.build, m.version || S.info.apk || "");
  }

  var HANDLERS = {};

  HANDLERS.scriptDl = function (ev) {
    if (ev.error) {
      toast("脚本更新未完成，先用当前脚本");
      setTimeout(enterResource, 400);
      return;
    }
    if (ev.phase === "done") {
      S.installed = ev.build;
      // with the start page in its own process the new script loads when the game process starts, no restart needed
      S.needsRestart = !S.info.uiProcess;
      status("脚本 " + ev.build + " 已下载，" + (S.needsRestart ? "重启后生效" : "进入大厅时生效"));
      bar(100);
      rate([]);
      S.doneTitle = "新脚本已下载";
      S.ready = true;
      renderSteps();
      setTimeout(enterResource, 600);
      return;
    }
    var pct = ev.total > 0 ? ev.done / ev.total * 100 : 0;
    bar(pct);
    rate([Math.floor(pct) + "%", speed(ev.bps)]);
    status("正在下载脚本 " + S.manifest.build + "  " + size(ev.done) + (ev.total > 0 ? " / " + size(ev.total) : ""));
  };

  // ---------- asset check ----------

  function enterResource() {
    enterPhase("resource");
    S.mode = "busy";
    status("正在校验本地资源");
    bar(null);
    button("btnSide", "", { hidden: true });
    call("verifyResources");
  }

  function minBytes() { return (S.pack["数据包至少GB"] || DEFAULTS["数据包至少GB"]) * 1073741824; }

  // with a manifest count missing files; old launchers have none, fall back to total size
  function complete(ev) { return ev.list ? ev.missing === 0 : ev.bytes >= minBytes(); }
  function canRepair() { var n = native(); return !!n && typeof n.repairPack === "function"; }

  HANDLERS.verify = function (ev) {
    if (S.mode === "recheck") return afterFill(ev);
    if (S.phase === "pack") return packPage(ev);
    if (complete(ev)) {
      status("本地资源完整，共 " + size(ev.bytes));
      return ready();
    }
    S.localBytes = ev.bytes;
    bar(0);
    gotoStep(1);
    if (canRepair() && (ev.list || ev.bytes >= 1073741824)) return offerRepair(ev);
    queryPack();
  };

  // pack already installed: fetch only missing files, no full download
  function offerRepair(ev) {
    S.repair = { missing: ev.missing, bytes: ev.missingBytes };
    S.mode = "choice";
    S.cellArmed = false;
    gotoStep(3);
    status(ev.list ? "缺少 " + ev.missing + " 个文件，共 " + size(ev.missingBytes) : "资源不完整，正在对照资源服务器的清单");
    button("btnMain", "补齐文件", {});
    button("btnSide", "导入数据包", {});
    var info = sync("appInfo") || {};
    if (info.net !== "cell") startRepair();
  }

  function startRepair() {
    var info = sync("appInfo") || {};
    var big = !S.repair || S.repair.bytes == null || S.repair.bytes > 209715200;
    if (info.net === "cell" && big && !S.cellArmed) {
      S.cellArmed = true;
      toast("当前是移动数据，再点一次开始补齐");
      return;
    }
    S.mode = "download";
    S.startedAt = Date.now();
    setTitle(headline());
    status("正在对照资源清单");
    bar(null);
    button("btnMain", "进入大厅", { disabled: true });
    button("btnSide", "暂停", {});
    call("repairPack");
  }

  function queryPack() {
    S.repair = null;
    S.mode = "busy";
    status("正在连接资源服务器");
    bar(null);
    button("btnSide", "", { hidden: true });
    call("queryPack");
  }

  HANDLERS.pack = function (ev) {
    if (ev.error) {
      fail(ev.error, queryPack);
      offerChoice(true);
      return;
    }
    if (ev.installed && canRepair()) return offerRepair({ list: false });
    if (ev.installed) {
      call("resetPack");
      queryPack();
      return;
    }
    S.packInfo = ev;
    gotoStep(2);
    bar(ev.total > 0 ? ev.have / ev.total * 100 : 0);
    setTimeout(function () {
      gotoStep(3);
      offerChoice(false);
    }, 240);
  };

  // assets incomplete: download or import the pack, the player picks
  function offerChoice(serverDown) {
    S.mode = "choice";
    S.cellArmed = false;
    if (serverDown) {
      button("btnMain", "重试", {});
    } else {
      var p = S.packInfo;
      var left = Math.max(0, p.total - p.have);
      status(p.have > 0
        ? "资源不完整，已下载 " + size(p.have) + "，还需 " + size(left)
        : "资源不完整，需要下载数据包 " + size(p.total));
      button("btnMain", p.have > 0 ? "继续下载" : "直接下载", {});
      setTitle(headline());
    }
    button("btnSide", "导入数据包", {});
  }

  function startDownload() {
    S.repair = null;
    var info = sync("appInfo") || {};
    if (info.net === "cell" && !S.cellArmed) {
      S.cellArmed = true;
      toast("当前是移动数据，数据包约 " + size(S.packInfo ? S.packInfo.total : 0) + "，再点一次开始下载");
      return;
    }
    S.mode = "download";
    S.startedAt = Date.now();
    setTitle(headline());
    status("正在准备下载");
    bar(null);
    button("btnMain", "进入大厅", { disabled: true });
    button("btnSide", "暂停", {});
    call("downloadData");
  }

  var DL_TEXT = { dl: "正在下载数据包", md5: "正在校验数据包", unzip: "正在解压数据包", repair: "正在补齐缺失文件" };

  HANDLERS.dataDl = function (ev) {
    if (ev.error) {
      fail(ev.error, S.repair ? startRepair : startDownload);
      button("btnMain", "重试", {});
      button("btnSide", "导入数据包", {});
      return;
    }
    if (ev.phase === "pack") return;
    if (ev.phase === "done") return filled(S.repair ? "缺失文件已补齐" : "数据包已安装");
    if (ev.total == null) {
      status(DL_TEXT[ev.phase] || "");
      bar(null);
      rate([]);
      return;
    }
    var pct = ev.total > 0 ? ev.done / ev.total * 100 : 0;
    bar(pct);
    rate([pct.toFixed(1) + "%", speed(ev.bps), eta(ev.etaSec)]);
    status((DL_TEXT[ev.phase] || "") + "  " + size(ev.done) + " / " + size(ev.total));
  };

  // ---------- data pack page (from Tools > Data pack) ----------

  function openPack() {
    if (S.mode === "download" || S.mode === "import" || S.mode === "recheck" || S.mode === "pick") return;
    enterPhase("pack");
    S.mode = "busy";
    status("正在校验本地数据包");
    bar(null);
    button("btnMain", "导入数据包", { disabled: true });
    button("btnSide", "", { hidden: true });
    call("verifyResources");
  }

  function packPage(ev) {
    var bytes = ev.bytes;
    S.mode = "pack";
    S.packEv = ev;
    S.packOk = complete(ev);
    gotoStep(1);
    bar(S.packOk ? 100 : ev.list ? Math.max(0, 1 - ev.missingBytes / Math.max(1, ev.need)) * 100 : bytes / minBytes() * 100);
    rate([]);
    status(S.packOk ? "本地数据包完整，共 " + size(bytes)
      : ev.list ? "缺少 " + ev.missing + " 个文件，共 " + size(ev.missingBytes) : "本地数据包不完整，目前 " + size(bytes));
    button("btnMain", "导入数据包", {});
    button("btnSide", S.packOk ? "进入大厅" : "下载数据包", {});
  }

  // ---------- import ----------

  function startImport() {
    if (S.phase === "pack") gotoStep(2);
    S.mode = "pick";
    status("请选择 .zip 数据包");
    call("importZip");
  }

  HANDLERS.import = function (ev) {
    if (ev.error && S.phase === "pack") {
      fail(ev.error, openPack);
      button("btnMain", "重试", {});
      button("btnSide", "", { hidden: true });
      return;
    }
    if (ev.error) {
      fail(ev.error, startImport);
      button("btnMain", S.packInfo ? "直接下载" : "重试", {});
      S.retry = S.packInfo ? startDownload : queryPack;
      button("btnSide", "导入数据包", {});
      return;
    }
    if (ev.phase === "cancel") {
      if (S.mode === "pick") {
        toast("没有选择文件");
        if (S.phase === "pack") packPage(S.packEv);
        else offerChoice(!S.packInfo);
      }
      return;
    }
    if (ev.phase === "scan" || ev.phase === "scanSlow") {
      S.mode = "import";
      S.startedAt = Date.now();
      setTitle(headline());
      status(ev.phase === "scan" ? "正在读取压缩包" : "正在读取压缩包，这个文件来源较慢，请稍等");
      bar(null);
      rate([]);
      button("btnMain", "进入大厅", { disabled: true });
      button("btnSide", "取消", {});
      return;
    }
    if (ev.phase === "done") return filled("导入完成");
    var pct = ev.total > 0 ? ev.done / ev.total * 100 : 0;
    bar(pct);
    rate([pct.toFixed(1) + "%", speed(ev.bps), eta(ev.etaSec)]);
    status("正在导入数据包，" + size(ev.done) + " / " + size(ev.total));
  };

  function filled(msg) {
    S.mode = "recheck";
    status(msg + "，正在复核");
    bar(100);
    rate([]);
    button("btnSide", "", { hidden: true });
    call("verifyResources");
  }

  function afterFill(ev) {
    if (complete(ev)) {
      status((S.phase === "pack" ? "数据包已导入，共 " : "资源已就绪，共 ") + size(ev.bytes));
      return ready();
    }
    if (S.phase === "pack") {
      packPage(ev);
      status("导入后仍不完整，目前 " + size(ev.bytes) + "，请换一个完整的数据包", true);
      return;
    }
    S.mode = "choice";
    fail(ev.list ? "仍缺少 " + ev.missing + " 个文件" : "资源仍不完整，目前 " + size(ev.bytes), ev.list && canRepair() ? startRepair : queryPack);
    button("btnMain", "重新检查", {});
    button("btnSide", "导入数据包", {});
  }

  function ready() {
    S.mode = "ready";
    S.ready = true;
    renderSteps();
    bar(100);
    rate([]);
    button("btnSide", "", { hidden: true });
    if (S.needsRestart) {
      status("脚本 " + S.installed + " 已就绪，重启后生效");
      button("btnMain", "重启应用", {});
    } else {
      button("btnMain", "进入大厅", {});
    }
  }

  function onCancelled() {
    if (S.mode === "download") toast(S.repair ? "已暂停，下次会接着补齐" : "已暂停，下次可以接着下载");
    else if (S.mode === "import") toast("已取消导入");
    rate([]);
    if (S.phase === "pack") {
      openPack();
      return;
    }
    if (S.phase === "resource") {
      if (S.repair) {
        S.mode = "choice";
        status("");
        button("btnMain", "补齐文件", {});
        button("btnSide", "导入数据包", {});
        return;
      }
      if (S.packInfo) {
        queryPack();
      } else {
        offerChoice(true);
        status("");
      }
    }
  }

  // ---------- interaction ----------

  // start the game once: disable on tap, allow again only if the page is still here after 10 s
  function launchDone() {
    clearTimeout(S.launchTimer);
    S.launching = false;
    if (S.mode === "ready") $("btnMain").disabled = false;
    if (S.mode === "pack") $("btnSide").disabled = false;
  }

  HANDLERS.launch = function (ev) {
    launchDone();
    if (ev.error) status(ev.error, true);
  };

  function launch(btn) {
    if (S.launching) return;
    S.launching = true;
    $(btn).disabled = true;
    clearTimeout(S.launchTimer);
    S.launchTimer = setTimeout(launchDone, 10000);
    call(S.needsRestart ? "restartApp" : "launchGame");
  }

  $("btnMain").addEventListener("click", function () {
    if (S.mode === "ready") {
      launch("btnMain");
      return;
    }
    if (S.mode === "pack") {
      startImport();
      return;
    }
    if (S.mode === "choice") {
      if (S.repair) startRepair();
      else if (S.packInfo) startDownload();
      else queryPack();
      return;
    }
    if (S.mode === "error" && S.retry) {
      var r = S.retry;
      S.retry = null;
      renderSteps();
      r();
    }
  });

  $("btnSide").addEventListener("click", function () {
    if (S.mode === "download" || S.mode === "import") {
      call("cancelOp");
      return;
    }
    if (S.mode === "pack") {
      if (S.packOk) launch("btnSide");
      else {
        enterPhase("resource");
        gotoStep(1);
        if (canRepair() && (S.packEv.list || S.packEv.bytes >= 1073741824)) offerRepair(S.packEv);
        else queryPack();
      }
      return;
    }
    startImport();
  });

  function onBack() {
    if (S.mode === "download" || S.mode === "import") {
      toast("正在处理数据，可以点暂停后再退出");
      return;
    }
    var now = Date.now();
    if (now - S.backAt < 2000) {
      call("exitApp");
      return;
    }
    S.backAt = now;
    toast("再按一次退出");
  }

  function parsePack(text) {
    var pack = {};
    for (var k in DEFAULTS) pack[k] = DEFAULTS[k];
    String(text || "").split(/\r?\n/).forEach(function (line) {
      if (!line || line.charAt(0) === "#") return;
      var i = line.indexOf("=");
      if (i <= 0) return;
      var key = line.slice(0, i).trim();
      var n = parseFloat(line.slice(i + 1));
      if (key in DEFAULTS && !isNaN(n) && n > 0) pack[key] = n;
    });
    return pack;
  }

  applyLang();

  setInterval(function () { $("timer").textContent = mmss(Date.now() - S.startedAt); }, 1000);

  if (native() && native().appInfo) {
    boot();
  } else {
    enterPhase("script");
    renderSteps();
  }

  window.__wzmTest = { S: S, boot: boot, openPack: openPack, enterPhase: enterPhase, parsePack: parsePack, tx: tx, lang: EN ? "en" : "zh", tz: TZ, eta: eta, size: size, mmss: mmss };
})();
