type Format = { mode?: string; duration_s: number; target_reps?: number };

const NAMES: Record<string, string> = { sprint: "Sprint", endurance: "Ausdauer" };
const length = (seconds: number) =>
  seconds >= 120 && seconds % 60 === 0 ? `${seconds / 60} Minuten` : `${seconds} Sekunden`;

/** What this battle is about, for example „Sprint · 60 Sekunden“. */
export function battleFormat({ mode, duration_s, target_reps }: Format): string {
  if (mode === "first_to" && target_reps) return `Zuerst ${target_reps} Wiederholungen`;
  return `${Object.hasOwn(NAMES, mode ?? "") ? NAMES[mode!] : "Zeitduell"} · ${length(duration_s)}`;
}

/** How it stands right now, from my side. */
export function battleLead(mine: number, theirs: number): string {
  if (mine === theirs) return "Gleichstand";
  return mine > theirs ? `Du führst mit ${mine - theirs}` : `${theirs - mine} zurück`;
}

/** How it ended, from my side. */
export function battleVerdict(mine: number, theirs: number): string {
  const lead = Math.abs(mine - theirs);
  if (!lead) return "Ihr habt gleich viele Wiederholungen geschafft.";
  const repetitions = lead === 1 ? "eine Wiederholung" : `${lead} Wiederholungen`;
  return mine > theirs
    ? `Du hast ${repetitions} mehr geschafft.`
    : `Dir ${lead === 1 ? "hat" : "haben"} ${repetitions} gefehlt.`;
}

/** Minutes and seconds, without a zero in front: 0:42, 4:05. */
export function battleTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
