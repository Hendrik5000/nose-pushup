import { createFileRoute } from "@tanstack/react-router";
import { AloPageSidebar } from "@/components/alo/AloPageSidebar";
import { Gta6Hub } from "@/components/gta/Gta6Hub";

export const Route = createFileRoute("/_authenticated/gta6")({
  head: () => ({
    meta: [
      { title: "GTA VI Hub — Alo" },
      { name: "description", content: "Deine Übersicht für Karten, Fahrzeuge und Spielnotizen." },
    ],
  }),
  component: Gta6Page,
});

function Gta6Page() {
  const { user } = Route.useRouteContext();
  return (
    <AloPageSidebar active="gta6">
      <Gta6Hub key={user.id} userId={user.id} />
    </AloPageSidebar>
  );
}
