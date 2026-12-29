import { useCallback, useEffect, useRef, useState } from "react";
import { pageKeeper, recallPage } from "./page-memory";
import { usePageRefresh } from "./page-refresh";

/** The rows of a database answer. A failed read throws, so it cannot pass for "nothing there". */
export function rowsOrThrow<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw error;
  return data;
}

type PageDataState<T> = { key: string; status: "loading" | "ready" | "error"; data: T | null };

/**
 * Reads what a page shows. `data` stays null until the first answer and keeps the last good one
 * while a later read runs or fails. Tries again by itself once the connection is back.
 *
 * With a `name`, a page opened again shows at once what it showed last, and reads it anew behind
 * that. `key` has to contain the account then.
 */
export function usePageData<T>(key: string, read: () => Promise<T>, name?: string) {
  const recall = (of: string) => (name ? recallPage<T>(`${name}:${of}`) : null);
  const [state, setState] = useState<PageDataState<T>>(() => ({
    key,
    status: "loading",
    data: recall(key),
  }));
  const newestRead = useRef(0);
  const latestReader = useRef(read);
  useEffect(() => {
    latestReader.current = read;
  });

  const reload = useCallback(async () => {
    const turn = ++newestRead.current;
    const slot = name && `${name}:${key}`;
    const keep = slot ? pageKeeper(slot) : null;
    const keepOwn = (before: PageDataState<T>) =>
      before.key === key ? before.data : slot ? recallPage<T>(slot) : null;
    setState((before) => ({ key, status: "loading", data: keepOwn(before) }));
    try {
      // The database client would try again for several seconds before it gives up.
      if (!navigator.onLine) throw new Error("Offline");
      const data = await latestReader.current();
      keep?.(data);
      if (turn === newestRead.current) setState({ key, status: "ready", data });
    } catch {
      if (turn === newestRead.current)
        setState((before) => ({ key, status: "error", data: keepOwn(before) }));
    }
  }, [key, name]);

  useEffect(() => {
    void reload();
    return () => {
      newestRead.current += 1;
    };
  }, [reload]);

  usePageRefresh(reload);

  // Another account's data is hidden at once, before the effect above has run.
  const current = state.key === key;
  const failed = current && state.status === "error";
  useEffect(() => {
    if (!failed) return;
    const again = () => void reload();
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [failed, reload]);

  return {
    data: current ? state.data : recall(key),
    failed,
    loading: !current || state.status === "loading",
    reload,
  };
}
