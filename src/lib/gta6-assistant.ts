import { formatGta6Money } from "./gta6-catalog";
import { activeGta6MissableWarnings } from "./gta6-checklists";
import { GTA6_GOAL_COUNT } from "./gta6-completion";
import {
  currentGta6Chapter,
  formatGta6Count,
  gta6GoalsDone,
  gta6StoryDone,
  gta6TrophiesDone,
  gta6TrophyState,
  nearlyDoneGta6Goals,
  nextGta6Mission,
  whoLabel,
} from "./gta6-guide";
import type { Gta6Progress } from "./gta6-progress";
import { GTA6_STORY_TOTAL } from "./gta6-story";
import { GTA6_TROPHIES } from "./gta6-trophies";

/**
 * Lokale Antwortquelle für Mira. Nur nach Freigabe mit einem Spielstand aufrufen.
 */

export function buildGta6Snapshot(progress: Gta6Progress): string {
  const found = progress.collectibles.filter((entry) => entry.found).length;
  return [
    `Geld: ${formatGta6Money(progress.money)}`,
    `Story: ${progress.storyPercent} %`,
    `Missionen: ${gta6StoryDone(progress)}/${GTA6_STORY_TOTAL}`,
    `100-%-Liste: ${gta6GoalsDone(progress)}/${GTA6_GOAL_COUNT}`,
    `Trophäen: ${gta6TrophiesDone(progress)}/${GTA6_TROPHIES.length}`,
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
        "Tipp: Trage Einnahmen und Ausgaben direkt im Hub unter Start ein.",
      ].join("\n\n"),
    };
  }

  if (has("mission", "aufgabe", "story", "kapitel", "nächste")) {
    const next = nextGta6Mission(progress);
    const own = progress.missions.filter((mission) => !mission.done).slice(0, 5);
    return {
      topic: "missionen",
      answer: [
        `Story: ${gta6StoryDone(progress)} von ${GTA6_STORY_TOTAL} Missionen.`,
        next
          ? `Als Nächstes in Kapitel ${currentGta6Chapter(progress).number}: ${next.title} (${whoLabel(next.who)}), Start: ${next.where}.`
          : "Die Geschichte hast du durch.",
        own.length > 0
          ? `Deine eigenen Ziele:\n${own.map(({ title }) => `- ${title}`).join("\n")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n\n"),
    };
  }

  if (has("troph", "erfolg", "platin")) {
    const open = GTA6_TROPHIES.filter(
      (trophy) => !trophy.hidden && gta6TrophyState(progress, trophy) === "open",
    ).slice(1, 5);
    return {
      topic: "trophaeen",
      answer: [
        `Trophäen: ${gta6TrophiesDone(progress)} von ${GTA6_TROPHIES.length}.`,
        open.length > 0
          ? `Noch offen, zum Beispiel:\n${open.map(({ name, text }) => `- ${name}: ${text}`).join("\n")}`
          : "Von den sichtbaren Trophäen fehlt keine mehr.",
      ].join("\n\n"),
    };
  }

  if (has("100", "prozent", "komplett")) {
    const near = nearlyDoneGta6Goals(progress);
    return {
      topic: "hundert-prozent",
      answer: [
        `100-%-Liste: ${gta6GoalsDone(progress)} von ${GTA6_GOAL_COUNT} Punkten.`,
        near.length > 0
          ? `Am weitesten bist du bei:\n${near.map(({ goal, value }) => `- ${goal.label}: ${formatGta6Count(goal, value)} von ${formatGta6Count(goal, goal.target)}`).join("\n")}`
          : "Zähle im Hub unter 100 % mit, dann zeige ich dir, was fast fertig ist.",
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
      answer: `In deiner Garage ${progress.garage.length === 1 ? "steht 1 Fahrzeug" : `stehen ${progress.garage.length} Fahrzeuge`}:\n${lines}`,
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
      answer: "Offizielle Ankündigungen findest du im Hub unter Infos.",
    };
  }

  if (has("hilfe", "help", "was kannst")) {
    return {
      topic: "hilfe",
      answer: [
        "Ich kenne deinen gespeicherten Spielstand. Frag mich zum Beispiel nach:",
        "- Geld und letzte Buchungen",
        "- der nächsten Mission",
        "- Trophäen und der 100-%-Liste",
        "- Garage und Tuning",
        "- Sammelobjekten und Kartenmarkierungen",
        "- verpassbaren Inhalten",
      ].join("\n"),
    };
  }

  return {
    topic: "ueberblick",
    answer: [
      `Dein Stand: ${buildGta6Snapshot(progress)}`,
      "Frag mich nach Missionen, Trophäen, der 100-%-Liste, Geld oder deiner Garage.",
    ].join("\n\n"),
  };
}
