import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";

export function useDeviceList<T>(owner: string, name: string, valid: (item: unknown) => item is T) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const key = scopedStorageKey(name, owner);
  const [data, setData] = useState<{
    key: string;
    epoch: number;
    raw: string | null;
    items: T[];
  }>();
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  useEffect(() => {
    try {
      if (!owner || getAloOwner() !== owner) return;
      const raw = localStorage.getItem(key);
      const items: unknown = JSON.parse(raw ?? "[]");
      if (!Array.isArray(items) || !items.every(valid)) throw Error();
      setData({ key, epoch, raw, items });
      setError("");
    } catch {
      setData(undefined);
      setError("Daten nicht lesbar. Die gespeicherten Einträge bleiben unverändert.");
    }
  }, [key, valid, revision, owner, epoch]);
  const current =
    data?.key === key && data.epoch === epoch && getAloOwner() === owner ? data : null;
  function save(items: T[]) {
    if (
      !current ||
      !owner ||
      getAloOwner() !== owner ||
      getAloOwnerEpoch() !== current.epoch ||
      !items.every(valid)
    ) {
      setError("Speichern nicht möglich. Bitte neu laden.");
      return false;
    }
    try {
      if (localStorage.getItem(key) !== current.raw) {
        setError("Anderer Tab hat Änderungen gespeichert. Bitte neu laden.");
        return false;
      }
      const raw = JSON.stringify(items);
      localStorage.setItem(key, raw);
      setData({ ...current, raw, items });
      setError("");
      return true;
    } catch {
      setError("Speichern fehlgeschlagen. Bitte prüfe den Gerätespeicher.");
      return false;
    }
  }
  return {
    items: current?.items ?? [],
    ready: !!current,
    save,
    error,
    reload: () => reload((n) => n + 1),
  };
}
