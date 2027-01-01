import AloBrowser from "@/components/browser/AloBrowser";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/browser")({
  head: () => ({
    meta: [
      { title: "Browser — Alo" },
      { name: "description", content: "Recherchieren und Webseiten in Alo öffnen." },
    ],
  }),
  component: AloBrowser,
});
