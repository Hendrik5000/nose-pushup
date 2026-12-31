const days = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export function connectPlan(sentence: string, now = new Date()) {
  const game = sentence.match(/schach|tischtennis|badminton|kicker|darts/i)?.[0];
  if (!game) return null;
  const day = days.findIndex((d) => new RegExp("\\b" + d + "\\b", "i").test(sentence));
  const date = new Date(now);
  if (day >= 0) date.setDate(now.getDate() + ((day - now.getDay() + 7) % 7));
  const relative =
    day < 0 && /\bmorgen\b/i.test(sentence) ? 1 : day < 0 && /\bheute\b/i.test(sentence) ? 0 : null;
  if (relative !== null) date.setDate(now.getDate() + relative);
  const knownDay = day >= 0 || relative !== null;
  const clock = sentence.match(/\bum\s+(\d{1,2})(?::(\d{2})(?:\s*Uhr)?|\s*Uhr)\b/i);
  const hours = clock ? Number(clock[1]) : -1;
  const minutes = clock ? Number(clock[2] ?? "0") : -1;
  const time =
    hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59
      ? ` · ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} Uhr`
      : "";
  const when = knownDay
    ? days[date.getDay()] + " " + date.toLocaleDateString("de-DE") + time
    : "Termin offen" + time;
  const task = sentence.match(
    /\b(\d{1,3}|fünf|zehn|zwanzig)\s+(Liegestütze|Kniebeugen|Burpees|Push-ups)\b/i,
  );
  return {
    name: game[0].toUpperCase() + game.slice(1).toLowerCase() + "turnier · " + when,
    challenge: task
      ? "Freiwillig " + (/verlier/i.test(sentence) ? "nach einer Niederlage " : "") + "– " + task[0]
      : "",
  };
}
export function invitation(name: string, players: string[], challenge: string) {
  const names = players.map((player) => player.trim());
  if (
    !name.trim() ||
    name.trim().length > 60 ||
    ![4, 8].includes(names.length) ||
    names.some((n) => !n || n.length > 60) ||
    new Set(names.map((n) => n.toLocaleLowerCase("de-DE"))).size !== names.length
  )
    return "";
  const pairs = names.flatMap((p, i) => (i % 2 ? [] : [p + " gegen " + names[i + 1]]));
  const task = challenge.trim();
  const optional = task && !/^freiwillig\b/i.test(task) ? "Freiwillig: " + task : task;
  return [
    "Spielst du mit? " + name.trim(),
    "Erste Runde",
    ...pairs,
    players.length === 8 ? "Danach Halbfinale und Finale." : "Danach Finale.",
    optional,
  ]
    .filter(Boolean)
    .join("\n");
}
