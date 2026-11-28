  // gamepad: the game reads it natively by default (as in r19). "Script" mode hooks the two input entry points and tracks latency
  var PAD_SKIP = /uinput|fpc|goodix|fingerprint|consumer control|smart ?band|band|watch|vforce|keyboard|mouse|touchpad/i;
  var padInput = createPadInput();
  function createPadInput() {
    const J2 = frida_java_bridge_default;
    let started = false, pads = {}, ignored = {};
    const padSource = (s) => (s & 0x401) === 0x401 || (s & 0x1000010) === 0x1000010;
    function describe(d, src) {
      return d.getName() + " src=0x" + (src >>> 0).toString(16) + " vid=" + d.getVendorId() + " pid=" + d.getProductId();
    }
    // device list only, input untouched
    function scan() {
      const IM = J2.use("android.view.InputDevice");
      const ids = IM.getDeviceIds();
      const found = {}, skipped = {};
      for (let i = 0; i < ids.length; i++) {
        const d = IM.getDevice(ids[i]);
        if (d === null) continue;
        const src = d.getSources();
        if (!padSource(src)) continue;
        const name = String(d.getName());
        if (d.isVirtual() || PAD_SKIP.test(name)) skipped[ids[i]] = describe(d, src);
        else found[ids[i]] = describe(d, src);
      }
      return { found, ignored: skipped };
    }
    function rescan(first) {
      let r;
      try {
        r = scan();
      } catch (e) {
        if (first) log("pad: devices " + e);
        return;
      }
      if (first) {
        const list = Object.values(r.found), skip = Object.values(r.ignored);
        log("pad: devices " + (list.length ? list.join("; ") : "none"));
        if (skip.length) log("pad: ignored " + skip.join("; "));
        if (list.length) padProbeKick();
      } else {
        for (const id in r.found) if (!(id in pads)) log("pad: connected " + r.found[id]);
        if (Object.keys(r.found).length) padProbeKick();
        for (const id in pads) if (!(id in r.found)) log("pad: disconnected " + pads[id] + ", bluetooth " + btState());
        for (const id in r.ignored) if (!(id in ignored)) log("pad: ignored " + r.ignored[id]);
      }
      pads = r.found;
      ignored = r.ignored;
    }
    function btState() {
      try {
        const app = J2.use("android.app.ActivityThread").currentApplication();
        const mgr = J2.cast(app.getSystemService("bluetooth"), J2.use("android.bluetooth.BluetoothManager"));
        const st = mgr.getAdapter().getState();
        return { 10: "off", 11: "turning on", 12: "on", 13: "turning off" }[st] || String(st);
      } catch (e) {
        return "unknown";
      }
    }
    return {
      // called inside Java.perform; device list only, no input, focus or save data
      start() {
        if (started) return;
        started = true;
        rescan(true);
        setInterval(() => {
          if (state.disposing || !J2.available) return;
          J2.perform(() => rescan(false));
        }, 3e3);
      },
      apply() {
      }
    };
  }
