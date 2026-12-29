import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AloFilm } from "@/components/film/AloFilm";
import { FeatureIntro } from "@/components/film/FeatureIntro";
import { FirstSteps } from "@/components/tutorial/FirstSteps";
import { ALO_FILM_EVENT, filmSeen, markFilmSeen } from "@/lib/alo-film";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";
import {
  advanceTutorial,
  completeTutorial,
  EMPTY_TUTORIAL_STATE,
  getTutorial,
  loadTutorialState,
  MAIN_TUTORIAL,
  MAIN_TUTORIAL_ID,
  saveTutorialState,
  shouldAutoStartMainTour,
  startTutorial,
  type TutorialActiveRun,
  type TutorialState,
  type TutorialStep,
} from "@/lib/tutorials";

const CARD_WIDTH = 384;
const CARD_HEIGHT_ESTIMATE = 320;
const EDGE_PADDING = 12;

function readState(userId: string): TutorialState {
  try {
    return loadTutorialState(window.localStorage, userId);
  } catch {
    return EMPTY_TUTORIAL_STATE;
  }
}

function persistState(userId: string, state: TutorialState): void {
  try {
    saveTutorialState(window.localStorage, userId, state);
  } catch {
    /* run continues without persistence */
  }
}

function visibleTarget(selector: string) {
  return [...document.querySelectorAll<HTMLElement>(selector)].find(
    (node) => node.getClientRects().length && getComputedStyle(node).visibility === "visible",
  );
}

export function TutorialOverlay(props: { userId: string; autoStart?: boolean }) {
  return <AccountTour key={props.userId} {...props} />;
}

function AccountTour({ userId, autoStart = false }: { userId: string; autoStart?: boolean }) {
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [run, setRun] = useState<TutorialActiveRun | null>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [mounted, setMounted] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [film, setFilm] = useState(false);
  const runRef = useRef<TutorialActiveRun | null>(null);
  useLayoutEffect(() => {
    runRef.current = run;
  }, [run]);
  const cardRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  const finishRun = useCallback(() => {
    previousFocus.current?.focus();
  }, []);

  const advance = useCallback(() => {
    const current = runRef.current;
    if (!current) return;
    const next = advanceTutorial({ ...readState(userId), active: current }, current.id);
    persistState(userId, next);
    setRect(null);
    if (!next.active) {
      setRun(null);
      finishRun();
      return;
    }
    setRun(next.active);
  }, [userId, finishRun]);

  const skip = useCallback(() => {
    const current = runRef.current;
    if (!current) return;
    const next = completeTutorial(readState(userId), current.id);
    persistState(userId, next);
    setRun(null);
    setRect(null);
    finishRun();
  }, [userId, finishRun]);

  useEffect(() => {
    if (!userId) return;
    const state = readState(userId);
    if (state.active) {
      setRun(state.active);
      return;
    }
    if (!autoStart) return;
    if (window.location.pathname !== MAIN_TUTORIAL.route) return;
    if (!shouldAutoStartMainTour(state, window.localStorage, userId)) return;
    setWelcome(true);
    // Whoever saw the film before signing in goes on with the first steps right away.
    if (!filmSeen(window.localStorage)) setFilm(true);
  }, [userId, autoStart]);

  useEffect(() => {
    const show = () => !runRef.current && setFilm(true);
    window.addEventListener(ALO_FILM_EVENT, show);
    return () => window.removeEventListener(ALO_FILM_EVENT, show);
  }, []);

  // Profil und Mira teilen eine Startsperre pro Konto und Mount.
  useLayoutEffect(() => {
    let disposed = false;
    let pending = false;
    if (!userId) return;
    const onStartRequest = async (event: Event) => {
      const detail = (event as CustomEvent).detail as { tutorialId?: unknown } | undefined;
      const tutorialId = typeof detail?.tutorialId === "string" ? detail.tutorialId : null;
      if (!tutorialId || runRef.current) return;
      const target = getTutorial(tutorialId);
      if (!target || pending) return;
      pending = true;
      try {
        if (window.location.pathname !== target.route) {
          await navigate({ to: target.route as never });
        }
        if (disposed || runRef.current || window.location.pathname !== target.route) return;
        const next = startTutorial(readState(userId), tutorialId);
        runRef.current = next.active;
        persistState(userId, next);
        setRun(next.active);
      } catch {
        // Navigation failed. Leave progress untouched and allow a retry.
      } finally {
        pending = false;
      }
    };
    window.addEventListener(MIRA_TUTORIAL_EVENT, onStartRequest);
    return () => {
      disposed = true;
      window.removeEventListener(MIRA_TUTORIAL_EVENT, onStartRequest);
    };
  }, [userId, navigate]);

  const tutorial = run ? getTutorial(run.id) : null;
  const step: TutorialStep | undefined = tutorial && run ? tutorial.steps[run.step] : undefined;
  const hasRun = run !== null;
  const runId = run?.id ?? null;
  const stepNumber = run?.step ?? null;
  const stepSelector = step?.selector ?? null;
  const stepInteraction = step?.requireInteraction === true;

  useEffect(() => {
    if (!hasRun) return;
    previousFocus.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => {
      setMounted(true);
      cardRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [hasRun]);

  useEffect(() => {
    if (!hasRun) return;
    if (cardRef.current) cardRef.current.scrollTop = 0;
    const selector = stepSelector;
    const measure = () => {
      if (!selector) {
        setRect(null);
        return;
      }
      const element = visibleTarget(selector);
      if (!element) {
        setRect(null);
        return;
      }
      setRect(element.getBoundingClientRect());
    };
    if (selector) {
      const element = visibleTarget(selector);
      element?.scrollIntoView({ block: "center" });
    }
    measure();
    const frame = requestAnimationFrame(measure);
    const remeasure = () => measure();
    window.addEventListener("scroll", remeasure, true);
    window.addEventListener("resize", remeasure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", remeasure, true);
      window.removeEventListener("resize", remeasure);
    };
  }, [pathname, hasRun, runId, stepNumber, stepSelector]);

  useEffect(() => {
    if (!hasRun || !stepInteraction || !stepSelector) return;
    const target = visibleTarget(stepSelector);
    if (!target) return;
    const onClick = () => advance();
    target.addEventListener("click", onClick, { capture: true, once: true });
    return () => target.removeEventListener("click", onClick, { capture: true });
  }, [pathname, hasRun, runId, stepNumber, stepSelector, stepInteraction, advance]);

  useEffect(() => {
    if (!hasRun) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        skip();
        return;
      }
      if (event.key !== "Tab" || !cardRef.current) return;
      const buttons = [
        ...cardRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), summary"),
      ];
      if (!buttons.length) return;
      if (event.shiftKey && document.activeElement === buttons[0]) {
        event.preventDefault();
        buttons.at(-1)?.focus();
      } else if (!event.shiftKey && document.activeElement === buttons.at(-1)) {
        event.preventDefault();
        buttons[0]?.focus();
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [hasRun, skip]);

  if (film)
    return (
      <AloFilm
        doneLabel={welcome ? "Los geht’s" : "Fertig"}
        onDone={() => {
          markFilmSeen(window.localStorage);
          setFilm(false);
        }}
      />
    );
  if (welcome && !run && userId)
    return (
      <FirstSteps
        userId={userId}
        onDone={() => {
          persistState(userId, completeTutorial(readState(userId), MAIN_TUTORIAL_ID));
          setWelcome(false);
        }}
        onTour={() => {
          const next = startTutorial(readState(userId), MAIN_TUTORIAL_ID);
          persistState(userId, next);
          setWelcome(false);
          setRun(next.active);
        }}
      />
    );
  if (!userId) return null;
  if (!run || !tutorial || !step) return <FeatureIntro userId={userId} pathname={pathname} />;

  const total = tutorial.steps.length;
  const spotlighted = rect !== null;
  const interactive = step.requireInteraction === true && spotlighted;

  const cardStyle: React.CSSProperties = (() => {
    if (!rect) {
      return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
    }
    const left =
      window.innerWidth <= 420
        ? 0
        : Math.min(
            Math.max(EDGE_PADDING, rect.left + rect.width / 2 - CARD_WIDTH / 2),
            Math.max(EDGE_PADDING, window.innerWidth - CARD_WIDTH - EDGE_PADDING),
          );
    const below = Math.max(EDGE_PADDING, rect.bottom + EDGE_PADDING);
    const roomBelow = window.innerHeight - below - EDGE_PADDING;
    const roomAbove = Math.min(rect.top, window.innerHeight) - 2 * EDGE_PADDING;
    if (Math.max(roomBelow, roomAbove) < 120) {
      return { bottom: EDGE_PADDING, left, maxHeight: "45dvh" };
    }
    if (roomBelow >= CARD_HEIGHT_ESTIMATE || roomBelow >= roomAbove) {
      return { top: below, left, maxHeight: roomBelow };
    }
    return {
      bottom: window.innerHeight - roomAbove - EDGE_PADDING,
      left,
      maxHeight: roomAbove,
    };
  })();

  return (
    <div
      className="studio-tour"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-overlay-title"
    >
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[99] rounded-2xl ring-2 ring-primary transition-opacity duration-200"
          style={{
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            boxShadow: "0 0 0 9999px rgba(0, 0, 0, 0.65)",
          }}
        />
      )}
      {!interactive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[98]"
          style={{ background: spotlighted ? undefined : "rgb(0 0 0 / 65%)" }}
        />
      )}
      <div
        ref={cardRef}
        tabIndex={-1}
        style={cardStyle}
        className={`studio-tour-card fixed z-[100] w-full max-w-sm rounded-3xl border border-border bg-card/95 p-5 shadow-2xl outline-none backdrop-blur-2xl transition-opacity duration-200 ${
          mounted ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            Alo · Schritt {run.step + 1} von {total}
          </span>
          <button
            type="button"
            onClick={skip}
            className="rounded-lg px-1 py-2 text-sm text-muted-foreground hover:text-foreground"
          >
            Überspringen
          </button>
        </div>
        <div role="status" aria-live="polite" className="mt-3 flex flex-col items-start">
          {interactive && (
            <span className="mb-3 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">
              Jetzt du
            </span>
          )}
          <h2 id="tutorial-overlay-title" className="text-xl font-semibold tracking-tight">
            {step.title}
          </h2>
          <p className="mt-2 text-[15px] leading-6 text-muted-foreground">{step.text}</p>
          {step.detail && (
            <details key={step.id} className="mt-2 w-full text-sm">
              <summary className="cursor-pointer py-3 font-medium">Mehr dazu</summary>
              <p className="leading-6">{step.detail}</p>
            </details>
          )}
        </div>
        <div className="mt-5 flex gap-1.5" aria-label={`Fortschritt ${run.step + 1} von ${total}`}>
          {tutorial.steps.map((_, index) => (
            <span
              key={index}
              className={`h-1.5 flex-1 rounded-full ${
                index <= run.step ? "bg-primary" : "bg-secondary"
              }`}
            />
          ))}
        </div>
        <div className="studio-tour-actions mt-5 flex items-center gap-3">
          {run.step > 0 && (
            <button
              type="button"
              onClick={() => {
                setRect(null);
                const previous = Math.max(0, run.step - 1);
                if (tutorial.steps[previous].id === "open-library" && pathname !== "/ai") {
                  void navigate({ to: "/ai" }).catch(() => undefined);
                }
                persistState(userId, {
                  completed: readState(userId).completed,
                  active: { id: run.id, step: previous },
                });
                setRun({ id: run.id, step: previous });
              }}
              className="min-h-11 flex-1 rounded-xl border border-border px-4 py-3 text-sm font-medium"
            >
              Zurück
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (step.id === "open-library")
                void navigate({ to: "/areas" }).catch(() => undefined);
              advance();
              if (run.id === "tasks" && run.step === total - 1) {
                window.dispatchEvent(new CustomEvent("alo-open", { detail: "today" }));
              }
            }}
            className="min-h-11 flex-[2] rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground"
          >
            {step.id === "open-library"
              ? "Apps öffnen"
              : run.step < total - 1
                ? "Weiter"
                : run.id === "tasks"
                  ? "Tagesübersicht öffnen"
                  : "Fertig"}
          </button>
        </div>
      </div>
    </div>
  );
}
