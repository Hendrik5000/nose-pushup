import { createFileRoute } from "@tanstack/react-router";
import { AloCodePage } from "@/components/alo-code/AloCodePage";
import { AloPageSidebar } from "@/components/alo/AloPageSidebar";

export const Route = createFileRoute("/_authenticated/alo-code")({
  head: () => ({
    meta: [
      { title: "Alo Code — Mira" },
      {
        name: "description",
        content:
          "Programmier-Agent für dein GitHub-Repository, mit deinem eigenen OmniRoute-Server.",
      },
    ],
  }),
  component: AloCodeRoute,
});

function AloCodeRoute() {
  const { user } = Route.useRouteContext();
  return (
    <AloPageSidebar active="mira">
      <AloCodePage key={user.id} userId={user.id} />
    </AloPageSidebar>
  );
}
