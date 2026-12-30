import { SettingsPlace, settingsTone } from "@/components/settings/SettingsPieces";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { ArrowLeft, ChevronRight, Gamepad2, Target } from "lucide-react";
import { AloArtwork } from "@/components/alo/AloArtwork";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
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
    game: isGameMenuSettingsId(search.game) ? search.game : undefined,
  }),
  beforeLoad: async ({ params, context }) => {
    // Der Wecker wird auf seiner eigenen Seite eingestellt.
    if (params.appId === "alarm") throw redirect({ to: "/alarm", replace: true });
    return {
      dartsSettingsAdminId:
        params.appId === "games" && (await getAdminAreaAccess().catch(() => false))
          ? context.user.id
          : null,
    };
  },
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
      <main className="alo-native-game-pause alo-game-settings-page">
        <AppPageHeader
          title="Spiele"
          subtitle="Darstellung und Steuerungshinweise"
          back={
            <Link
              to="/settings/$category"
              params={{ category: "apps" }}
              className="alo-page-header-button"
              aria-label="Zurück zu Apps"
            >
              <ArrowLeft aria-hidden="true" />
            </Link>
          }
        />
        <div className="settings-list">
          {ALO_GAMES.map((entry, index) => (
            <Link
              key={entry.game}
              to="/settings/apps/$appId"
              params={{ appId: "games" }}
              search={{ from: "/settings/apps", game: entry.game }}
              className="settings-place"
              {...settingsTone(170 + index * 65)}
            >
              <AloArtwork id={entry.game} fallback={<Gamepad2 size={20} aria-hidden="true" />} />
              <span className="settings-words">
                <strong>{entry.title}</strong>
              </span>
              <ChevronRight className="settings-place-way" aria-hidden="true" />
            </Link>
          ))}
          {dartsAllowed && (
            <Link
              to="/settings/apps/$appId"
              params={{ appId: "games" }}
              search={{ from: "/settings/apps", game: "darts" }}
              className="settings-place"
            >
              <SettingsPlace icon={Target} turn={20} title="Alo Darts">
                Darstellung und Finish-Hinweise
              </SettingsPlace>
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
        className="flex min-h-[100dvh] w-full flex-col gap-4 px-4 py-6 pb-28 sm:px-8"
      >
        <h1 className="text-2xl font-bold">Keine separate Einstellungsseite</h1>
        <p className="text-sm text-muted-foreground">
          Diese App hat keine eigene Einstellungsansicht. Öffne die passende App direkt aus der
          Apps-Liste.
        </p>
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
