import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  gameSaveKnownRevision,
  gameSaveRevision,
  parseGameCloudRead,
  guardedGameCloudCall,
  type GameCloudSaved,
} from "@/lib/game-cloud-owner";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { callSocial } from "@/lib/social";
import { SocialState, useSocial } from "./parts";

/**
 * Keeps one slot in the account. The database only takes a new version from a device that knew the
 * last one; otherwise the person decides which one stays.
 */
type GameCloudSaveProps = {
  userId: string;
  game: string;
  slot: number;
  /** What this device has in the slot now. */
  local: () => unknown;
  /** Stores the fetched version on this device; false when it is not a valid one. */
  onFetched: (data: unknown) => boolean;
};
export function GameCloudSave(props: GameCloudSaveProps) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  if (getAloOwner() !== props.userId) return <p role="status">Bitte warte auf dein Konto.</p>;
  return (
    <GameCloudSaveContent
      key={props.userId + ":" + epoch + ":" + props.game + ":" + props.slot}
      {...props}
      epoch={epoch}
    />
  );
}

function GameCloudSaveContent({
  userId,
  game,
  slot,
  local,
  onFetched,
  epoch,
}: GameCloudSaveProps & { epoch: number }) {
  const key = scopedStorageKey(`alo-game-cloud:${game}:${slot}`, userId);
  const current = useCallback(
    () => getAloOwner() === userId && getAloOwnerEpoch() === epoch,
    [userId, epoch],
  );
  const load = useCallback(
    async () =>
      parseGameCloudRead(
        await guardedGameCloudCall(current, () =>
          callSocial<unknown>("game_save_read_for_owner", {
            p_expected_user: userId,
            p_game: game,
            p_slot: slot,
          }),
        ),
      ),
    [current, userId, game, slot],
  );
  const { data, failed, status, busy, reload, act } = useSocial<GameCloudSaved | false>(load);
  const flight = useRef(false);
  const [conflict, setConflict] = useState(false);
  const [replace, setReplace] = useState(false);
  if (data === null) return <SocialState failed={failed} onRetry={() => void reload()} />;

  const known = () => {
    try {
      return current() ? gameSaveKnownRevision(window.localStorage.getItem(key)) : 0;
    } catch {
      return 0;
    }
  };
  const remember = (revision: number) => {
    if (!current() || !gameSaveRevision(revision)) return;
    try {
      window.localStorage.setItem(key, String(revision));
    } catch {
      /* Without the note the next save simply asks again. */
    }
  };
  const upload = (revision: number) => {
    if (!current() || busy || flight.current) return;
    const save = local();
    if (!save) return;
    flight.current = true;
    void act(async () => {
      const next = await guardedGameCloudCall(current, () =>
        callSocial<unknown>("game_save_write_for_owner", {
          p_expected_user: userId,
          p_game: game,
          p_slot: slot,
          p_data: save,
          p_revision: revision,
        }),
      );
      if (next === null) {
        setConflict(true);
        await reload();
        throw new Error("Im Konto liegt ein anderer Stand. Entscheide, welcher bleibt.");
      }
      const accepted = gameSaveRevision(next);
      if (accepted === null || accepted !== revision + 1)
        throw Error("Kontospeicherung nicht bestätigt.");
      remember(accepted);
      setConflict(false);
    }, "Im Konto gesichert.").finally(() => {
      flight.current = false;
    });
  };
  const fetchSave = () => {
    if (!data || !current() || busy || flight.current) return;
    if (local() && !replace) return setReplace(true);
    setReplace(false);
    flight.current = true;
    void act(async () => {
      if (!current()) throw Error("Konto hat gewechselt.");
      if (!onFetched(data.data)) throw new Error("Dieser Stand kann hier nicht geladen werden.");
      remember(data.revision);
      setConflict(false);
    }, "Auf dieses Gerät geholt.").finally(() => {
      flight.current = false;
    });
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
