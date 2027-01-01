import { createFileRoute } from "@tanstack/react-router";
import { AloNewsPage } from "@/components/news/AloNewsPage";

export const Route = createFileRoute("/_authenticated/news")({
  head: () => ({
    meta: [
      { title: "Alo News — Alo" },
      {
        name: "description",
        content: "Offizielle Alo-Mitteilungen, belegte Änderungen und der Weg zu Alo-Events.",
      },
    ],
  }),
  component: NewsRoute,
});

function NewsRoute() {
  const { user, ownerEpoch } = Route.useRouteContext();
  return <AloNewsPage userId={user.id} ownerEpoch={ownerEpoch} />;
}
