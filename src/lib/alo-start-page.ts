import { GTA6_DEFAULT_HOME_STORAGE_KEY } from "./gta6-progress";

export type AloStartPage = "mira" | "dashboard" | "gta6";

const START_PAGE_KEY = "alo-start-page";
type StartPageStorage = Pick<Storage, "getItem" | "setItem">;

export const ALO_START_PAGES = [
  { id: "mira", label: "Mira", href: "/ai" },
  { id: "dashboard", label: "Dashboard", href: "/?view=dashboard" },
  { id: "gta6", label: "GTA VI Hub", href: "/gta6" },
] as const;

export function getAloStartPage(storage: Pick<StartPageStorage, "getItem"> | null): AloStartPage {
  try {
    const current = storage?.getItem(START_PAGE_KEY);
    if (current === "mira" || current === "dashboard" || current === "gta6") return current;
    // The old app stored a value only when a person explicitly made a choice.
    const previous = storage?.getItem(GTA6_DEFAULT_HOME_STORAGE_KEY);
    if (previous === "off") return "dashboard";
    if (previous === "on") return "gta6";
  } catch {
    // Unavailable storage should not prevent the app from opening.
  }
  return "mira";
}

export function saveAloStartPage(storage: StartPageStorage | null, page: AloStartPage) {
  if (!storage) return false;
  try {
    storage.setItem(START_PAGE_KEY, page);
    return storage.getItem(START_PAGE_KEY) === page;
  } catch {
    return false;
  }
}

export function getAloStartRedirect(pathname: string, search: string, page: AloStartPage) {
  if (pathname !== "/" || new URLSearchParams(search).get("view") === "dashboard") return null;
  if (page === "dashboard") return null;
  return page === "mira" ? "/ai" : "/gta6";
}
