import { useRef, type PointerEvent } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";
import "@/alo-craft.css";

const SVG = "http://www.w3.org/2000/svg";
const part = (name: string, values: Record<string, string | number>) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value));
  return element;
};

/** Two drops of the same liquid: blurred together and cut sharp again, they grow a bridge. */
function goo(from: DOMRect) {
  const sky = part("svg", { class: "alo-goo", "aria-hidden": "true" }) as SVGSVGElement;
  const filter = part("filter", {
    id: "alo-goo",
    x: "-30%",
    y: "-30%",
    width: "160%",
    height: "160%",
  });
  filter.append(
    part("feGaussianBlur", { stdDeviation: 9 }),
    part("feColorMatrix", { values: "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" }),
  );
  const drops = part("g", { filter: "url(#alo-goo)" });
  const size = Math.max(from.width, from.height) * 1.15;
  const drop = () =>
    part("rect", {
      width: size,
      height: size,
      rx: size * 0.34,
      x: -size / 2,
      y: -size / 2,
    }) as SVGRectElement;
  const moving = drop();
  const waiting = drop();
  waiting.style.visibility = "hidden";
  drops.append(waiting, moving);
  sky.append(filter, drops);
  document.body.append(sky);
  return { sky, moving, waiting };
}

const middle = (box: DOMRect) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
const put = (element: SVGElement | HTMLElement, { x, y }: { x: number; y: number }) => {
  element.style.transform = `translate(${x}px, ${y}px)`;
};

/** The picture again, above the liquid, held in its own middle. */
function lift(picture: HTMLElement) {
  const box = picture.getBoundingClientRect();
  const copy = picture.cloneNode(true) as HTMLElement;
  copy.className += " alo-goo-copy";
  copy.removeAttribute("data-melt");
  copy.removeAttribute("data-melting");
  copy.removeAttribute("data-melt-over");
  copy.style.inlineSize = `${box.width}px`;
  copy.style.blockSize = `${box.height}px`;
  copy.style.margin = `${-box.height / 2}px 0 0 ${-box.width / 2}px`;
  // Inside the shell, where the colours of the tiles are known.
  (picture.closest(".alo-mobile-shell") ?? document.body).append(copy);
  return copy;
}

type Pull = {
  id: string;
  pointer: number;
  start: { x: number; y: number };
  picture: HTMLElement;
  over?: HTMLElement;
  seen?: ReturnType<typeof goo> & { copy: HTMLElement; below?: HTMLElement };
};

/**
 * Drag one picture onto another and the two melt into one. The same can be done without
 * dragging under "App-Ordner", which also works with the keyboard.
 */
export function useDockMelt(
  canMelt: (from: string, onto: string) => boolean,
  onMelt: (from: string, onto: string) => void,
) {
  const pull = useRef<Pull | null>(null);
  const clear = () => {
    const state = pull.current;
    pull.current = null;
    state?.seen?.sky.remove();
    state?.seen?.copy.remove();
    state?.seen?.below?.remove();
    state?.picture.removeAttribute("data-melting");
    state?.over?.removeAttribute("data-melt-over");
  };
  return (id: string) => ({
    "data-melt": id,
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.button !== 0 || !event.isPrimary) return;
      clear();
      event.currentTarget.setPointerCapture(event.pointerId);
      pull.current = {
        id,
        pointer: event.pointerId,
        start: { x: event.clientX, y: event.clientY },
        picture: event.currentTarget,
      };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const state = pull.current;
      if (state?.pointer !== event.pointerId) return;
      const finger = { x: event.clientX, y: event.clientY };
      if (!state.seen) {
        if (Math.hypot(finger.x - state.start.x, finger.y - state.start.y) < 6) return;
        state.seen = { ...goo(state.picture.getBoundingClientRect()), copy: lift(state.picture) };
        state.picture.dataset.melting = "true";
      }
      put(state.seen.moving, finger);
      put(state.seen.copy, finger);
      const over = document
        .elementsFromPoint(finger.x, finger.y)
        .flatMap((one) => one.closest("li")?.querySelector<HTMLElement>("[data-melt]") ?? [])
        .find((one) => canMelt(id, one.dataset.melt ?? ""));
      if (over === state.over) return;
      state.over?.removeAttribute("data-melt-over");
      state.over = over;
      state.seen.below?.remove();
      state.seen.waiting.style.visibility = over ? "visible" : "hidden";
      if (!over) return;
      over.dataset.meltOver = "true";
      const place = middle(over.getBoundingClientRect());
      put(state.seen.waiting, place);
      state.seen.below = lift(over);
      put(state.seen.below, place);
      state.seen.copy.before(state.seen.below);
    },
    onPointerUp(event: PointerEvent<HTMLElement>) {
      const state = pull.current;
      if (state?.pointer !== event.pointerId) return;
      const onto = state.over?.dataset.melt;
      if (!onto || !state.over || !state.seen || prefersReducedMotion()) {
        clear();
        if (onto) onMelt(id, onto);
        return;
      }
      const { x, y } = middle(state.over.getBoundingClientRect());
      const goal = { transform: `translate(${x}px, ${y}px)` };
      const timing = {
        duration: 260,
        easing: "cubic-bezier(0.3, 0, 0.2, 1)",
        fill: "forwards",
      } as const;
      state.seen.copy.animate([{}, { ...goal, scale: 0.4, opacity: 0 }], timing);
      const last = state.seen.moving.animate([{}, goal], timing);
      const melted = () => {
        if (pull.current !== state) return;
        clear();
        onMelt(id, onto);
      };
      last.finished.then(melted, melted);
    },
    onPointerCancel: clear,
  });
}
