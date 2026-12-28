import { useCallback, useState } from "react";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { callSocial } from "@/lib/social";
import { SocialState, useSocial } from "./parts";

type Saved = { revision: number; data: unknown; updated_at: string };

/**
 * Keeps one slot in the account. The database only takes a new version from a device that knew the
 * last one; otherwise the person decides which one stays.
 */
export function GameCloudSave({
  userId,
  game,
  slot,
  local,
  onFetched,
}: {
  userId: string;
  game: string;
  slot: number;
  /** What this device has in the slot now. */
  local: () => unknown;
  /** Stores the fetched version on this device; false when it is not a valid one. */
  onFetched: (data: unknown) => boolean;
}) {
  const key = scopedStorageKey(`alo-game-cloud:${game}:${slot}`, userId);
  const load = useCallback(
    async () =>
      (await callSocial<Saved[]>("game_save_read", { p_game: game, p_slot: slot }))[0] ?? false,
    [game, slot],
  );
  const { data, failed, status, busy, reload, act } = useSocial<Saved | false>(load);
  const [conflict, setConflict] = useState(false);
  const [replace, setReplace] = useState(false);
  if (data === null) return <SocialState failed={failed} onRetry={() => void reload()} />;

  const known = () => {
    try {
      return Number(window.localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  };
  const remember = (revision: number) => {
    try {
      window.localStorage.setItem(key, String(revision));
    } catch {
      /* Without the note the next save simply asks again. */
    }
  };
  const upload = (revision: number) => {
    const save = local();
    if (!save) return;
    void act(async () => {
      const next = await callSocial<number | null>("game_save_write", {
        p_game: game,
        p_slot: slot,
        p_data: save,
        p_revision: revision,
      });
      if (next === null) {
        setConflict(true);
        await reload();
        throw new Error("Im Konto liegt ein anderer Stand. Entscheide, welcher bleibt.");
      }
      remember(next);
      setConflict(false);
    }, "Im Konto gesichert.");
  };
  const fetchSave = () => {
    if (!data) return;
    if (local() && !replace) return setReplace(true);
    setReplace(false);
    void act(async () => {
      if (!onFetched(data.data)) throw new Error("Dieser Stand kann hier nicht geladen werden.");
      remember(data.revision);
      setConflict(false);
    }, "Auf dieses Gerät geholt.");
  };
  return (
    <div className="grid gap-2">
      <p className="alo-game-menu-note">
        {data
          ? `Im Konto: Stand vom ${new Date(data.updated_at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}.`
          : "Im Konto ist dieser Platz leer."}
      </p>
      <button
        type="button"
        className="alo-game-action"
        disabled={busy || !local()}
        onClick={() => upload(conflict && data ? data.revision : known())}
      >
        {conflict ? "Stand im Konto ersetzen" : "Im Konto sichern"}
      </button>
      <button
        type="button"
        className="alo-game-action"
        disabled={busy || !data}
        onClick={fetchSave}
      >
        {replace ? "Platz auf diesem Gerät ersetzen" : "Aus dem Konto holen"}
      </button>
      <p role="status">{status}</p>
    </div>
  );
}
