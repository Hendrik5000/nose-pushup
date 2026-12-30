import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { prefersReducedMotion } from "@/lib/alo-motion";
import type { AloToolId } from "@/lib/alo-tools";
import {
  introForPage,
  introForTool,
  markIntro,
  setIntros,
  wantsIntro,
  type FeatureIntro as Intro,
} from "@/lib/feature-intros";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";
import { Scene } from "./scenes";
import "./film.css";

/** Long enough for the page to stand, short enough to belong to opening it. */
const SETTLE = 700;

function Stage({ intro, round }: { intro: Intro; round: number }) {
  return (
    <div className="intro-stage" style={{ "--hue": intro.hue } as React.CSSProperties}>
      <Scene key={round} id={intro.scene} hue={intro.hue} />
    </div>
  );
}

/** Beside the text, so that it never covers the drawing. There is nothing to repeat at rest. */
function Again({ onClick }: { onClick: () => void }) {
  const [still] = useState(prefersReducedMotion);
  if (still) return null;
  return (
    <button
      type="button"
      className="intro-again"
      aria-label="Noch einmal abspielen"
      onClick={onClick}
    >
      <RotateCcw aria-hidden="true" />
    </button>
  );
}

/** Whoever is already busy on the page, in a window or while writing, is not interrupted. */
function busy() {
  const field = document.activeElement;
  return (
    document.querySelector('[role="dialog"], [role="alertdialog"]') !== null ||
    ((field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) &&
      field.value !== "")
  );
}

/** Introduces a page when it is opened for the first time. */
export function FeatureIntro({ userId, pathname }: { userId: string; pathname: string }) {
  const [shown, setShown] = useState<Intro | null>(null);
  const [round, setRound] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  // Whoever has already begun, say a run, is not covered up: then it comes at the next visit.
  const begun = useRef<boolean | null>(null);
  useEffect(() => {
    begun.current = begun.current === null && Boolean(navigator.userActivation?.hasBeenActive);
    const begin = () => (begun.current = true);
    window.addEventListener("pointerdown", begin, true);
    window.addEventListener("keydown", begin, true);
    return () => {
      window.removeEventListener("pointerdown", begin, true);
      window.removeEventListener("keydown", begin, true);
    };
  }, [pathname]);
  useEffect(() => {
    setShown(null);
    const intro = introForPage(pathname);
    if (!intro || !wantsIntro(window.localStorage, userId, intro.id)) return;
    const timer = window.setTimeout(() => {
      if (new URLSearchParams(window.location.search).has("game") || begun.current || busy())
        return;
      markIntro(window.localStorage, userId, intro.id);
      setShown(intro);
    }, SETTLE);
    return () => window.clearTimeout(timer);
  }, [userId, pathname]);

  if (!shown) return null;
  const { tour } = shown;
  return (
    <Dialog open onOpenChange={(open) => !open && setShown(null)}>
      <DialogContent
        className="feature-intro"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          title.current?.focus();
        }}
      >
        <Stage intro={shown} round={round} />
        <div className="feature-intro-name">
          <DialogTitle ref={title} tabIndex={-1}>
            {shown.title}
          </DialogTitle>
          <Again onClick={() => setRound(round + 1)} />
        </div>
        <DialogDescription className="sr-only">
          Kurz erklärt, nur beim ersten Mal.
        </DialogDescription>
        <ul className="feature-intro-points">
          {shown.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
        <div className="feature-intro-actions">
          {tour && (
            <button
              type="button"
              onClick={() => {
                setShown(null);
                window.dispatchEvent(
                  new CustomEvent(MIRA_TUTORIAL_EVENT, { detail: { tutorialId: tour } }),
                );
              }}
            >
              Mehr zeigen
            </button>
          )}
          <button type="button" data-main="" onClick={() => setShown(null)}>
            Los geht’s
          </button>
        </div>
        <button
          type="button"
          className="feature-intro-off"
          onClick={() => {
            setIntros(window.localStorage, userId, false);
            setShown(null);
          }}
        >
          Keine Einführungen mehr zeigen
        </button>
      </DialogContent>
    </Dialog>
  );
}

/** The same inside the window of a small tool, above the tool itself. */
export function ToolIntro({ userId, tool }: { userId: string; tool: AloToolId }) {
  const intro = introForTool(tool);
  const [round, setRound] = useState(0);
  const [open, setOpen] = useState(() => wantsIntro(window.localStorage, userId, intro.id));
  useEffect(() => {
    if (open) markIntro(window.localStorage, userId, intro.id);
  }, [open, userId, intro.id]);
  if (!open) return null;
  return (
    <section className="tool-intro" aria-label={`${intro.title} kurz erklärt`}>
      <Stage intro={intro} round={round} />
      <div>
        <p>{intro.points[0]}</p>
        <Again onClick={() => setRound(round + 1)} />
        <button type="button" onClick={() => setOpen(false)}>
          Verstanden
        </button>
      </div>
    </section>
  );
}
