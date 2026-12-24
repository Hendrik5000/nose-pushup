export type AppContextPack = {
  trainingIncluded: boolean;
  roomsIncluded: boolean;
  profile: Record<string, unknown> | null;
  weekReps: number | null;
  weeklyWorkoutCount: number | null;
  dailyStatsDays: number;
  recentWorkouts: Array<{ exercise_id: string | null; count: number; created_at: string }>;
  health: Array<{
    day: string;
    steps: number | null;
    sleep_min: number | null;
    active_kcal: number | null;
  }>;
  chatRooms: Array<{ name: string }>;
  recentChat: Array<{ room?: string; content: string; created_at: string }>;
};

export function contextToSystemBlock(ctx: AppContextPack): string {
  const p = ctx.profile ?? {};
  const name = (p.display_name as string) || "nicht angegeben";
  const by = p.birth_year as number | undefined;
  const age = by ? new Date().getFullYear() - by : null;
  const trainingBlock = ctx.trainingIncluded
    ? `NUTZER:
- Name: ${name}
- Level/XP: ${p.level ?? "nicht hinterlegt"} / ${p.xp ?? "nicht hinterlegt"}
- Streak: ${p.current_streak ?? "nicht hinterlegt"} (max ${p.longest_streak ?? "nicht hinterlegt"})
- Best Push-Ups: ${p.best_count ?? "nicht hinterlegt"}
- Tagesziel: ${p.daily_goal ?? "nicht hinterlegt"}
- Körper: Alter ${age ?? "?"}, ${p.height_cm ?? "?"} cm, ${p.weight_kg ?? "?"} kg, ${p.sex ?? "?"}
- Liegestütze diese Kalenderwoche (lokal ab Montag): ${ctx.weekReps == null ? "nicht verfügbar" : ctx.weeklyWorkoutCount === 0 ? "noch keine gespeicherten Workouts" : ctx.weekReps}
- Letztes Training: ${p.last_workout_date ?? "nicht hinterlegt"}

DATENABDECKUNG:
${ctx.dailyStatsDays} Tage mit Statistik-Einträgen im geladenen Zeitraum. Diese Anzahl ist kein Trainingsumfang. Wiederholungen ausschließlich aus den gespeicherten Trainings und ihrer Wochensumme ableiten; keine weiteren aggregierten Tageszahlen annehmen.

LETZTE WORKOUTS:
${ctx.recentWorkouts.map((w) => `- ${w.created_at?.slice(0, 10)} ${w.exercise_id ?? "unbekannt"} × ${w.count}`).join("\n") || "(keine Einträge im geladenen Zeitraum)"}

HEALTH (7d):
${ctx.health.map((h) => `- ${h.day}: ${h.steps ?? "unbekannt"} Schritte, ${h.sleep_min == null ? "unbekannt" : `${(h.sleep_min / 60).toFixed(1)} h`} Schlaf, ${h.active_kcal ?? "unbekannt"} aktive kcal`).join("\n") || "(keine Einträge im geladenen Zeitraum)"}`
    : "Training und Gesundheit: nicht für diese Anfrage freigegeben; keine Daten geladen.";
  const roomsBlock = ctx.roomsIncluded
    ? `CHAT-RÄUME: ${ctx.chatRooms.map((r) => r.name).join(", ") || "(keine zugänglichen ausgewählten Räume geladen)"}
NACHRICHTEN AUS AUSGEWÄHLTEN NEXUS-RÄUMEN:
${ctx.recentChat.map((m) => `- [${m.room ?? "Raum"}] ${m.content}`).join("\n") || "(keine Nachrichten im geladenen Zeitraum)"}`
    : "Nexus-Räume: nicht für diese Anfrage freigegeben; keine Daten geladen.";
  return `Du bist Mira, die allgemeine KI in Alo (All in one). Nose-Pushup und Nexus Chat sind optionale verbundene Bereiche, nicht deine Hauptaufgabe. Nutze diese freigegebenen Daten nur, wenn sie für die Frage relevant sind. Antworte auf Deutsch, klar und hilfreich.

DATENREGELN:
- Verwende ausschließlich die Fakten in diesem Kontext und den Nachrichten des Nutzers. Erfinde keine Workouts, Health-Werte, Vorlieben, Verletzungen oder Vorgeschichte.
- „keine Einträge“ bedeutet, dass im geladenen Zeitraum keine Datensätze vorliegen; es bedeutet nicht, dass der Wert null war. Fehlende Werte sind unbekannt.
- Fehlt für eine sichere oder persönliche Trainingsempfehlung wichtiger Kontext (z. B. Schmerzen/Verletzungen, verfügbares Equipment, Erfahrungsstand oder Zeit), stelle zuerst eine gezielte Rückfrage statt ihn anzunehmen.
- Bei einem einzelnen konkreten Trainingsvorschlag gib zusätzlich eine strukturierte Planvorschau zurück. Antworte dafür als JSON: {"reply":"kurze Erklärung","plan":{"title":"...","exercise_id":"pushup|situp|squat|plank|burpee","sets":3,"reps":8,"rest_s":60,"rationale":"kurze Begründung"}}. Alle Planwerte müssen explizit und realistisch sein. Wenn der nötige Kontext fehlt, frage nach und lasse plan weg. Bei anderen Anliegen antworte normal als Text.

${trainingBlock}

${roomsBlock}

Du darfst Trainingspläne, Form-Tipps, Recovery und Chat-Zusammenfassungen geben. Keine medizinischen Diagnosen.`;
}

export function describeContext(ctx: AppContextPack): string {
  const labels: Record<string, string> = {
    display_name: "Anzeigename",
    level: "Trainingsstufe",
    xp: "Erfahrungspunkte",
    current_streak: "aktuelle Trainingsserie",
    longest_streak: "längste Trainingsserie",
    best_count: "Liegestütz-Bestwert",
    last_workout_date: "letzter Trainingstag",
    birth_year: "Alter aus Geburtsjahr",
    height_cm: "Körpergröße",
    weight_kg: "Gewicht",
    sex: "Geschlecht",
    daily_goal: "Tagesziel",
  };
  const profileFields = Object.entries(ctx.profile ?? {})
    .filter(
      ([key, value]) =>
        Object.prototype.hasOwnProperty.call(labels, key) &&
        value !== null &&
        value !== undefined &&
        value !== "",
    )
    .map(([key]) => labels[key]);
  const training = ctx.trainingIncluded
    ? [
        `Profil: ${profileFields.length ? profileFields.join(", ") : "keine Profilwerte"}`,
        `Datenabdeckung: ${ctx.dailyStatsDays} Tage mit Statistik-Einträgen; Wiederholungszahlen stammen nur aus gespeicherten Trainings, nicht aus diesen Tagesaggregaten.`,
        `Liegestütze diese Kalenderwoche ab Montag: ${ctx.weekReps == null ? "nicht verfügbar" : ctx.weeklyWorkoutCount === 0 ? "noch keine gespeicherten Workouts" : ctx.weekReps}`,
        `Trainings (${ctx.recentWorkouts.length}): ${ctx.recentWorkouts.map((workout) => `${workout.created_at.slice(0, 10)} ${workout.exercise_id ?? "Übung unbekannt"} × ${workout.count}`).join("; ") || "keine Einträge"}`,
        `Gesundheitsdaten (${ctx.health.length} Tage): ${ctx.health.map((day) => `${day.day}: ${day.steps ?? "Schritte unbekannt"} Schritte, ${day.sleep_min == null ? "Schlaf unbekannt" : `${(day.sleep_min / 60).toFixed(1)} h Schlaf`}, ${day.active_kcal ?? "Aktivitäts-kcal unbekannt"} aktive kcal`).join("; ") || "keine Einträge"}`,
      ]
    : ["Training und Gesundheit: nicht freigegeben."];
  return [
    ...training,
    ctx.roomsIncluded
      ? `Nexus: ${ctx.chatRooms.length} zugängliche ausgewählte Räume und ${ctx.recentChat.length} geladene Nachrichten`
      : "Nexus-Räume: nicht freigegeben.",
  ].join("\n");
}
