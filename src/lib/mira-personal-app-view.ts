type PersonalApp = { name: string; installedAt: number | string };
export type PersonalAppSort = "recent" | "name";

function normalized(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("de-DE")
    .replaceAll("ß", "ss")
    .trim();
}

function installedTime(value: PersonalApp["installedAt"]) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : -Infinity;
}

/** View-only filters; all rows must already belong to the current account. */
export function personalAppView<T extends PersonalApp>(
  apps: readonly T[],
  query: string,
  sort: PersonalAppSort,
): T[] {
  const terms = normalized(query.slice(0, 120)).split(/\s+/).filter(Boolean);
  return apps
    .filter((app) => terms.every((term) => normalized(app.name).includes(term)))
    .sort((a, b) => {
      if (sort === "recent") {
        const first = installedTime(a.installedAt);
        const second = installedTime(b.installedAt);
        if (first !== second) return first > second ? -1 : 1;
      }
      return a.name.localeCompare(b.name, "de", { numeric: true, sensitivity: "base" });
    });
}

export function personalAppInstalledDate(value: PersonalApp["installedAt"]) {
  const time = installedTime(value);
  return Number.isFinite(time)
    ? new Date(time).toLocaleString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Datum unbekannt";
}
