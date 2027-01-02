import {
  nativeMiraVoiceCatalog,
  nativeMiraSpeechOptions,
  validNativeMiraVoiceChoice,
} from "./native-mira-voice-choice";

// One Expo Speech engine is shared by the account-scoped chat reader and Mira Live.
// All stops/starts go through this queue; stale native callbacks never acquire a new lease.
export const MAX_MIRA_READ_LENGTH = 32_000;
const MIN_CHUNK = 2;
export const MIRA_SPEECH_START_TIMEOUT_MS = 6000;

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

export function createMiraSpeechCoordinator(speech, clock = { setTimeout, clearTimeout }) {
  let queue = Promise.resolve();
  let reading = null;
  let exclusive = null;
  let engine = null;
  // Android Expo SDK 54 queues text internally before TTS initialization.
  // stop() doesn't clear that queue. Only ask for voices until ready; never
  // send message text to that delayed queue. A single unresolved readiness
  // request is shared across attempts instead of accumulating native promises.
  let voicesAvailable = false;
  let knownVoices = [];
  let checkingVoices = false;
  const voiceWaiters = new Set();
  function checkVoices() {
    if (checkingVoices || voicesAvailable) return;
    checkingVoices = true;
    void Promise.resolve()
      .then(() => speech.getAvailableVoicesAsync())
      .then(
        (voices) => {
          knownVoices = nativeMiraVoiceCatalog(voices);
          return Array.isArray(voices) && voices.length > 0;
        },
        () => false,
      )
      .then((ready) => {
        checkingVoices = false;
        voicesAvailable = ready;
        for (const waiter of voiceWaiters) waiter(ready);
      });
  }
  function prepareVoice(ready, unavailable) {
    let pending = true;
    const finish = (callback) => {
      if (!pending) return;
      pending = false;
      voiceWaiters.delete(onResult);
      clock.clearTimeout(timer);
      callback?.();
    };
    const onResult = (ok) => finish(ok ? ready : unavailable);
    const timer = clock.setTimeout(() => finish(unavailable), MIRA_SPEECH_START_TIMEOUT_MS);
    if (voicesAvailable) void Promise.resolve().then(() => onResult(true));
    else {
      voiceWaiters.add(onResult);
      checkVoices();
    }
    return () => finish();
  }
  function clearStartDeadline(token) {
    if (token?.startDeadline != null) {
      clock.clearTimeout(token.startDeadline);
      token.startDeadline = null;
    }
  }
  function watchStart(token, expire) {
    token.startDeadline = clock.setTimeout(() => {
      token.startDeadline = null;
      if (engine === token && !token.started) expire();
    }, MIRA_SPEECH_START_TIMEOUT_MS);
  }
  const enqueue = (fn) => {
    const next = queue.then(fn, fn);
    queue = next.catch(() => {});
    return next;
  };

  // A rejected stop must not allow a new utterance to overlap the old one.
  async function stopEngine(token) {
    if (!token || engine !== token) return true;
    clearStartDeadline(token);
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
      old.cancelPreparation?.();
      reading = null;
      publish(old.owner, null);
    }
    const token = engine?.kind === "answer" && (!owner || engine.owner === owner) ? engine : null;
    if (!token) return Promise.resolve(true);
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
    if (wasCurrent) {
      turn.cancelPreparation?.();
      reading = null;
    }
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
    turn.cancelPreparation?.();
    reading = null;
    publish(turn.owner, turn.message, phase);
  }

  function prepareRead(turn) {
    if (!checkRead(turn)) return;
    publish(turn.owner, turn.message, "starting");
    turn.cancelPreparation = prepareVoice(
      () => {
        turn.cancelPreparation = null;
        if (checkRead(turn)) void speakRead(turn);
      },
      () => {
        turn.cancelPreparation = null;
        if (checkRead(turn)) finishRead(turn, "error");
      },
    );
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
      const token = { kind: "answer", owner: turn.owner, message: turn.message, started: false };
      engine = token;
      const complete = (phase) => {
        if (engine !== token) return;
        clearStartDeadline(token);
        engine = null;
        if (!checkRead(turn)) return;
        if (phase === "done" && token.started) {
          if (turn.chunks.length) prepareRead(turn);
          else finishRead(turn, "done");
        } else finishRead(turn, phase === "done" ? "error" : phase);
      };
      watchStart(token, () => {
        if (checkRead(turn)) finishRead(turn, "error");
        // Keep the engine token until native stop settles, so a newer
        // answer/Live lease can never overlap a timed-out utterance.
        void enqueue(async () => {
          if (!(await stopEngine(token)) && !reading && engine === token) reportFailedStop();
        });
      });
      try {
        speech.speak(chunk, {
          ...nativeMiraSpeechOptions(turn.owner.choice?.(), knownVoices, "de-DE"),
          onStart: () => {
            if (engine !== token) return;
            clearStartDeadline(token);
            token.started = true;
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
      preparation: null,
      stop() {
        lease.revision++;
        const pending = lease.preparation;
        if (pending) {
          pending.cancel?.();
          pending.finish(false);
        }
        const token = engine?.lease === lease ? engine : null;
        return enqueue(() => stopEngine(token));
      },
      release() {
        if (exclusive === lease) exclusive = null;
        return lease.stop();
      },
      speak(text, options) {
        const { voiceChoice, ...soundOptions } = options;
        delete soundOptions.voice;
        delete soundOptions.rate;
        const selected =
          mode === "preview" && validNativeMiraVoiceChoice(voiceChoice)
            ? { ...voiceChoice }
            : owner.choice?.();
        const revision = lease.revision;
        const valid = () => lease.current() && lease.revision === revision;
        return enqueue(() => {
          if (!valid()) return false;
          if (engine || lease.preparation) {
            options.onError?.();
            return false;
          }
          // Do not block the stop queue while the native engine initializes.
          return true;
        }).then((mayPrepare) => {
          if (!mayPrepare || !valid()) return false;
          return new Promise((resolve) => {
            const pending = {
              cancel: null,
              finish(result) {
                if (lease.preparation === pending) lease.preparation = null;
                resolve(result);
              },
            };
            if (lease.preparation || engine) {
              options.onError?.();
              return resolve(false);
            }
            lease.preparation = pending;
            pending.cancel = prepareVoice(
              () => {
                if (lease.preparation !== pending || !valid()) return pending.finish(false);
                // Reserve the lease preparation until the serial engine slot
                // is acquired; other requests may not overtake this one.
                void enqueue(() => {
                  if (lease.preparation !== pending || !valid()) return pending.finish(false);
                  if (engine) {
                    options.onError?.();
                    return pending.finish(false);
                  }
                  const token = { kind: "exclusive", owner, lease, started: false };
                  engine = token;
                  const complete = (callback, args) => {
                    if (engine !== token) return;
                    clearStartDeadline(token);
                    engine = null;
                    if (valid()) callback?.(...args);
                  };
                  watchStart(token, () => {
                    // Ignore late callbacks after revocation even when native
                    // stop has not yet finished. This token still owns the
                    // engine until the serialized stop succeeds.
                    token.expired = true;
                    void enqueue(() => stopEngine(token));
                    if (valid()) options.onError?.();
                  });
                  try {
                    speech.speak(text, {
                      ...soundOptions,
                      ...nativeMiraSpeechOptions(selected, knownVoices, options.language),
                      onStart: (...args) => {
                        if (engine !== token || token.expired) return;
                        clearStartDeadline(token);
                        token.started = true;
                        if (valid()) options.onStart?.(...args);
                      },
                      onBoundary: (...args) => {
                        if (engine === token && !token.expired && valid())
                          options.onBoundary?.(...args);
                      },
                      onDone: (...args) => complete(token.expired ? null : options.onDone, args),
                      onStopped: (...args) =>
                        complete(token.expired ? null : options.onStopped, args),
                      onError: (...args) => complete(token.expired ? null : options.onError, args),
                    });
                    return pending.finish(true);
                  } catch (error) {
                    complete(options.onError, [error]);
                    return pending.finish(false);
                  }
                });
              },
              () => {
                if (lease.preparation === pending && valid()) options.onError?.();
                pending.finish(false);
              },
            );
          });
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
    listVoices(refresh = false) {
      if (refresh && !engine && !reading && !exclusive && !checkingVoices) {
        voicesAvailable = false;
        knownVoices = [];
      }
      return new Promise((resolve) =>
        prepareVoice(
          () => resolve(knownVoices.map((voice) => ({ ...voice }))),
          () => resolve(null),
        ),
      );
    },
    createOwner({ current, report, choice }) {
      let mounted = false;
      const owner = {
        valid: () => mounted && current(),
        report,
        choice,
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
            if (checkRead(turn)) prepareRead(turn);
          });
        },
      };
    },
  };
}
