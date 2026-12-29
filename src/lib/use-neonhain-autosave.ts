import { useBlocker } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { SAVE_INTERVAL_MS, vectorSession, type AutoStatus } from "./neonhain-autosave";

export function useNeonhainAutosave(
  owner: string,
  source: string | null,
  frame: RefObject<HTMLIFrameElement | null>,
  menuOpen: boolean,
) {
  const session = useRef<ReturnType<typeof vectorSession> | null>(null);
  const [status, setStatus] = useState<AutoStatus | null>(null);
  useLayoutEffect(() => {
    setStatus(null);
    const target = frame.current?.contentWindow;
    if (!source || !target) return;
    let store: Storage | null = null;
    try {
      store = window.localStorage;
    } catch {
      /* Browser policy may block local storage. */
    }
    const current = vectorSession(owner, target, store, setStatus);
    session.current = current;
    const timer = window.setInterval(current.tick, SAVE_INTERVAL_MS);
    const save = () => void current.capture();
    const hidden = () => {
      if (document.hidden) save();
    };
    window.addEventListener("message", current.receive);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      session.current = null;
      current.dispose();
      window.clearInterval(timer);
      window.removeEventListener("message", current.receive);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [owner, source, frame]);
  useLayoutEffect(() => {
    if (menuOpen) void session.current?.capture();
  }, [menuOpen]);
  useBlocker({
    disabled: !source,
    enableBeforeUnload: !!status?.error,
    shouldBlockFn: async () => {
      const current = session.current;
      if (!current || (await current.leave()) || session.current !== current) return false;
      return !window.confirm(
        "Automatisches Speichern fehlgeschlagen. Trotzdem verlassen? Mit Abbrechen bleibst du im Spiel und kannst im Menü manuell speichern.",
      );
    },
  });
  return status;
}
