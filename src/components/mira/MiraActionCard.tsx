import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  Bell,
  CalendarDays,
  Check,
  CircleCheck,
  Compass,
  Dumbbell,
  FileText,
  GraduationCap,
  HeartPulse,
  Hourglass,
  Layers,
  Repeat,
  ShoppingBasket,
  StickyNote,
  Undo2,
  WalletCards,
  Wrench,
} from "lucide-react";
import { isStudio } from "@/lib/studio";
import { openMiraCatalogueTool } from "@/lib/mira-tool-access";
import { flyToDock, waveOver } from "@/lib/alo-alive";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import { feedbackLose, feedbackSuccess } from "@/lib/feedback";
import {
  validateMiraActionCard,
  type MiraActionCard as Action,
  type MiraSavableCard,
  type MiraToolActionCard,
  type MiraWorkoutActionCard,
} from "@/lib/mira-action-cards";
import { miraTourStepCountLabel } from "@/lib/mira-action-display";
import { confirmMiraAction, miraActionCardKey } from "@/lib/mira-action-confirmation";
import { viewMiraAction, type MiraActionView, type MiraPlace } from "@/lib/mira-action-view";
import {
  confirmedMiraCard,
  MIRA_ACTIVITY_EVENT,
  recordMiraActivity,
  undoMiraActivity,
  type MiraActivityEntry,
} from "@/lib/mira-activity-log";
import { doMiraAction, type MiraStep } from "@/lib/mira-doing";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";
import { getTutorial } from "@/lib/tutorials";
import { MiraDayReportCard } from "./MiraDayReportCard";
import { MiraReminderCard } from "./MiraReminderCard";
import "./mira-card.css";

const ICONS = {
  task: CircleCheck,
  note: StickyNote,
  document: FileText,
  calendar: CalendarDays,
  reminder: Bell,
  health: HeartPulse,
  alarm: AlarmClock,
  routine: Repeat,
  workout: Dumbbell,
  bundle: Layers,
  shopping: ShoppingBasket,
  countdown: Hourglass,
  grade: GraduationCap,
  cards: WalletCards,
  tool: Wrench,
  tour: Compass,
};

/**
 * Renders the fixed confirmation card; saving happens only on an explicit click.
 * `place` names the spot in the chat, so a card that was confirmed stays confirmed.
 */
export function MiraActionCard({
  action,
  userId,
  place,
}: {
  action: unknown;
  userId: string;
  place?: string;
}) {
  const parsed = validateMiraActionCard(action);
  if (!parsed) return null;
  const key = miraActionCardKey(userId, parsed);
  if (parsed.type === "saveReminder" && parsed.mode === "change")
    return <MiraReminderCard key={key} action={parsed} userId={userId} />;
  if (parsed.type === "showDayReport")
    return <MiraDayReportCard key={key} action={parsed} userId={userId} />;
  if (parsed.type === "startTour")
    return <MiraTourCard key={key} tutorialId={parsed.tutorialId} userId={userId} />;
  if (parsed.type === "startWorkout") return <MiraWorkoutCard key={key} parsed={parsed} />;
  if (parsed.type === "openTool") return <MiraToolCard key={key} parsed={parsed} userId={userId} />;
  const card = place && `${place}:${shortKey(key)}`;
  return <MiraSaveCard key={card || key} parsed={parsed} userId={userId} card={card} />;
}

function shortKey(text: string) {
  let hash = 0;
  for (const char of text) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
  return (hash >>> 0).toString(36);
}

/** One frame for everything Mira prepares: picture, what it is, numbers, then the choice. */
function Frame({
  icon,
  kind,
  title,
  values = [],
  details = [],
  done,
  children,
}: Pick<MiraActionView, "kind" | "title"> &
  Partial<Pick<MiraActionView, "values" | "details">> & {
    icon: keyof typeof ICONS;
    done?: boolean;
    children: ReactNode;
  }) {
  const Icon = ICONS[icon];
  return (
    <section
      className="mira-card"
      data-kind={icon}
      data-done={done || undefined}
      aria-label={`Mira-Vorschlag: ${kind}`}
    >
      <header>
        <span className="mira-card-picture" aria-hidden="true">
          <Icon />
          {done && <Check className="mira-card-check" />}
        </span>
        <div>
          <p>{kind}</p>
          <strong>{title}</strong>
        </div>
      </header>
      {values.length > 0 && (
        <dl>
          {values.map(({ value, label }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {details.map((line) => (
        <p key={line} className="mira-card-detail">
          {line}
        </p>
      ))}
      {children}
    </section>
  );
}

function OpenPlace({ place, userId }: { place: MiraPlace; userId: string }) {
  const navigate = useNavigate();
  const [epoch] = useState(getAloOwnerEpoch);
  if ("to" in place) return <Link to={place.to}>{place.label} öffnen</Link>;
  if ("tool" in place)
    return (
      <button
        type="button"
        aria-haspopup={isStudio(place.tool) ? undefined : "dialog"}
        onClick={() =>
          openMiraCatalogueTool(place.tool, userId, epoch, (studio) => {
            void navigate({ to: "/tools", search: { studio } });
          })
        }
      >
        {place.label} öffnen
      </button>
    );
  return (
    <button
      type="button"
      onClick={() =>
        window.dispatchEvent(
          new CustomEvent("alo-open-workspace", {
            cancelable: true,
            detail: { userId, tab: place.tab },
          }),
        )
      }
    >
      {place.label} öffnen
    </button>
  );
}

type Savable = Exclude<
  Action,
  { type: "startTour" | "showDayReport" | "startWorkout" | "openTool" }
>;

const labelOf = (card: MiraSavableCard) => {
  const { kind, title, values } = viewMiraAction(card);
  const said = card.type === "logHealth" || card.type === "setAlarm";
  const numbers = values.map(({ value, label }) => `${value} ${label}`).join(", ");
  return `${kind}: ${said && numbers ? numbers : title}`.slice(0, 120);
};

function MiraSaveCard({
  parsed,
  userId,
  card,
}: {
  parsed: Savable;
  userId: string;
  card?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const epoch = useRef(getAloOwnerEpoch());
  const gate = useRef<"ready" | "saving" | "saved">("ready");
  const [saved, setSaved] = useState<MiraActivityEntry | null>(() => {
    const before = card ? confirmedMiraCard(userId, card) : null;
    if (before) gate.current = "saved";
    return before;
  });
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [off, setOff] = useState<ReadonlySet<number>>(new Set());
  const view = viewMiraAction(parsed);
  const all = parsed.type === "bundle" ? parsed.actions : [parsed];
  const chosen = all.filter((_, index) => !off.has(index));

  // Taken back elsewhere, for example in Mira's log.
  useEffect(() => {
    if (!saved || !card) return;
    const check = () => {
      if (confirmedMiraCard(userId, card)) return;
      gate.current = "ready";
      setSaved(null);
    };
    window.addEventListener(MIRA_ACTIVITY_EVENT, check);
    return () => window.removeEventListener(MIRA_ACTIVITY_EVENT, check);
  }, [saved, card, userId]);

  const save = () => {
    let steps: MiraStep[] = [];
    let reason = "";
    const entry: MiraActivityEntry = {
      kind: "entry",
      label:
        chosen.length === 1
          ? labelOf(chosen[0])
          : `${chosen.length} Einträge: ${chosen.map((one) => viewMiraAction(one).kind).join(", ")}`.slice(
              0,
              120,
            ),
      at: new Date().toISOString(),
    };
    const result = confirmMiraAction(
      gate,
      () => {
        try {
          steps = doMiraAction(
            chosen.length === 1 ? chosen[0] : { type: "bundle", schemaVersion: 1, actions: chosen },
            userId,
            epoch.current,
          );
        } catch (error) {
          reason = error instanceof Error ? error.message : "";
          throw error;
        }
      },
      () => recordMiraActivity({ userId, ...entry, steps, card }),
    );
    if (result === "ignored") return;
    if (result === "error") {
      feedbackLose();
      setMessage({ text: reason || "Nicht gespeichert. Versuch es erneut.", error: true });
      return;
    }
    feedbackSuccess();
    const picture = root.current?.querySelector(".mira-card-picture");
    waveOver(
      root.current?.querySelector(".mira-card"),
      root.current?.querySelector(".mira-card-save"),
    );
    if (picture) flyToDock(picture, "to" in view.place ? view.place.to : undefined);
    setMessage(null);
    setSaved({ ...entry, steps, ...(card ? { card } : {}) });
  };
  const undo = () => {
    if (!saved) return;
    try {
      const kept = undoMiraActivity(userId, saved);
      gate.current = "ready";
      setSaved(null);
      setMessage({
        text: kept
          ? "Zurückgenommen. Was du seitdem geändert hast, bleibt."
          : "Zurückgenommen. Es ist alles wie vorher.",
      });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Das ging nicht.", error: true });
    }
  };

  return (
    <div ref={root}>
      <Frame {...view} done={!!saved}>
        {parsed.type === "bundle" && (
          <ul>
            {parsed.actions.map((one, index) => {
              const part = viewMiraAction(one);
              const Icon = ICONS[part.icon];
              return (
                <li key={index}>
                  <label htmlFor={`${id}-${index}`} data-off={off.has(index) || undefined}>
                    <Icon aria-hidden="true" />
                    <span>
                      <strong>
                        {part.values.length
                          ? part.values.map(({ value, label }) => `${value} ${label}`).join(" · ")
                          : part.title}
                      </strong>
                      <small>
                        {part.kind}
                        {part.values.length && one.type !== "logHealth" && one.type !== "setAlarm"
                          ? `: ${part.title}`
                          : ""}
                        {one.type === "createRoutine" ? `: ${part.details[0].split(":")[0]}` : ""}
                      </small>
                    </span>
                    <input
                      id={`${id}-${index}`}
                      type="checkbox"
                      checked={!off.has(index)}
                      disabled={!!saved}
                      onChange={() =>
                        setOff((before) => {
                          const next = new Set(before);
                          if (!next.delete(index)) next.add(index);
                          return next;
                        })
                      }
                    />
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mira-card-actions">
          {saved ? (
            <>
              <OpenPlace place={view.place} userId={userId} />
              {!!saved.steps?.length && (
                <button type="button" onClick={undo}>
                  <Undo2 aria-hidden="true" /> Rückgängig
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              className="mira-card-save"
              disabled={!chosen.length}
              onClick={save}
            >
              {parsed.type !== "bundle" || chosen.length === all.length
                ? view.save
                : chosen.length
                  ? `${chosen.length} speichern`
                  : "Nichts ausgewählt"}
            </button>
          )}
        </div>
        <p
          className="mira-card-status"
          role={message?.error ? "alert" : "status"}
          data-error={message?.error || undefined}
        >
          {saved && !message
            ? saved.steps && !saved.steps.length
              ? "Das war schon gespeichert."
              : parsed.type === "bundle"
                ? "Gespeichert."
                : `Gespeichert in: ${view.place.label}.`
            : message?.text}
        </p>
      </Frame>
    </div>
  );
}

function MiraToolCard({ parsed, userId }: { parsed: MiraToolActionCard; userId: string }) {
  const view = viewMiraAction(parsed);
  const navigate = useNavigate();
  const [epoch] = useState(getAloOwnerEpoch);
  return (
    <Frame {...view}>
      <div className="mira-card-actions">
        <button
          type="button"
          className="mira-card-save"
          aria-haspopup={isStudio(parsed.tool) ? undefined : "dialog"}
          onClick={() =>
            openMiraCatalogueTool(
              parsed.tool,
              userId,
              epoch,
              (studio) => void navigate({ to: "/tools", search: { studio } }),
              parsed.start,
            )
          }
        >
          {view.save}
        </button>
      </div>
    </Frame>
  );
}

function MiraWorkoutCard({ parsed }: { parsed: MiraWorkoutActionCard }) {
  const view = viewMiraAction(parsed);
  return (
    <Frame {...view}>
      <div className="mira-card-actions">
        <Link
          to="/workout/$exerciseId"
          params={{ exerciseId: parsed.exerciseId }}
          search={
            {
              sets: parsed.sets,
              reps: parsed.reps,
              rest_s: parsed.restSeconds,
              title: `${view.title} mit Mira`,
            } as never
          }
          className="mira-card-save"
        >
          {view.save}
        </Link>
      </div>
    </Frame>
  );
}

/** Tour-Karte: startet eine echte Alo-Tour nur nach ausdruecklichem Klick. */
function MiraTourCard({ tutorialId, userId }: { tutorialId: string; userId: string }) {
  const tutorial = getTutorial(tutorialId);
  const [started, setStarted] = useState(false);
  if (!tutorial) return null;
  const start = () => {
    if (started) return;
    try {
      window.dispatchEvent(
        new CustomEvent(MIRA_TUTORIAL_EVENT, {
          detail: { tutorialId: tutorial.id },
        }),
      );
      recordMiraActivity({ userId, kind: "tour", label: "Tour: " + tutorial.title });
      setStarted(true);
    } catch {
      /* Overlay nicht erreichbar; Touren koennen auch im Profil gestartet werden. */
    }
  };
  return (
    <Frame
      icon="tour"
      kind={`Tour, ${miraTourStepCountLabel(tutorial.steps.length)}`}
      title={tutorial.title}
      details={[tutorial.description]}
      done={started}
    >
      {!started && (
        <div className="mira-card-actions">
          <button type="button" className="mira-card-save" onClick={start}>
            Tour starten
          </button>
        </div>
      )}
      <p className="mira-card-status" role="status">
        {started && "Tour gestartet."}
      </p>
    </Frame>
  );
}
