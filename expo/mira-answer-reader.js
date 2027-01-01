// One Expo Speech engine is shared by the account-scoped chat reader and Mira Live.
// All stops/starts go through this queue; stale native callbacks never acquire a new lease.
export const MAX_MIRA_READ_LENGTH = 32_000;
const MIN_CHUNK = 2;

export function miraReadChunks(text, limit = 3000) {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.includes("\0") ||
    text.length > MAX_MIRA_READ_LENGTH
  )
    return null;
  const size = Number.isFinite(limit) ? Math.min(3000, Math.floor(limit)) : 3000;
  if (size < MIN_CHUNK) return null;
  const chunks = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(start + size, text.length);
    // Keep an astral character together even on a native UTF-16 input boundary.
    if (
      end < text.length &&
      text.charCodeAt(end - 1) >= 0xd800 &&
      text.charCodeAt(end - 1) <= 0xdbff &&
      text.charCodeAt(end) >= 0xdc00 &&
      text.charCodeAt(end) <= 0xdfff
    )
      end--;
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

export function createMiraSpeechCoordinator(speech) {
  let queue = Promise.resolve();
  let reading = null;
  let exclusive = null;
  let engine = null;
  const enqueue = (fn) => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };

  // A rejected stop must not allow a new utterance to overlap the old one.
  async function stopEngine(token) {
    if (!token || engine !== token) return true;
    try {
      await speech.stop();
      if (engine === token) engine = null;
      return true;
    } catch {
      return engine !== token;
    }
  }

  function publish(owner, message, phase) {
    if (!owner.valid()) return;
    owner.last = message ? { message, phase } : null;
    owner.report(owner.last);
  }

  function reportFailedStop() {
    if (engine?.kind === "answer") publish(engine.owner, engine.message, "stop-error");
  }

  function cancelReader(owner = null, announce = false) {
    const old = reading;
    if (old && (!owner || old.owner === owner)) {
      reading = null;
      publish(old.owner, null);
    }
    const token = engine?.kind === "answer" && (!owner || engine.owner === owner) ? engine : null;
    return enqueue(async () => {
      const stopped = await stopEngine(token);
      if (!stopped && announce && !reading && engine === token) reportFailedStop();
      return stopped;
    });
  }

  function readValid(turn) {
    return reading === turn && turn.owner.valid() && turn.allowed() && !exclusive;
  }
  function checkRead(turn) {
    if (readValid(turn)) return true;
    const wasCurrent = reading === turn;
    if (wasCurrent) reading = null;
    if (
      (wasCurrent || !reading) &&
      turn.owner.last?.message === turn.message &&
      ["starting", "speaking"].includes(turn.owner.last.phase)
    )
      publish(turn.owner, null);
    return false;
  }
  function finishRead(turn, phase) {
    if (reading !== turn) return;
    reading = null;
    publish(turn.owner, turn.message, phase);
  }

  function speakRead(turn) {
    return enqueue(async () => {
      if (!checkRead(turn)) return;
      if (engine) {
        finishRead(turn, "error");
        return;
      }
      const chunk = turn.chunks.shift();
      if (chunk === undefined) {
        finishRead(turn, "done");
        return;
      }
      const token = { kind: "answer", owner: turn.owner, message: turn.message };
      engine = token;
      const complete = (phase) => {
        if (engine !== token) return;
        engine = null;
        if (!checkRead(turn)) return;
        if (phase === "done") void speakRead(turn);
        else finishRead(turn, phase);
      };
      try {
        speech.speak(chunk, {
          language: "de-DE",
          onStart: () => {
            if (engine !== token) return;
            if (checkRead(turn)) publish(turn.owner, turn.message, "speaking");
            else void enqueue(() => stopEngine(token));
          },
          onDone: () => complete("done"),
          onStopped: () => complete("stopped"),
          onError: () => complete("error"),
        });
      } catch {
        complete("error");
      }
    });
  }

  function claim(owner, mode) {
    if (!owner.valid() || (exclusive && exclusive.owner.valid())) return null;
    if (exclusive) exclusive.release();
    if (owner.last?.phase === "stopping") publish(owner, null);
    // Invalidate a queued reader before awaiting its native stop.
    const stopped = cancelReader();
    const lease = {
      owner,
      mode,
      revision: 0,
      owns: () => exclusive === lease,
      current: () => exclusive === lease && owner.valid(),
      ready: null,
      stop() {
        lease.revision++;
        const token = engine?.lease === lease ? engine : null;
        return enqueue(() => stopEngine(token));
      },
      release() {
        if (exclusive === lease) exclusive = null;
        return lease.stop();
      },
      speak(text, options) {
        const revision = lease.revision;
        return enqueue(() => {
          const valid = () => lease.current() && lease.revision === revision;
          if (!valid()) return false;
          if (engine) {
            options.onError?.();
            return false;
          }
          const token = { kind: "exclusive", owner, lease };
          engine = token;
          const complete = (callback, args) => {
            if (engine !== token) return;
            engine = null;
            if (valid()) callback?.(...args);
          };
          try {
            speech.speak(text, {
              ...options,
              onStart: (...args) => {
                if (engine === token && valid()) options.onStart?.(...args);
              },
              onBoundary: (...args) => {
                if (engine === token && valid()) options.onBoundary?.(...args);
              },
              onDone: (...args) => complete(options.onDone, args),
              onStopped: (...args) => complete(options.onStopped, args),
              onError: (...args) => complete(options.onError, args),
            });
            return true;
          } catch (error) {
            complete(options.onError, [error]);
            return false;
          }
        });
      },
    };
    exclusive = lease;
    lease.ready = enqueue(async () => {
      if (!lease.current()) return false;
      // Previous-account cleanup or an earlier failed stop can leave a token.
      const stoppedReader = await stopped;
      if (!lease.current()) return false;
      if (!stoppedReader || (engine && !(await stopEngine(engine)))) {
        if (exclusive === lease) {
          exclusive = null;
          reportFailedStop();
        }
        return false;
      }
      return lease.current();
    });
    return lease;
  }

  return {
    createOwner({ current, report }) {
      let mounted = false;
      const owner = {
        valid: () => mounted && current(),
        report,
        last: null,
      };
      return {
        mount() {
          mounted = true;
        },
        dispose() {
          mounted = false;
          if (exclusive?.owner === owner) void exclusive.release();
          void cancelReader(owner);
        },
        stop() {
          publish(owner, null);
          return cancelReader(owner, true);
        },
        claim: (mode) => claim(owner, mode),
        start(message, allowed, toggle = true) {
          if (!owner.valid() || !allowed() || exclusive) return;
          if (
            toggle &&
            ((reading?.owner === owner && reading.message === message) ||
              (!reading &&
                engine?.kind === "answer" &&
                engine.owner === owner &&
                engine.message === message))
          ) {
            const pending = cancelReader(owner, true);
            publish(owner, message, "stopping");
            const receipt = owner.last;
            return pending.then((stopped) => {
              // Explicit stop receipt only; a route, new turn or account change
              // clears this exact marker before the pending native stop settles.
              if (owner.last === receipt && owner.valid() && allowed() && !exclusive)
                publish(owner, message, stopped ? "stopped" : "stop-error");
              return stopped;
            });
          }
          const chunks = miraReadChunks(message?.content, speech.maxSpeechInputLength);
          const stopped = cancelReader();
          if (!chunks || message?.role !== "assistant") {
            publish(owner, message, "unsupported");
            return;
          }
          const turn = { owner, message, allowed, chunks };
          reading = turn;
          publish(owner, message, "starting");
          return enqueue(async () => {
            if (!checkRead(turn)) return;
            const stoppedReader = await stopped;
            if (!checkRead(turn)) return;
            if (!stoppedReader || (engine && !(await stopEngine(engine)))) {
              finishRead(turn, "error");
              reportFailedStop();
              return;
            }
            if (checkRead(turn)) void speakRead(turn);
          });
        },
      };
    },
  };
}
