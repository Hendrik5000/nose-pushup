import { Globe } from "lucide-react";
import type { MiraBrowserSnapshot } from "@/lib/mira-agent/browser-workspace";

export function MiraBrowserPanel({ snapshot }: { snapshot: MiraBrowserSnapshot }) {
  const page = snapshot.tabs.find(({ id }) => id === snapshot.activeTab);
  const tabLabel = snapshot.tabs.length === 1 ? "Tab" : "Tabs";
  return (
    <section className="work-card space-y-3" aria-label="Miras Browser">
      <header className="flex items-center gap-2">
        <Globe className="size-4 shrink-0" aria-hidden="true" />
        <h2>Miras Browser</h2>
        <span className="ml-auto text-xs text-muted-foreground">
          {snapshot.tabs.length} {tabLabel} · {snapshot.loads} Abrufe
        </span>
      </header>
      <p className="text-xs text-muted-foreground">
        Eigener Recherchebereich · Nur öffentliche Seiten, keine Anmeldung.
      </p>
      <ul className="flex flex-wrap gap-2" aria-label="Browser-Tabs">
        {snapshot.tabs.map(({ id, title }) => (
          <li
            key={id}
            className={`max-w-full truncate rounded-lg border px-2 py-1 text-xs ${id === snapshot.activeTab ? "border-foreground font-medium" : "border-border text-muted-foreground"}`}
          >
            {id === snapshot.activeTab && <span className="sr-only">Aktiver Tab: </span>}
            {title}
          </li>
        ))}
      </ul>
      {page ? (
        <div className="min-w-0 rounded-lg border border-border p-3">
          <h3 className="truncate text-sm font-medium">{page.title}</h3>
          <p className="break-all text-xs text-muted-foreground">{page.url}</p>
          <p className="mt-2 break-words text-sm">{snapshot.preview}</p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Alle Tabs geschlossen.</p>
      )}
      <details>
        <summary className="text-sm">Bisherige Navigation</summary>
        <ol className="mt-2 space-y-1 text-xs text-muted-foreground">
          {snapshot.history.map((entry, index) => (
            <li key={index}>{entry}</li>
          ))}
        </ol>
      </details>
    </section>
  );
}
