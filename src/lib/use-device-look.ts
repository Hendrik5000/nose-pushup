import { useSyncExternalStore } from "react";
import { MOTION_LABELS, normalizeA11yPrefs, TEXT_SCALE_LABELS } from "./alo-preferences";
import { DESIGN_STYLES, getStoredDesignStyle } from "./design-style";
import { readLocal } from "./local-store";
import { getStoredMenuAccent, MENU_ACCENTS } from "./menu-accent";
import {
  getNavigationVisible,
  getStoredNavigationLayout,
  NAVIGATION_LAYOUTS,
} from "./navigation-layout";
import type { DeviceLook } from "./settings-state";
import { getStoredTheme, THEMES } from "./theme";

/** Told to the window when size, motion, contrast or effects were changed on this device. */
export const A11Y_EVENT = "alo-a11y-change";

const EVENTS = [
  "np-theme-change",
  "np-appearance-change",
  "alo-menu-accent-change",
  A11Y_EVENT,
  "storage",
];
const labelOf = (list: readonly { id: string; label: string }[], id: string) =>
  list.find((entry) => entry.id === id)?.label ?? id;

function read(): string {
  const a11y = normalizeA11yPrefs(readLocal("a11y-prefs", null));
  const look: DeviceLook = {
    theme: labelOf(THEMES, getStoredTheme()),
    accent: labelOf(MENU_ACCENTS, getStoredMenuAccent()),
    style: labelOf(DESIGN_STYLES, getStoredDesignStyle()),
    navigation: getNavigationVisible()
      ? labelOf(NAVIGATION_LAYOUTS, getStoredNavigationLayout())
      : null,
    text: TEXT_SCALE_LABELS[a11y.textScale],
    motion: MOTION_LABELS[a11y.motion],
  };
  // As text, so that nothing is drawn again while nothing has changed.
  return JSON.stringify(look);
}
function subscribe(listener: () => void) {
  for (const event of EVENTS) window.addEventListener(event, listener);
  return () => {
    for (const event of EVENTS) window.removeEventListener(event, listener);
  };
}

/** What is chosen on this device, kept up to date; null until it has been read. */
export const useDeviceLook = () =>
  JSON.parse(useSyncExternalStore(subscribe, read, () => "null")) as DeviceLook | null;
