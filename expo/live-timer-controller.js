/** Serial local bridge actions, no account ID, private data, or provider call. */
export function createLiveTimerController({ bridge, permission, current, now, newToken }) {
  let live = true;
  let generation = 0;
  let token = null;
  let lastDeadline = null;
  let pending = null;
  let queue = Promise.resolve();
  const valid = (deadline) =>
    Number.isSafeInteger(deadline) && deadline > now() && deadline - now() <= 600_000;
  const serialize = (fn) => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };
  const cancel = async (id) => {
    try {
      if (id) await bridge?.cancelCountdown(id);
    } catch {
      /* OS timeout is a second limit. */
    }
  };
  const show = async (id, deadline) => {
    try {
      return await bridge.showCountdown(id, deadline);
    } catch {
      return "failed";
    }
  };
  async function start(deadline) {
    if (!bridge || !live || !current() || !valid(deadline) || token || pending) return "inactive";
    const g = ++generation;
    const id = newToken();
    pending = id;
    try {
      const granted = await permission();
      if (!live || !current() || g !== generation) return "stale";
      if (!granted) return "denied";
      if (!valid(deadline)) return "expired";
      return await serialize(async () => {
        if (!live || !current() || g !== generation || !valid(deadline)) return "stale";
        const status = await show(id, deadline);
        if (!live || !current() || g !== generation) {
          await cancel(id);
          return "stale";
        }
        if (status === "posted") {
          token = id;
          lastDeadline = deadline;
        } else await cancel(id);
        return status;
      });
    } catch {
      return "failed";
    } finally {
      if (pending === id) pending = null;
    }
  }
  async function update(deadline) {
    const id = token,
      g = generation;
    if (!id) return "inactive";
    return serialize(async () => {
      if (!live || !current() || g !== generation || token !== id) return "stale";
      if (!valid(deadline)) {
        token = null;
        lastDeadline = null;
        await cancel(id);
        return "expired";
      }
      if (lastDeadline === deadline) return "posted";
      const result = await show(id, deadline);
      if (!live || !current() || g !== generation || token !== id) {
        await cancel(id);
        return "stale";
      }
      if (result !== "posted") {
        token = null;
        lastDeadline = null;
        await cancel(id);
      } else lastDeadline = deadline;
      return result;
    });
  }
  function stop() {
    generation++;
    const ids = [...new Set([token, pending].filter(Boolean))];
    token = pending = lastDeadline = null;
    return serialize(async () => {
      for (const id of ids) await cancel(id);
    });
  }
  function dispose() {
    live = false;
    return stop();
  }
  return { start, update, stop, dispose };
}
