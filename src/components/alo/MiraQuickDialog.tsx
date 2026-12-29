import { useEffect, useRef } from "react";
import { useQuickMenu } from "./AloQuickMenu";

export const MIRA_QUICK_COMMAND = "mira-quick-open";

/** Mira above the current page, opened by the tab of the same command. */
export function MiraQuickDialog({ userId, pathname }: { userId: string; pathname: string }) {
  const quick = useQuickMenu(userId, pathname);
  const show = useRef(quick.show);
  useEffect(() => {
    show.current = quick.show;
  });
  useEffect(() => {
    const open = (event: Event) => {
      const from = document.activeElement;
      if ((event as CustomEvent).detail === MIRA_QUICK_COMMAND && from instanceof HTMLElement)
        show.current("mira", from);
    };
    window.addEventListener("alo-page-sidebar-command", open);
    return () => window.removeEventListener("alo-page-sidebar-command", open);
  }, []);
  return quick.dialog;
}
