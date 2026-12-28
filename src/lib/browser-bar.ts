import { useSyncExternalStore } from "react";

/** Was die untere Leiste über den geöffneten Browser wissen muss. */
export type BrowserBarState = { canGoBack: boolean; canGoForward: boolean; tabCount: number };

const EMPTY: BrowserBarState = { canGoBack: false, canGoForward: false, tabCount: 1 };
let state = EMPTY;
const listeners = new Set<() => void>();

export function publishBrowserBar(next: BrowserBarState = EMPTY) {
  if (
    next.canGoBack === state.canGoBack &&
    next.canGoForward === state.canGoForward &&
    next.tabCount === state.tabCount
  )
    return;
  state = next;
  for (const listener of listeners) listener();
}

export function readBrowserBar(): BrowserBarState {
  return state;
}

export function useBrowserBar(): BrowserBarState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    readBrowserBar,
    () => EMPTY,
  );
}
