import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { GameMenuPreferencesPanel, useGameMenuPreferences } from "./GameMenuPreferencesPanel";
import type { GameMenuSettingsId } from "@/lib/game-menu-preferences";

/** The caller must enforce the same verified admin lease for Darts as its game route. */
export function GameSettingsPage({
  userId,
  game,
  title,
}: {
  userId: string;
  game: GameMenuSettingsId;
  title: string;
}) {
  const preferences = useGameMenuPreferences(userId, game);
  return (
    <main
      className="alo-native-game-pause w-full min-w-0 min-h-dvh px-3 pt-4 pb-28 sm:px-6"
      data-reduced-menu-motion={preferences.value.reduceMenuMotion}
    >
      <header className="mb-5 flex items-center gap-3">
        <Link
          to="/settings/apps/$appId"
          params={{ appId: "games" }}
          search={{ from: "/settings/apps" }}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-muted"
          aria-label="Zurück zu Spielen"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <h1 className="text-xl font-semibold">{title}</h1>
      </header>
      <GameMenuPreferencesPanel game={game} {...preferences} />
    </main>
  );
}
