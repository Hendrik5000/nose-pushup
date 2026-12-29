import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  GitBranch,
  NotebookText,
  HeartPulse,
  MessageCircle,
  Smartphone,
  Sparkles,
  Paperclip,
} from "lucide-react";
import {
  getMiraConnectors,
  type MiraConnectorId,
  type MiraConnectorSnapshot,
} from "@/lib/mira-connectors";
import { MiraContextControls } from "@/components/alo/MiraContextControls";
import { MiraGithubRepository } from "@/components/mira/MiraGithubRepository";

const icons = {
  github: GitBranch,
  notion: NotebookText,
  health: HeartPulse,
  nexus: MessageCircle,
  devices: Smartphone,
  providers: Sparkles,
  files: Paperclip,
};

export function MiraConnectorCatalog({
  userId,
  snapshot,
  onOpenProviders,
  onOpenFiles,
}: {
  userId: string;
  snapshot: MiraConnectorSnapshot;
  onOpenProviders?: () => void;
  onOpenFiles?: () => void;
}) {
  // Remount the contents when the account changes, preventing a prior account's expanded panel from persisting.
  return (
    <MiraConnectorList
      key={userId}
      userId={userId}
      snapshot={snapshot}
      onOpenProviders={onOpenProviders}
      onOpenFiles={onOpenFiles}
    />
  );
}

function MiraConnectorList({
  userId,
  snapshot,
  onOpenProviders,
  onOpenFiles,
}: {
  userId: string;
  snapshot: MiraConnectorSnapshot;
  onOpenProviders?: () => void;
  onOpenFiles?: () => void;
}) {
  const [selected, setSelected] = useState<MiraConnectorId | null>(null);
  const items = getMiraConnectors(snapshot);
  const entry = items.find((item) => item.id === selected);
  const isContext = selected === "health" || selected === "nexus";

  return (
    <section aria-label="Mira Konnektoren" className="min-w-0 w-full space-y-3">
      <header>
        <h2 className="text-base font-semibold">Konnektoren</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Verbinde vorhandene Alo-Funktionen und entscheide, welche Daten Mira verwenden darf.
          Nichts wird automatisch verbunden oder gesendet.
        </p>
      </header>
      <ul className="min-w-0 space-y-1">
        {items.map((item) => {
          const Icon = icons[item.id];
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => setSelected((previous) => (previous === item.id ? null : item.id))}
                aria-expanded={selected === item.id}
                className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-muted/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-medium">{item.title}</span>
                  <span className="block break-words text-xs text-muted-foreground">
                    {item.description}
                  </span>
                  <span className="block break-words text-xs">{item.status}</span>
                </span>
                <ChevronRight
                  className={selected === item.id ? "shrink-0 rotate-90" : "shrink-0"}
                  size={16}
                  aria-hidden="true"
                />
              </button>
              {selected === item.id && entry && (
                <div
                  className="min-w-0 space-y-3 rounded-xl bg-muted/30 p-3"
                  aria-label={`${item.title} Details`}
                >
                  <p className="break-words text-xs leading-relaxed">{entry.detail}</p>
                  {selected === "github" && (
                    <>
                      <Link
                        to="/alo-code"
                        className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline"
                      >
                        Eigenes Repository mit Alo Code bearbeiten
                      </Link>
                      <MiraGithubRepository />
                    </>
                  )}
                  {isContext && userId && <MiraContextControls userId={userId} />}
                  {selected === "devices" && (
                    <Link
                      to="/mira-devices"
                      className="inline-flex min-h-11 items-center gap-2 text-sm font-medium underline"
                    >
                      Geräteverwaltung öffnen
                    </Link>
                  )}
                  {selected === "providers" &&
                    (onOpenProviders ? (
                      <button
                        type="button"
                        className="min-h-11 text-sm font-medium underline"
                        onClick={onOpenProviders}
                      >
                        KI-Anbieter verwalten
                      </button>
                    ) : (
                      <Link
                        to="/settings/apps/$appId"
                        params={{ appId: "mira" }}
                        search={{ from: "/ai" }}
                        className="inline-flex min-h-11 items-center text-sm font-medium underline"
                      >
                        Mira-Einstellungen öffnen
                      </Link>
                    ))}
                  {selected === "files" && onOpenFiles && (
                    <button
                      type="button"
                      onClick={onOpenFiles}
                      className="min-h-11 text-sm font-medium underline"
                    >
                      Datei auswählen
                    </button>
                  )}
                  {selected === "notion" && (
                    <p className="text-xs font-medium" role="status">
                      Einrichtungsoptionen werden erst angezeigt, wenn eine echte Notion-Anbindung
                      vorhanden ist.
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
