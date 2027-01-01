import { useCallback, useEffect, useRef, type PointerEvent as Press } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
import "@/alo-craft.css";

/** A strip of light that runs around a field at one speed. Only while something really works. */
export function BorderBeam() {
  return (
    <svg className="alo-beam" aria-hidden="true">
      <rect pathLength={100} />
      <rect pathLength={100} />
      <rect pathLength={100} />
      <rect pathLength={100} />
    </svg>
  );
}

export type Doing = "think" | "work" | "search" | "read" | "write" | "listen";

/** Nine dots that move differently for everything Mira does. The words beside them say it too. */
export function ThinkingOrbs({ doing }: { doing: Doing }) {
  return (
    <span className="alo-orbs" data-doing={doing} aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => (
        <i key={index} />
      ))}
    </span>
  );
}

/**
 * Light along the lower edge of the screen while a microphone is open. With a real level
 * (`VoiceLevel` writes it into `--level`) it follows the voice; where the browser only reports
 * words, `beat` lifts it once for each of them and it sinks again.
 */
export function VoiceGlow({ beat }: { beat?: string | number }) {
  const light = useRef<HTMLSpanElement>(null);
  const before = useRef(beat);
  // Above an open dialog, whose own movement would otherwise carry the light along.
  const mount = useCallback((node: HTMLSpanElement | null) => {
    light.current = node;
    if (node && typeof node.showPopover === "function") {
      node.popover = "manual";
      node.showPopover();
    }
  }, []);
  useEffect(() => {
    if (before.current === beat) return;
    before.current = beat;
    if (!beat || prefersReducedMotion()) return;
    light.current?.firstElementChild?.animate(
      [
        {},
        { transform: "scaleY(0.95)", opacity: 0.7, offset: 0.25 },
        { transform: "scaleY(0.24)", opacity: 0.34 },
      ],
      { duration: 900, easing: "ease-out" },
    );
  }, [beat]);
  return (
    <span ref={mount} className="alo-voice-glow" aria-hidden="true">
      <i />
    </span>
  );
}

const CHOICES = "button, a[href], select, summary, label";

/** One grey mark glides to the entry that is pointed at, instead of every entry lighting up. */
export function GlideMark() {
  const mark = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const one = mark.current;
    const menu = one?.parentElement;
    if (!one || !menu) return;
    const go = (event: Event) => {
      const entry = (event.target as Element).closest<HTMLElement>(CHOICES);
      if (!entry || !menu.contains(entry) || entry.matches(":disabled")) return;
      const from = menu.getBoundingClientRect();
      const to = entry.getBoundingClientRect();
      // The first entry gets the mark at once; it does not fly in from a corner.
      if (!one.dataset.on) one.style.transition = "none";
      one.style.translate = `${to.left - from.left - menu.clientLeft}px ${to.top - from.top - menu.clientTop + menu.scrollTop}px`;
      one.style.inlineSize = `${to.width}px`;
      one.style.blockSize = `${to.height}px`;
      if (!one.dataset.on) {
        void one.offsetWidth;
        one.style.transition = "";
      }
      one.dataset.on = "true";
    };
    const rest = () => delete one.dataset.on;
    const hover = (event: PointerEvent) => event.pointerType === "mouse" && go(event);
    menu.addEventListener("pointerover", hover);
    menu.addEventListener("focusin", go);
    menu.addEventListener("pointerleave", rest);
    menu.addEventListener("focusout", rest);
    return () => {
      menu.removeEventListener("pointerover", hover);
      menu.removeEventListener("focusin", go);
      menu.removeEventListener("pointerleave", rest);
      menu.removeEventListener("focusout", rest);
    };
  }, []);
  return <span ref={mark} className="alo-glide" aria-hidden="true" />;
}

/** For a round button with a metal rim: the shine and the rim lean towards the finger. */
export const liquidMetal = {
  onPointerMove(event: Press<HTMLElement>) {
    if (prefersReducedMotion()) return;
    const { style } = event.currentTarget;
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    style.setProperty("--metal-x", x.toFixed(3));
    style.setProperty("--metal-y", y.toFixed(3));
    style.setProperty("--metal-turn", `${Math.round((Math.atan2(y, x) * 180) / Math.PI)}deg`);
  },
  onPointerLeave(event: Press<HTMLElement>) {
    for (const name of ["--metal-x", "--metal-y", "--metal-turn"])
      event.currentTarget.style.removeProperty(name);
  },
};
