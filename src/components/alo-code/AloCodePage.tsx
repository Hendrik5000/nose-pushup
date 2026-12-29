import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  CircleCheck,
  CircleX,
  ExternalLink,
  FlaskConical,
  GitPullRequest,
  LoaderCircle,
  LogOut,
  Play,
  Square,
  Wrench,
} from "lucide-react";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { MiraModelField, useMiraModels } from "@/components/mira/MiraModelField";
import { MiraModes } from "@/components/mira/MiraModes";
import { clearTaskForAloCode, taskForAloCode } from "@/lib/alo-code/handoff";
import {
  aloCodeSession,
  readSetup,
  saveSetup,
  STEP_LIMITS,
  type AiSource,
  type AloCodeState,
} from "@/lib/alo-code/session";
import { otherModels, strongModels } from "@/lib/alo-code/models";
import { allowedSteps } from "@/lib/mira-model";
import { findFreeCodeModel, FREE_CODE_MODEL, isFreeCodeModel } from "@/lib/alo-code/omniroute";
import { AloCodeChanges } from "./AloCodeChanges";
import { AloCodeSkills } from "./AloCodeSkills";

const card = "mt-4 min-w-0 rounded-2xl border border-border/70 bg-card/75 p-4";
const field =
  "mt-1 min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base sm:text-sm disabled:opacity-50";
const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-40";
const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold disabled:opacity-40";
const TOKEN_LINK =
  "https://github.com/settings/personal-access-tokens/new?name=Alo+Code&contents=write&pull_requests=write&actions=read";

export function AloCodePage({ userId }: { userId: string }) {
  const state = useSyncExternalStore(
    aloCodeSession.subscribe,
    aloCodeSession.getState,
    aloCodeSession.getState,
  );
  const unsaved =
    state.busy === "running" ||
    state.busy === "publishing" ||
    (state.changes.length > 0 && !(state.published && state.work?.url));

  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  return (
    <main className="alo-code-page mx-auto w-full min-w-0 max-w-3xl px-4 pb-32 pt-4">
      <AppPageHeader
        title={<MiraModes active="code" name="Alo Code" />}
        subtitle="Programmier-Agent für dein GitHub-Repository"
      />
      {state.connection ? (
        <Work state={state} connection={state.connection} userId={userId} unsaved={unsaved} />
      ) : (
        <Setup state={state} userId={userId} />
      )}
    </main>
  );
}

function ErrorText({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p
      role="alert"
      className="mt-4 break-words rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground"
    >
      {text}
    </p>
  );
}

const SOURCES: ReadonlyArray<{ ai: AiSource; name: string; about: string }> = [
  { ai: "mira", name: "Mit Mira", about: "Nutzt die Modelle, die du in Mira schon hast." },
  {
    ai: "omniroute",
    name: "Mit eigenem OmniRoute",
    about: "Für weitere Modelle über deinen eigenen Server.",
  },
];

function OwnServer({
  id,
  busy,
  baseUrl,
  apiKey,
  onBaseUrl,
  onApiKey,
}: {
  id: string;
  busy: boolean;
  baseUrl: string;
  apiKey: string;
  onBaseUrl: (value: string) => void;
  onApiKey: (value: string) => void;
}) {
  return (
    <>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        OmniRoute verbindet Alo Code mit deinen eigenen Anbietern. Voreingestellt ist die kostenlose
        Route openrouter/free. Richte sie ohne kostenpflichtigen Fallback ein.
      </p>
      <label className="mt-3 block text-sm" htmlFor={`${id}-url`}>
        Adresse
      </label>
      <input
        id={`${id}-url`}
        className={field}
        value={baseUrl}
        onChange={(event) => onBaseUrl(event.target.value)}
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        required
        disabled={busy}
      />
      <label className="mt-3 block text-sm" htmlFor={`${id}-key`}>
        OmniRoute-API-Key
      </label>
      <input
        id={`${id}-key`}
        className={field}
        type="password"
        value={apiKey}
        onChange={(event) => onApiKey(event.target.value)}
        autoComplete="off"
        required
        disabled={busy}
      />
      <details className="mt-3 text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">
          So richtest du OmniRoute ein
        </summary>
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>
            Installiere auf deinem Computer Node.js und danach OmniRoute:{" "}
            <code className="break-all text-foreground">npm install -g omniroute</code>
          </li>
          <li>
            Starte es mit <code className="text-foreground">omniroute</code> und öffne{" "}
            <code className="break-all text-foreground">http://localhost:20128</code>.
          </li>
          <li>
            Verbinde dort ausschließlich die kostenlose Route openrouter/free ohne kostenpflichtigen
            Fallback und erstelle einen API-Key.
          </li>
          <li>
            Fragt der Browser nach Zugriff auf Geräte im lokalen Netzwerk, erlaube ihn. Safari
            blockiert die lokale Adresse; nimm dort Chrome, Edge oder eine https-Adresse.
          </li>
          <li>
            Am Handy brauchst du OmniRoute unter einer eigenen https-Adresse, denn „localhost“ wäre
            das Handy selbst.
          </li>
        </ol>
        <a
          className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline"
          href="https://github.com/cheaper-inference/OmniRoute#quick-start"
          target="_blank"
          rel="noreferrer"
        >
          Anleitung von OmniRoute <ExternalLink size={14} aria-hidden="true" />
        </a>
      </details>
    </>
  );
}

function Setup({ state, userId }: { state: AloCodeState; userId: string }) {
  const [saved] = useState(() => readSetup(userId));
  const [ai, setAi] = useState<AiSource>(saved.ai);
  const { choice } = useMiraModels(userId, "");
  const [baseUrl, setBaseUrl] = useState(saved.baseUrl);
  const [repository, setRepository] = useState(saved.repository);
  const [apiKey, setApiKey] = useState("");
  const [githubToken, setGithubToken] = useState("");
  const id = useId();
  const busy = state.busy !== null;
  const [task] = useState(() => taskForAloCode(userId));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void aloCodeSession.connect({ userId, ai, baseUrl, apiKey, repository, githubToken });
  };

  return (
    <form onSubmit={submit} autoComplete="off">
      {task && (
        <p className={`${card} whitespace-pre-wrap break-words text-sm`} role="status">
          <strong className="block text-xs text-muted-foreground">Dein Auftrag aus Mira</strong>
          {task}
        </p>
      )}
      <section className={card} aria-labelledby={`${id}-ai`}>
        <h2 id={`${id}-ai`} className="text-sm font-bold">
          1. Womit soll Alo Code denken?
        </h2>
        <div role="radiogroup" aria-labelledby={`${id}-ai`} className="mt-2 grid sm:grid-cols-2">
          {SOURCES.map((source) => (
            <label key={source.ai} className="flex min-h-11 items-start gap-3 py-2 text-sm">
              <input
                type="radio"
                name={`${id}-ai`}
                className="mt-0.5 size-5 shrink-0 accent-current"
                checked={ai === source.ai}
                disabled={busy}
                onChange={() => setAi(source.ai)}
              />
              <span className="min-w-0">
                <span className="font-semibold">{source.name}</span>
                <span className="block text-xs text-muted-foreground">{source.about}</span>
              </span>
            </label>
          ))}
        </div>
        {ai === "mira" ? (
          choice ? (
            <p className="mt-2 text-xs text-muted-foreground">Bereit: {choice.name}</p>
          ) : (
            <MiraModelField
              id={`${id}-model`}
              choices={[]}
              choice={undefined}
              disabled={busy}
              className={field}
              onChange={() => {}}
            />
          )
        ) : (
          <OwnServer
            id={id}
            busy={busy}
            baseUrl={baseUrl}
            apiKey={apiKey}
            onBaseUrl={setBaseUrl}
            onApiKey={setApiKey}
          />
        )}
      </section>

      <section className={card} aria-labelledby={`${id}-github`}>
        <h2 id={`${id}-github`} className="text-sm font-bold">
          2. Dein GitHub-Repository
        </h2>
        <label className="mt-3 block text-sm" htmlFor={`${id}-repo`}>
          Repository
        </label>
        <input
          id={`${id}-repo`}
          className={field}
          value={repository}
          onChange={(event) => setRepository(event.target.value)}
          placeholder="name/repository"
          autoCapitalize="none"
          spellCheck={false}
          required
          disabled={busy}
        />
        <label className="mt-3 block text-sm" htmlFor={`${id}-token`}>
          GitHub-Token
        </label>
        <input
          id={`${id}-token`}
          className={field}
          type="password"
          value={githubToken}
          onChange={(event) => setGithubToken(event.target.value)}
          autoComplete="off"
          aria-describedby={`${id}-token-help`}
          required
          disabled={busy}
        />
        <p id={`${id}-token-help`} className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Erstelle ein Token nur für dieses eine Repository, mit den Rechten „Contents“ und „Pull
          requests“ (Lesen und Schreiben), „Actions“ (Lesen, für die Testergebnisse) und kurzer
          Laufzeit.
        </p>
        <a
          className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-medium underline"
          href={TOKEN_LINK}
          target="_blank"
          rel="noreferrer"
        >
          Token bei GitHub erstellen <ExternalLink size={14} aria-hidden="true" />
        </a>
      </section>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {ai === "mira"
          ? "Dein Browser spricht direkt mit GitHub. Das Token bleibt nur in diesem Tab, geht nicht an Alo und ist nach dem Neuladen oder Abmelden weg."
          : "Dein Browser spricht direkt mit OmniRoute und GitHub. Beide Schlüssel bleiben nur in diesem Tab, gehen nicht an Alo und sind nach dem Neuladen oder Abmelden weg."}
      </p>
      <ErrorText text={state.error} />
      <button type="submit" className={`${primary} mt-4 w-full sm:w-auto`} disabled={busy}>
        {state.busy === "connecting" ? "Verbinde …" : "Verbinden"}
      </button>
    </form>
  );
}

function Work({
  state,
  connection,
  userId,
  unsaved,
}: {
  state: AloCodeState;
  connection: NonNullable<AloCodeState["connection"]>;
  userId: string;
  unsaved: boolean;
}) {
  const [saved] = useState(() => readSetup(userId));
  const [task, setTask] = useState(() => taskForAloCode(userId));
  useEffect(clearTaskForAloCode, []);
  const offered = findFreeCodeModel(connection.models);
  // Every visit starts with the free model. A paid one is always a fresh decision.
  const [chosen, setChosen] = useState("");
  const own = connection.ai === "omniroute";
  const { choices, choice } = useMiraModels(userId, chosen);
  const model = own ? chosen || (offered ?? FREE_CODE_MODEL) : (choice?.id ?? "");
  const strong = useMemo(() => strongModels(connection.models, 6), [connection.models]);
  const others = useMemo(() => otherModels(connection.models, strong), [connection.models, strong]);
  const paid = own ? !isFreeCodeModel(model) : Boolean(choice?.paid);
  const paidModel = !paid ? null : own ? model : (choice?.name ?? model);
  const available = own ? connection.models.includes(model) : Boolean(choice);
  const [confirmed, setConfirmed] = useState(false);
  const [skills, setSkills] = useState<string[]>([]);
  const [maxSteps, setMaxSteps] = useState(saved.maxSteps);
  const [thorough, setThorough] = useState(saved.thorough);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const id = useId();
  const running = state.busy === "running";
  const steps = own ? maxSteps : allowedSteps(choice, maxSteps);

  const start = (event: FormEvent) => {
    event.preventDefault();
    if (!task.trim() || state.busy || !confirmed || !available) return;
    saveSetup(userId, { maxSteps, thorough });
    void aloCodeSession.run(task, { model, maxSteps, thorough, confirmed, paid, skills });
    setConfirmed(false);
    setSkills([]);
    setTask("");
  };

  return (
    <>
      <section className={card} aria-label="Verbindung">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-sm font-bold">{connection.repository}</h2>
            <p className="mt-1 break-words text-xs text-muted-foreground">
              Basis {connection.baseBranch} · KI über {own ? connection.host : "Mira"}
              {state.tokens > 0 && ` · ${state.tokens.toLocaleString("de-DE")} Tokens`}
            </p>
          </div>
          {confirmEnd ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className={secondary} onClick={() => aloCodeSession.end()}>
                Entwürfe verwerfen
              </button>
              <button type="button" className={secondary} onClick={() => setConfirmEnd(false)}>
                Zurück
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={secondary}
              onClick={() => (unsaved ? setConfirmEnd(true) : aloCodeSession.end())}
            >
              <LogOut size={16} aria-hidden="true" /> Trennen
            </button>
          )}
        </div>
        {connection.incomplete && (
          <p className="mt-3 text-xs text-muted-foreground">
            Dieses Repository ist sehr groß. GitHub liefert nicht alle Dateien, der Agent sieht nur
            einen Teil.
          </p>
        )}
      </section>

      <Log state={state} />
      <ErrorText text={state.error} />

      {state.changes.length > 0 && <AloCodeChanges state={state} />}
      {state.changes.length > 0 && !running && (
        <Publish state={state} baseBranch={connection.baseBranch} />
      )}
      {state.work?.url && state.published && !running && (
        <Checks
          key={`${model} ${maxSteps} ${thorough}`}
          state={state}
          available={available}
          own={own}
          paidModel={paidModel}
          maxSteps={steps}
          onRepair={(includeLogs) =>
            void aloCodeSession.repair(
              {
                model,
                maxSteps,
                thorough,
                confirmed: true,
                paid,
                skills: ["ci"],
              },
              includeLogs,
            )
          }
        />
      )}

      <form onSubmit={start} className={card}>
        <label className="block text-sm font-bold" htmlFor={`${id}-task`}>
          {state.log.length ? "Nächster Auftrag" : "Was soll Alo Code machen?"}
        </label>
        <textarea
          id={`${id}-task`}
          className={`${field} py-3`}
          rows={4}
          maxLength={12_000}
          value={task}
          onChange={(event) => setTask(event.target.value)}
          placeholder="Zum Beispiel: Füge der Startseite einen Dunkelmodus-Schalter hinzu."
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            {own ? (
              <>
                <label className="block text-sm" htmlFor={`${id}-model`}>
                  Modell
                </label>
                <select
                  id={`${id}-model`}
                  className={field}
                  value={model}
                  disabled={running}
                  onChange={(event) => {
                    setChosen(event.target.value);
                    setConfirmed(false);
                  }}
                >
                  <optgroup label="Kostenlos">
                    <option value={offered ?? FREE_CODE_MODEL}>{offered ?? FREE_CODE_MODEL}</option>
                  </optgroup>
                  {strong.length > 0 && (
                    <optgroup label="Stark, kann Geld kosten">
                      {strong.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {others.length > 0 && (
                    <optgroup label="Weitere, können Geld kosten">
                      {others.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {!available && (
                  <p role="status" className="mt-2 text-xs text-muted-foreground">
                    Dein Server bietet die kostenlose Route nicht an. Richte sie ein oder wähle ein
                    anderes Modell.
                  </p>
                )}
              </>
            ) : (
              <MiraModelField
                id={`${id}-model`}
                choices={choices}
                choice={choice}
                disabled={running}
                className={field}
                onChange={(next) => {
                  setChosen(next);
                  setConfirmed(false);
                }}
              />
            )}
          </div>
          <div className="min-w-0">
            <label className="block text-sm" htmlFor={`${id}-steps`}>
              Höchstens
            </label>
            <select
              id={`${id}-steps`}
              className={field}
              value={maxSteps}
              onChange={(event) => {
                setMaxSteps(Number(event.target.value));
                setConfirmed(false);
              }}
              disabled={running}
            >
              {STEP_LIMITS.map((limit) => (
                <option key={limit} value={limit}>
                  {limit} KI-Anfragen
                </option>
              ))}
            </select>
            {steps < maxSteps && (
              <p className="mt-2 text-xs text-muted-foreground">
                Mit dem gemeinsamen Zugang sind es höchstens {steps}. Halte Aufträge klein oder nimm
                einen eigenen Schlüssel.
              </p>
            )}
          </div>
        </div>
        {own && (
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-current"
              checked={thorough}
              disabled={running}
              onChange={(event) => {
                setThorough(event.target.checked);
                setConfirmed(false);
              }}
            />
            Gründlich nachdenken (langsamer{paid && ", teurer"})
          </label>
        )}
        <AloCodeSkills chosen={skills} disabled={running} onChange={setSkills} />
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Nach dem Start liest der Agent passende Dateien und sendet sie{" "}
          {own
            ? `an dein OmniRoute (${connection.host}) sowie dessen Anbieter`
            : `über Alo an ${choice?.paid ? "Google" : "OpenRouter"}`}
          . Typische Schlüsseldateien sind gesperrt, eingebettete Geheimnisse können aber nicht
          vollständig erkannt werden. Verwende nur ein Repository, dessen Inhalte du dafür freigeben
          darfst. GitHub ändert sich erst nach deiner Bestätigung.
          {own && " Alo kann die Konfiguration deines externen Servers nicht prüfen."}
        </p>
        <Consent
          checked={confirmed}
          disabled={running || !available}
          own={own}
          paidModel={paidModel}
          maxSteps={steps}
          onChange={setConfirmed}
        />
        {running ? (
          <button
            type="button"
            className={`${secondary} mt-3 w-full sm:w-auto`}
            onClick={aloCodeSession.stop}
          >
            <Square size={16} aria-hidden="true" /> Anhalten
          </button>
        ) : (
          <button
            type="submit"
            className={`${primary} mt-3 w-full sm:w-auto`}
            disabled={!task.trim() || state.busy !== null || !confirmed || !available}
          >
            <Play size={16} aria-hidden="true" /> Auftrag starten
          </button>
        )}
      </form>
    </>
  );
}

function Log({ state }: { state: AloCodeState }) {
  const box = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const running = state.busy === "running";
  useEffect(() => {
    if (follow.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [state.log.length, running]);
  if (!state.log.length) return null;
  return (
    <section className={card} aria-label="Ablauf">
      <div
        ref={box}
        role="log"
        aria-label="Schritte des Agenten"
        tabIndex={0}
        className="max-h-[55dvh] space-y-2 overflow-y-auto overscroll-contain"
        onScroll={({ currentTarget: element }) => {
          follow.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60;
        }}
      >
        {state.log.map((entry) =>
          entry.kind === "task" ? (
            <p
              key={entry.id}
              className="ml-6 whitespace-pre-wrap break-words rounded-xl bg-muted p-3 text-sm"
            >
              {entry.text}
            </p>
          ) : entry.kind === "answer" ? (
            <p key={entry.id} className="whitespace-pre-wrap break-words py-1 text-sm">
              {entry.text}
            </p>
          ) : (
            <p key={entry.id} className="break-words text-xs text-muted-foreground">
              {entry.kind === "failed" && "Nicht geklappt – "}
              {entry.text}
            </p>
          ),
        )}
        {running && <p className="text-xs text-muted-foreground">Alo Code arbeitet …</p>}
      </div>
    </section>
  );
}

function Publish({ state, baseBranch }: { state: AloCodeState; baseBranch: string }) {
  const task = state.log.find((entry) => entry.kind === "task")?.text ?? "";
  const [title, setTitle] = useState(() => task.split("\n")[0].slice(0, 70));
  const [body, setBody] = useState(
    () => `${task}\n\nMit Alo Code erstellt. Tests wurden vom Agenten nicht ausgeführt.`,
  );
  const id = useId();
  const { work } = state;
  const done = Boolean(work?.url && state.published);
  return (
    <section className={card} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="text-sm font-bold">
        Auf GitHub
      </h2>
      {work && (
        <p role="status" className="mt-2 break-words text-sm">
          {work.url ? (
            <a
              className="inline-flex min-h-11 items-center gap-2 font-medium underline"
              href={work.url}
              target="_blank"
              rel="noreferrer"
            >
              <GitPullRequest size={16} aria-hidden="true" /> Pull Request öffnen
            </a>
          ) : (
            `Der Branch ${work.branch} ist angelegt, der Pull Request fehlt noch.`
          )}
        </p>
      )}
      {!done && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void aloCodeSession.publish(title, body);
          }}
        >
          <label className="mt-2 block text-sm" htmlFor={`${id}-title`}>
            Titel der Änderung
          </label>
          <input
            id={`${id}-title`}
            className={field}
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            required
          />
          {!work?.url && (
            <>
              <label className="mt-3 block text-sm" htmlFor={`${id}-body`}>
                Beschreibung
              </label>
              <textarea
                id={`${id}-body`}
                className={`${field} py-3`}
                rows={4}
                maxLength={20_000}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
            </>
          )}
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            {work?.url
              ? `Fügt dem Pull Request einen weiteren Commit hinzu.`
              : `Legt einen neuen Branch und einen Pull Request gegen ${baseBranch} an. ${baseBranch} selbst bleibt unverändert, bis du zusammenführst.`}
          </p>
          <button
            type="submit"
            className={`${primary} mt-3 w-full sm:w-auto`}
            disabled={state.busy !== null || !title.trim()}
          >
            <GitPullRequest size={16} aria-hidden="true" />
            {state.busy === "publishing"
              ? "Sende an GitHub …"
              : work?.url
                ? "Pull Request aktualisieren"
                : "Pull Request erstellen"}
          </button>
        </form>
      )}
    </section>
  );
}

const CHECK_STATES = {
  failed: { icon: CircleX, label: "Fehlgeschlagen" },
  running: { icon: LoaderCircle, label: "Läuft noch" },
  passed: { icon: CircleCheck, label: "Bestanden" },
} as const;

/** Asked again for every task, because each one sends files and uses the person's own provider. */
function Consent({
  own,
  checked,
  disabled,
  paidModel,
  maxSteps,
  onChange,
}: {
  own: boolean;
  checked: boolean;
  disabled: boolean;
  /** Null for the free route. */
  paidModel: string | null;
  maxSteps: number;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="mt-3 flex min-h-11 items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-current"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="min-w-0 break-words">
        {paidModel ? (
          <>
            Ich erlaube die Dateiübertragung für diesen Auftrag und bezahle mögliche Kosten für{" "}
            <strong>{paidModel}</strong> selbst. Es sind bis zu {maxSteps} Anfragen. Alo kennt den
            Preis nicht, er steht bei meinem KI-Anbieter.
          </>
        ) : !own ? (
          "Ich erlaube die Dateiübertragung für diesen Auftrag."
        ) : (
          <>
            Ich erlaube die Dateiübertragung für diesen Auftrag und habe eine kostenlose Route ohne
            kostenpflichtigen Fallback eingerichtet.
          </>
        )}
      </span>
    </label>
  );
}

function Checks({
  state,
  own,
  available,
  paidModel,
  maxSteps,
  onRepair,
}: {
  own: boolean;
  state: AloCodeState;
  available: boolean;
  paidModel: string | null;
  maxSteps: number;
  /** Only called once the person agreed to this task. */
  onRepair: (includeLogs: boolean) => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const id = useId();
  const { checks } = state;
  const [includeLogs, setIncludeLogs] = useState(false);
  const logs = checks?.filter((job) => job.state === "failed" && job.log) ?? [];
  const failed = checks?.some((job) => job.state === "failed");
  const running = checks?.some((job) => job.state === "running");
  return (
    <section className={card} aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="text-sm font-bold">
        Tests auf GitHub
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground" role="status">
        {!checks
          ? "Hat dein Repository Tests in GitHub Actions, siehst du hier, ob die Änderung sie besteht."
          : !checks.length
            ? "Für diese Änderung läuft bei GitHub noch keine Prüfung. Vielleicht startet sie gleich."
            : failed
              ? "Mindestens eine Prüfung ist fehlgeschlagen."
              : running
                ? "Einige Prüfungen laufen noch."
                : "Alle Prüfungen sind bestanden."}
      </p>
      {!!checks?.length && (
        <ul className="mt-2 divide-y divide-border">
          {checks.map((job, index) => {
            const { icon: Icon, label } = CHECK_STATES[job.state];
            return (
              <li key={`${job.name}-${index}`} className="flex min-w-0 gap-3 py-3 text-sm">
                <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">
                  {job.name}
                  <span className="block text-xs text-muted-foreground">
                    {label}
                    {job.steps.length > 0 && `: ${job.steps.join(", ")}`}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {failed && (
        <>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            „Fehler beheben lassen“ startet einen neuen Auftrag. Standardmäßig erhält der
            KI-Anbieter nur die Namen und fehlgeschlagenen Schritte der Prüfungen.
          </p>
          {logs.length > 0 && (
            <div className="mt-3 space-y-2">
              <details>
                <summary className="cursor-pointer text-sm font-medium">
                  Prüfprotokolle ansehen
                </summary>
                {logs.map((job, index) => (
                  <div key={`${job.name}-${index}`} className="mt-2 min-w-0">
                    <p className="text-xs font-medium">{job.name}</p>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs">
                      {job.log}
                    </pre>
                  </div>
                ))}
              </details>
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-current"
                  checked={includeLogs}
                  disabled={state.busy !== null || !available}
                  onChange={(event) => setIncludeLogs(event.target.checked)}
                />
                <span>
                  Ich habe die Protokolle auf Zugangsdaten und private Informationen geprüft und
                  erlaube ihre Übermittlung für diesen Auftrag.
                </span>
              </label>
            </div>
          )}
          <Consent
            own={own}
            checked={confirmed}
            disabled={state.busy !== null || !available}
            paidModel={paidModel}
            maxSteps={maxSteps}
            onChange={setConfirmed}
          />
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {failed && (
          <button
            type="button"
            className={primary}
            disabled={state.busy !== null || !confirmed || !available}
            onClick={() => {
              onRepair(includeLogs && logs.length > 0);
              setConfirmed(false);
              setIncludeLogs(false);
            }}
          >
            <Wrench size={16} aria-hidden="true" /> Fehler beheben lassen
          </button>
        )}
        <button
          type="button"
          className={secondary}
          disabled={state.busy !== null}
          onClick={() => {
            setConfirmed(false);
            setIncludeLogs(false);
            void aloCodeSession.check();
          }}
        >
          <FlaskConical size={16} aria-hidden="true" />
          {state.busy === "checking"
            ? "Frage GitHub …"
            : checks
              ? "Neu abfragen"
              : "Testergebnisse ansehen"}
        </button>
      </div>
    </section>
  );
}
