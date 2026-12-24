import { useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  footballFavoritesKey,
  isSportsAccountCurrent,
  readAccountFootballFavorites,
  toggleAccountFootballFavorite,
} from "@/lib/account-football-favorites";

const CHANGE_EVENT = "alo-account-football-favorites-changed";
function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function useAccountFootballFavorites() {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [snapshot, setSnapshot] = useState<{
    owner: string;
    epoch: number;
    teams: string[];
  } | null>(null);
  const [messageState, setMessage] = useState<{ epoch: number; text: string } | null>(null);
  const [resolvedEpoch, setResolvedEpoch] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    const owner = getAloOwner();
    const refresh = () => {
      if (!active || !owner || !isSportsAccountCurrent(owner, epoch)) return;
      setSnapshot({ owner, epoch, teams: readAccountFootballFavorites(owner, epoch, storage()) });
    };
    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || getAloOwnerEpoch() !== epoch) return;
        setResolvedEpoch(epoch);
        const user = data.session?.user;
        if (error || !owner || user?.id !== owner || user.is_anonymous) return;
        refresh();
        window.addEventListener(CHANGE_EVENT, refresh);
        window.addEventListener("storage", onStorage);
      })
      .catch(() => {
        if (active && getAloOwnerEpoch() === epoch) setResolvedEpoch(epoch);
      });
    function onStorage(event: StorageEvent) {
      if (owner && (event.key === footballFavoritesKey(owner) || event.key === null)) refresh();
    }
    return () => {
      active = false;
      window.removeEventListener(CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [epoch]);

  const current =
    snapshot && isSportsAccountCurrent(snapshot.owner, snapshot.epoch) && snapshot.epoch === epoch
      ? snapshot
      : null;
  const toggleFavorite = (team: string) => {
    if (!current) {
      setMessage({
        epoch,
        text:
          resolvedEpoch === epoch
            ? "Melde dich mit einem Alo-Konto an, um Lieblingsteams zu speichern."
            : "Kontostatus wird geprüft. Versuche es gleich erneut.",
      });
      return;
    }
    const result = toggleAccountFootballFavorite(current.owner, epoch, team, storage());
    if (!result.ok) {
      setMessage({
        epoch,
        text:
          result.reason === "limit"
            ? "Maximal 20 Lieblingsteams. Entferne zuerst ein anderes Team."
            : result.reason === "account"
              ? "Das Konto wurde gewechselt. Wähle dein Team erneut."
              : "Lieblingsteams konnten nicht gespeichert werden. Prüfe den Gerätespeicher.",
      });
      return;
    }
    setMessage(null);
    setSnapshot({ ...current, teams: result.teams });
    window.dispatchEvent(new Event(CHANGE_EVENT));
  };
  return {
    favorites: current?.teams ?? [],
    userId: current?.owner ?? null,
    epoch,
    toggleFavorite,
    favoriteMessage: messageState?.epoch === epoch ? messageState.text : "",
  };
}
