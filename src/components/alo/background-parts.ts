import { backgroundPart, repeatEvent } from "@/components/alo/lazy-part";
import { ALO_FILM_EVENT } from "@/lib/alo-film";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { MIRA_TUTORIAL_EVENT } from "@/lib/mira-tutorials";

const WRITING = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** Ctrl/⌘ + K, or "/" outside of text fields: the search of the plus menu. */
function searchShortcut(event: Event): Event | null {
  if (!(event instanceof KeyboardEvent) || event.defaultPrevented) return null;
  const command = event.ctrlKey || event.metaKey;
  const wanted =
    (command && event.key.toLowerCase() === "k") ||
    (event.key === "/" &&
      !command &&
      !event.altKey &&
      !event.shiftKey &&
      !(event.target instanceof Element && event.target.closest(WRITING)));
  if (!wanted) return null;
  event.preventDefault();
  return new CustomEvent("alo-open", { detail: "search" });
}

/** Preserve a typed library query while the menu loads, without replacing it with a stale request. */
function repeatSpotlight(event: Event): Event | null {
  const detail = (event as CustomEvent<{ userId: string; epoch: number; query: string }>).detail;
  if (
    typeof detail?.userId !== "string" ||
    detail.userId !== getAloOwner() ||
    detail.epoch !== getAloOwnerEpoch() ||
    typeof detail.query !== "string"
  )
    return null;
  return repeatEvent(event);
}

/** Plus menu with search, tasks and notes, plus account sync and remote commands. */
export const AloWorkspace = backgroundPart(
  () => import("@/components/alo/AloWorkspace").then((part) => part.AloWorkspace),
  {
    "alo-open": repeatEvent,
    "alo-open-spotlight": repeatSpotlight,
    "alo-open-task": repeatEvent,
    "alo-open-workspace": repeatEvent,
    keydown: searchShortcut,
  },
);

/** The guided tours. A tour started before they are loaded begins as soon as they are. */
export const TutorialOverlay = backgroundPart(
  () => import("@/components/tutorial/TutorialOverlay").then((part) => part.TutorialOverlay),
  { [MIRA_TUTORIAL_EVENT]: repeatEvent, [ALO_FILM_EVENT]: repeatEvent },
);

/** App-name and private installation sync is loaded quietly once per signed-in layout. */
export const HomeAppAccountSync = backgroundPart(
  () =>
    import("@/components/alo/HomeAppAccountSyncBridge").then(
      (part) => part.HomeAppAccountSyncBridge,
    ),
  { "alo-home-app-account-sync-request": repeatEvent },
);
