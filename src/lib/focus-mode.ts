/**
 * Alo 1.229: Fokus-Modus (gerätelokal). Ein ehrlicher 25-Minuten-Timer:
 * keine Magie, keine Verstecken-Logik hier (die macht die UI) - nur Zustand,
 * Restzeit-Format und Ablaufprüfung.
 */

export const FOCUS_MINUTES = 25;

export type FocusState = {
  endsAt: number | null; // epoch ms
};

export function startFocus(now: number = Date.now()): FocusState {
  return { endsAt: now + FOCUS_MINUTES * 60_000 };
}

export function stopFocus(): FocusState {
  return { endsAt: null };
}

export function focusRemainingMs(state: FocusState, now: number = Date.now()): number {
  if (state.endsAt === null) return 0;
  return Math.max(0, state.endsAt - now);
}

export function focusExpired(state: FocusState, now: number = Date.now()): boolean {
  return state.endsAt !== null && now >= state.endsAt;
}

export function formatFocusRemaining(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
