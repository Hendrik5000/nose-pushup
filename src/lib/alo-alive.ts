import { prefersReducedMotion } from "./alo-motion";
import { feedbackPick, feedbackTap } from "./feedback";

/**
 * What Alo gives back when something is touched: light at the finger, a short tick in the hand
 * and a small jump when a choice switches on. One listener for the whole app, so no part needs
 * to do anything for it. Parts that must stay calm carry `data-alo-still`.
 */
const TOUCHABLE =
  'button, a[href], summary, select, [role="button"], [role="tab"], [role="switch"], [role="option"], [role^="menuitem"], input[type="checkbox"], input[type="radio"]';

/** "Dezent" chosen by the person is calm. Chosen by Alo for a modest device it only means fewer sparks. */
type Moving = "full" | "light" | "calm" | "off";
function moving(): Moving {
  if (prefersReducedMotion()) return "off";
  const { aloMotion, aloMotionAuto, aloEffects } = document.documentElement.dataset;
  if (aloMotion === "subtle" && aloMotionAuto === undefined) return "calm";
  return aloMotion === "subtle" || aloEffects === "reduced" ? "light" : "full";
}

const isOn = (element: Element) =>
  ["aria-pressed", "aria-selected", "aria-checked"].some(
    (name) => element.getAttribute(name) === "true",
  ) ||
  (element instanceof HTMLInputElement && element.checked);

/** Above everything, dialogs included, and never in the way of a finger or a screen reader. */
function layer(className: string) {
  const element = document.createElement("div");
  element.className = className;
  element.setAttribute("aria-hidden", "true");
  document.body.append(element);
  if (typeof element.showPopover === "function") {
    element.popover = "manual";
    element.showPopover();
  }
  return element;
}

const leave = (element: Element, animation: Animation) => {
  const remove = () => element.remove();
  animation.finished.then(remove, remove);
};

/** Only one light at a time: quick typing or tapping never piles up elements. */
let light: HTMLElement | undefined;

function shine(target: HTMLElement, x: number, y: number) {
  const box = target.getBoundingClientRect();
  if (!box.width || !box.height) return;
  // A whole page or large picture would flash instead of answering.
  if (box.width * box.height > window.innerWidth * window.innerHeight * 0.4) return;
  light?.remove();
  light = layer("alo-touch-light");
  const style = light.style;
  style.left = `${box.left}px`;
  style.top = `${box.top}px`;
  style.width = `${box.width}px`;
  style.height = `${box.height}px`;
  style.borderRadius = getComputedStyle(target).borderRadius;
  const dot = document.createElement("i");
  const size = 2.2 * Math.hypot(box.width, box.height);
  dot.style.width = dot.style.height = `${size}px`;
  dot.style.left = `${x - box.left - size / 2}px`;
  dot.style.top = `${y - box.top - size / 2}px`;
  light.append(dot);
  leave(
    light,
    dot.animate(
      [
        { transform: "scale(0.06)", opacity: 0.95 },
        { opacity: 0.6, offset: 0.45 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { duration: 520, easing: "cubic-bezier(0.16, 0.8, 0.3, 1)" },
    ),
  );
}

function jump(target: HTMLElement) {
  const part = target.querySelector<HTMLElement>(":scope > :is(svg, img)") ?? target;
  part.animate([{ scale: 0.86 }, { scale: 1.09, offset: 0.55 }, { scale: 1 }], {
    duration: 380,
    easing: "ease-out",
  });
}

export function installTouch(): () => void {
  let pressedAt = 0;
  const pressed = (event: PointerEvent) => {
    pressedAt = event.timeStamp;
  };
  const touched = (event: MouseEvent) => {
    // Alo's own clicks on hidden inputs or links are not a finger.
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>(TOUCHABLE);
    if (
      !target ||
      target.matches(':disabled, [aria-disabled="true"]') ||
      target.closest("[data-alo-still]")
    )
      return;
    const before = isOn(target);
    // `detail` is 0 for the keyboard: it gets the light from the middle and no tick.
    const byHand = event.detail > 0;
    // Letting go after a long press is not a tap; its menu has already answered.
    if (byHand && event.timeStamp - pressedAt > 500) return;
    // Before the part's own answer, so a stronger one (a counted repetition) replaces this.
    if (byHand) feedbackTap();
    const how = moving();
    if (how === "full" || how === "light") {
      const box = target.getBoundingClientRect();
      shine(
        target,
        byHand ? event.clientX : box.left + box.width / 2,
        byHand ? event.clientY : box.top + box.height / 2,
      );
    }
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (before || !target.isConnected || !isOn(target)) return;
        if (byHand) feedbackPick();
        if (how !== "off") jump(target);
      }),
    );
  };
  document.addEventListener("pointerdown", pressed, true);
  document.addEventListener("click", touched, true);
  return () => {
    document.removeEventListener("pointerdown", pressed, true);
    document.removeEventListener("click", touched, true);
    light?.remove();
    light = undefined;
  };
}

/** Coloured sparks for something really achieved. */
export function celebrate(origin?: Element | null) {
  if (typeof document === "undefined" || document.hidden) return;
  const how = moving();
  if (how === "off" || how === "calm") return;
  const box = origin?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
  const y = box ? box.top + box.height / 2 : window.innerHeight * 0.38;
  const sky = layer("alo-sparks");
  const count = how === "light" ? 14 : 36;
  let last: Animation | undefined;
  for (let index = 0; index < count; index++) {
    const spark = document.createElement("i");
    spark.style.left = `${x}px`;
    spark.style.top = `${y}px`;
    spark.style.setProperty("--spark", String(index % 6));
    sky.append(spark);
    const angle = (index / count) * 2 * Math.PI + Math.random() * 0.4;
    const reach = 90 + Math.random() * Math.min(190, window.innerWidth * 0.35);
    const dx = Math.cos(angle) * reach;
    const dy = Math.sin(angle) * reach * 0.8 - 60;
    const turn = Math.random() * 720 - 360;
    last = spark.animate(
      [
        { transform: "translate(0, 0) scale(0.2)", opacity: 1 },
        {
          transform: `translate(${dx}px, ${dy}px) rotate(${turn / 2}deg) scale(1)`,
          opacity: 1,
          offset: 0.45,
          easing: "ease-in",
        },
        {
          transform: `translate(${dx * 1.15}px, ${dy + 190}px) rotate(${turn}deg) scale(0.7)`,
          opacity: 0,
        },
      ],
      { duration: 1500, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
    );
  }
  if (last) leave(sky, last);
}

/**
 * After a yes that was really carried out, a shimmering wave runs from the button over the card
 * and bends what it passes. Underneath, the card already shows that it is done.
 */
export function waveOver(card?: HTMLElement | null, origin?: Element | null) {
  if (!card || document.hidden) return;
  const how = moving();
  if (how === "off" || how === "calm") return;
  const box = card.getBoundingClientRect();
  const from = (origin ?? card).getBoundingClientRect();
  const sky = layer("alo-wave");
  const { style } = sky;
  style.left = `${box.left}px`;
  style.top = `${box.top}px`;
  style.width = `${box.width}px`;
  style.height = `${box.height}px`;
  style.borderRadius = getComputedStyle(card).borderRadius;
  style.setProperty("--x", `${from.left + from.width / 2 - box.left}px`);
  style.setProperty("--y", `${from.top + from.height / 2 - box.top}px`);
  const ring = document.createElement("i");
  ring.style.setProperty("--reach", `${2.3 * Math.hypot(box.width, box.height)}px`);
  sky.append(ring);
  const wave = ring.animate(
    [
      { transform: "scale(0)", opacity: 1 },
      { opacity: 1, offset: 0.7 },
      { transform: "scale(1)", opacity: 0 },
    ],
    { duration: 950, easing: "cubic-bezier(0.25, 0.5, 0.4, 1)" },
  );
  leave(sky, wave);
  if (how !== "full") return;
  const water = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  water.innerHTML =
    '<filter id="alo-wave-bend"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="1"/><feDisplacementMap in="SourceGraphic" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter>';
  sky.append(water);
  const bend = water.querySelector("feDisplacementMap");
  card.style.filter = "url(#alo-wave-bend)";
  const swell = () => {
    const at = Number(wave.currentTime ?? 950) / 950;
    if (at >= 1 || !sky.isConnected) return void card.style.removeProperty("filter");
    bend?.setAttribute("scale", String(Math.round(26 * Math.sin(Math.PI * at) * (1 - at))));
    requestAnimationFrame(swell);
  };
  swell();
}

/** Each part of Alo has its own turn of the chosen colour (`alo-alive.css`). */
const AREAS: [RegExp, string][] = [
  [/^\/(settings|profile|alarm)/, "settings"],
  [/^\/(ai|mira-devices|coach)/, "mira"],
  [/^\/(chat|postfach|clubs)/, "people"],
  [/^\/(training|exercises|programs|calisthenics|workout|cali-workout|run)/, "training"],
  [/^\/health/, "health"],
  [/^\/(battle|leaderboard|season|games)/, "play"],
];
export const aloArea = (pathname: string) =>
  AREAS.find(([pattern]) => pattern.test(pathname))?.[1] ?? "home";

/** A saved thing goes to its app in the dock, or to all apps when it has no place there. */
export function flyToDock(picture: Element, href?: string) {
  if (typeof document === "undefined" || document.hidden) return;
  const how = moving();
  if (how === "off" || how === "calm") return;
  const dock = document.querySelector(".alo-shell-dock");
  const target =
    (href && dock?.querySelector<HTMLElement>(`a[href="${href}"]`)) ||
    dock?.querySelector<HTMLElement>(".alo-dock-library, a[href='/areas'], a[href='/tools']");
  const from = picture.getBoundingClientRect();
  const to = target?.getBoundingClientRect();
  if (!target || !to?.width || !from.width) return;
  const sky = layer("alo-flight");
  const copy = picture.cloneNode(true) as HTMLElement;
  copy.style.left = `${from.left}px`;
  copy.style.top = `${from.top}px`;
  copy.style.width = `${from.width}px`;
  copy.style.height = `${from.height}px`;
  sky.append(copy);
  const dx = to.left + to.width / 2 - from.left - from.width / 2;
  const dy = to.top + to.height / 2 - from.top - from.height / 2;
  const flight = copy.animate(
    [
      { transform: "none", opacity: 1 },
      {
        transform: `translate(${dx * 0.35}px, ${Math.min(-36, dy * 0.2)}px) scale(1.15)`,
        opacity: 1,
        offset: 0.4,
        easing: "ease-in",
      },
      { transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0.3 },
    ],
    { duration: 620, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" },
  );
  flight.finished.then(
    () => target.isConnected && jump(target),
    () => undefined,
  );
  leave(sky, flight);
}
