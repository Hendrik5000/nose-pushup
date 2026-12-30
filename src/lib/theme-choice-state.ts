import type { ThemeId } from "./theme";

export const THEME_CHOICE_KEY = "alo-theme-choice";
export type ThemeChoice = { user: string; theme: ThemeId };

type ChoiceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export async function saveVerifiedTheme(
  choice: ThemeChoice,
  deps: {
    readUser: () => Promise<string | null>;
    current: () => boolean;
    update: (choice: ThemeChoice) => Promise<{ id: string; theme: unknown } | null>;
  },
): Promise<boolean> {
  try {
    if (!deps.current() || (await deps.readUser()) !== choice.user || !deps.current()) return false;
    const row = await deps.update(choice);
    if (!deps.current() || row?.id !== choice.user || row.theme !== choice.theme) return false;
    return (await deps.readUser()) === choice.user && deps.current();
  } catch {
    return false;
  }
}

/** Pending colours are isolated by account and writes are serialized for each account. */
export function createThemeChoiceState(deps: {
  storage: () => ChoiceStorage;
  isTheme: (theme: unknown) => theme is ThemeId;
  apply: (theme: ThemeId) => void;
  write: (choice: ThemeChoice) => Promise<boolean>;
}) {
  let memory: ThemeChoice[] = [];
  let storageFailed = false;
  const picked = new Map<string, ThemeId>();
  const flights = new Map<string, { theme: ThemeId; result: Promise<boolean> }>();

  function read(): ThemeChoice[] {
    if (storageFailed) return memory;
    try {
      const parsed: unknown = JSON.parse(deps.storage().getItem(THEME_CHOICE_KEY) ?? "null");
      const entries = Array.isArray(parsed) ? parsed : [parsed];
      memory = entries.filter((entry): entry is ThemeChoice =>
        Boolean(entry && typeof entry.user === "string" && deps.isTheme(entry.theme)),
      );
    } catch {
      storageFailed = true;
    }
    return memory;
  }

  const waiting = (user: string) => read().find((choice) => choice.user === user);

  function setWaiting(user: string, theme: ThemeId | null) {
    memory = read().filter((choice) => choice.user !== user);
    if (theme) memory.push({ user, theme });
    if (storageFailed) return;
    try {
      if (memory.length) deps.storage().setItem(THEME_CHOICE_KEY, JSON.stringify(memory));
      else deps.storage().removeItem(THEME_CHOICE_KEY);
    } catch {
      storageFailed = true;
    }
  }

  function save(choice: ThemeChoice): Promise<boolean> {
    const active = flights.get(choice.user);
    if (active?.theme === choice.theme) return active.result;
    if (active) {
      return active.result.then(() =>
        waiting(choice.user)?.theme === choice.theme ? save(choice) : false,
      );
    }

    const result = Promise.resolve()
      .then(async () => {
        if (waiting(choice.user)?.theme !== choice.theme) return false;
        let saved = false;
        try {
          saved = await deps.write(choice);
        } catch {
          return false;
        }
        if (saved && waiting(choice.user)?.theme === choice.theme) setWaiting(choice.user, null);
        return saved;
      })
      .finally(() => {
        if (flights.get(choice.user)?.result === result) flights.delete(choice.user);
      });
    flights.set(choice.user, { theme: choice.theme, result });
    return result;
  }

  return {
    async choose(user: string | null | undefined, theme: ThemeId) {
      deps.apply(theme);
      if (!user) return false;
      picked.set(user, theme);
      setWaiting(user, theme);
      return save({ user, theme });
    },

    applyAccount(user: string, theme: unknown) {
      const kept = waiting(user);
      if (kept) {
        deps.apply(kept.theme);
        void save(kept);
      } else {
        const chosen = picked.get(user);
        if (chosen) deps.apply(chosen);
        else if (deps.isTheme(theme)) deps.apply(theme);
      }
    },
  };
}
