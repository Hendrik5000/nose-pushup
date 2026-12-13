// Alo 1.263: Spiele — echte Alo-Spiele direkt vom Dashboard öffnen. Es erscheinen
// nur wirklich registrierte Spiele (PrivateGameId + Route /games), keine Platzhalter.
// Neu: Die Liste kommt aus der zentralen games-catalog.ts (alle registrierten
// Alo-Spiele inkl. Neonhain City Drive) statt nur aus dem Marketplace-Katalog.

import { Link, useNavigate } from "@tanstack/react-router";
import { Gamepad2, Store } from "lucide-react";
import { RemoteOpenButton } from "@/components/alo/RemoteOpenButton";
import { ALO_GAMES } from "@/lib/games-catalog";

export function DashboardGamesCard() {
  const navigate = useNavigate();
  return (
    <section className="rounded-3xl border border-border bg-card/60 p-4" aria-label="Spiele öffnen">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 text-sm font-semibold">
          <Gamepad2 aria-hidden="true" className="size-4" />
          Spiele
        </h2>
        <div className="flex shrink-0 items-center gap-1.5">
          <RemoteOpenButton route="/games" />
          <span className="text-xs tabular-nums text-muted-foreground">
            {ALO_GAMES.length} Alo-Spiele
          </span>
        </div>
      </div>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Echte Alo-Spiele — ein Klick öffnet das Spiel.
      </p>

      <ul className="mt-3 grid gap-2">
        {ALO_GAMES.map((entry) => (
          <li key={entry.game}>
            <button
              type="button"
              onClick={() =>
                void navigate({
                  to: "/games",
                  search: { game: entry.game },
                })
              }
              className="min-h-11 w-full rounded-xl border border-border/70 bg-background/40 p-3 text-left transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="block text-sm font-semibold">{entry.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {entry.description}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Link
          to="/games"
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          Spiele-Bibliothek
        </Link>
        <Link
          to="/marketplace"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold transition hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Store aria-hidden="true" className="size-4" />
          Marketplace
        </Link>
      </div>
    </section>
  );
}
