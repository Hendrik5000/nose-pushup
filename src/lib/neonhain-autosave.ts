import {
  neonhainSaveReply,
  normalizeNeonhainSave,
  NEONHAIN_SAVE_MAX,
  type NeonhainSave,
} from "./neonhain-local-saves";
import { readNeonhainScreen } from "./neonhain-screen";

export type AutoStatus = { message: string; error: boolean };
export const SAVE_INTERVAL_MS = 10_000;
type StoragePort = Pick<Storage, "getItem" | "setItem">;
type Pending = {
  token: string;
  action: "restore" | "capture";
  timer: number;
  result: Promise<boolean>;
  finish: (ok: boolean) => void;
};

// One instance per authenticated frame. Never share a key with manual or cloud slots.
export function vectorSession(
  userId: string,
  frame: Window,
  storage: StoragePort | null,
  notify: (state: AutoStatus) => void,
) {
  const key = "alo:neonhain:auto:v1:" + userId;
  let previous: string | null = null;
  let pending: Pending | null = null;
  let active = false,
    disposed = false,
    initialized = false,
    protectedSave = false,
    playing = false;
  let lastGame = "";
  const report = (message: string, error = false) => {
    if (!disposed) notify({ message, error });
  };
  function complete(ok: boolean) {
    const job = pending;
    if (!job) return;
    window.clearTimeout(job.timer);
    pending = null;
    if (job.action === "restore") {
      protectedSave = !ok;
      report(
        ok
          ? "Automatischer Spielstand geladen."
          : "Laden fehlgeschlagen. Der alte Stand bleibt geschützt.",
        !ok,
      );
    } else if (!ok) report("Speichern fehlgeschlagen. Bitte einen manuellen Platz nutzen.", true);
    job.finish(ok);
  }
  function request(action: Pending["action"], game?: NeonhainSave) {
    if (pending) return pending.result;

    const token = crypto.randomUUID();
    let done!: (ok: boolean) => void;
    const result = new Promise<boolean>((finish) => {
      done = finish;
    });
    pending = {
      action,
      token,
      result,
      finish: done,
      timer: window.setTimeout(() => complete(false), 2500),
    };

    try {
      frame.postMessage({ type: "alo:neonhain:save-command:v1", action, token, game }, "*");
    } catch {
      complete(false);
    }
    return result;
  }
  function ready() {
    if (initialized || disposed) return;
    initialized = true;
    try {
      if (!storage || !/^[-\w]{1,128}$/.test(userId)) throw Error();
      previous = storage.getItem(key);
      if (previous === null) {
        report("Automatisches Speichern bereit.");
        return;
      }
      if (previous.length > NEONHAIN_SAVE_MAX) throw Error();
      const game = normalizeNeonhainSave(JSON.parse(previous)?.game);
      if (!game || active) throw Error();
      lastGame = JSON.stringify(game);
      protectedSave = true;
      report("Spielstand wird geladen …");
      void request("restore", game);
    } catch {
      protectedSave = true;
      report("Automatischer Speicher nicht verfügbar. Bitte manuell sichern.", true);
    }
  }
  function capture() {
    if (disposed || !active || protectedSave) return Promise.resolve(false);
    return request("capture");
  }
  function receive(event: MessageEvent) {
    if (disposed) return;
    if (
      event.source === frame &&
      event.origin === "null" &&
      event.data?.type === "alo:neonhain:checkpoint:v1"
    ) {
      if (pending) void pending.result.then(() => capture());
      else void capture();
      return;
    }
    const screen = readNeonhainScreen(event, frame);
    if (screen) {
      active = screen !== "intro";
      ready();
      playing = screen === "playing";
      if (active && screen !== "intro") void capture();
      return;
    }
    if (!pending) return;
    const reply = neonhainSaveReply(event, frame, pending.token, pending.action);
    if (!reply) return;
    if (pending.action === "restore" || !reply.game) {
      complete(reply.ok);
      return;
    }
    try {
      if (!storage || storage.getItem(key) !== previous) throw Error();
      const content = JSON.stringify(reply.game);
      if (content !== lastGame) {
        const savedAt = new Date();
        const next = JSON.stringify({ savedAt: savedAt.toISOString(), game: reply.game });
        if (next.length > NEONHAIN_SAVE_MAX) throw Error();
        storage.setItem(key, next);
        previous = next;
        lastGame = content;
        report("Automatisch gespeichert · " + savedAt.toLocaleTimeString("de-DE"));
      } else report("Spielstand ist aktuell.");
      complete(true);
    } catch {
      complete(false);
    }
  }
  async function leave() {
    if (disposed || !active) return true;
    // A capture requested earlier may describe a different point in the drive.
    if (pending) await pending.result;
    if (disposed) return true;
    return capture();
  }
  function dispose() {
    disposed = true;
    complete(false);
  }
  return {
    ready,
    receive,
    capture,
    leave,
    dispose,
    tick: () => {
      if (playing) void capture();
    },
  };
}
