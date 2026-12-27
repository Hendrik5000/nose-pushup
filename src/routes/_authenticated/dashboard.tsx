import { createFileRoute } from "@tanstack/react-router";
import { Route as HomeRoute } from "./index";

/** Optional dock app. Alo still starts with Mira and "/" keeps redirecting there. */
export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Alo" },
      { name: "description", content: "Dein anpassbares Alo-Dashboard mit Widgets und Apps." },
    ],
  }),
  component: DashboardRoute,
});

function DashboardRoute() {
  const View = HomeRoute.options.component;
  return View ? <View /> : null;
}
