import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { classifyTask, loadProviders, selectProvider, toPayload } from "@/lib/ai-providers";
import { isSportsAccountCurrent } from "@/lib/account-football-favorites";
import type { FootballMatch, FootballTableRow } from "@/lib/football";
import type { MatchStatisticsSnapshot } from "@/lib/football-match-statistics";
import {
  MIRA_MATCH_BRIEFING_SYSTEM,
  MIRA_SPORTS_BRIEFING_SYSTEM,
  buildMatchBriefingPrompt,
  buildSportsBriefingContext,
  buildSportsBriefingPrompt,
  cleanSportsBriefingText,
  matchBriefingSourceLabel,
  matchBriefingStatisticsLabel,
  type MatchBriefingSource,
} from "@/lib/mira-sports-briefing";
import { recordMiraUsage } from "@/lib/mira-usage";
import { superAiChat } from "@/lib/super-ai.functions";

type Account = { userId: string | null; epoch: number };
type Question = { task: string; prompt: string; system: string; empty: string };

/** Fragt Mira nur auf Knopfdruck. Nach einem Kontowechsel wird keine Antwort mehr angezeigt. */
function useSportsQuestion({ userId, epoch }: Account) {
  const send = useServerFn(superAiChat);
  return async ({ task: topic, prompt, system, empty }: Question): Promise<string | null> => {
    if (!userId || !isSportsAccountCurrent(userId, epoch))
      return "Melde dich an und richte einen KI-Anbieter in Mira ein.";
    const task = classifyTask(topic);
    const { provider } = selectProvider(loadProviders(userId), task);
    if (!provider) return "Kein aktiver KI-Anbieter. Hinterlege einen Schlüssel in Mira.";
    try {
      const result = await send({
        data: {
          messages: [{ role: "user", content: prompt }],
          provider: toPayload(provider),
          task,
          systemExtra: system,
        },
      });
      if (!isSportsAccountCurrent(userId, epoch)) return null;
      recordMiraUsage({ userId, provider: result.provider, model: result.model, ok: true });
      return cleanSportsBriefingText(result.reply) ?? empty;
    } catch {
      if (!isSportsAccountCurrent(userId, epoch)) return null;
      recordMiraUsage({ userId, provider: provider.id, model: provider.model, ok: false });
      return "Mira konnte gerade nicht antworten. Versuche es noch einmal.";
    }
  };
}

/**
 * Der Aufrufer vergibt einen `key` aus Spiel, Stand und Quelle. Ändern sich die Daten,
 * verschwindet damit auch eine Antwort, die sich noch auf den alten Stand bezog.
 */
function MiraCard({
  label,
  note,
  source,
  ask,
}: {
  label: string;
  note?: string | null;
  source?: string;
  ask: () => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const start = async () => {
    if (busy) return;
    setBusy(true);
    setText("");
    const answer = await ask();
    if (!mounted.current) return;
    setText(answer ?? "");
    setBusy(false);
  };
  return (
    <section className="alo-sports-card alo-sports-mira" aria-label="Mira">
      <button type="button" className="alo-sports-button" disabled={busy} onClick={start}>
        <Sparkles aria-hidden="true" /> {label}
      </button>
      {busy && <p role="status">Mira liest die Spieldaten …</p>}
      {text && (
        <>
          <p role="status" className="alo-sports-mira-reply">
            {text}
          </p>
          {source && <p>{source}</p>}
        </>
      )}
      {!busy && !text && (
        <p>{note ?? "Mira bekommt diese Spieldaten erst, wenn du den Knopf antippst."}</p>
      )}
    </section>
  );
}

export function MiraMatchCard({
  account,
  competitionName,
  match,
  source,
  statistics,
}: {
  account: Account;
  competitionName: string;
  match: FootballMatch;
  source: MatchBriefingSource;
  statistics?: MatchStatisticsSnapshot;
}) {
  const question = useSportsQuestion(account);
  const label = matchBriefingStatisticsLabel(match, statistics);
  return (
    <MiraCard
      label="Mira zum Spiel fragen"
      note={label && `${label} · Mira erhält diese Werte nur beim Fragen.`}
      source={matchBriefingSourceLabel(source)}
      ask={() =>
        question({
          task: "Ein Fußballspiel aus vorliegenden Daten zusammenfassen",
          prompt: buildMatchBriefingPrompt(competitionName, match, source, statistics),
          system: MIRA_MATCH_BRIEFING_SYSTEM,
          empty: "Mira konnte aus den verfügbaren Spieldaten kein Fazit bilden.",
        })
      }
    />
  );
}

export function MiraLeagueCard({
  account,
  competitionName,
  table,
  matches,
}: {
  account: Account;
  competitionName: string;
  table: FootballTableRow[];
  matches: FootballMatch[];
}) {
  const question = useSportsQuestion(account);
  return (
    <MiraCard
      label={`Mira-Fazit: ${competitionName}`}
      ask={async () => {
        const context = buildSportsBriefingContext({
          leagueName: competitionName,
          table,
          matches,
        });
        if (!context) return "Es sind noch keine Spieldaten geladen.";
        return question({
          task: "Sport-Fazit aus echten Daten zusammenfassen",
          prompt: buildSportsBriefingPrompt(competitionName, context),
          system: MIRA_SPORTS_BRIEFING_SYSTEM,
          empty: "Mira konnte aus den geladenen Daten gerade kein Fazit bilden.",
        });
      }}
    />
  );
}
