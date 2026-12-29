import type { SceneId } from "@/lib/feature-intros";

/** Asks for the film again, for example from the settings. */
export const ALO_FILM_EVENT = "alo-film";
export const FILM_SEEN_KEY = "alo-film-seen-v1";

export type FilmPart = Readonly<{
  id: string;
  title: string;
  text: string;
  scene: SceneId | "start" | "end";
  hue: number;
  /** How long the part stands, in seconds. */
  seconds: number;
}>;

/** The film for the very first start: what Alo is, in half a minute. */
export const ALO_FILM: readonly FilmPart[] = [
  {
    id: "start",
    title: "Hallo, ich bin Alo",
    text: "Dein Tag in einer App.",
    scene: "start",
    hue: 262,
    seconds: 3.4,
  },
  {
    id: "mira",
    title: "Sag es einfach Mira",
    text: "Sie versteht dich und erledigt es.",
    scene: "talk",
    hue: 292,
    seconds: 4.6,
  },
  {
    id: "training",
    title: "Trainiere, Alo zählt mit",
    text: "Jede Wiederholung, jede Pause.",
    scene: "count",
    hue: 28,
    seconds: 4,
  },
  {
    id: "health",
    title: "Fühl dich gut",
    text: "Wasser, Schlaf und Stimmung im Blick.",
    scene: "health",
    hue: 222,
    seconds: 4,
  },
  {
    id: "chat",
    title: "Bleib mit Freunden dran",
    text: "Chats, Bilder und gemeinsame Ziele.",
    scene: "chat",
    hue: 345,
    seconds: 4.2,
  },
  {
    id: "games",
    title: "Spiel eine Runde",
    text: "Rätsel, Schach und Duelle.",
    scene: "games",
    hue: 160,
    seconds: 3.8,
  },
  {
    id: "looks",
    title: "Mach es zu deinem",
    text: "Deine Farben, deine Apps.",
    scene: "looks",
    hue: 310,
    seconds: 3.8,
  },
  {
    id: "end",
    title: "Bereit?",
    text: "Alles Weitere zeigt dir Alo, wenn du es öffnest.",
    scene: "end",
    hue: 262,
    seconds: 3.2,
  },
];

export function filmSeen(storage: Pick<Storage, "getItem">) {
  try {
    return storage.getItem(FILM_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

export function markFilmSeen(storage: Pick<Storage, "setItem">) {
  try {
    storage.setItem(FILM_SEEN_KEY, "1");
  } catch {
    /* Then it is offered again. */
  }
}
