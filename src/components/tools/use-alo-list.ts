import { useCallback, useEffect, useState } from "react";
import {
  addAloRows,
  ALO_LISTS_EVENT,
  aloListKey,
  changeAloRow,
  readAloList,
  removeAloRows,
  type AloListName,
  type AloLists,
} from "@/lib/alo-lists";
import { offerUndo } from "@/lib/undo";

/** One personal list, fresh after every change here, by Mira or in another tab. */
export function useAloList<K extends AloListName>(name: K, userId: string) {
  const [state, setState] = useState<{ rows: AloLists[K][]; error: string }>(() =>
    load(name, userId),
  );
  useEffect(() => {
    const refresh = () => setState(load(name, userId));
    const stored = (event: StorageEvent) => {
      if (event.key === null || event.key === aloListKey(name, userId)) refresh();
    };
    refresh();
    window.addEventListener(ALO_LISTS_EVENT, refresh);
    window.addEventListener("storage", stored);
    return () => {
      window.removeEventListener(ALO_LISTS_EVENT, refresh);
      window.removeEventListener("storage", stored);
    };
  }, [name, userId]);
  const attempt = useCallback((change: () => void): boolean => {
    try {
      change();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nicht gespeichert.";
      setState((before) => ({ ...before, error: message }));
      return false;
    }
  }, []);
  return {
    ...state,
    add: (...rows: Omit<AloLists[K], "id">[]) => attempt(() => addAloRows(name, userId, rows)),
    change: (id: string, values: Partial<AloLists[K]>) =>
      attempt(() => changeAloRow(name, userId, id, values)),
    remove: (ids: string[], label: string) =>
      attempt(() => offerUndo(`${label} gelöscht`, removeAloRows(name, userId, ids))),
  };
}
function load<K extends AloListName>(name: K, userId: string) {
  try {
    return { rows: readAloList(name, userId), error: "" };
  } catch (error) {
    return { rows: [], error: error instanceof Error ? error.message : "Nicht lesbar." };
  }
}
