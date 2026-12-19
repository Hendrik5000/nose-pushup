import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/areas")({
  head: () => ({
    meta: [
      { title: "App-Bibliothek — Alo" },
      { name: "description", content: "Finde Alo-Apps und passe dein Dock an." },
    ],
  }),
  // The shared Alo shell owns the catalog and its editable dock. Keep this
  // route for old bookmarks, including the former ?view=library URL.
  component: () => null,
});
