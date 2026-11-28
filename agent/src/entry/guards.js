  // 2515: no rollback. Reset the boot counter as soon as the script runs, so the loader never marks a hot script as bad
  if ((globalThis.WZM_BOOT || {}).from === "hot") storage.write(HOT_NAME + "/boots", "0");
  var crashWitnessArmed = false;
  // Gear Up crash: 1ff5348 looks up three tables by weapon id, skip the weapon if any is empty (same as the game path at 1ff53c0, returns 1)
  var gearGuard = { tried: false, data: null, hits: 0, logged: 0, faults: 0 };
  function armGearSlotGuard() {
    if (gearGuard.tried) return;
    gearGuard.tried = true;
    const m = Process.getModuleByName("libgame.so");
    armGearSlotFaults(m);
    armRenderListFault(m);
    try {
      const fn = m.base.add(0x1ff5348);
      if (fn.readU32() !== 0xa9ba7bfd) {
        log("gear guard: unexpected code " + fn.readU32().toString(16));
        return;
      }
      const page = Memory.alloc(Process.pageSize);
      const data = Memory.alloc(16); // +0 original entry, +8 skip count, +0xc last weapon id
      data.writeU64(0);
      data.add(8).writeU64(0);
      const ins = (w, v) => w.putInstruction(v);
      Memory.patchCode(page, 0x100, (code) => {
        const w = new Arm64Writer(code, { pc: page });
        ins(w, 0x529fffe9); // mov w9, #0xffff
        w.putCbzRegLabel("x0", "skip");
        ins(w, 0x79400009); // ldrh w9, [x0]
        w.putLdrRegAddress("x10", m.base.add(0x6cb1ac0));
        ins(w, 0xf869794b); // ldr x11, [x10, x9, lsl #3]
        w.putCbzRegLabel("x11", "skip");
        for (const got of [0x54be3a8, 0x54bd128]) {
          w.putLdrRegAddress("x10", m.base.add(got));
          w.putLdrRegRegOffset("x10", "x10", 0);
          w.putCbzRegLabel("x10", "skip");
          ins(w, 0xf869794b);
          w.putCbzRegLabel("x11", "skip");
        }
        w.putLdrRegAddress("x16", data);
        w.putLdrRegRegOffset("x16", "x16", 0);
        w.putCbzRegLabel("x16", "skip");
        w.putBrReg("x16");
        w.putLabel("skip");
        w.putLdrRegAddress("x16", data);
        w.putLdrRegRegOffset("w17", "x16", 8);
        w.putAddRegRegImm("w17", "w17", 1);
        w.putStrRegRegOffset("w17", "x16", 8);
        w.putStrRegRegOffset("w9", "x16", 12);
        ins(w, 0x52800020); // mov w0, #1
        w.putRet();
        w.flush();
        w.dispose();
      });
      const r = replaceAnywhere(fn, page, void 0, true);
      data.writePointer(r.result);
      gearGuard.data = data;
      log("gear guard armed at libgame+1ff5348");
      setInterval(() => {
        const n = data.add(8).readU32();
        if (n === gearGuard.hits) return;
        gearGuard.hits = n;
        if (gearGuard.logged++ < 10) log("gear guard: skipped weapon idx " + data.add(12).readU32() + " (empty slot), total " + n);
      }, 3e3);
    } catch (e) {
      log("gear guard: " + e + ", using fault fallback only");
    }
  }
  // fallback: catch the two crash sites when the entry hook is missing or another caller hits an empty slot
  function armGearSlotFaults(m) {
    try {
      const a = m.base.add(0x205187c), aNext = m.base.add(0x2051880);
      const b = m.base.add(0x2015ee8), bNext = m.base.add(0x2015eec);
      globalThis.WZM_GUARDED_PCS = Object.assign(globalThis.WZM_GUARDED_PCS || {}, { "205187c": 1, "2015ee8": 1 });
      if (a.readU32() !== 0xb9406115 || b.readU32() !== 0x39400108) {
        log("gear fault guard: unexpected code");
        return;
      }
      const low = ptr(0x10000);
      addExceptionObserver((d) => {
        if (d.type !== "access-violation") return false;
        const c = d.context;
        if (c.pc.equals(a) && c.x8.compare(low) < 0) {
          c.x21 = ptr(0);
          c.pc = aNext;
        } else if (c.pc.equals(b) && c.x20.isNull()) {
          c.x8 = ptr(7); // make 2015e60 return 1, the caller treats it as "skip this weapon"
          c.pc = bNext;
        } else return false;
        gearGuard.faults++;
        if (gearGuard.faults <= 5 || gearGuard.faults % 100 === 0) log("gear fault guard: caught empty slot at " + (c.pc.equals(aNext) ? "+205187c" : "+2015ee8") + " (" + gearGuard.faults + ")");
        return true;
      });
      log("gear fault guard armed");
    } catch (e) {
      log("gear fault guard: " + e);
    }
  }
  // 2518: +2d2ca44 is 0x2d2ca38 reading a null 2nd arg, +409d160 is 0x409d13c reading a null object, return early on null
  var nullGuard = { armed: false, hits: {} };
  function armRenderListFault(m, why) {
    if (nullGuard.armed) return;
    try {
      const a = m.base.add(0x2d2ca44), b = m.base.add(0x409d160);
      const okA = a.readU32() === 0xf9400828 && m.base.add(0x2d2ca38).readU32() === 0xa9be7bfd;
      const okB = b.readU32() === 0x3940480a && m.base.add(0x409d178).readU32() === 0xd65f03c0;
      if (!okA && !okB) {
        log("null guard: unexpected code");
        return;
      }
      nullGuard.armed = true;
      const pcs = {};
      if (okA) pcs["2d2ca44"] = 1;
      if (okB) pcs["409d160"] = 1;
      globalThis.WZM_GUARDED_PCS = Object.assign(globalThis.WZM_GUARDED_PCS || {}, pcs);
      const small = (p) => p.compare(ptr(0x10000)) < 0;
      const hit = (k) => {
        const n = (nullGuard.hits[k] || 0) + 1;
        nullGuard.hits[k] = n;
        if (n <= 3 || n % 200 === 0) log("null guard: " + k + " skipped (" + n + ")");
      };
      addExceptionObserver((d) => {
        if (d.type !== "access-violation") return false;
        const c = d.context;
        if (okA && c.pc.equals(a) && small(c.x1)) {
          const sp = c.sp;
          c.fp = sp.readPointer();
          c.lr = sp.add(8).readPointer();
          c.sp = sp.add(0x20);
          c.pc = c.lr;
          hit("2d2ca44");
          return true;
        }
        if (okB && c.pc.equals(b) && small(c.x0)) {
          c.x0 = ptr(0);
          c.pc = c.lr;
          hit("409d160");
          return true;
        }
        return false;
      });
      log("null guard armed (" + Object.keys(pcs).join(",") + (why ? ", " + why : "") + ")");
    } catch (e) {
      log("null guard: " + e);
    }
  }
  // Starting the 3D Gear Up room makes a menu script fail, and the game drops with
  // "EXE/ERR_NOT_RECEIVED (UI)". The drop rebuilds the menu, which the room needs,
  // but its error box can stay on top; closing it leaves a black screen. Clear the
  // message during the room start so the box never shows. Also log the script error.
  const errorMute = { armed: false, muted: 0, seen: 0, lua: 0 };
  function armErrorMute() {
    if (errorMute.armed) return;
    errorMute.armed = true;
    try {
      const m = Process.getModuleByName("libgame.so");
      const site = m.base.add(0x3a5ee68), msg = m.base.add(0xbeb089c), raw = m.base.add(0xbeb489c);
      if (site.readU32() !== 0x976554f6) {
        log("error mute: unexpected code " + site.readU32().toString(16));
        return;
      }
      Interceptor.attach(site, { onEnter() {
        try {
          const t = msg.readUtf8String(200) || "";
          errorMute.seen++;
          const roomAt = globalThis.wzmRoomAt || 0;
          const inRoom = Date.now() - roomAt < 9e4;
          if (t.indexOf("ERR_NOT_RECEIVED") >= 0 && t.indexOf("(UI)") >= 0 && inRoom) {
            msg.writeU8(0);
            raw.writeU8(0);
            errorMute.muted++;
            log("error mute: hid UI drop box during 3D room start (" + errorMute.muted + ")");
          } else log("game error: " + JSON.stringify(t.slice(0, 120)) + (inRoom ? " (room)" : ""));
        } catch (e) {
          log("error mute: " + e);
        }
      } });
      const back = m.base.add(0x3363630);
      Interceptor.attach(m.base.add(0x1ad73a0), { onEnter(args) {
        try {
          if (errorMute.lua >= 6 || !this.returnAddress.equals(back)) return;
          errorMute.lua++;
          log("UI script error: " + JSON.stringify((args[2].readUtf8String(1500) || "").slice(0, 900)));
        } catch (_) {
        }
      } });
      log("error mute armed");
    } catch (e) {
      log("error mute: " + e + " (libgame " + Process.getModuleByName("libgame.so").base + ")");
    }
  }
  // Starting a second map in the same process: a scene list still holds an object from
  // the map that was unloaded, and libgame+4d597a0 reads it. Skip that entry.
  const staleGuard = { armed: false, hits: 0 };
  function armStaleSceneGuard() {
    if (staleGuard.armed) return;
    staleGuard.armed = true;
    try {
      const m = Process.getModuleByName("libgame.so");
      const site = m.base.add(0x4d597a0), next = m.base.add(0x4d596e8);
      if (site.readU32() !== 0x39406009) {
        log("stale guard: unexpected code " + site.readU32().toString(16));
        return;
      }
      addExceptionObserver((d) => {
        if (d.type !== "access-violation" || !d.context.pc.equals(site)) return false;
        if (staleGuard.hits >= 5000) return false;
        staleGuard.hits++;
        d.context.pc = next;
        if (staleGuard.hits <= 3 || staleGuard.hits % 100 === 0) log("stale guard: skipped a freed scene entry (" + staleGuard.hits + ")");
        return true;
      });
      log("stale guard armed");
    } catch (e) {
      log("stale guard: " + e);
    }
  }
  function armCrashWitness() {
    if (crashWitnessArmed) return;
    crashWitnessArmed = true;
    let reported = 0;
    addExceptionObserver((d) => {
      try {
        const pcMod = Process.findModuleByAddress(d.context.pc);
        if (reported >= 30 || d.context.pc.compare(ptr("0x100000000")) < 0 || pcMod !== null && /^(libart|boot)/.test(pcMod.name)) return false;
        reported++;
        try {
          const sp = d.context.sp, fa = d.memory ? d.memory.address : null;
          const r = (x) => {
            const g = x ? Process.findRangeByAddress(x) : null;
            return g ? g.base + "+" + g.size.toString(16) + " " + g.protection + " " + (g.file ? g.file.path : "") : "unmapped";
          };
          log("NATIVE detail sp=" + sp + " sprange=" + r(sp) + " faultrange=" + r(fa) + " pcrange=" + r(d.context.pc) + " x0=" + d.context.x0 + " x1=" + d.context.x1 + " fp=" + d.context.fp);
        } catch (e) {
          log("NATIVE detail err " + e);
        }
        const rel = (x) => {
          const m = Process.findModuleByAddress(x);
          return m ? m.name + "+" + x.sub(m.base).toString(16) : String(x);
        };
        log("NATIVE " + d.type + " pc=" + rel(d.context.pc) + " lr=" + rel(d.context.lr) + " addr=" + (d.memory ? d.memory.address : "?") + " tid=" + Process.getCurrentThreadId() + " bt=" + Thread.backtrace(d.context, Backtracer.FUZZY).slice(0, 8).map(rel).join(" "));
      } catch (_) {
      }
      return false;
    });
  }
