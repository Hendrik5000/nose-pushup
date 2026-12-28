import { MarketplaceCalculator } from "./MarketplaceCalculator";
import { MarketplaceMemoryGame, MarketplaceReflexGame } from "./MarketplaceArcadeGames";
import { MarketplaceConnectGame } from "./MarketplaceConnectGame";
import { MarketplaceMazeGame } from "./MarketplaceMazeGame";
import { MarketplaceTimerView } from "./MarketplaceTimerView";
import { type FormEvent, useEffect, useState } from "react";
import {
  marketplaceChecklistContentSignature,
  loadMarketplaceEntryLogRecords,
  loadMarketplaceChecklistProgress,
  saveMarketplaceEntryLogRecords,
  saveMarketplaceChecklistProgress,
  type MarketplaceEntryLogRecord,
} from "@/lib/marketplace-runtime";
import { getMarketplaceAuthorAction, type MarketplaceHostAction } from "@/lib/marketplace";
import { MARKETPLACE_MAX_ENTRY_LOG_ENTRIES } from "@/lib/marketplace-authoring";
import type {
  MarketplaceAuthoredManifest,
  MarketplaceEntryLogBlock,
  MarketplaceEntryLogField,
  MarketplaceQuizGame,
} from "@/lib/marketplace-authoring";

type MarketplaceManifestViewProps = {
  manifest: MarketplaceAuthoredManifest;
  preview?: boolean;
  immersive?: boolean;
  canRunActions?: boolean;
  allowedActionIds?: readonly string[];
  pendingActionId?: string | null;
  onAction?: (actionId: string) => void;
  onRequestPermission?: (actionId: string) => void;
  localStorageScope?: string;
  checklistStorageScope?: string;
};

export function MarketplaceManifestView({
  manifest,
  preview = false,
  immersive = false,
  canRunActions = false,
  allowedActionIds,
  pendingActionId = null,
  onAction,
  onRequestPermission,
  localStorageScope,
  checklistStorageScope,
}: MarketplaceManifestViewProps) {
  const storageScope = localStorageScope ?? checklistStorageScope;
  return (
    <section
      aria-label={preview ? `Vorschau: ${manifest.name}` : `App-Inhalt: ${manifest.name}`}
      className="mt-5 w-full min-w-0 space-y-4 bg-background py-2"
    >
      {manifest.blocks.map((block, index) => {
        if (block.type === "heading") {
          if (immersive && index === 0 && block.text.trim() === manifest.name.trim()) return null;
          return (
            <h3
              key={`heading-${index}`}
              className="px-1 text-base font-semibold leading-snug sm:text-lg"
            >
              {block.text}
            </h3>
          );
        }
        if (block.type === "paragraph") {
          return (
            <p
              key={`paragraph-${index}`}
              className="whitespace-pre-wrap break-words px-1 text-sm leading-relaxed text-muted-foreground"
            >
              {block.text}
            </p>
          );
        }
        if (block.type === "list") {
          return (
            <ul
              key={`list-${index}`}
              className="grid list-none gap-2 text-sm leading-relaxed sm:grid-cols-2"
            >
              {block.items.map((item, itemIndex) => (
                <li
                  key={`list-${index}-item-${itemIndex}`}
                  className="relative min-w-0 break-words rounded-xl bg-card px-3 py-2.5 pl-8 before:absolute before:left-3 before:top-[1.1rem] before:h-1.5 before:w-1.5 before:rounded-full before:bg-primary"
                >
                  {item}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === "stats") {
          return (
            <dl key={`stats-${index}`} className="grid grid-cols-2 gap-2">
              {block.items.map((item, itemIndex) => (
                <div
                  key={`stats-${index}-item-${itemIndex}`}
                  className="min-w-0 rounded-2xl bg-card px-4 py-3"
                >
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 break-words text-sm font-bold">{item.value}</dd>
                </div>
              ))}
            </dl>
          );
        }
        if (block.type === "checklist") {
          return (
            <MarketplaceChecklistView
              key={`checklist-${index}`}
              title={block.title}
              items={block.items}
              storageScope={storageScope}
              blockIndex={index}
              quietTest={immersive && preview}
              hideTitle={immersive && index === 0 && block.title.trim() === manifest.name.trim()}
            />
          );
        }
        if (block.type === "memory-game")
          return <MarketplaceMemoryGame key={JSON.stringify(block)} block={block} />;
        if (block.type === "reflex-game")
          return <MarketplaceReflexGame key={JSON.stringify(block)} block={block} />;
        if (block.type === "connect-game")
          return <MarketplaceConnectGame key={JSON.stringify(block)} block={block} />;
        if (block.type === "maze-game")
          return <MarketplaceMazeGame key={JSON.stringify(block)} block={block} />;
        if (block.type === "calculator")
          return <MarketplaceCalculator key={JSON.stringify(block)} block={block} />;
        if (block.type === "timer") {
          return (
            <MarketplaceTimerView
              key={`timer-${index}-${block.title}-${block.seconds}`}
              title={block.title}
              seconds={block.seconds}
            />
          );
        }
        if (block.type === "entry-log") {
          return (
            <MarketplaceEntryLogView
              key={`entry-log-${index}`}
              block={block}
              storageScope={storageScope}
              blockIndex={index}
              quietTest={immersive && preview}
              hideTitle={immersive && index === 0 && block.title.trim() === manifest.name.trim()}
            />
          );
        }
        if (block.type === "divider") {
          return <hr key={`divider-${index}`} className="border-border/60" />;
        }
        const registered = getMarketplaceAuthorAction(block.actionId);
        const hostAction: MarketplaceHostAction | null = registered?.action ?? null;
        const needsPermission =
          allowedActionIds !== undefined && !allowedActionIds.includes(block.actionId);
        return (
          <div key={`action-${index}`}>
            <button
              type="button"
              disabled={
                preview ||
                !canRunActions ||
                !hostAction ||
                !onAction ||
                (needsPermission && !onRequestPermission) ||
                pendingActionId !== null
              }
              onClick={() =>
                needsPermission ? onRequestPermission?.(block.actionId) : onAction?.(block.actionId)
              }
              className="flex min-h-16 w-full items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/70 px-4 py-3 text-left transition hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="min-w-0">
                <span className="block break-words text-sm font-semibold">
                  {pendingActionId === block.actionId ? "Wird geöffnet …" : block.label}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {preview
                    ? immersive
                      ? "Nach Installation nutzbar"
                      : "Vorschau · nach Installation nutzbar"
                    : needsPermission
                      ? "Nicht freigegeben · Zugriff auswählen"
                      : registered?.label}
                </span>
              </span>
              <span aria-hidden="true" className="shrink-0 text-lg text-primary">
                {needsPermission ? "+" : "↗"}
              </span>
            </button>
          </div>
        );
      })}
      {manifest.game && (
        <MarketplaceQuizGameView
          key={JSON.stringify(manifest.game)}
          game={manifest.game}
          immersive={immersive}
          hideTitle={immersive && manifest.game.title.trim() === manifest.name.trim()}
        />
      )}
    </section>
  );
}

function MarketplaceChecklistView({
  title,
  items,
  storageScope,
  blockIndex,
  quietTest = false,
  hideTitle = false,
}: {
  title: string;
  items: readonly string[];
  storageScope?: string;
  blockIndex: number;
  quietTest?: boolean;
  hideTitle?: boolean;
}) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [loadedFromStorage, setLoadedFromStorage] = useState(false);
  const [storageError, setStorageError] = useState("");
  const contentSignature = marketplaceChecklistContentSignature(title, items);
  const contentScope = storageScope ? `${storageScope}:${contentSignature}` : null;

  useEffect(() => {
    if (!storageScope) {
      setChecked({});
      setLoadedScope(null);
      setLoadedFromStorage(false);
      setStorageError("");
      return;
    }
    setLoadedScope(null);
    setLoadedFromStorage(false);
    setStorageError("");
    try {
      const progress = loadMarketplaceChecklistProgress(
        window.localStorage,
        storageScope,
        blockIndex,
        items.length,
        contentSignature,
      );
      setChecked(Object.fromEntries(progress.map((value, index) => [index, value])));
      setLoadedFromStorage(true);
    } catch {
      setChecked({});
      setStorageError(
        "Der gespeicherte Abhakstand konnte nicht geladen werden. Änderungen bleiben nur erhalten, solange diese Ansicht geöffnet ist.",
      );
    }
    setLoadedScope(contentScope);
  }, [storageScope, blockIndex, items.length, contentSignature, contentScope]);

  useEffect(() => {
    if (!storageScope || loadedScope !== contentScope || !loadedFromStorage) return;
    try {
      saveMarketplaceChecklistProgress(
        window.localStorage,
        storageScope,
        blockIndex,
        items.map((_, index) => Boolean(checked[index])),
        contentSignature,
      );
      setStorageError("");
    } catch {
      setStorageError(
        "Dein Abhakstand konnte nicht gespeichert werden. Änderungen bleiben nur erhalten, solange diese Ansicht geöffnet ist.",
      );
    }
  }, [
    checked,
    loadedScope,
    loadedFromStorage,
    storageScope,
    blockIndex,
    items,
    contentSignature,
    contentScope,
  ]);
  const done = items.filter((_, itemIndex) => checked[itemIndex]).length;
  const storageNotice = !storageScope
    ? "Der Abhakstand dieser Vorschau wird nicht gespeichert."
    : loadedScope !== contentScope
      ? "Dein Abhakstand wird auf diesem Gerät geladen."
      : storageError ||
        "Dein Abhakstand wird auf diesem Gerät gespeichert und nicht mit deinem Alo-Konto synchronisiert.";
  const storageNoticeHasError = Boolean(
    storageScope && loadedScope === contentScope && storageError,
  );

  return (
    <section aria-label={title} className="w-full min-w-0 rounded-2xl bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <h4 className={hideTitle ? "sr-only" : "text-sm font-bold"}>{title}</h4>
        <span className="text-[10px] text-muted-foreground" role="status" aria-live="polite">
          {done} von {items.length} erledigt
        </span>
      </div>
      <ul className="mt-2 space-y-1">
        {items.map((item, itemIndex) => (
          <li key={`checklist-${itemIndex}`}>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-1 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 shrink-0 accent-primary"
                checked={Boolean(checked[itemIndex])}
                onChange={(event) =>
                  setChecked((current) => ({
                    ...current,
                    [itemIndex]: event.target.checked,
                  }))
                }
              />
              <span
                className={
                  checked[itemIndex]
                    ? "min-w-0 break-words line-through opacity-60"
                    : "min-w-0 break-words"
                }
              >
                {item}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {(!quietTest || storageScope) && (
        <p
          className={`mt-1 text-[10px] ${
            storageNoticeHasError ? "text-destructive" : "text-muted-foreground"
          }`}
          role="status"
          aria-live="polite"
        >
          {storageNotice}
        </p>
      )}
    </section>
  );
}

function MarketplaceEntryLogView({
  block,
  storageScope,
  blockIndex,
  quietTest = false,
  hideTitle = false,
}: {
  block: MarketplaceEntryLogBlock;
  storageScope?: string;
  blockIndex: number;
  quietTest?: boolean;
  hideTitle?: boolean;
}) {
  const [records, setRecords] = useState<readonly MarketplaceEntryLogRecord[]>([]);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const [loadedFromStorage, setLoadedFromStorage] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const contentSignature = marketplaceChecklistContentSignature(
    block.title,
    block.fields.map((field) => JSON.stringify(field)),
  );
  const contentScope = storageScope ? `${storageScope}:${contentSignature}` : null;
  const ready = !storageScope || (loadedScope === contentScope && loadedFromStorage);
  const visibleRecords = ready ? records : [];
  const full = visibleRecords.length >= MARKETPLACE_MAX_ENTRY_LOG_ENTRIES;

  useEffect(() => {
    if (!storageScope) {
      setRecords([]);
      setLoadedScope(null);
      setLoadedFromStorage(false);
      setError("");
      setStorageError("");
      return;
    }
    setLoadedScope(null);
    setLoadedFromStorage(false);
    setStorageError("");
    try {
      setRecords(
        loadMarketplaceEntryLogRecords(window.localStorage, storageScope, blockIndex, block.fields),
      );
      setLoadedFromStorage(true);
    } catch {
      setRecords([]);
      setStorageError(
        "Vorhandene Einträge konnten nicht sicher geladen werden. Speichern ist gesperrt, damit sie nicht überschrieben werden. Öffne die App erneut, um es noch einmal zu versuchen.",
      );
    }
    setError("");
    setLoadedScope(contentScope);
  }, [storageScope, blockIndex, block.fields, contentScope]);

  const saveNext = (next: readonly MarketplaceEntryLogRecord[]) => {
    if (storageScope && !ready) return false;
    if (storageScope) {
      try {
        saveMarketplaceEntryLogRecords(
          window.localStorage,
          storageScope,
          blockIndex,
          block.fields,
          next,
        );
      } catch (cause) {
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : "Der Eintrag konnte nicht auf diesem Gerät gespeichert werden.",
        );
        return false;
      }
    }
    setRecords(next);
    setError("");
    return true;
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!ready) return;
    if (full) {
      setError(
        `Maximal ${MARKETPLACE_MAX_ENTRY_LOG_ENTRIES} Einträge. Lösche zuerst einen älteren Eintrag.`,
      );
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const values = block.fields.map((_, index) =>
        String(formData.get(`entry-field-${index}`) ?? ""),
      );
      const next = [{ createdAt: new Date().toISOString(), values }, ...visibleRecords];
      if (saveNext(next)) form.reset();
    } catch (cause) {
      setError(
        cause instanceof Error && cause.message
          ? cause.message
          : "Bitte prüfe deine Eingaben und versuche es erneut.",
      );
    }
  };

  const removeEntry = (entryIndex: number) => {
    if (!ready) return;
    saveNext(visibleRecords.filter((_, index) => index !== entryIndex));
  };

  return (
    <section
      aria-label={block.title}
      className="w-full min-w-0 space-y-4 rounded-2xl bg-card p-4 sm:p-5"
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className={hideTitle ? "sr-only" : "text-sm font-bold"}>{block.title}</h4>
          <p className="mt-1 text-xs text-muted-foreground" role="status" aria-live="polite">
            {storageScope
              ? ready
                ? `${visibleRecords.length} von ${MARKETPLACE_MAX_ENTRY_LOG_ENTRIES} Einträgen · nur auf diesem Gerät`
                : storageError
                  ? "Speichern gesperrt"
                  : "Gespeicherte Einträge werden geladen …"
              : quietTest
                ? `${visibleRecords.length} von ${MARKETPLACE_MAX_ENTRY_LOG_ENTRIES} Einträgen`
                : "Vorschau · neue Einträge werden nicht gespeichert"}
          </p>
        </div>
      </header>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={submit}>
        {block.fields.map((field, index) => (
          <label key={`${field.type}-${index}`} className="grid gap-1.5 text-xs font-medium">
            <span>
              {field.label}
              {field.type === "number" && field.unit ? ` (${field.unit})` : ""}
            </span>
            <input
              name={`entry-field-${index}`}
              type={field.type}
              required
              maxLength={field.type === "text" ? 160 : undefined}
              step={field.type === "number" ? "any" : undefined}
              placeholder={field.type === "text" ? field.placeholder : undefined}
              className="min-h-11 min-w-0 rounded-xl border border-border/70 bg-card/70 px-3 text-sm shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            />
          </label>
        ))}
        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            disabled={!ready || full}
            className="min-h-11 w-full rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {block.submitLabel}
          </button>
        </div>
      </form>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-xs"
        >
          {error}
        </p>
      )}
      <div className="space-y-2">
        {storageScope && !ready ? (
          <p
            className={`text-xs ${storageError ? "rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive" : "text-muted-foreground"}`}
            role={storageError ? "alert" : "status"}
            aria-live={storageError ? "assertive" : "polite"}
          >
            {storageError || "Gespeicherte Einträge werden geladen …"}
          </p>
        ) : visibleRecords.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-center text-xs text-muted-foreground">
            Noch keine Einträge. Füge deinen ersten hinzu.
          </p>
        ) : (
          <ul className="space-y-2">
            {visibleRecords.map((record, entryIndex) => (
              <li
                key={`${record.createdAt}-${entryIndex}`}
                className="rounded-2xl border border-border/60 bg-card/65 p-4 shadow-sm backdrop-blur-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <time className="text-[10px] text-muted-foreground" dateTime={record.createdAt}>
                    {new Date(record.createdAt).toLocaleString("de-DE", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => removeEntry(entryIndex)}
                    aria-label={`Eintrag vom ${new Date(record.createdAt).toLocaleDateString("de-DE")} löschen`}
                    className="min-h-10 rounded-lg px-2 text-xs font-semibold text-muted-foreground underline underline-offset-4 transition hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                  >
                    Löschen
                  </button>
                </div>
                <dl className="mt-2 grid gap-1.5 sm:grid-cols-2">
                  {block.fields.map((field, fieldIndex) => (
                    <div key={`${field.label}-${fieldIndex}`} className="min-w-0">
                      <dt className="text-[10px] text-muted-foreground">{field.label}</dt>
                      <dd className="break-words text-sm font-medium">
                        {formatMarketplaceEntryLogValue(field, record.values[fieldIndex])}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </div>
      {(!quietTest || storageScope) && (
        <p className="text-[10px] leading-relaxed text-muted-foreground">
          {storageScope
            ? "Diese Einträge bleiben in Alo auf diesem Gerät. Sie werden weder mit deinem Konto synchronisiert noch an Mira oder einen Server gesendet. Du kannst jeden Eintrag einzeln löschen."
            : "Diese Vorschau speichert deine Eingaben nur vorübergehend, bis du sie schließt."}
        </p>
      )}
    </section>
  );
}

function formatMarketplaceEntryLogValue(field: MarketplaceEntryLogField, value: string) {
  if (field.type === "date") {
    return new Date(`${value}T00:00:00`).toLocaleDateString("de-DE");
  }
  if (field.type === "number" && field.unit) return `${value} ${field.unit}`;
  return value;
}

function MarketplaceQuizGameView({
  game,
  immersive = false,
  hideTitle = false,
}: {
  game: MarketplaceQuizGame;
  immersive?: boolean;
  hideTitle?: boolean;
}) {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const answeredCount = Object.keys(answers).length;
  const finished = answeredCount === game.questions.length;
  const score = game.questions.reduce(
    (total, question, index) => total + Number(answers[index] === question.correctIndex),
    0,
  );

  return (
    <section
      aria-label={`Spiel: ${game.title}`}
      className={
        immersive
          ? "space-y-5 rounded-3xl bg-card p-4 sm:p-6"
          : "space-y-4 rounded-xl border border-primary/25 bg-primary/5 p-4"
      }
    >
      <header>
        <h3 className={hideTitle ? "sr-only" : "text-base font-bold"}>{game.title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{game.instructions}</p>
      </header>
      {immersive && (
        <div className="space-y-2" aria-label="Spielfortschritt">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Frage {currentQuestion + 1} von {game.questions.length}
            </span>
            <span>
              {score} {score === 1 ? "Punkt" : "Punkte"}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Beantwortete Fragen"
            aria-valuemin={0}
            aria-valuemax={game.questions.length}
            aria-valuenow={answeredCount}
            className="h-1.5 overflow-hidden rounded-full bg-secondary"
          >
            <div
              className="h-full rounded-full bg-foreground transition-[width] motion-reduce:transition-none"
              style={{
                width: `${(100 * answeredCount) / game.questions.length}%`,
              }}
            />
          </div>
        </div>
      )}
      <div className="space-y-4">
        {game.questions.map((question, questionIndex) => {
          if (immersive && questionIndex !== currentQuestion) return null;
          const selectedIndex = answers[questionIndex];
          const answered = selectedIndex !== undefined;
          return (
            <fieldset
              key={`question-${questionIndex}`}
              className={
                immersive
                  ? "min-w-0 space-y-3"
                  : "space-y-2 rounded-lg border border-border/70 bg-background/70 p-3"
              }
            >
              <legend
                className={
                  immersive
                    ? "pb-3 text-lg font-semibold leading-snug"
                    : "px-1 text-sm font-semibold leading-relaxed"
                }
              >
                {questionIndex + 1}. {question.prompt}
              </legend>
              <div className="grid gap-2">
                {question.choices.map((choice, choiceIndex) => {
                  const isCorrect = answered && choiceIndex === question.correctIndex;
                  const isSelectedWrong = answered && choiceIndex === selectedIndex && !isCorrect;
                  return (
                    <button
                      key={`choice-${choiceIndex}`}
                      type="button"
                      aria-disabled={answered}
                      aria-pressed={selectedIndex === choiceIndex}
                      onClick={() =>
                        setAnswers((current) =>
                          current[questionIndex] !== undefined
                            ? current
                            : { ...current, [questionIndex]: choiceIndex },
                        )
                      }
                      className={`min-h-11 rounded-lg border px-3 py-2 text-left text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${isCorrect ? "border-primary bg-primary/10 text-foreground" : isSelectedWrong ? "border-destructive bg-destructive/5 text-foreground" : answered ? "border-border bg-background cursor-default" : "border-border bg-background hover:border-primary/50"}`}
                    >
                      {choice}
                    </button>
                  );
                })}
              </div>
              <p
                className="text-xs leading-relaxed text-muted-foreground"
                role="status"
                aria-live="polite"
                aria-atomic="true"
              >
                {answered && (
                  <>
                    {selectedIndex === question.correctIndex ? "Richtig." : "Nicht ganz."}{" "}
                    {question.explanation}
                  </>
                )}
              </p>
            </fieldset>
          );
        })}
      </div>
      {immersive && !finished && (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={currentQuestion === 0}
            onClick={() => setCurrentQuestion((index) => Math.max(0, index - 1))}
            className="min-h-11 rounded-full bg-secondary px-5 text-sm font-medium disabled:opacity-40"
          >
            Zurück
          </button>
          <button
            type="button"
            disabled={
              answers[currentQuestion] === undefined ||
              currentQuestion === game.questions.length - 1
            }
            onClick={() =>
              setCurrentQuestion((index) => Math.min(game.questions.length - 1, index + 1))
            }
            className="min-h-11 flex-1 rounded-full bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-40"
          >
            Weiter
          </button>
        </div>
      )}
      <p className="text-xs font-semibold text-muted-foreground" role="status" aria-live="polite">
        {finished
          ? `Ergebnis: ${score} von ${game.questions.length} richtig.`
          : `Beantwortet: ${answeredCount} von ${game.questions.length}`}
      </p>
      {finished && (
        <section className="space-y-2 rounded-lg border border-primary/25 bg-background/70 p-3">
          <h4 className="text-sm font-bold">Runde beendet</h4>
          <p className="text-sm leading-relaxed">{game.completionMessage}</p>
          <button
            type="button"
            onClick={() => {
              setAnswers({});
              setCurrentQuestion(0);
            }}
            className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Noch einmal spielen
          </button>
        </section>
      )}
    </section>
  );
}
