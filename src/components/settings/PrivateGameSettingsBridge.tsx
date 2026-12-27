import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowLeft } from "lucide-react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import type { PrivateGameId } from "@/lib/private-game-policy";
import {
  gameMenuCloseMessage,
  gameMenuPreferencesMessage,
  readGameMenuEvent,
  readNeonhainMenuOption,
} from "@/lib/private-game-menu-bridge";
import { GameMenuPreferencesPanel, useGameMenuPreferences } from "./GameMenuPreferencesPanel";

export function PrivateGameSettingsBridge({
  userId,
  game,
  title,
  frame,
}: {
  userId: string;
  game: PrivateGameId;
  title: string;
  frame: RefObject<HTMLIFrameElement | null>;
}) {
  const preferences = useGameMenuPreferences(userId, game);
  const { showHints, reduceMenuMotion, neonhainQuality, neonhainSteering } = preferences.value;
  const { update } = preferences;
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const epoch = getAloOwnerEpoch();
  const active = preferences.available && getAloOwner() === userId && getAloOwnerEpoch() === epoch;

  useEffect(() => {
    if (!active) return;
    const captured = frame.current;
    const send = () => {
      if (frame.current !== captured || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
        return;
      captured?.contentWindow?.postMessage(
        gameMenuPreferencesMessage(game, {
          showHints,
          reduceMenuMotion,
          neonhainQuality,
          neonhainSteering,
        }),
        "*",
      );
    };
    const receive = (event: MessageEvent) => {
      if (frame.current !== captured || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
        return;
      const type = readGameMenuEvent(event, captured?.contentWindow ?? null, game);
      if (type === "ready") send();
      if (type === "open") setOpen(true);
      const option = readNeonhainMenuOption(event, captured?.contentWindow ?? null, game);
      if (option?.key === "neonhainQuality") update(option.key, option.value);
      if (option?.key === "neonhainSteering") update(option.key, option.value);
    };
    window.addEventListener("message", receive);
    captured?.addEventListener("load", send);
    send();
    return () => {
      window.removeEventListener("message", receive);
      captured?.removeEventListener("load", send);
    };
  }, [
    active,
    epoch,
    frame,
    game,
    showHints,
    reduceMenuMotion,
    neonhainQuality,
    neonhainSteering,
    update,
    userId,
  ]);

  useEffect(() => {
    if (!active) {
      setOpen(false);
      return;
    }
    if (open && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      back.current?.focus();
    }
  }, [active, open]);

  const close = () => {
    dialog.current?.close();
    setOpen(false);
    if (!active || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
    frame.current?.focus();
    frame.current?.contentWindow?.postMessage(gameMenuCloseMessage(game), "*");
  };
  if (!active || !open) return null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="alo-private-game-settings-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      data-reduced-menu-motion={preferences.value.reduceMenuMotion}
      className="alo-native-game-pause m-0 h-dvh max-h-dvh w-full max-w-none overflow-y-auto bg-background p-4 text-foreground backdrop:bg-black/80 sm:p-6"
    >
      <header className="mb-5 flex items-center gap-3">
        <button
          ref={back}
          type="button"
          onClick={close}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-muted"
          aria-label="Zurück zum Pausenmenü"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <h2 id="alo-private-game-settings-title" className="text-xl font-semibold">
          {title} · Einstellungen
        </h2>
      </header>
      <GameMenuPreferencesPanel game={game} {...preferences} />
    </dialog>
  );
}
