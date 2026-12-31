import { createFileRoute, Link } from "@tanstack/react-router";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { LocalChatShell } from "@/components/chat/LocalChatShell";
import { AloPageSidebar } from "@/components/alo/AloPageSidebar";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({
    meta: [
      { title: "Nexus Chat — Alo" },
      {
        name: "description",
        content:
          "Nexus Chat in Alo — Räume, Direktnachrichten und Reaktionen. Lokal oder verbunden.",
      },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { dm?: string } => ({
    dm: typeof search.dm === "string" && /^[0-9a-f-]{36}$/i.test(search.dm) ? search.dm : undefined,
  }),
  component: ChatPage,
});

function ChatPage() {
  const { dm } = Route.useSearch();
  const { user } = Route.useRouteContext();
  if (user.is_anonymous) {
    return (
      <main className="mx-auto flex min-h-[100dvh] w-full max-w-3xl flex-col gap-5 px-4 py-5 pb-28">
        <AppPageHeader title="Nexus" />
        <section className="space-y-3 rounded-2xl bg-secondary p-4">
          <h2 className="text-lg font-semibold">Nexus mit deinem Konto</h2>
          <p className="text-sm text-muted-foreground">
            Online-Chats und Freundesräume sind für registrierte Alo-Konten reserviert. Sichere
            deinen Gastzugang im Profil, um Nexus zu nutzen.
          </p>
          <Link
            to="/profile"
            className="inline-flex min-h-11 items-center font-semibold text-primary"
          >
            Konto sichern
          </Link>
        </section>
      </main>
    );
  }
  return (
    <AloPageSidebar active="nexus">
      <div role="main" aria-label="Nexus Chat" className="w-full min-w-0">
        <LocalChatShell initialDmId={dm} />
      </div>
    </AloPageSidebar>
  );
}
