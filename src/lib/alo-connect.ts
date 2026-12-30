const days = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
export function connectPlan(sentence: string, now = new Date()) {
  const game = sentence.match(/schach|tischtennis|badminton|kicker|darts/i)?.[0];
  if (!game) return null;
  const day = days.findIndex((d) => new RegExp("\\b" + d + "\\b", "i").test(sentence));
  const date = new Date(now);
  if (day >= 0) date.setDate(now.getDate() + ((day - now.getDay() + 7) % 7));
  const when = day >= 0 ? days[day] + " " + date.toLocaleDateString("de-DE") : "Termin offen";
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
  const pairs = players.flatMap((p, i) =>
    i % 2 ? [] : [p.trim() + " gegen " + players[i + 1].trim()],
  );
  return [
    "Spielst du mit? " + name,
    "Erste Runde",
    ...pairs,
    players.length === 8 ? "Danach Halbfinale und Finale." : "Danach Finale.",
    challenge,
  ]
    .filter(Boolean)
    .join("\n");
}
