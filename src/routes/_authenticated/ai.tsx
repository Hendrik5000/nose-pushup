import { createFileRoute } from "@tanstack/react-router";
import { SuperAiPage } from "@/components/mira/SuperAiPage";
import { AloPageSidebar } from "@/components/alo/AloPageSidebar";

export const Route = createFileRoute("/_authenticated/ai")({
  head: () => ({
    meta: [
      { title: "Mira — Alo" },
      { property: "og:title", content: "Mira — Alo" },
      {
        property: "og:description",
        content:
          "Dein Mira-Chat in Alo: bewusst senden mit Google Gemini, OpenRouter oder Lovable Gateway.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      {
        name: "description",
        content:
          "Mira — deine vielseitige KI für Alltag, Wissen, Schreiben und Ideen. Fotos und Dateien sendest du nur mit deiner Freigabe.",
      },
    ],
  }),
  component: MiraPage,
});

function MiraPage() {
  const { user } = Route.useRouteContext();
  return (
    <AloPageSidebar active="mira">
      <SuperAiPage sketchLayout userId={user.id} />
    </AloPageSidebar>
  );
}
