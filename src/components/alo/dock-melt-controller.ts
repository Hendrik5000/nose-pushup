let sequence = 0;
const uniqueId = () => `alo-dock-melt-${++sequence}`;
const SVG = "http://www.w3.org/2000/svg";
const part = (name: string, values: Record<string, string | number>) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value));
  return element;
};

/** Two drops of the same liquid: blurred together and cut sharp again, they grow a bridge. */
function goo(from: DOMRect) {
  const sky = part("svg", { class: "alo-goo", "aria-hidden": "true" }) as SVGSVGElement;
  const filterId = uniqueId();
  const filter = part("filter", {
    id: filterId,
    x: "-30%",
    y: "-30%",
    width: "160%",
    height: "160%",
  });
  filter.append(
    part("feGaussianBlur", { stdDeviation: 9 }),
    part("feColorMatrix", { values: "1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" }),
  );
  const drops = part("g", { filter: `url(#${filterId})` });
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
  copy.classList.add("alo-goo-copy");
  copy.setAttribute("aria-hidden", "true");
  copy.setAttribute("inert", "");
  remapCloneIds(copy);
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

/** Cloned icons may themselves contain gradients, masks and clip paths. Keep each
 * temporary image self-contained; never refer to a live SVG definition by clone ID. */
export function remapCloneIds(copy: Element) {
  const elements = [copy, ...Array.from(copy.querySelectorAll("*"))];
  const ids = new Map<string, string>();
  for (const element of elements) {
    const old = element.getAttribute("id");
    if (old === null) continue;
    const fresh = uniqueId();
    if (!ids.has(old)) ids.set(old, fresh);
    element.setAttribute("id", fresh);
  }
  for (const element of elements) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.name === "id") continue;
      let value = attribute.value.replace(
        /url\(\s*(['"]?)#([^)'"\s]+)\1\s*\)/g,
        (original, quote, id) => (ids.has(id) ? `url(${quote}#${ids.get(id)}${quote})` : original),
      );
      if ((attribute.localName === "href" || attribute.name === "href") && value.startsWith("#")) {
        const id = ids.get(value.slice(1));
        if (id) value = "#" + id;
      }
      if (/^(aria-labelledby|aria-describedby)$/.test(attribute.name)) {
        value = value
          .split(/\s+/)
          .map((id) => ids.get(id) ?? id)
          .join(" ");
      }
      if (value !== attribute.value)
        element.setAttributeNS(attribute.namespaceURI, attribute.name, value);
    }
  }
}

type Pull = {
  id: string;
  pointer: number;
  start: { x: number; y: number };
  picture: HTMLElement;
  valid: () => boolean;
  finishing: boolean;
  animations: Animation[];
  over?: HTMLElement;
  seen?: ReturnType<typeof goo> & { copy: HTMLElement; below?: HTMLElement };
};

type MeltOptions = {
  isCurrent: () => boolean;
  canMelt: (from: string, onto: string) => boolean;
  onMelt: (from: string, onto: string) => void;
  reducedMotion: () => boolean;
};

type MeltPointer = {
  currentTarget: HTMLElement;
  pointerId: number;
  isPrimary: boolean;
  button: number;
  clientX: number;
  clientY: number;
};

/** Own one drag's temporary visuals and delayed completion, independently of React renders. */
export function createDockMeltController() {
  let pull: Pull | null = null;
  const clear = () => {
    const state = pull;
    pull = null; // release/cancel can synchronously produce another event
    if (!state) return;
    for (const animation of state.animations) animation.cancel();
    state.seen?.sky.remove();
    state.seen?.copy.remove();
    state.seen?.below?.remove();
    state.picture.removeAttribute("data-melting");
    state.over?.removeAttribute("data-melt-over");
    try {
      if (state.picture.hasPointerCapture(state.pointer)) {
        state.picture.releasePointerCapture(state.pointer);
      }
    } catch {
      // The platform has already released a detached pointer.
    }
  };

  return {
    clear,
    bind(id: string, options: MeltOptions) {
      const current = (event: MeltPointer) => {
        const state = pull;
        if (!state || state.pointer !== event.pointerId || state.picture !== event.currentTarget)
          return null;
        if (!state.valid()) {
          clear();
          return null;
        }
        return state;
      };

      return {
        "data-melt": id,
        onPointerDown(event: MeltPointer) {
          if (event.button !== 0 || !event.isPrimary || !options.isCurrent()) return;
          clear();
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            return;
          }
          const picture = event.currentTarget;
          pull = {
            id,
            pointer: event.pointerId,
            start: { x: event.clientX, y: event.clientY },
            picture,
            valid: () => picture.isConnected && options.isCurrent(),
            finishing: false,
            animations: [],
          };
        },
        onPointerMove(event: MeltPointer) {
          const state = current(event);
          if (!state || state.finishing) return;
          const finger = { x: event.clientX, y: event.clientY };
          if (!state.seen) {
            if (Math.hypot(finger.x - state.start.x, finger.y - state.start.y) < 6) return;
            const liquid = goo(state.picture.getBoundingClientRect());
            try {
              state.seen = { ...liquid, copy: lift(state.picture) };
            } catch {
              liquid.sky.remove();
              clear();
              return;
            }
            state.picture.dataset.melting = "true";
          }
          put(state.seen.moving, finger);
          put(state.seen.copy, finger);
          const list = state.picture.closest("li")?.parentElement;
          const over = document
            .elementsFromPoint(finger.x, finger.y)
            .map((one) => one.closest("li"))
            .filter((item) => item?.parentElement === list)
            .flatMap((one) => one?.querySelector<HTMLElement>("[data-melt]") ?? [])
            .find(
              (one) => one !== state.picture && options.canMelt(state.id, one.dataset.melt ?? ""),
            );
          if (over === state.over) return;
          state.over?.removeAttribute("data-melt-over");
          state.over = over;
          state.seen.below?.remove();
          state.seen.below = undefined;
          state.seen.waiting.style.visibility = over ? "visible" : "hidden";
          if (!over) return;
          over.dataset.meltOver = "true";
          const place = middle(over.getBoundingClientRect());
          put(state.seen.waiting, place);
          try {
            state.seen.below = lift(over);
          } catch {
            clear();
            return;
          }
          put(state.seen.below, place);
          state.seen.copy.before(state.seen.below);
        },
        onPointerUp(event: MeltPointer) {
          const state = current(event);
          if (!state || state.finishing) return;
          const target = state.over;
          const onto = target?.dataset.melt;
          if (
            !onto ||
            !target ||
            !state.seen ||
            !target.isConnected ||
            !options.canMelt(state.id, onto)
          ) {
            clear();
            return;
          }
          const commit = () => {
            if (pull !== state) return;
            const valid = state.valid() && target.isConnected && options.canMelt(state.id, onto);
            clear();
            if (valid) options.onMelt(state.id, onto);
          };
          if (options.reducedMotion() || !state.seen.copy.animate || !state.seen.moving.animate) {
            commit();
            return;
          }
          state.finishing = true;
          const { x, y } = middle(target.getBoundingClientRect());
          const goal = { transform: `translate(${x}px, ${y}px)` };
          const timing = {
            duration: 260,
            easing: "cubic-bezier(0.3, 0, 0.2, 1)",
            fill: "forwards",
          } as const;
          try {
            const copy = state.seen.copy.animate([{}, { ...goal, scale: 0.4, opacity: 0 }], timing);
            state.animations.push(copy);
            void copy.finished.catch(() => {});
            const moving = state.seen.moving.animate([{}, goal], timing);
            state.animations.push(moving);
            void Promise.all([copy.finished, moving.finished]).then(commit, () => {
              if (pull === state) clear();
            });
          } catch {
            clear();
          }
        },
        onPointerCancel(event: MeltPointer) {
          if (current(event)) clear();
        },
        onLostPointerCapture(event: MeltPointer) {
          const state = current(event);
          // Normal pointerup implicitly releases capture before the animation finishes.
          if (state && !state.finishing) clear();
        },
      };
    },
  };
}

/** A delayed undo owns an exact revision, not just an earlier content snapshot. */
export function createDockRevision() {
  let value = 0;
  return {
    read: () => value,
    bump: () => ++value,
    matches: (revision: number) => value === revision,
  };
}
