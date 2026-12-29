import { rememberLaunch } from "../lib/alo-page-transition";
import { useCallback, type MouseEvent } from "react";
import { useRouter } from "@tanstack/react-router";

type LinkClick = {
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
  currentTarget: { href: string; target: string; hasAttribute: (name: string) => boolean };
};

/**
 * The Alo address a plain click should open without reloading the app, or null when the
 * browser has to handle it: another tab, a download, another site – and a jump within the
 * same page, because pages listen to the browser's own `hashchange` for that.
 */
export function aloAppLinkTarget(
  event: LinkClick,
  current: { origin: string; pathname: string },
): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.currentTarget;
  if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
  const url = new URL(link.href, current.origin);
  if (url.origin !== current.origin || url.pathname === current.pathname) return null;
  return url.pathname + url.search + url.hash;
}

/**
 * Click handler for app links whose address is plain data (dock, library, sidebar). They
 * stay real links for long press and "open in new tab", but change the page like `Link`
 * does instead of loading the whole app again.
 */
export function useAloAppLink() {
  const router = useRouter({ warn: false });
  return useCallback(
    (event: MouseEvent<HTMLAnchorElement>) => {
      const href = router && aloAppLinkTarget(event, window.location);
      if (!href) return;
      event.preventDefault();
      const clear = rememberLaunch(event.currentTarget);
      void router.navigate({ href }).finally(clear);
    },
    [router],
  );
}
