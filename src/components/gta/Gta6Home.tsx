import { useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Car,
  Check,
  CloudSun,
  MoonStar,
  Plus,
  Sun,
  Sunset,
  TriangleAlert,
  Undo2,
  Wallet,
} from "lucide-react";
import { AloDisclosureSummary } from "@/components/alo/AloDisclosureSummary";
import { activeGta6MissableWarnings } from "@/lib/gta6-checklists";
import { formatGta6Date, formatGta6Money, parseGta6Amount } from "@/lib/gta6-catalog";
import { GTA6_GOAL_COUNT, GTA6_GOALS } from "@/lib/gta6-completion";
import {
  currentGta6Chapter,
  formatGta6Count,
  gta6GoalsDone,
  gta6GoalStep,
  gta6GoalValue,
  gta6StoryDone,
  gta6TrophiesDone,
  nearlyDoneGta6Goals,
  nextGta6Mission,
  setGta6Goal,
  toggleGta6StoryMission,
  whoLabel,
} from "@/lib/gta6-guide";
import { addGta6Money, type Gta6Progress, type Gta6Storage } from "@/lib/gta6-progress";
import { GTA6_STORY_TOTAL } from "@/lib/gta6-story";
import { GTA6_TROPHIES } from "@/lib/gta6-trophies";
import { Gta6Import } from "./Gta6Import";
import { LeonidaScene } from "./LeonidaScene";
import { SCENE_PHASES, scenePhase, type ScenePhase } from "./scene-phase";
import { ChapterBar, Meter } from "./gta6-parts";
import type { Gta6Mutate, Gta6SectionId } from "./gta6-sections";

type Gta6HomeProps = {
  progress: Gta6Progress;
  mutate: Gta6Mutate;
  onReset: () => void;
  storage: Gta6Storage | null;
};

const phases: Record<ScenePhase, { label: string; Icon: typeof Sun }> = {
  dawn: { label: "Morgen", Icon: CloudSun },
  day: { label: "Tag", Icon: Sun },
  sunset: { label: "Abend", Icon: Sunset },
  night: { label: "Nacht", Icon: MoonStar },
};
const vehicleGoal = GTA6_GOALS.find(({ id }) => id === "vehicles")!;

function ProgressRing({
  section,
  label,
  value,
  sub,
  ratio,
}: {
  section: Gta6SectionId;
  label: string;
  value: string;
  sub: string;
  ratio: number;
}) {
  const share = Math.max(0, Math.min(1, ratio));
  return (
    <Link
      to="/gta6"
      hash={section}
      activeOptions={{ includeHash: true }}
      className="gta-ring"
      aria-label={`${label}: ${value} ${sub}`}
    >
      <span
        className="gta-ring-dial"
        style={{ "--gta-ring-gap": 100 - share * 100 } as CSSProperties}
      >
        <svg viewBox="0 0 64 64" aria-hidden="true">
          <circle className="gta-ring-track" cx="32" cy="32" r="27" />
          {share > 0 && (
            <circle className="gta-ring-value" cx="32" cy="32" r="27" pathLength="100" />
          )}
        </svg>
        <strong>{value}</strong>
      </span>
      <span>{label}</span>
      <small>{sub}</small>
    </Link>
  );
}

function Hero({ progress, mutate }: Pick<Gta6HomeProps, "progress" | "mutate">) {
  const [phase, setPhase] = useState<ScenePhase>(() => scenePhase(new Date().getHours()));
  const [last, setLast] = useState<{ id: string; title: string } | null>(null);
  const next = nextGta6Mission(progress);
  const chapter = currentGta6Chapter(progress);
  const started = gta6StoryDone(progress) > 0;
  const following = SCENE_PHASES[(SCENE_PHASES.indexOf(phase) + 1) % SCENE_PHASES.length];
  const { label, Icon } = phases[phase];
  const undoable = last && progress.guide.missions.includes(last.id) ? last : null;

  return (
    <section className="gta-hero" data-phase={phase} aria-label="Deine nächste Mission">
      <LeonidaScene region={chapter.region} phase={phase} />
      <button
        type="button"
        className="gta-hero-phase"
        aria-label={`${label}, zu ${phases[following].label} wechseln`}
        onClick={() => setPhase(following)}
      >
        <Icon size={16} aria-hidden="true" />
        {label}
      </button>
      <div className="gta-hero-text">
        <p>
          {next ? `Kapitel ${chapter.number} · ${chapter.place}` : "Alle fünf Kapitel geschafft"}
        </p>
        <h2 key={next?.id}>{next ? next.title : "Story durchgespielt"}</h2>
        <p>{next ? `${whoLabel(next.who)} · ${next.where}` : "Jetzt fehlt nur noch der Rest."}</p>
        <div className="gta-actions">
          {next ? (
            <button
              type="button"
              className="gta-hero-done"
              onClick={() => {
                setLast(next);
                mutate((draft) => toggleGta6StoryMission(draft, next.id));
              }}
            >
              <Check size={18} strokeWidth={2.6} aria-hidden="true" /> Geschafft
            </button>
          ) : (
            <Link to="/gta6" hash="collections" className="gta-hero-done">
              Weiter zu 100 %
            </Link>
          )}
          {undoable ? (
            <button
              type="button"
              className="gta-hero-more"
              aria-label={`Rückgängig: ${undoable.title}`}
              onClick={() => {
                mutate((draft) => toggleGta6StoryMission(draft, undoable.id));
                setLast(null);
              }}
            >
              <Undo2 size={17} aria-hidden="true" /> Rückgängig
            </button>
          ) : (
            <Link to="/gta6" hash="missions" className="gta-hero-more">
              {started ? "Alle Missionen" : "Ich bin schon weiter"}
            </Link>
          )}
        </div>
        <span role="status" className="sr-only">
          {undoable ? `${undoable.title} abgehakt.` : ""}
        </span>
      </div>
    </section>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="gta-panel">
      <h2 className="gta-panel-title">{title}</h2>
      {children}
    </section>
  );
}

export function Gta6Home({ progress, mutate, onReset, storage }: Gta6HomeProps) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [booked, setBooked] = useState("");
  const [status, setStatus] = useState("");

  const story = gta6StoryDone(progress);
  const goals = gta6GoalsDone(progress);
  const trophies = gta6TrophiesDone(progress);
  const vehicles = gta6GoalValue(progress, vehicleGoal);
  const near = nearlyDoneGta6Goals(progress);
  const warnings = activeGta6MissableWarnings(progress);

  const bookMoney = (sign: 1 | -1) => {
    const value = parseGta6Amount(amount);
    if (!value) {
      setBooked("Bitte einen Betrag eingeben.");
      return;
    }
    mutate((draft) => addGta6Money(draft, sign * Math.abs(value), reason));
    setBooked(
      `${sign > 0 ? "Einnahme" : "Ausgabe"} von ${formatGta6Money(Math.abs(value))} gebucht.`,
    );
    setAmount("");
    setReason("");
  };

  const exportProgress = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(progress, null, 2));
      setStatus("Spielstand kopiert. Füge ihn auf dem anderen Gerät unter „Einfügen“ ein.");
    } catch {
      setStatus("Kopieren war nicht möglich. Erlaube Alo den Zugriff auf die Zwischenablage.");
    }
  };

  return (
    <div className="gta-stack">
      <Hero progress={progress} mutate={mutate} />
      <ChapterBar progress={progress} />
      <nav aria-label="Dein Fortschritt" className="gta-rings">
        <ProgressRing
          section="missions"
          label="Story"
          value={`${progress.storyPercent} %`}
          sub={`${story} von ${GTA6_STORY_TOTAL}`}
          ratio={progress.storyPercent / 100}
        />
        <ProgressRing
          section="collections"
          label="100 %"
          value={String(goals)}
          sub={`von ${GTA6_GOAL_COUNT} Punkten`}
          ratio={goals / GTA6_GOAL_COUNT}
        />
        <ProgressRing
          section="trophies"
          label="Trophäen"
          value={String(trophies)}
          sub={`von ${GTA6_TROPHIES.length}`}
          ratio={trophies / GTA6_TROPHIES.length}
        />
        <ProgressRing
          section="garage"
          label="Fahrzeuge"
          value={String(vehicles)}
          sub={`von ${vehicleGoal.target}`}
          ratio={vehicles / vehicleGoal.target}
        />
      </nav>

      <div className="gta-columns">
        <div>
          <Panel title="Gut zu wissen">
            <ul className="gta-notes">
              {warnings.map((warning) => (
                <li key={warning.id} data-warn={warning.id === "completion" ? undefined : ""}>
                  {warning.id === "completion" ? (
                    <Check size={18} aria-hidden="true" />
                  ) : (
                    <TriangleAlert size={18} aria-hidden="true" />
                  )}
                  <div>
                    <strong>{warning.title}</strong>
                    <p>{warning.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>

          <section aria-label="Geld und Garage" className="gta-panel gta-assets">
            <div>
              <Wallet size={19} aria-hidden="true" />
              <span>
                <small>Geld</small>
                <strong>{formatGta6Money(progress.money)}</strong>
              </span>
            </div>
            <Link to="/gta6" hash="garage">
              <Car size={19} aria-hidden="true" />
              <span>
                <small>Meine Garage</small>
                <strong>
                  {progress.garage.length === 1
                    ? "1 Fahrzeug"
                    : `${progress.garage.length} Fahrzeuge`}
                </strong>
              </span>
            </Link>
            <details className="gta-inner-fold">
              <AloDisclosureSummary title="Geld buchen" />
              <form
                className="gta-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  bookMoney(1);
                }}
              >
                <label className="sr-only" htmlFor="gta6-money-amount">
                  Betrag in Dollar
                </label>
                <input
                  id="gta6-money-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Betrag in $"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
                <label className="sr-only" htmlFor="gta6-money-reason">
                  Grund
                </label>
                <input
                  id="gta6-money-reason"
                  placeholder="Wofür? (optional)"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <div className="gta-actions">
                  <button type="submit" className="gta-secondary">
                    + Einnahme
                  </button>
                  <button type="button" className="gta-secondary" onClick={() => bookMoney(-1)}>
                    − Ausgabe
                  </button>
                </div>
              </form>
              <p role="status" className="gta-note">
                {booked}
              </p>
              {progress.moneyLog.length > 0 && (
                <ul className="gta-money-log">
                  {progress.moneyLog.slice(0, 5).map((entry, index) => (
                    <li key={`${entry.date}-${index}`}>
                      <span>
                        {entry.reason}
                        <small>{formatGta6Date(entry.date)}</small>
                      </span>
                      <strong data-sign={entry.amount >= 0 ? "plus" : "minus"}>
                        {entry.amount > 0 ? "+" : ""}
                        {formatGta6Money(entry.amount)}
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          </section>
        </div>
        <div>
          <Panel title="Fast geschafft">
            {near.length === 0 ? (
              <p className="gta-note">
                Zähle unter{" "}
                <Link to="/gta6" hash="collections">
                  100 %
                </Link>{" "}
                mit, dann steht hier, was dir am wenigsten fehlt.
              </p>
            ) : (
              <ul className="gta-near">
                {near.map(({ goal, value }) => {
                  const step = gta6GoalStep(goal);
                  return (
                    <li key={goal.id}>
                      <div>
                        <strong>{goal.label}</strong>
                        <small>
                          {formatGta6Count(goal, value)} von {formatGta6Count(goal, goal.target)}
                        </small>
                        <Meter value={value} max={goal.target} />
                      </div>
                      <button
                        type="button"
                        className="gta-icon-button"
                        aria-label={`${goal.label}: ${formatGta6Count(goal, step)} mehr`}
                        onClick={() => mutate((draft) => setGta6Goal(draft, goal.id, value + step))}
                      >
                        <Plus size={19} aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>

          <details className="gta-panel">
            <AloDisclosureSummary title="Spielstand verwalten" />
            <p className="gta-note">
              Liegt nur auf diesem Gerät. Zuletzt geändert am {formatGta6Date(progress.updatedAt)}.
            </p>
            <div className="gta-actions">
              <button type="button" onClick={() => void exportProgress()} className="gta-secondary">
                Spielstand kopieren
              </button>
              <button type="button" onClick={onReset} className="gta-secondary" data-danger="">
                Zurücksetzen
              </button>
            </div>
            <p role="status" className="gta-note">
              {status}
            </p>
            <Gta6Import storage={storage} progress={progress} mutate={mutate} />
          </details>
        </div>
      </div>
    </div>
  );
}
