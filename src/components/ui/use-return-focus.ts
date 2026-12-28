import * as React from "react";

type FocusHandlers = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/**
 * Radix returns the focus only to a `DialogTrigger`. Nearly every dialog in Alo is opened from
 * state instead, so after closing it the keyboard started again at the top of the page. This
 * gives the focus back to whatever had it before. A dialog with its own `onCloseAutoFocus` that
 * calls `preventDefault()` still decides for itself.
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }: FocusHandlers) {
  const opener = React.useRef<Element | null>(null);
  return {
    onOpenAutoFocus: (event: Event) => {
      opener.current = document.activeElement;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      const element = opener.current;
      opener.current = null;
      if (event.defaultPrevented || !(element instanceof HTMLElement)) return;
      if (!element.isConnected || element === document.body) return;
      event.preventDefault();
      element.focus();
    },
  } satisfies FocusHandlers;
}
