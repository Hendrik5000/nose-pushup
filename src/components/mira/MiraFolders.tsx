import { useEffect, useState } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { readLabels, type Label } from "@/lib/conversation-layout";

export function useMiraFolders(owner: string, sessions: readonly { id: string }[]) {
  const key = scopedStorageKey("alo-mira-folders", owner);
  const [data, setData] = useState<{ key: string; labels: Label[]; folder: string }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
    if (!owner) return;
    try {
      setData({ key, labels: readLabels(localStorage.getItem(key)), folder: "" });
    } catch {
      setData(undefined);
      setFailed(true);
    }
  }, [owner, key]);
  const current = data?.key === key ? data : undefined;
  const labels = current?.labels ?? [];
  const available = new Set(sessions.map((s) => s.id));
  const folders = [
    ...new Set(labels.filter((l) => available.has(l.id) && l.folder).map((l) => l.folder)),
  ].sort();
  const folder = current && folders.includes(current.folder) ? current.folder : "";
  function save(value: Label) {
    if (!current || !owner || !available.has(value.id)) return;
    try {
      const next = readLabels(localStorage.getItem(key)).filter((l) => l.id !== value.id);
      if (value.folder || value.pinned) next.push(value);
      localStorage.setItem(key, JSON.stringify(next));
      setData({ ...current, labels: next });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  const filter = (
    <div className="my-2 flex flex-wrap items-center gap-2 text-sm">
      {current && (
        <label>
          Ordner auf diesem Gerät{" "}
          <select
            className="max-w-full rounded-xl bg-muted p-2"
            value={folder}
            onChange={(event) => setData({ ...current, folder: event.target.value })}
          >
            <option value="">Alle Gespräche</option>
            {folders.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
      )}
      {failed && (
        <span role="alert">Gesprächsordnung konnte nicht gelesen oder gespeichert werden.</span>
      )}
    </div>
  );
  function controls(id: string, title: string) {
    if (!current) return null;
    const item = labels.find((l) => l.id === id) ?? { id, pinned: false, folder: "" };
    return (
      <div className="flex flex-wrap items-center gap-2 px-2 text-xs">
        <button
          className="min-h-11"
          type="button"
          aria-pressed={item.pinned}
          aria-label={"Anheften · " + title}
          onClick={() => save({ ...item, pinned: !item.pinned })}
        >
          {item.pinned ? "Angeheftet" : "Anheften"}
        </button>
        <form
          key={JSON.stringify([key, id, item.folder])}
          className="flex min-w-0 flex-wrap items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get("folder");
            if (typeof name === "string") save({ ...item, folder: name.trim() });
          }}
        >
          <input
            aria-label={"Ordner · " + title}
            name="folder"
            maxLength={40}
            className="min-w-0 max-w-full rounded-lg bg-muted p-2"
            size={14}
            placeholder="Ohne Ordner"
            defaultValue={item.folder}
          />
          <button className="min-h-11" type="submit">
            Speichern
          </button>
        </form>
      </div>
    );
  }
  return { labels, folder, filter, controls };
}
