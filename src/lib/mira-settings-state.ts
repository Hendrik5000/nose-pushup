import type { MiraReplyPreferences } from "./mira-reply-preferences";
import { MIRA_TEMPOS, type MiraVoiceChoice } from "./mira-voice";

/** What is set for Mira right now, one short line for every row of her settings. */
export type MiraSettingsFacts = {
  reply: MiraReplyPreferences;
  voice: MiraVoiceChoice;
  /** The name of the voice that speaks; null while the device names none. */
  voiceName: string | null;
  /** Own keys that are switched on, by the name of the service. */
  active: readonly string[];
  /** Keys that are there but switched off. */
  waiting: number;
  /** What is left of the free questions everybody shares; null if there are none. */
  shared: { remaining: number; limit: number } | null;
  grants: { training: boolean; rooms: readonly string[] };
  questions: number;
};

const LENGTH = { standard: "Normal lang", short: "Kurz", detailed: "Ausführlich" };
const ADDRESS = { informal: "Du", formal: "Sie", neutral: "ohne Anrede" };
const TONE = { friendly: "freundlich", focused: "direkt", professional: "professionell" };

const rooms = (count: number) => (count === 1 ? "1 Nexus-Raum" : `${count} Nexus-Räume`);

export function miraSettingsState(facts: MiraSettingsFacts) {
  const { reply, voice, active, waiting, shared, grants, questions } = facts;
  const tempo = MIRA_TEMPOS.find(({ value }) => value === voice.tempo)!.label;
  const given = [grants.training && "Training", grants.rooms.length && rooms(grants.rooms.length)]
    .filter(Boolean)
    .join(" und ");
  return {
    reply: [
      LENGTH[reply.length],
      reply.language === "en" ? "Englisch" : "Deutsch",
      reply.address && ADDRESS[reply.address],
      reply.tone && TONE[reply.tone],
    ]
      .filter(Boolean)
      .join(", "),
    voice: `${facts.voiceName ?? "Standardstimme"}, Tempo ${tempo.toLowerCase()}`,
    access: active.length
      ? `${active.join(" und ")} ${active.length > 1 ? "sind" : "ist"} aktiv`
      : waiting
        ? "Schlüssel hinterlegt, aber ausgeschaltet"
        : shared
          ? "Kostenlos über Alo, kein eigener Schlüssel"
          : "Noch nicht eingerichtet",
    grants: given ? `${given} freigegeben` : "Nichts freigegeben",
    sent: given
      ? `Deine Frage, der Chat und: ${given}`
      : "Nur deine Frage und der Verlauf des Chats",
    usage: questions
      ? `${questions} ${questions === 1 ? "Anfrage" : "Anfragen"} auf diesem Gerät`
      : "Noch keine Anfrage auf diesem Gerät",
    /** Whether Mira can answer at all, for the head of the page. */
    ready: active.length > 0 || Boolean(shared && shared.remaining > 0),
    head: active.length
      ? "Mira ist bereit"
      : shared
        ? shared.remaining > 0
          ? "Mira ist bereit"
          : "Heute sind keine kostenlosen Fragen mehr übrig"
        : "Mira braucht noch einen Zugang zur KI",
    way: active.length
      ? `Sie antwortet mit ${active.join(" oder ")}.`
      : shared
        ? `Kostenlos über Alo. Beim letzten Abgleich waren noch ${shared.remaining} von ${shared.limit} gemeinsamen Fragen für heute übrig.`
        : waiting
          ? "Dein Schlüssel ist da, aber ausgeschaltet. Schalte ihn unter „KI-Anbieter“ ein."
          : "Richte ihn unter „KI-Anbieter“ ein. Das geht auch kostenlos.",
  };
}
