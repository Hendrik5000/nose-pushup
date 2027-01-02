const phases = new Set(["listening", "thinking", "speaking", "ready", "paused"]);

// Serialize native posts/cancellation; stale permission completion never posts after disposal.
export function createMiraLiveStatusController({ bridge, token, permission, phase }) {
  let enabled = false;
  let disposed = false;
  let generation = 0;
  let status = "inactive";
  let queue = Promise.resolve();
  function serial(fn) {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  }
  async function post(start = false) {
    if (!enabled || disposed) return status;
    const current = phase();
    try {
      const result = await bridge.showMiraLiveStatus(
        token,
        phases.has(current) ? current : "ready",
        start,
      );
      if (enabled && !disposed) {
        status = result;
        if (result !== "posted") {
          enabled = false;
          await bridge.cancelMiraLiveStatus(token);
        }
      }
      return status;
    } catch {
      enabled = false;
      status = "failed";
      try {
        await bridge.cancelMiraLiveStatus(token);
      } catch {}
      return status;
    }
  }
  async function start() {
    const attempt = ++generation;
    if (disposed || enabled) return status;
    try {
      const granted = await permission();
      if (disposed || attempt !== generation) return status;
      if (!granted) return (status = "denied");
      enabled = true;
      return serial(() => post(true));
    } catch {
      return (status = "failed");
    }
  }
  function stop() {
    ++generation;
    enabled = false;
    status = "inactive";
    return serial(async () => {
      try {
        await bridge.cancelMiraLiveStatus(token);
      } catch {}
      return status;
    });
  }
  function inspect() {
    return serial(async () => {
      if (!enabled || disposed) return status;
      try {
        const observed = await bridge.getMiraLiveStatus(token);
        if (!enabled || disposed) return status;
        if (observed === "not-posted") {
          enabled = false;
          status = "dismissed";
          await bridge.cancelMiraLiveStatus(token);
        } else if (["promoted", "standard"].includes(observed)) status = observed;
      } catch {}
      return status;
    });
  }
  return {
    start,
    stop,
    update: () => serial(() => post(false)),
    inspect,
    dispose: () => {
      disposed = true;
      return stop();
    },
  };
}
