import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, Check, Copy, NotebookPen, Search, Sparkles } from "lucide-react";
import { copyMiraText } from "@/apps/mira/mira-copy";
import { newsArticleCopyText, saveNewsArticleCopy } from "@/lib/alo-news-article-actions";
import { useMiraModels } from "@/components/mira/MiraModelField";
import { getProviderVaultStatus, setProviderVaultStatus } from "@/lib/ai-provider-memory";
import { toPayload } from "@/lib/ai-providers";
import { isAloRouteSessionCurrent } from "@/lib/alo-auth-session";
import { miraReadPage, miraWebSearch } from "@/lib/mira-browser";
import { miraModelChoices } from "@/lib/mira-model";
import { superAiChat } from "@/lib/super-ai.functions";
import {
  NEWS_ARTICLE_SYSTEM,
  NEWS_TOPIC_MAX,
  normalizeNewsTopic,
  researchAloNews,
  type ResearchArticle,
  type ResearchStage,
} from "@/lib/alo-news-research";

const stages: { id: ResearchStage; label: string }[] = [
  { id: "search", label: "Web durchsuchen" },
  { id: "sources", label: "Quellen lesen" },
  { id: "compose", label: "Artikel schreiben" },
];

function ArticleActions({
  article,
  userId,
  ownerEpoch,
}: {
  article: ResearchArticle;
  userId: string;
  ownerEpoch: number;
}) {
  const requestId = useRef<string | null>(null);
  const [notice, setNotice] = useState("");
  const current = () => isAloRouteSessionCurrent(userId, ownerEpoch);
  const copy = async () => {
    if (!current()) return;
    const result = await copyMiraText(newsArticleCopyText(article), navigator.clipboard);
    if (current())
      setNotice(result === "copied" ? "Artikel mit Quellen kopiert." : "Kopieren nicht möglich.");
  };
  const save = () => {
    if (!current()) return;
    try {
      requestId.current ??= crypto.randomUUID();
      saveNewsArticleCopy(article, { userId, ownerEpoch }, requestId.current);
      setNotice(
        "In deiner Alo-Schnellablage gespeichert. Cloud nur bei aktivierter Synchronisierung.",
      );
    } catch {
      setNotice("Artikel nicht gespeichert. Prüfe deinen Gerätespeicher.");
    }
  };
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium hover:bg-muted"
          onClick={() => void copy()}
        >
          <Copy className="size-4" aria-hidden="true" />
          Artikel kopieren
        </button>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-foreground px-3 text-sm font-medium text-background"
          onClick={save}
        >
          <NotebookPen className="size-4" aria-hidden="true" />
          In Alo-Notizen speichern
        </button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {notice}
      </p>
    </div>
  );
}

function Article({
  article,
  userId,
  ownerEpoch,
}: {
  article: ResearchArticle;
  userId: string;
  ownerEpoch: number;
}) {
  return (
    <article
      className="min-w-0 space-y-4 rounded-2xl border border-border bg-background p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
      aria-labelledby="mira-news-article"
    >
      <div>
        <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <Sparkles className="size-4 shrink-0" aria-hidden="true" />
          KI-Artikel · Zusammenfassung von Mira
        </p>
        <h3 id="mira-news-article" className="mt-2 break-words text-xl font-bold">
          {article.title}
        </h3>
        <p className="mt-2 text-sm text-muted-foreground">
          Grundlage sind die angegebenen Quellenauszüge. Aktualität und Aussagen sind nicht
          unabhängig verifiziert.
        </p>
      </div>
      {article.paragraphs.map((paragraph, index) => (
        <p key={index} className="break-words text-sm leading-6">
          {paragraph.text}{" "}
          {paragraph.sources.map((id) => (
            <a key={id} href={`#mira-news-source-${id}`} className="font-semibold underline">
              [{id}]
            </a>
          ))}
        </p>
      ))}
      <section
        aria-labelledby="mira-news-sources"
        className="space-y-2 border-t border-border pt-3"
      >
        <h4 id="mira-news-sources" className="font-semibold">
          Tatsächlich abgerufene Quellen
        </h4>
        <ol className="space-y-3">
          {article.sources.map((source) => (
            <li id={`mira-news-source-${source.id}`} key={source.id} className="min-w-0 text-sm">
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 break-words font-medium underline"
              >
                <span>[{source.id}]</span>
                <span className="min-w-0 break-words">{source.title}</span>
                <span className="sr-only">(neuer Tab)</span>
              </a>
              <p className="text-xs text-muted-foreground">
                {source.kind === "page"
                  ? "Gelesener Seitenauszug"
                  : "Nur Suchauszug · nicht gelesen"}
              </p>
              <details className="mt-1">
                <summary className="min-h-11 cursor-pointer">Quellenauszug ansehen</summary>
                <p className="break-words text-xs leading-5 text-muted-foreground">
                  {source.excerpt}
                </p>
              </details>
            </li>
          ))}
        </ol>
      </section>
      <ArticleActions article={article} userId={userId} ownerEpoch={ownerEpoch} />
    </article>
  );
}

export function MiraNewsResearch({
  userId,
  ownerEpoch,
  guest,
}: {
  userId: string;
  ownerEpoch: number;
  guest: boolean;
}) {
  const { choices } = useMiraModels(userId, "");
  const available = choices.filter((choice) => !choice.paid && choice.model === "openrouter/free");
  const [selected, setSelected] = useState("");
  const choice = available.find((candidate) => candidate.id === selected);
  const [topic, setTopic] = useState("");
  const [state, setState] = useState<ResearchStage | "idle" | "done" | "error" | "cancelled">(
    "idle",
  );
  const [count, setCount] = useState(0);
  const [article, setArticle] = useState<ResearchArticle | null>(null);
  const [error, setError] = useState("");
  const flight = useRef<AbortController | null>(null);
  const send = useServerFn(superAiChat);
  const busy = state === "search" || state === "sources" || state === "compose";
  const stageIndex = state === "done" ? 3 : stages.findIndex((stage) => stage.id === state);
  useEffect(() => () => flight.current?.abort(), []);
  const current = () => isAloRouteSessionCurrent(userId, ownerEpoch);
  function cancel() {
    flight.current?.abort();
    flight.current = null;
    setState("cancelled");
  }
  async function start() {
    if (busy || flight.current || !choice || guest || !current()) return;
    if (!normalizeNewsTopic(topic)) {
      setError("Gib ein kurzes öffentliches Thema ohne Links oder Zugangsdaten ein.");
      setState("error");
      return;
    }
    const controller = new AbortController();
    flight.current = controller;
    const valid = () => current() && flight.current === controller && !controller.signal.aborted;
    setError("");
    setCount(0);
    setArticle(null);
    try {
      const result = await researchAloNews(topic, controller.signal, {
        current: valid,
        search: (topic) => miraWebSearch(topic, { strictReturnedUrls: true }),
        read: miraReadPage,
        onStage: (stage, sourceCount) => {
          if (valid()) {
            setState(stage);
            setCount(sourceCount);
          }
        },
        compose: async (prompt, signal) => {
          signal.throwIfAborted();
          if (!valid()) throw new Error("Auftrag nicht mehr aktuell.");
          const fresh = miraModelChoices(userId).find(
            (candidate) =>
              candidate.id === choice.id &&
              !candidate.paid &&
              candidate.model === "openrouter/free" &&
              candidate.provider.id === "openrouter" &&
              (candidate.provider.useSharedFree || candidate.provider.accountStored
                ? candidate.provider.accountOwner === userId
                : true),
          );
          if (!fresh) throw new Error("Der gewählte Free-Zugang ist nicht mehr verfügbar.");
          const response = await send({
            signal,
            data: {
              messages: [{ role: "user", content: prompt }],
              provider: toPayload(fresh.provider),
              task: "general",
              systemExtra: NEWS_ARTICLE_SYSTEM,
            },
          });
          signal.throwIfAborted();
          if (!valid()) throw new Error("Auftrag nicht mehr aktuell.");
          if (response.provider !== "openrouter" || response.model !== "openrouter/free")
            throw new Error("Der gewünschte Free-Zugang wurde nicht bestätigt.");
          const status = getProviderVaultStatus(userId);
          if (typeof response.sharedRemaining === "number" && status?.shared.available)
            setProviderVaultStatus(userId, {
              ...status,
              shared: {
                ...status.shared,
                remaining: Math.min(status.shared.remaining, response.sharedRemaining),
              },
            });
          return response.reply;
        },
      });
      if (valid()) {
        setArticle(result);
        setState("done");
      }
    } catch (reason) {
      if (valid()) {
        setError(
          reason instanceof Error &&
            /^(?:Keine geeigneten|Keine verwendbaren|Mira konnte|Der gewählte|Der gewünschte)/.test(
              reason.message,
            )
            ? reason.message
            : "Die Recherche oder der Free-Zugang ist gerade nicht verfügbar. Versuche es erneut.",
        );
        setState("error");
      }
    } finally {
      if (flight.current === controller) flight.current = null;
    }
  }

  return (
    <section
      className="min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4"
      aria-labelledby="mira-news-heading"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-muted p-2">
          <Sparkles className="size-6" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="mira-news-heading" className="text-lg font-semibold">
            Mit Mira recherchieren
          </h2>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            Suche ein öffentliches Thema. Mira liest verfügbare Quellen und erstellt einen lokalen
            Artikel. Nichts wird automatisch veröffentlicht.
          </p>
        </div>
      </div>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          void start();
        }}
      >
        <label className="block text-sm font-medium" htmlFor="mira-news-topic">
          Thema für Mira
        </label>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <input
            id="mira-news-topic"
            type="search"
            maxLength={NEWS_TOPIC_MAX}
            value={topic}
            disabled={busy || guest}
            onChange={(event) => setTopic(event.target.value)}
            placeholder="Zum Beispiel: Raumfahrt"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base"
          />
        </div>
        <label className="block text-sm font-medium" htmlFor="mira-news-model">
          Kostenfreies Artikel-Modell
        </label>
        <select
          id="mira-news-model"
          disabled={busy || guest}
          value={choice?.id ?? ""}
          onChange={(event) => setSelected(event.target.value)}
          className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-sm text-foreground"
        >
          <option value="">Free-Zugang ausdrücklich auswählen</option>
          {available.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
        <p className="text-xs leading-5 text-muted-foreground">
          Normales Mira-Modell bleibt unverändert. Gemini kann je nach Tarif Kosten verursachen; für
          diesen Artikel ist nur ein ausdrücklicher OpenRouter-Free-Zugang möglich. Das Thema geht
          an die Websuche, die Auszüge anschließend in einer Anfrage an Mira Free. Keine privaten
          Alo-Daten und kein kostenpflichtiger Fallback.
        </p>
        {choice?.sharedRemaining !== undefined && (
          <p className="text-xs text-muted-foreground">
            Noch {choice.sharedRemaining} gemeinsame Free-Anfragen heute.
          </p>
        )}
        {(guest || !available.length) && (
          <p className="text-sm text-muted-foreground">
            {guest
              ? "Artikel können mit einem registrierten Alo-Konto erstellt werden."
              : "Kein verfügbarer Free-Zugang. Prüfe deinen Zugang oder das Tageslimit."}{" "}
            <Link
              to="/settings/apps/$appId"
              params={{ appId: "mira" }}
              search={{ from: "/ai" }}
              hash="access"
              className="inline-flex min-h-11 items-center underline"
            >
              Mira-Einstellungen
            </Link>
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy || guest || !choice || !normalizeNewsTopic(topic)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-foreground px-4 py-2 text-sm font-semibold text-background disabled:opacity-50"
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Artikel erstellen
          </button>
          {busy && (
            <button
              type="button"
              onClick={cancel}
              className="min-h-11 rounded-xl border px-3 text-sm"
            >
              Abbrechen
            </button>
          )}
        </div>
      </form>
      {(busy || state === "done") && (
        <ol aria-label="Recherche-Fortschritt" className="grid gap-2 sm:grid-cols-3">
          {stages.map((stage, index) => (
            <li
              key={stage.id}
              className={`flex min-w-0 items-center gap-2 rounded-xl border border-border p-3 text-xs motion-safe:transition-colors ${index === stageIndex ? "bg-muted font-semibold" : ""}`}
              aria-current={index === stageIndex ? "step" : undefined}
            >
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-background">
                {index < stageIndex ? (
                  <Check className="size-4" aria-hidden="true" />
                ) : (
                  <span className={index === stageIndex ? "motion-safe:animate-pulse" : ""}>
                    {index + 1}
                  </span>
                )}
              </span>
              <span>{stage.label}</span>
            </li>
          ))}
        </ol>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {state === "search"
          ? "Mira sucht nach öffentlichen Quellen …"
          : state === "sources"
            ? `Mira prüft bis zu ${count} gefundene Quellen …`
            : state === "compose"
              ? `Mira schreibt mit ${count} verwendbaren Quellenauszügen …`
              : state === "done"
                ? "Artikel fertig."
                : state === "cancelled"
                  ? "Abgebrochen. Bereits gesendete Anfragen können nicht zurückgenommen werden."
                  : ""}
      </p>
      {error && (
        <p role="alert" className="text-sm text-foreground">
          {error}
        </p>
      )}
      {article && <Article article={article} userId={userId} ownerEpoch={ownerEpoch} />}
    </section>
  );
}
