  // native_boot.js
  var MIN_NATIVE_DELAY_MS = 15e3;
  var WZM_452_GUARDS = Object.freeze({
    moduleName: "libgame.so",
    arch: "arm64",
    // From the actual libgame.so AArch64 ET_DYN PT_LOAD virtual span.
    moduleSizeMin: 233086976,
    moduleSizeMax: 233099264,
    frame: 53985728,
    luaSlot: 88853768,
    luaLoad: 71894904,
    luaPcall: 71855044,
    luaToString: 71841568,
    // Exact unmodified file-backed code from signed WZM v4.5.2 libgame.so:
    // ELF SHA256 c8f5e9df317b7442567e61255ac7894bbf1b6693c30fcfd3a6ee6cde6c04b7d7
    // (not verified in-process: this is a static binary guard, not a hash of RAM).
    prologues: Object.freeze([
      { offset: 53985728, hex: "eb2bb86de923016dfd7b02a9fc6f03a9" },
      { offset: 71894904, hex: "ff0304d1fd7b0da9" },
      { offset: 71855044, hex: "fd7bbea9f44f01a9" },
      { offset: 71841568, hex: "fd7bbda9f50b00f9" }
    ])
  });
  // read-only Lua run once in a UI frame on a stall: { buf, len, done }
  var bootOneShot = null;
  function createNativeBootSupervisor({
    runtime: runtime2,
    fenceSource,
    fenceByteLength,
    notifyStage = () => {
    },
    notifyReady = () => {
    },
    log: log2 = () => {
    },
    startMs = 0,
    minDelayMs = MIN_NATIVE_DELAY_MS,
    canInstall = null,
    guard = WZM_452_GUARDS,
    fingerprint = null,
    menuProbeSource = null,
    menuRecoveryProbeSource = null,
    onVerifiedLuiFrame = () => {
    },
    onLuiReset = () => {
    },
    isNativeMatchPending = () => false,
    isNativeMatchObserved = () => false,
    notifyMatchUiContinuity = () => {
    }
  }) {
    if (!runtime2 || typeof fenceSource !== "string" || fenceByteLength < 1e3)
      throw new Error("Native boot supervisor requires original embedded fence source and adapter");
    if (minDelayMs < MIN_NATIVE_DELAY_MS)
      throw new Error("Refusing native intercept before a 15-second grace period");
    let stage = "WAIT_15S";
    let ready = false;
    let installed = false;
    let terminated = false;
    let hook = null;
    let native = null;
    let frames = 0;
    let attempts = 0;
    let successes = 0;
    let activeLui = null;
    let inFrame = false;
    let firstFrameMs = null;
    let lastFrameMs = null;
    let lastError = null;
    let everMenuReady = false;
    let matchUiContinuity = false;
    function updateStage(next) {
      if (stage === next || terminated) return;
      stage = next;
      notifyStage(next);
      log2("Native boot stage: " + next);
    }
    function setReady(value) {
      const next = Boolean(value);
      if (ready === next || terminated) return;
      ready = next;
      notifyReady(next);
    }
    function setMatchUiContinuity(value) {
      const next = Boolean(value);
      if (matchUiContinuity === next || terminated) return;
      matchUiContinuity = next;
      notifyMatchUiContinuity(next);
    }
    function isProvenMatchContinuation() {
      return everMenuReady && (isNativeMatchPending() || isNativeMatchObserved());
    }
    function safeFailure(reason) {
      lastError = String(reason).slice(0, 200);
      setMatchUiContinuity(false);
      setReady(false);
      updateStage("NATIVE_UNSUPPORTED");
      log2("Passive/native fence setup refused: " + lastError);
    }
    function visibleMemory(address, bytes, flag) {
      if (address === null || address.isNull()) return false;
      const range = runtime2.range(address);
      if (!range || !range.protection.includes("r") || flag && !range.protection.includes(flag)) return false;
      return address.add(bytes).compare(range.base.add(range.size)) <= 0;
    }
    function checkBuild(mod) {
      if (runtime2.arch() !== guard.arch) return "UNSUPPORTED_ARCH";
      if (!mod || mod.name !== guard.moduleName || mod.size < guard.moduleSizeMin || mod.size > guard.moduleSizeMax)
        return "UNSUPPORTED_GAME_SIZE";
      for (const { offset, hex } of guard.prologues) {
        const p = mod.base.add(offset);
        if (!visibleMemory(p, hex.length / 2, "x")) return "PROLOGUE_NOT_EXECUTABLE_" + offset.toString(16);
        const actual = runtime2.hexBytes(p, hex.length / 2).toLowerCase();
        if (actual !== hex) return "PROLOGUE_MISMATCH_" + offset.toString(16);
      }
      if (!visibleMemory(mod.base.add(guard.luaSlot), 8, null)) return "LUA_SLOT_NOT_READABLE";
      if (fingerprint !== null) {
        if (fingerprint.game_version !== "4.5.2.22729281" || mod.size < fingerprint.elf_mapped_min_bytes || mod.size > fingerprint.elf_mapped_page_bytes)
          return "ORIGINAL_ELF_MAPPING_MISMATCH";
        const idPointer = mod.base.add(fingerprint.gnu_build_id_rva);
        if (!visibleMemory(idPointer, fingerprint.gnu_build_id_length, "r") || runtime2.hexBytes(idPointer, fingerprint.gnu_build_id_length).toLowerCase() !== fingerprint.gnu_build_id_hex) return "GNU_BUILD_ID_MISMATCH";
        for (const window of fingerprint.code_windows) {
          const address = mod.base.add(window.rva);
          if (!visibleMemory(address, window.bytes_hex.length / 2, "x") || runtime2.hexBytes(address, window.bytes_hex.length / 2).toLowerCase() !== window.bytes_hex) return "ORIGINAL_CODE_WINDOW_MISMATCH_" + window.name;
        }
      }
      return null;
    }
    function resetLui() {
      activeLui = null;
      setMatchUiContinuity(isProvenMatchContinuation());
      setReady(false);
      updateStage("WAIT_LUI_STATE");
      try {
        onLuiReset();
      } catch (e) {
        log2("Lua generation reset callback: " + e);
      }
    }
    function runChunk(L, buffer, byteLength2, maxText) {
      const topAddress = L.add(40);
      const top = runtime2.readPointer(topAddress);
      if (top.isNull() || !visibleMemory(top, 1, null))
        return { ok: false, error: "UNREADABLE_LUA_STACK" };
      let loadCode = -1, pcallCode = -1, text2 = "";
      try {
        loadCode = native.load(
          L,
          buffer,
          byteLength2,
          native.chunkName,
          runtime2.nullPointer()
        );
        if (loadCode === 0) pcallCode = native.pcall(L, 0, 1, 0);
        const resultPtr = native.toString(L, -1, runtime2.nullPointer());
        if (resultPtr && !resultPtr.isNull()) text2 = runtime2.readUtf8(resultPtr, maxText || 256);
      } finally {
        runtime2.writePointer(topAddress, top);
      }
      return { ok: loadCode === 0 && pcallCode === 0, loadCode, pcallCode, text: text2 };
    }
    function onNativeFrame() {
      if (terminated || !native || inFrame) return;
      if (firstFrameMs === null) firstFrameMs = runtime2.now();
      lastFrameMs = runtime2.now();
      frames++;
      if (frames % 10 !== 0) return;
      inFrame = true;
      try {
        const ptrHolder = runtime2.readPointer(native.luaSlot);
        if (!visibleMemory(ptrHolder, 8, null)) {
          if (activeLui !== null) resetLui();
          else updateStage("WAIT_LUI_STATE");
          return;
        }
        const L = runtime2.readPointer(ptrHolder);
        if (!visibleMemory(L, 48, "w")) {
          if (activeLui !== null) resetLui();
          else updateStage("WAIT_LUI_STATE");
          return;
        }
        const identity2 = String(ptrHolder) + "/" + String(L);
        if (identity2 !== activeLui) {
          try {
            onLuiReset();
          } catch (e) {
            log2("Lua generation changed callback: " + e);
          }
          activeLui = identity2;
          setMatchUiContinuity(isProvenMatchContinuation());
          setReady(false);
          updateStage("FENCE_PENDING");
        }
        const topAddress = L.add(40);
        const oldTop = runtime2.readPointer(topAddress);
        if (oldTop.isNull() || !visibleMemory(oldTop, 1, null)) {
          updateStage("WAIT_LUI_STACK");
          return;
        }
        if (bootOneShot !== null && !everMenuReady) {
          const job = bootOneShot;
          bootOneShot = null;
          try {
            job.done(runChunk(L, job.buf, job.len, 2e3));
          } catch (e) {
            log2("stall lua: " + e);
          }
        }
        if (everMenuReady && isNativeMatchPending()) {
          setMatchUiContinuity(true);
          updateStage("IN_MATCH_NATIVE_LUI_FRAME");
          try {
            onVerifiedLuiFrame({
              L,
              native,
              runtime: runtime2,
              moduleBase: native.moduleBase,
              identity: identity2,
              menuReady: false
            });
          } catch (e) {
            log2("In-game original frame callback failed: " + e);
          }
          return;
        }
        if (everMenuReady && menuRecoveryProbeSource !== null) {
          const recovered = runChunk(
            L,
            native.menuRecoveryProbeBuffer,
            native.menuRecoveryProbeByteLength
          );
          if (!recovered.ok || recovered.text !== "MAINMENU_PLAY_PRESENT") {
            if (isNativeMatchObserved()) {
              setMatchUiContinuity(true);
              updateStage("IN_MATCH_NATIVE_LUI_FRAME");
              try {
                onVerifiedLuiFrame({
                  L,
                  native,
                  runtime: runtime2,
                  moduleBase: native.moduleBase,
                  identity: identity2,
                  menuReady: false
                });
              } catch (e) {
                log2("Observed match frame callback failed: " + e);
              }
            } else {
              setMatchUiContinuity(false);
              updateStage(ready ? "LUI_ACTIVE_OUTSIDE_MAINMENU" : "WAIT_MAINMENU_PLAY_BUTTON");
              if (ready) {
                try {
                  onVerifiedLuiFrame({
                    L,
                    native,
                    runtime: runtime2,
                    moduleBase: native.moduleBase,
                    identity: identity2,
                    menuReady: false
                  });
                } catch (e) {
                  log2("Post-menu original LUI callback: " + e);
                }
              }
            }
            return;
          }
        }
        attempts++;
        let loadResult = -1;
        let pcallResult = -1;
        let result = "";
        try {
          loadResult = native.load(
            L,
            native.fenceBuffer,
            fenceByteLength,
            native.chunkName,
            runtime2.nullPointer()
          );
          if (loadResult === 0)
            pcallResult = native.pcall(L, 0, 1, 0);
          const resultPtr = native.toString(L, -1, runtime2.nullPointer());
          if (resultPtr && !resultPtr.isNull())
            result = runtime2.readUtf8(resultPtr, 256);
        } finally {
          runtime2.writePointer(topAddress, oldTop);
        }
        if (loadResult !== 0 || pcallResult !== 0 || result.startsWith("play button error:")) {
          if (attempts <= 3 || attempts % 60 === 0)
            log2("Lua fence pending: load=" + loadResult + " pcall=" + pcallResult + " " + result);
          updateStage("WAIT_FENCE_LUA");
          return;
        }
        successes++;
        if (menuProbeSource !== null) {
          const menu = runChunk(L, native.menuProbeBuffer, native.menuProbeByteLength);
          if (!menu.ok || menu.text !== "MAINMENU_READY") {
            if (ready) {
              updateStage("LUI_ACTIVE_OUTSIDE_MAINMENU");
              try {
                onVerifiedLuiFrame({
                  L,
                  native,
                  runtime: runtime2,
                  moduleBase: native.moduleBase,
                  identity: identity2,
                  menuReady: false
                });
              } catch (e) {
                log2("Post-menu original LUI callback: " + e);
              }
            } else updateStage("WAIT_MAINMENU_PLAY_BUTTON");
            return;
          }
        }
        if (menuProbeSource !== null) everMenuReady = true;
        updateStage(menuProbeSource !== null ? "MAINMENU_FENCE_READY" : "FENCE_LUA_EXECUTED");
        if (!ready) {
          setReady(true);
          log2("Original fence Lua ran on native LUI frame (no host/unlocks): " + result);
        }
        setMatchUiContinuity(false);
        try {
          onVerifiedLuiFrame({
            L,
            native,
            runtime: runtime2,
            moduleBase: native.moduleBase,
            identity: identity2,
            menuReady: true
          });
        } catch (e) {
          log2("Unlock queue frame failure (fence retained): " + e);
        }
      } catch (e) {
        lastError = String(e).slice(0, 180);
        if (attempts <= 3 || attempts % 60 === 0)
          log2("Lua frame attempt deferred: " + lastError);
        updateStage("WAIT_FENCE_LUA");
      } finally {
        inFrame = false;
      }
    }
    function tick() {
      if (terminated || stage === "NATIVE_UNSUPPORTED") return;
      if (runtime2.now() - startMs < minDelayMs) return;
      if (!installed && typeof canInstall === "function") {
        let ok = true;
        try {
          ok = canInstall();
        } catch (_) {
        }
        if (!ok) {
          updateStage("WAIT_ENGINE");
          return;
        }
      }
      if (installed) {
        if (lastFrameMs !== null && runtime2.now() - lastFrameMs > 3e4) {
          setMatchUiContinuity(false);
          setReady(false);
          updateStage("WAIT_LUI_FRAME");
        }
        return;
      }
      let mod;
      try {
        mod = runtime2.findModule(guard.moduleName);
      } catch (e) {
        updateStage("WAIT_LIBGAME");
        return;
      }
      if (!mod) {
        updateStage("WAIT_LIBGAME");
        return;
      }
      try {
        const error = checkBuild(mod);
        if (error !== null) {
          safeFailure(error);
          return;
        }
        const base = mod.base;
        const functions = runtime2.createBindings({
          load: base.add(guard.luaLoad),
          pcall: base.add(guard.luaPcall),
          toString: base.add(guard.luaToString),
          source: fenceSource,
          sourceByteLength: fenceByteLength,
          menuProbeSource,
          menuRecoveryProbeSource
        });
        native = { ...functions, luaSlot: base.add(guard.luaSlot), moduleBase: base };
        hook = runtime2.attach(base.add(guard.frame), onNativeFrame);
        installed = true;
        updateStage("WAIT_LUI_FRAME");
        log2("One protected LUI-frame hook installed after >=15s; no game host or bots");
      } catch (e) {
        safeFailure(e);
      }
    }
    function dispose() {
      if (terminated) return;
      setMatchUiContinuity(false);
      setReady(false);
      terminated = true;
      stage = "DISPOSED";
      if (hook !== null) {
        try {
          hook.detach();
        } catch (e) {
          log2("Native hook detach: " + e);
        }
        hook = null;
      }
      native = null;
    }
    function snapshot() {
      return {
        bootStage: stage,
        nativeReady: ready,
        matchUiContinuity,
        installed,
        frames,
        attempts,
        successes,
        firstFrameMs,
        lastFrameMs,
        error: lastError
      };
    }
    return { tick, dispose, snapshot, onNativeFrame };
  }

