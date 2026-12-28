/** Some in-app browsers report zero while rotating or resuming. Keep the last
 * healthy CSS value if neither measurement is useful, otherwise follow the
 * visual viewport for ordinary changes such as opening the keyboard. */
export function getUsableViewportHeight(visual: number | undefined, layout: number): number | null {
  if (visual !== undefined && Number.isFinite(visual) && visual > 0) return visual;
  return Number.isFinite(layout) && layout > 0 ? layout : null;
}

/** Browser bars that slide away move the page by less than this; every touch keyboard by more. */
const KEYBOARD_MIN_HEIGHT = 140;

export type ViewportMeasure = {
  width: number;
  layout: number;
  /** The visible part, measured without a pinch zoom. */
  visible: number;
  /** How far the visible part is moved down inside the page (iPhone, while typing). */
  offset: number;
  /** A text field has the focus on a touch screen. */
  typing: boolean;
};

/**
 * Tells whether the touch keyboard is open and how much of the page lies under it. Browsers do
 * not report that: some shrink the page (nothing is covered), others only the visible part.
 */
export function createKeyboardWatch() {
  let width = 0;
  let fullHeight = 0;
  return (now: ViewportMeasure): { open: boolean; covered: number } => {
    const height = Math.max(now.layout, now.visible);
    fullHeight = now.typing && now.width === width ? Math.max(fullHeight, height) : height;
    width = now.width;
    const open = now.typing && fullHeight - now.visible > KEYBOARD_MIN_HEIGHT;
    return { open, covered: open ? Math.max(0, now.layout - now.visible - now.offset) : 0 };
  };
}

const NOT_TYPED = /^(?:button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/;

function isTyping(): boolean {
  if (!navigator.maxTouchPoints) return false;
  const field = document.activeElement;
  if (field instanceof HTMLInputElement) return !field.readOnly && !NOT_TYPED.test(field.type);
  if (field instanceof HTMLTextAreaElement) return !field.readOnly;
  return field instanceof HTMLElement && field.isContentEditable;
}

/**
 * Keeps `--app-viewport-height` at the visible height. While the touch keyboard is open,
 * `html[data-alo-keyboard]` is set and `--alo-keyboard-covers` says how much it hides.
 */
export function watchViewport(): () => void {
  const root = document.documentElement;
  const visual = window.visualViewport;
  const keyboard = createKeyboardWatch();
  let settle = 0;

  const update = () => {
    // Zooming in shows less of the page, but must not lay it out anew.
    const scale = visual?.scale || 1;
    const visible = getUsableViewportHeight((visual?.height ?? 0) * scale, window.innerHeight);
    if (visible === null) return;
    root.style.setProperty("--app-viewport-height", `${visible}px`);
    const { open, covered } = keyboard({
      // Not innerWidth: on a phone that also grows with anything that sticks out to the side.
      width: root.clientWidth,
      layout: window.innerHeight,
      visible,
      offset: visual?.offsetTop ?? 0,
      typing: isTyping(),
    });
    root.style.setProperty("--alo-keyboard-covers", `${Math.round(covered)}px`);
    if (open === root.hasAttribute("data-alo-keyboard")) return;
    root.toggleAttribute("data-alo-keyboard", open);
    // The page has just been laid out anew; a field that is still in view stays where it is.
    if (open) document.activeElement?.scrollIntoView({ block: "nearest" });
  };
  // A tap that leaves the field must still land where it was aimed, so nothing moves before it.
  const updateSoon = () => {
    window.clearTimeout(settle);
    settle = window.setTimeout(update, 300);
  };

  update();
  for (const event of ["resize", "pageshow", "orientationchange"] as const)
    window.addEventListener(event, update);
  visual?.addEventListener("resize", update);
  visual?.addEventListener("scroll", update);
  document.addEventListener("focusin", updateSoon);
  document.addEventListener("focusout", updateSoon);
  return () => {
    window.clearTimeout(settle);
    for (const event of ["resize", "pageshow", "orientationchange"] as const)
      window.removeEventListener(event, update);
    visual?.removeEventListener("resize", update);
    visual?.removeEventListener("scroll", update);
    document.removeEventListener("focusin", updateSoon);
    document.removeEventListener("focusout", updateSoon);
  };
}
