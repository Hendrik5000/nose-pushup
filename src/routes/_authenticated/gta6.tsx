import { createFileRoute } from "@tanstack/react-router";
import { AloPageSidebar } from "@/components/alo/AloPageSidebar";
import { Gta6Hub } from "@/components/gta/Gta6Hub";

export const Route = createFileRoute("/_authenticated/gta6")({
  component: Gta6Page,
});

function Gta6Page() {
  return (
    <AloPageSidebar active="gta6">
      <Gta6Hub />
    </AloPageSidebar>
  );
}
