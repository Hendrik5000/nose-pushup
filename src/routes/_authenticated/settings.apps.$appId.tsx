import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Gamepad2, Target } from "lucide-react";
import { AppSettingsPage } from "@/components/settings/AppSettingsPage";
import { GameSettingsPage } from "@/components/settings/GameSettingsPage";
import { ALO_GAMES } from "@/lib/games-catalog";
import { isGameMenuSettingsId, type GameMenuSettingsId } from "@/lib/game-menu-preferences";
import { getAdminAreaAccess } from "@/lib/admin.functions";
import { isFullScreenAppSettingsId, resolveAppSettingsReturnTarget } from "@/lib/app-settings";

export const Route = createFileRoute("/_authenticated/settings/apps/$appId")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { from: string; game?: GameMenuSettingsId } => ({
    from: typeof search.from === "string" ? search.from : "",
    ...(isGameMenuSettingsId(search.game) ? { game: search.game } : {}),
  }),
  beforeLoad: async ({ params, context }) => ({
    dartsSettingsAdminId:
      params.appId === "games" && (await getAdminAreaAccess().catch(() => false))
        ? context.user.id
        : null,
  }),
  head: ({ params }) => ({
    meta: [{ title: `${params.appId} Einstellungen — Alo` }],
  }),
  component: AppSettingsRoute,
});

function AppSettingsRoute() {
  const { appId } = Route.useParams();
  const { from, game } = Route.useSearch();
  const { user, dartsSettingsAdminId } = Route.useRouteContext();
  if (appId === "games") {
    const dartsAllowed = dartsSettingsAdminId === user.id;
    const selected = ALO_GAMES.find((entry) => entry.game === game);
    if (selected || (game === "darts" && dartsAllowed)) {
      return (
        <GameSettingsPage
          key={user.id + ":" + game}
          userId={user.id}
          game={selected?.game ?? "darts"}
          title={selected?.title ?? "Alo Darts"}
        />
      );
    }
    return (
      <main className="alo-native-game-pause w-full min-w-0 min-h-dvh px-3 pt-4 pb-28 sm:px-6">
        <header className="mb-5 flex items-center gap-3">
          <Link
            to="/settings/$category"
            params={{ category: "apps" }}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-muted"
            aria-label="Zurück zu Apps"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
          <h1 className="text-xl font-semibold">Spiele</h1>
        </header>
        <div className="grid gap-2">
          {ALO_GAMES.map((entry) => (
            <Link
              key={entry.game}
              to="/settings/apps/$appId"
              params={{ appId: "games" }}
              search={{ from: "/settings/apps", game: entry.game }}
              className="alo-game-settings-row"
            >
              <Gamepad2 size={20} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <strong>{entry.title}</strong>
                <small className="block text-muted-foreground">
                  Darstellung und Steuerungshinweise
                </small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ))}
          {dartsAllowed && (
            <Link
              to="/settings/apps/$appId"
              params={{ appId: "games" }}
              search={{ from: "/settings/apps", game: "darts" }}
              className="alo-game-settings-row"
            >
              <Target size={20} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <strong>Alo Darts</strong>
                <small className="block text-muted-foreground">
                  Darstellung und Finish-Hinweise
                </small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          )}
        </div>
      </main>
    );
  }

  if (!isFullScreenAppSettingsId(appId)) {
    return (
      <main
        data-studio-detail="app-missing"
        className="mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col gap-4 px-4 py-6 pb-28 sm:px-8"
      >
        <h1 className="text-2xl font-bold">Keine separate Einstellungsseite</h1>
        <p className="text-sm text-muted-foreground">
          Diese App hat keine eigene Einstellungsansicht. Öffne die passende App direkt aus der
          Apps-Liste.
        </p>
        {appId === "alarm" ? (
          <Link to="/alarm" className="min-h-11 text-sm font-semibold text-primary">
            Wecker-Einstellungen öffnen
          </Link>
        ) : null}
        <Link
          to="/settings/$category"
          params={{ category: "apps" }}
          className="min-h-11 text-sm font-semibold text-primary"
        >
          Zurück zu Apps
        </Link>
      </main>
    );
  }

  return (
    <AppSettingsPage
      appId={appId}
      userId={user.id}
      returnTo={resolveAppSettingsReturnTarget(appId, from)}
    />
  );
}
