/** Local calendar file for a single explicitly selected timetable occurrence (RFC 5545). */
type CalendarSlot = Readonly<{
  entry: Readonly<{
    id: string;
    day: number;
    title: string;
    start: string;
    end: string;
    room: string;
  }>;
  date: Date;
}>;

function escapeText(value: string) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/./gu, (char) => (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? "" : char))
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let part = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      lines.push(part);
      part = " ";
      bytes = 1;
    }
    part += char;
    bytes += size;
  }
  lines.push(part);
  return lines.join("\r\n");
}

function utcStamp(date: Date) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}

function wallTime(day: Date, time: string) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Ungültige Uhrzeit.");
  const [hour, minute] = time.split(":").map(Number);
  const local = new Date(day);
  local.setHours(hour, minute, 0, 0);
  if (local.getHours() !== hour || local.getMinutes() !== minute) {
    throw new Error("Die Uhrzeit existiert wegen der Zeitumstellung nicht.");
  }
  return local;
}

export function timetableCalendarFile(slot: CalendarSlot, now: Date): string {
  const { entry, date } = slot;
  if (!Number.isFinite(date.getTime()) || !Number.isFinite(now.getTime())) {
    throw new Error("Ungültiges Kalenderdatum.");
  }
  if ((date.getDay() + 6) % 7 !== entry.day || !entry.title.trim()) {
    throw new Error("Der Termin passt nicht zur Wochenvorlage.");
  }
  if (!/^[A-Za-z0-9-]{4,64}$/.test(entry.id)) throw new Error("Ungültiger Termin.");
  const start = wallTime(date, entry.start);
  const end = wallTime(date, entry.end);
  if (entry.end <= entry.start || end <= start) throw new Error("Ungültiger Zeitraum.");
  // A repeated wall-clock hour is not uniquely representable by the weekly template.
  // Reject offset changes within the occurrence or during its local day rather than guessing.
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 0, 0);
  if (dayStart.getTimezoneOffset() !== dayEnd.getTimezoneOffset()) {
    throw new Error("An Tagen mit Zeitumstellung ist kein eindeutiger Export verfügbar.");
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Alo//Stundenplan//DE",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${entry.id}-${utcStamp(start)}@alo-timetable`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(start)}`,
    `DTEND:${utcStamp(end)}`,
    `SUMMARY:${escapeText(entry.title)}`,
    ...(entry.room ? [`LOCATION:${escapeText(entry.room)}`] : []),
    "DESCRIPTION:Aus Alo-Wochenvorlage. Ferien und Ausfälle nicht berücksichtigt.",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function downloadTimetableCalendarFile(slot: CalendarSlot, now: Date): void {
  const file = timetableCalendarFile(slot, now);
  const url = URL.createObjectURL(new Blob([file], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = "alo-termin.ics";
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
