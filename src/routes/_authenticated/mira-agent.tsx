import { createFileRoute } from "@tanstack/react-router";
import { AloPageSidebar } from "@/components/alo/AloPageSidebar";
import { MiraAgentPage } from "@/components/mira-agent/MiraAgentPage";

export const Route = createFileRoute("/_authenticated/mira-agent")({
  head: () => ({
    meta: [
      { title: "Agent — Mira" },
      {
        name: "description",
        content: "Mira plant und erledigt Aufträge in mehreren Schritten. Du bestätigst.",
      },
    ],
  }),
  component: MiraAgentRoute,
});

function MiraAgentRoute() {
  const { user } = Route.useRouteContext();
  return (
    <AloPageSidebar active="mira">
      <MiraAgentPage key={user.id} userId={user.id} />
    </AloPageSidebar>
  );
}
