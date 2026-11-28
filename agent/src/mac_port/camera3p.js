  // mac_port/camera3p.js
  function createThirdPerson({ log: log2 = () => {
  } } = {}) {
    let reader = null, override = null, localPs = null, seenAt = 0, calls = 0, on = false;
    function attach() {
      const game = Process.getModuleByName("libgame.so");
      if (reader === null) {
        reader = attachAnywhere(game.base.add(36858540), {
          onEnter() {
            const ps = this.context.x24;
            if (ps && !ps.isNull()) {
              localPs = ps;
              seenAt = Date.now();
            }
          }
        });
      }
      if (override === null) {
        override = attachAnywhere(game.base.add(32958528), {
          onEnter(args) {
            this.local = localPs !== null && args[1].equals(localPs);
          },
          onLeave(ret) {
            if (on && this.local && (ret.toInt32() & 1) === 0) {
              ret.replace(ptr(1));
              calls++;
            }
          }
        });
      }
    }
    function detach() {
      for (const l of [override, reader]) {
        if (l) try {
          l.detach();
        } catch (_) {
        }
      }
      override = null;
      reader = null;
      localPs = null;
    }
    return {
      get on() {
        return on;
      },
      set(enable) {
        enable = !!enable;
        if (enable === on) return;
        try {
          if (enable) {
            attach();
            on = true;
          } else {
            on = false;
            detach();
          }
          log2("camera " + (on ? "third person" : "first person"));
        } catch (e) {
          on = false;
          detach();
          log2("camera hook failed: " + e);
        }
      },
      status() {
        return (on ? "3P" : "1P") + " player=" + (localPs !== null && Date.now() - seenAt < 6e3) + " overrides=" + calls;
      }
    };
  }

