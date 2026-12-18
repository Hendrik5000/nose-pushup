import { formatGta6Money } from "./gta6-catalog";
import { activeGta6MissableWarnings } from "./gta6-checklists";
import type { Gta6Progress } from "./gta6-progress";

/**
 * Der lokale GTA-Assistent: beantwortet Fragen aus dem gespeicherten
 * Spielstand, ohne Netzwerkzugriff. Für echte Recherche baut er einen Prompt
 * für Mira, den der Nutzer bewusst selbst sendet (keine automatischen
 * KI-Anfragen, BYOK bleibt unverändert).
 */

export function buildGta6Snapshot(progress: Gta6Progress): string {
  const openMissions = progress.missions.filter((mission) => !mission.done).length;
  const found = progress.collectibles.filter((entry) => entry.found).length;
  return [
    `Geld: ${formatGta6Money(progress.money)}`,
    `Story: ${progress.storyPercent} %`,
    `Offene Missionen: ${openMissions}`,
    `Garage: ${progress.garage.length} ${progress.garage.length === 1 ? "Fahrzeug" : "Fahrzeuge"}`,
    `Sammelobjekte: ${found}/${progress.collectibles.length}`,
    `Kartenmarkierungen: ${progress.markers.length}`,
  ].join(" · ");
}

export type Gta6AssistantReply = {
  topic: string;
  answer: string;
};

export function answerGta6Question(progress: Gta6Progress, question: string): Gta6AssistantReply {
  const query = question.toLowerCase();
  const has = (...keys: string[]) => keys.some((key) => query.includes(key));

  if (has("geld", "money", "cash", "dollar")) {
    const last = progress.moneyLog
      .slice(0, 3)
      .map((entry) => `- ${entry.reason}: ${formatGta6Money(entry.amount)}`)
      .join("\n");
    return {
      topic: "geld",
      answer: [
        `Aktuell hast du ${formatGta6Money(progress.money)}.`,
        last ? `Letzte Bewegungen:\n${last}` : "Noch keine Buchungen erfasst.",
        "Tipp: Trage Einnahmen und Ausgaben direkt im Hub unter Home ein.",
      ].join("\n\n"),
    };
  }

  if (has("mission", "aufgabe", "story", "kapitel")) {
    const open = progress.missions.filter((mission) => !mission.done).slice(0, 5);
    return {
      topic: "missionen",
      answer: [
        `Story-Fortschritt: ${progress.storyPercent} %.`,
        open.length > 0
          ? `Nächste offene Punkte:\n${open.map((mission) => `- [${mission.chapter}] ${mission.title}`).join("\n")}`
          : "Alle Missionen auf der Liste sind abgehakt.",
      ].join("\n\n"),
    };
  }

  if (has("fahrzeug", "auto", "garage", "tuning")) {
    if (progress.garage.length === 0) {
      return {
        topic: "garage",
        answer: "Deine Garage ist leer. Kaufe im Spiel ein Fahrzeug und trage es unter Garage ein.",
      };
    }
    const lines = progress.garage
      .map((vehicle) => {
        const done =
          vehicle.tuningDone.length > 0
            ? ` (Tuning: ${vehicle.tuningDone.join(", ")})`
            : " (kein Tuning)";
        return `- ${vehicle.name} [${vehicle.className}]${done}`;
      })
      .join("\n");
    return {
      topic: "garage",
      answer: `In deiner Garage stehen ${progress.garage.length} Fahrzeuge:\n${lines}`,
    };
  }

  if (has("sammel", "collect", "fund", "paket")) {
    const found = progress.collectibles.filter((entry) => entry.found).length;
    const open = progress.collectibles.filter((entry) => !entry.found).slice(0, 5);
    return {
      topic: "sammlungen",
      answer: [
        `Gefunden: ${found} von ${progress.collectibles.length}.`,
        open.length > 0
          ? `Offen:\n${open.map((entry) => `- ${entry.name} [${entry.category}]`).join("\n")}`
          : "Nichts mehr offen – stark!",
      ].join("\n\n"),
    };
  }

  if (has("verpas", "unique", "exklusiv")) {
    const warnings = activeGta6MissableWarnings(progress);
    return {
      topic: "verpassbares",
      answer: warnings.map((warning) => `- ${warning.title}: ${warning.detail}`).join("\n"),
    };
  }

  if (has("karte", "marker", "ort", "wegpunkt")) {
    if (progress.markers.length === 0) {
      return {
        topic: "karte",
        answer:
          "Noch keine Kartenmarkierungen. Lege unter Karte eigene Punkte für Aufträge, Shops oder Treffpunkte an.",
      };
    }
    return {
      topic: "karte",
      answer: `Deine Markierungen:\n${progress.markers.map((marker) => `- [${marker.category}] ${marker.label}`).join("\n")}`,
    };
  }

  if (has("news", "update", "patch", "rockstar")) {
    return {
      topic: "news",
      answer:
        "Offizielle Ankündigungen und Patch-Infos findest du im News-Bereich des Hubs. Für Live-Recherche nutze den Mira-Handoff unten.",
    };
  }

  if (has("hilfe", "help", "was kannst")) {
    return {
      topic: "hilfe",
      answer: [
        "Ich kenne deinen gespeicherten Spielstand. Frag mich zum Beispiel nach:",
        "- Geld und letzte Buchungen",
        "- offenen Missionen und Story-Fortschritt",
        "- Garage und Tuning",
        "- Sammelobjekten und Kartenmarkierungen",
        "- verpassbaren Inhalten",
        "Für aktuelle Infos aus dem Netz erzeuge ich einen Mira-Prompt zum selbst Senden.",
      ].join("\n"),
    };
  }

  return {
    topic: "ueberblick",
    answer: [
      `Dein Stand: ${buildGta6Snapshot(progress)}`,
      "Frag mich nach Geld, Missionen, Garage, Sammelobjekten oder verpassbaren Inhalten.",
    ].join("\n\n"),
  };
}

export function buildGta6MiraPrompt(progress: Gta6Progress, question: string): string {
  return [
    "Du bist der GTA-Assistent von Alo (inoffizielles Fan-Projekt, keine Verbindung zu Rockstar Games).",
    `Spielstand-Kurzfassung: ${buildGta6Snapshot(progress)}`,
    question.trim()
      ? `Frage: ${question.trim()}`
      : "Frage: (keine konkrete Frage – gib einen Überblick und konkrete Tipps für meinen Fortschritt)",
    "Antworte auf Deutsch, praktisch und konkret.",
  ].join("\n");
}
