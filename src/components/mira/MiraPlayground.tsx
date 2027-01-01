import { MiraMark } from "@/components/mira/MiraMark";
import { downloadSite } from "@/lib/mira-site";
import * as Dialog from "@radix-ui/react-dialog";
import { ArrowUp, KeyRound, Plus, Square, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { MarketplaceIcon } from "@/components/marketplace/MarketplaceIcon";
import { MarketplaceManifestView } from "@/components/marketplace/MarketplaceManifestView";
import type { MarketplaceMiraDraft } from "@/components/marketplace/MiraMarketplaceDraftPreview";
import { MiraPersonalTemplates } from "@/components/mira/MiraPersonalTemplates";
import { reviewMarketplaceDraft } from "@/lib/marketplace-draft-quality";
import { MiraBuildStage, MiraBuildSteps } from "@/components/mira/MiraBuildStage";
import { useAutoGrowTextarea } from "@/hooks/useAutoGrowTextarea";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { describeMarketplaceAuthoredPermissions } from "@/lib/marketplace-authoring";
import {
  PLAYGROUND_GOAL_LIMIT,
  PLAYGROUND_IDEAS,
  PLAYGROUND_PART_LABELS,
  PLAYGROUND_TEMPLATES,
  buildPlaygroundRequest,
  playgroundHighlightsOf,
  playgroundPartsOf,
  sketchPlaygroundParts,
  suggestPlaygroundRefinements,
  type PlaygroundKind,
} from "@/lib/mira-playground";
import "@/components/mira/mira-chat.css";

export type MiraPlaygroundProps = {
  open: boolean;
  userId: string;
  onUseTemplate: (id: string, epoch: number) => boolean;
  onClose: () => void;
  /** The app this chat is working on, if there is one. */
  draft: MarketplaceMiraDraft | null;
  /** The real step Mira is on; null when nothing is being built. */
  progress: string | null;
  busy: boolean;
  error: string | null;
  hasProvider: boolean;
  /** Resolves to null when nothing came out of it. */
  onCreate: (request: string) => Promise<string | null>;
  onRefine: (request: string) => Promise<string | null>;
  onCancelBuild: () => void;
  onOpenAccess: () => void;
  installing: boolean;
  installConfirming: boolean;
  onAskInstall: () => void;
  onConfirmInstall: () => void;
  onCancelInstall: () => void;
  onRestoreVersion: (versionId: string) => void;
};

/** Enter builds on a real keyboard; on a touch keyboard it stays a new line. */
function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
  if (!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return;
  event.preventDefault();
  event.currentTarget.form?.requestSubmit();
}

export function MiraPlayground(props: MiraPlaygroundProps) {
  return (
    <Dialog.Root open={props.open} onOpenChange={(next) => !next && props.onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          className="mi-playground"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            // A phone keyboard would cover the stage before anyone has seen it.
            event.preventDefault();
            const surface = event.currentTarget as HTMLElement;
            const fine = window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;
            (fine ? (surface.querySelector("textarea") ?? surface) : surface).focus();
          }}
        >
          <PlaygroundBody {...props} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PlaygroundBody({
  userId,
  onUseTemplate,
  draft,
  progress,
  busy,
  error,
  hasProvider,
  onCreate,
  onRefine,
  onCancelBuild,
  onOpenAccess,
  installing,
  installConfirming,
  onAskInstall,
  onConfirmInstall,
  onCancelInstall,
  onRestoreVersion,
}: MiraPlaygroundProps) {
  const [kind, setKind] = useState<PlaygroundKind>("App");
  const [goal, setGoal] = useState("");
  const [change, setChange] = useState("");
  const [startingNew, setStartingNew] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const goalField = useRef<HTMLTextAreaElement>(null);
  const changeField = useRef<HTMLTextAreaElement>(null);
  const building = progress !== null;
  const app = draft && !startingNew ? draft : null;
  const review = app ? reviewMarketplaceDraft(app.manifest) : null;
  const view = building ? "building" : app ? "result" : "idea";
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Every view starts at the stage, where the change happens.
    body.current?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [view]);
  useAutoGrowTextarea(goalField, goal, `${kind}-${app === null}-${building}`);
  useAutoGrowTextarea(changeField, change, `${app === null}-${building}`);

  const parts =
    app && building ? playgroundPartsOf(app.manifest) : sketchPlaygroundParts(goal, kind);

  const create = async (request: string) => {
    setCancelled(false);
    if ((await onCreate(request)) === null) return;
    setStartingNew(false);
    setGoal("");
  };
  const refine = async (request: string) => {
    if (!request.trim()) return;
    setCancelled(false);
    if ((await onRefine(request.trim())) !== null) setChange("");
  };
  const cancel = () => {
    onCancelBuild();
    setCancelled(true);
  };
  const submitGoal = (event: FormEvent) => {
    event.preventDefault();
    if (goal.trim() && !busy) void create(buildPlaygroundRequest(kind, goal));
  };
  const submitChange = (event: FormEvent) => {
    event.preventDefault();
    if (!busy) void refine(change);
  };

  const notice = error ? (
    <p className="mi-pg-error" role="alert">
      {error}
    </p>
  ) : cancelled ? (
    <p className="mi-pg-note" role="status">
      Abgebrochen. Es wurde nichts gespeichert. Eine schon gesendete Anfrage kann beim KI-Anbieter
      trotzdem zählen.
    </p>
  ) : null;

  return (
    <>
      <header className="mi-pg-head">
        <Dialog.Close className="mi-pg-icon" aria-label="Playground schließen">
          <X aria-hidden="true" />
        </Dialog.Close>
        <Dialog.Title>Playground</Dialog.Title>
        {app && !building ? (
          <button
            type="button"
            className="mi-pg-new"
            disabled={busy}
            onClick={() => {
              setStartingNew(true);
              setCancelled(false);
            }}
          >
            <Plus aria-hidden="true" />
            Neue Idee
          </button>
        ) : draft && startingNew && !building ? (
          <button type="button" className="mi-pg-new" onClick={() => setStartingNew(false)}>
            Zurück zu {draft.manifest.name}
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
      </header>

      <div ref={body} className="mi-pg-body" data-view={view} data-kind={kind}>
        <div className="mi-pg-stage">
          <MiraBuildStage
            parts={parts}
            building={building}
            name={app ? app.manifest.name : kind === "Spiel" ? "Dein Spiel" : "Deine App"}
            icon={app && <MarketplaceIcon icon={app.manifest.icon} />}
          >
            {app && !building ? (
              <MarketplaceManifestView
                key={JSON.stringify(app.manifest) + ":" + previewRevision}
                manifest={app.manifest}
                preview
                immersive
              />
            ) : undefined}
          </MiraBuildStage>
        </div>

        {building ? (
          <section className="mi-pg-panel" key="building" aria-label="Mira baut">
            <h2>{app ? `${app.manifest.name} wird geändert` : "Mira baut deine Idee"}</h2>
            {!app && goal.trim() && <p className="mi-pg-goal">{goal.trim()}</p>}
            <MiraBuildSteps progress={progress} />
            <button type="button" className="mi-pg-secondary" onClick={cancel}>
              <Square aria-hidden="true" />
              Abbrechen
            </button>
          </section>
        ) : app ? (
          <section className="mi-pg-panel" key="result" aria-label="Deine App">
            <h2>{app.manifest.name}</h2>
            <button
              type="button"
              className="mi-pg-secondary min-h-11"
              onClick={() => downloadSite(app.manifest)}
            >
              Mira Studio · Webseite speichern (Text, Listen und Zahlen)
            </button>
            <p className="mi-pg-lead">{app.manifest.description}</p>
            <ul className="mi-pg-parts" aria-label="Das steckt drin">
              {playgroundHighlightsOf(app.manifest).map((part) => (
                <li key={part}>{PLAYGROUND_PART_LABELS[part]}</li>
              ))}
            </ul>
            {notice}
            {review && (
              <details className="mi-pg-versions">
                <summary>
                  Funktionsprüfung · {review.localInteractions} interaktive Elemente
                </summary>
                <p>
                  Manifest geprüft; {review.links} registrierte Alo-Aktionen. Dies ist keine
                  Geräteabnahme.
                </p>
                {review.warnings.length ? (
                  <ul>
                    {review.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                ) : (
                  <p>Keine strukturellen Warnungen.</p>
                )}
                <button
                  type="button"
                  className="mi-pg-secondary"
                  disabled={busy}
                  onClick={() => setPreviewRevision((v) => v + 1)}
                >
                  Testeingaben zurücksetzen
                </button>
              </details>
            )}
            {installConfirming ? (
              <PlaygroundInstall
                draft={app}
                installing={installing}
                onConfirm={onConfirmInstall}
                onCancel={onCancelInstall}
              />
            ) : (
              <>
                {hasProvider ? (
                  <form className="mi-pg-change" onSubmit={submitChange}>
                    <label htmlFor="mi-pg-change">Was soll anders sein?</label>
                    <div className="mi-pg-field">
                      <textarea
                        ref={changeField}
                        id="mi-pg-change"
                        rows={1}
                        value={change}
                        maxLength={PLAYGROUND_GOAL_LIMIT}
                        placeholder="Mach die Überschrift kürzer …"
                        onChange={(event) => setChange(event.target.value)}
                        onKeyDown={submitOnEnter}
                      />
                      <button
                        type="submit"
                        aria-label="Änderung an Mira geben"
                        disabled={busy || !change.trim()}
                      >
                        <ArrowUp aria-hidden="true" />
                      </button>
                    </div>
                    <div className="mi-pg-chips" role="group" aria-label="Vorschläge">
                      {suggestPlaygroundRefinements(app.manifest).map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          disabled={busy}
                          onClick={() => void refine(suggestion)}
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </form>
                ) : (
                  <AccessNotice onOpenAccess={onOpenAccess} />
                )}
                <button
                  type="button"
                  className="mi-pg-primary"
                  disabled={busy || installing}
                  onClick={onAskInstall}
                >
                  Installieren …
                </button>
              </>
            )}
            <MiraPersonalTemplates
              key={userId}
              userId={userId}
              manifest={app.manifest}
              disabled={busy || installing || installConfirming}
              onUse={(id, epoch) => {
                const ok = onUseTemplate(id, epoch);
                if (ok) {
                  setStartingNew(false);
                  setCancelled(false);
                }
                return ok;
              }}
            />
            <PlaygroundVersions draft={app} disabled={busy} onRestore={onRestoreVersion} />
            <p className="mi-pg-note">
              Die Vorschau kannst du schon benutzen. Eingaben darin werden nicht gespeichert, und
              nichts ist veröffentlicht.
            </p>
          </section>
        ) : (
          <section className="mi-pg-panel" key="idea" aria-label="Neue Idee">
            <h2>Was soll entstehen?</h2>
            <form onSubmit={submitGoal}>
              <div className="mi-pg-switch" role="group" aria-label="App oder Spiel">
                {(["App", "Spiel"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={kind === value}
                    onClick={() => setKind(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <div className="mi-pg-field mi-pg-idea">
                <textarea
                  ref={goalField}
                  rows={3}
                  aria-label="Deine Idee"
                  value={goal}
                  maxLength={PLAYGROUND_GOAL_LIMIT}
                  placeholder={
                    kind === "Spiel"
                      ? "Beschreib dein Spiel: Worum geht es, wie gewinnt man?"
                      : "Beschreib deine App: Was soll sie können?"
                  }
                  onChange={(event) => {
                    setGoal(event.target.value);
                    setCancelled(false);
                  }}
                  onKeyDown={submitOnEnter}
                />
              </div>
              <div
                className="mi-pg-chips"
                role="group"
                aria-label={kind === "Spiel" ? "Spielideen" : "App-Ideen"}
                key={kind}
              >
                {PLAYGROUND_IDEAS[kind].map((idea) => (
                  <button
                    key={idea.label}
                    type="button"
                    aria-pressed={goal === idea.goal}
                    onClick={() => setGoal(idea.goal)}
                  >
                    {idea.label}
                  </button>
                ))}
              </div>
              {notice}
              {hasProvider ? (
                <button type="submit" className="mi-pg-primary" disabled={busy || !goal.trim()}>
                  <MiraMark />
                  Mit Mira bauen
                </button>
              ) : (
                <AccessNotice onOpenAccess={onOpenAccess} />
              )}
            </form>
            <MiraPersonalTemplates
              key={userId}
              userId={userId}
              disabled={busy}
              onUse={(id, epoch) => {
                const ok = onUseTemplate(id, epoch);
                if (ok) {
                  setStartingNew(false);
                  setCancelled(false);
                }
                return ok;
              }}
            />
            <div className="mi-pg-templates">
              <h3>Sofort und ohne KI</h3>
              <ul>
                {PLAYGROUND_TEMPLATES.map((template) => (
                  <li key={template.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setKind(template.kind);
                        void create(template.prompt);
                      }}
                    >
                      <strong>{template.title}</strong>
                      <span>{template.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function AccessNotice({ onOpenAccess }: { onOpenAccess: () => void }) {
  return (
    <div className="mi-pg-access">
      <p>Für eigene Ideen und Änderungen braucht Mira einen KI-Zugang.</p>
      <button type="button" onClick={onOpenAccess}>
        <KeyRound aria-hidden="true" />
        KI-Zugang einrichten
      </button>
    </div>
  );
}

function PlaygroundInstall({
  draft,
  installing,
  onConfirm,
  onCancel,
}: {
  draft: MarketplaceMiraDraft;
  installing: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const permissions = describeMarketplaceAuthoredPermissions(draft.manifest);
  return (
    <section
      role="group"
      aria-label="Persönliche Installation ausdrücklich bestätigen"
      className="mi-pg-install"
    >
      <h3>„{draft.manifest.name}“ installieren?</h3>
      <p>
        Die App wird nur für dich in deinem Alo-Konto gespeichert, nicht im Marketplace
        veröffentlicht. Ist Workspace-Sync aktiv, erscheint sie auch auf deinen anderen Geräten.
      </p>
      {permissions.length > 0 ? (
        <ul>
          {permissions.map((permission, index) => (
            <li key={`${index}-${permission}`}>{permission}</li>
          ))}
        </ul>
      ) : (
        <p>Sie braucht keine zusätzlichen Alo-Berechtigungen.</p>
      )}
      <div>
        <button type="button" className="mi-pg-primary" disabled={installing} onClick={onConfirm}>
          {installing ? "Installiere …" : "Ja, installieren"}
        </button>
        <button
          type="button"
          className="mi-pg-secondary"
          disabled={installing}
          onClick={onCancel}
          autoFocus
        >
          Abbrechen
        </button>
      </div>
    </section>
  );
}

function PlaygroundVersions({
  draft,
  disabled,
  onRestore,
}: {
  draft: MarketplaceMiraDraft;
  disabled: boolean;
  onRestore: (versionId: string) => void;
}) {
  const versions = draft.versions ?? [];
  if (versions.length === 0) return null;
  return (
    <details className="mi-pg-versions">
      <summary>Frühere Versionen · {versions.length}</summary>
      <ul>
        {versions.map((version) => (
          <li key={version.id}>
            <span>
              <strong>{version.manifest.name}</strong>
              <time dateTime={version.savedAt}>
                {new Date(version.savedAt).toLocaleString("de-DE", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </time>
            </span>
            {/* Restoring keeps the current app as a version, so it can be undone the same way. */}
            <button type="button" disabled={disabled} onClick={() => onRestore(version.id)}>
              Zurückholen
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
