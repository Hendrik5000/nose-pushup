import { createFileRoute } from "@tanstack/react-router";
import { SharedInPage } from "@/components/alo/SharedInPage";

export const Route = createFileRoute("/_authenticated/shared")({
  head: () => ({
    meta: [
      { title: "Geteilt mit Alo — Alo" },
      {
        name: "description",
        content: "Text oder Link aus einer anderen App in Alo weiterverwenden.",
      },
    ],
  }),
  component: SharedRoute,
});

function SharedRoute() {
  const { user } = Route.useRouteContext();
  return <SharedInPage key={user.id} userId={user.id} />;
}
