  // mac_port/stage.js
  var exceptionHandlers = /* @__PURE__ */ new Set();
  var pinned = /* @__PURE__ */ new Set();
  var exceptionDispatcherArmed = false;
  function armExceptionDispatcher() {
    if (exceptionDispatcherArmed) return;
    exceptionDispatcherArmed = true;
    Process.setExceptionHandler((details) => {
      let handled = false;
      for (const handler of exceptionHandlers) {
        try {
          if (handler(details) === true) handled = true;
        } catch (_) {
        }
      }
      return handled;
    });
  }
  function addExceptionObserver(handler) {
    armExceptionDispatcher();
    exceptionHandlers.add(handler);
    return () => exceptionHandlers.delete(handler);
  }
  function forward(target, overrides) {
    return new Proxy({}, {
      get(_t, key) {
        if (Object.prototype.hasOwnProperty.call(overrides, key)) return overrides[key];
        const v = target[key];
        return typeof v === "function" ? v.bind(target) : v;
      },
      has(_t, key) {
        return key in overrides || key in target;
      }
    });
  }
  function runStage(name, source, { onMessage = () => {
  }, globals = {} } = {}) {
    const listeners = [];
    const replaced = [];
    const timers = /* @__PURE__ */ new Set();
    const intervals = /* @__PURE__ */ new Set();
    let unloaded = false;
    let stageHandler = null;
    const stageGlobal = Object.create(globalThis);
    Object.assign(stageGlobal, globals);
    function send(payload, data) {
      if (unloaded) return;
      try {
        onMessage(payload, data);
      } catch (_) {
      }
    }
    const rpc2 = { exports: {} };
    const StageInterceptor = {};
    StageInterceptor.attach = (target, callbacks, data) => {
      let listener;
      try {
        listener = attachAnywhere(target, callbacks, data);
      } catch (e) {
        let where = String(target);
        try {
          const m = Process.findModuleByAddress(ptr(target));
          if (m) where = m.name + "+0x" + ptr(target).sub(m.base).toString(16);
        } catch (_) {
        }
        try {
          onMessage({ s: "hookFailed", stage: name, site: where, error: String(e) });
        } catch (_) {
        }
        throw e;
      }
      listeners.push(listener);
      return listener;
    };
    StageInterceptor.replace = (target, replacement, data) => {
      const r = replaceAnywhere(target, replacement, data, false);
      replaced.push(r.at);
      return r.result;
    };
    StageInterceptor.replaceFast = (target, replacement) => {
      const r = replaceAnywhere(target, replacement, void 0, true);
      replaced.push(r.at);
      return r.result;
    };
    StageInterceptor.revert = (target) => {
      const r = relayFor(target);
      Interceptor.revert(r || target);
    };
    StageInterceptor.flush = () => Interceptor.flush();
    StageInterceptor.detachAll = () => {
      for (const l of listeners.splice(0)) {
        try {
          l.detach();
        } catch (_) {
        }
      }
    };
    const InterceptorProxy = forward(Interceptor, StageInterceptor);
    const patches = [];
    const StageMemory = forward(Memory, {
      patchCode(address, size, apply) {
        const addr = patchTargetFor(address, size);
        patches.push({ addr, size, bytes: addr.readByteArray(size) });
        return Memory.patchCode(addr, size, apply);
      }
    });
    const StageProcess = forward(Process, {
      setExceptionHandler(handler) {
        armExceptionDispatcher();
        if (stageHandler !== null) exceptionHandlers.delete(stageHandler);
        stageHandler = handler;
        exceptionHandlers.add(handler);
      }
    });
    const stageSetTimeout = (fn2, ms, ...args) => {
      const h = setTimeout(() => {
        timers.delete(h);
        if (!unloaded) fn2(...args);
      }, ms);
      timers.add(h);
      return h;
    };
    const stageClearTimeout = (h) => {
      timers.delete(h);
      clearTimeout(h);
    };
    const stageSetInterval = (fn2, ms, ...args) => {
      const h = setInterval(() => {
        if (!unloaded) fn2(...args);
      }, ms);
      intervals.add(h);
      return h;
    };
    const stageClearInterval = (h) => {
      intervals.delete(h);
      clearInterval(h);
    };
    const stageSetImmediate = (fn2, ...args) => setImmediate(() => {
      if (!unloaded) fn2(...args);
    });
    const names = [
      "globalThis",
      "send",
      "recv",
      "rpc",
      "Interceptor",
      "Process",
      "Memory",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "setImmediate"
    ];
    const values = [
      stageGlobal,
      send,
      () => ({ wait() {
      } }),
      rpc2,
      InterceptorProxy,
      StageProcess,
      StageMemory,
      stageSetTimeout,
      stageClearTimeout,
      stageSetInterval,
      stageClearInterval,
      stageSetImmediate
    ];
    const body = source + "\n;return function __wzmScope(__wzmExpr) { return eval(__wzmExpr); };\n//# sourceURL=/wzm/" + name + ".js";
    const fn = new Function(...names, body);
    let scope = fn.apply(stageGlobal, values);
    pinned.add(scope);
    return {
      name,
      global: stageGlobal,
      get exports() {
        return rpc2.exports;
      },
      evaluate(expr) {
        return scope ? scope(expr) : void 0;
      },
      // keepScope: leave the script's native code/thunks allocated (another thread
      // may still be returning through them); only hooks, patches and timers go.
      unload({ keepScope = false } = {}) {
        if (unloaded) return;
        unloaded = true;
        for (const h of timers) clearTimeout(h);
        for (const h of intervals) clearInterval(h);
        timers.clear();
        intervals.clear();
        for (const l of listeners.splice(0)) {
          try {
            l.detach();
          } catch (_) {
          }
        }
        for (const t of replaced.splice(0)) {
          try {
            Interceptor.revert(t);
          } catch (_) {
          }
        }
        try {
          Interceptor.flush();
        } catch (_) {
        }
        for (const p of patches.splice(0).reverse()) {
          try {
            Memory.patchCode(p.addr, p.size, (code3) => code3.writeByteArray(p.bytes));
          } catch (_) {
          }
        }
        if (stageHandler !== null) {
          exceptionHandlers.delete(stageHandler);
          stageHandler = null;
        }
        if (!keepScope) {
          pinned.delete(scope);
          scope = null;
        }
      }
    };
  }

