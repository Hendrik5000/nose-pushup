import { applyTheme, isThemeId, type ThemeId } from "./theme";

const KEY = "alo-theme-choice";
type Choice = { user: string; theme: ThemeId };

/** What was picked since Alo was opened. It is newer than any answer still on its way. */
let picked: Choice | null = null;

/** What was picked on this device and has not reached the account yet. */
function waiting(): Choice | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Choice | null;
    return typeof value?.user === "string" && isThemeId(value.theme) ? value : null;
  } catch {
    return null;
  }
}
function setWaiting(choice: Choice | null) {
  try {
    if (choice) window.localStorage.setItem(KEY, JSON.stringify(choice));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Without storage the choice counts until Alo is closed.
  }
}

async function save({ user, theme }: Choice): Promise<boolean> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.from("profiles").update({ theme }).eq("id", user);
    if (error) return false;
  } catch {
    return false;
  }
  const now = waiting();
  if (now?.user === user && now.theme === theme) setWaiting(null);
  return true;
}

/** Shows the colours at once and keeps them in the account. False: the account has not got them. */
export async function chooseTheme(user: string | null | undefined, theme: ThemeId) {
  applyTheme(theme);
  if (!user) return false;
  picked = { user, theme };
  setWaiting(picked);
  return save(picked);
}

/** The colours the account remembers, unless this device knows of a newer choice. */
export function applyAccountTheme(user: string, theme: unknown) {
  const kept = waiting();
  if (kept?.user === user) {
    applyTheme(kept.theme);
    void save(kept);
  } else if (picked?.user === user) applyTheme(picked.theme);
  else if (isThemeId(theme)) applyTheme(theme);
}
