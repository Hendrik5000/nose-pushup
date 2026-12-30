import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { useAutoGrowTextarea } from "@/hooks/useAutoGrowTextarea";
import { useSavedText } from "@/hooks/useSavedText";
import { describeFailure } from "@/lib/failure-text";
import "@/studio-details.css";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import { TrainingActionsSidebar } from "@/components/training/TrainingActionsSidebar";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowUp,
  BarChart3,
  BicepsFlexed,
  CalendarCheck,
  Check,
  ChevronRight,
  SquarePen,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { coachChat } from "@/lib/coach-chat.functions";
import { AppPageHeader } from "@/components/alo/AppPageHeader";
import { scrollMotion } from "@/lib/alo-motion";
import { celebrate } from "@/lib/alo-alive";
import { coachExerciseName, readLogged, reportDraft } from "@/lib/coach-log";
import { offerUndo } from "@/lib/undo";
import { scopedStorageKey } from "@/integrations/supabase/backendScope";
import { MiraAnswerText } from "@/components/mira/MiraAnswerText";
import { SettingsIcon } from "@/components/settings/SettingsPieces";
import { ExerciseFigure } from "@/components/training/ExerciseFigure";
import { ExerciseStage, exerciseTone } from "@/components/training/ExerciseStage";
import "@/components/training/coach-chat.css";

export const Route = createFileRoute("/_authenticated/coach")({
  head: () => ({
    meta: [
      { title: "Mira Health Coach — Alo" },
      {
        name: "description",
        content:
          "Mira begleitet dich bei Training, Schlaf und Erholung. Der bisherige Coach-Chat bleibt verfügbar.",
      },
    ],
  }),
  component: CoachRoute,
});

type Msg = {
  role: "user" | "assistant";
  content: string;
  actions?: string[];
};

/** Only explicitly account-scoped chats are readable; unowned legacy data stays untouched. */
const STORAGE_KEY = "coach-chat-v1";
const chatKey = (owner: string | null) => (owner ? scopedStorageKey(STORAGE_KEY, owner) : null);

function readChat(key: string | null): Msg[] {
  try {
    const stored = JSON.parse((key && localStorage.getItem(key)) || "[]");
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

const QUESTIONS = [
  { icon: BarChart3, turn: 0, text: "Wie war meine Woche?" },
  { icon: CalendarCheck, turn: 115, text: "Gib mir einen Trainingsplan für morgen" },
  { icon: BicepsFlexed, turn: -160, text: "Wie kann ich meine Brust wachsen lassen?" },
];
const REPORTS = ["pushup", "squat", "situp", "plank"];

/** What was really entered, with the person who shows the exercise. */
function Logged({ action }: { action: string }) {
  const logged = readLogged(action);
  if (!logged) return <p className="coach-logged">{action}</p>;
  return (
    <p className="coach-logged" data-figure-card="" {...exerciseTone(logged.id)}>
      <ExerciseStage id={logged.id} />
      <strong>{logged.text}</strong>
      <Check aria-hidden="true" />
    </p>
  );
}

function CoachRoute() {
  const { user } = Route.useRouteContext();
  return <CoachChatPage key={user.id} userId={user.id} />;
}

function CoachChatPage({ userId }: { userId: string }) {
  const send = useServerFn(coachChat);
  const [key] = useState(() => chatKey(userId));
  const [messages, setMessages] = useState<Msg[]>(() => readChat(key));
  const [input, setInput] = useSavedText("coach", userId);
  const revision = useRef(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useAutoGrowTextarea(inputRef, input);

  useEffect(() => {
    if (!key) return;
    try {
      if (messages.length) localStorage.setItem(key, JSON.stringify(messages.slice(-40)));
      else localStorage.removeItem(key);
    } catch {
      /* Without storage the chat lives as long as the page. */
    }
  }, [key, messages]);

  useEffect(() => {
    if (!messages.length) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: scrollMotion() });
  }, [messages, loading]);

  const ask = async (nextMsgs: Msg[]) => {
    if (getAloOwner() !== userId) return;
    const epoch = getAloOwnerEpoch();
    const current = () => getAloOwner() === userId && getAloOwnerEpoch() === epoch;
    revision.current++;
    setError(null);
    setMessages(nextMsgs);
    setLoading(true);
    try {
      const res = await send({
        data: { messages: nextMsgs.map(({ role, content }) => ({ role, content })) },
      });
      if (!current()) return;
      setMessages((m) => [...m, { role: "assistant", content: res.reply, actions: res.actions }]);
      if (res.actions.some(readLogged)) celebrate();
    } catch (e) {
      if (current()) setError(describeFailure(e, "Der Coach ist gerade nicht erreichbar."));
    } finally {
      if (current()) setLoading(false);
    }
  };

  const submit = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || loading || getAloOwner() !== userId) return;
    setInput("");
    await ask([...messages, { role: "user", content: text }]);
  };

  const clearChat = () => {
    if (loading || getAloOwner() !== userId) return;
    const before = messages;
    const cleared = ++revision.current;
    setMessages([]);
    setError(null);
    offerUndo("Chat geleert", () => {
      if (revision.current !== cleared) throw new Error("Der Chat wurde inzwischen fortgesetzt.");
      revision.current++;
      setMessages(before);
    });
  };

  /** Only the person knows how many it were, so the sentence waits with the number marked. */
  const report = (id: string) => {
    const draft = reportDraft(id);
    setInput(draft.text);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(draft.from, draft.to);
    });
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <main
      data-studio-coach=""
      className="mx-auto grid fit-layout h-[calc(var(--app-viewport-height,100dvh)-var(--homebar-bottom-space,0px)-12px)] w-full max-w-6xl grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-x-5 overflow-hidden px-5 pt-6 lg:grid-cols-[210px_minmax(0,1fr)] lg:items-stretch"
    >
      <AppPageHeader
        title="Health Coach"
        subtitle="Fragen und Training mit Mira"
        className="lg:col-span-2"
        actions={
          messages.length > 0 && (
            <button
              type="button"
              onClick={clearChat}
              disabled={loading}
              className="alo-page-header-button"
              aria-label="Chat leeren"
              title="Chat leeren"
            >
              <SquarePen size={18} aria-hidden="true" />
            </button>
          )
        }
      />

      <HomeAppMenuSidebar
        ariaLabel="Training"
        className="mt-5 min-w-0 rounded-2xl border border-border/60 bg-card/60 p-4 lg:col-start-1 lg:row-start-2 lg:sticky lg:top-6"
      >
        <TrainingActionsSidebar activePage="coach" />
      </HomeAppMenuSidebar>
      <section className="flex min-h-0 min-w-0 flex-col lg:col-start-2 lg:row-start-2">
        <div ref={scrollRef} data-coach-thread="" className="min-h-0 flex-1 overflow-y-auto">
          {messages.length === 0 && (
            <div className="coach-start">
              <div className="coach-hello" data-figure-card="" {...exerciseTone("pushup")}>
                <ExerciseStage id="pushup" />
                <div>
                  <h2>Dein Fitness-Coach</h2>
                  <p>Er kennt dein Training, deine Läufe und deine Serie.</p>
                </div>
              </div>
              <h3>Training eintragen</h3>
              <div className="coach-reports">
                {REPORTS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    data-figure-card=""
                    onClick={() => report(id)}
                    {...exerciseTone(id)}
                  >
                    <ExerciseStage id={id} />
                    {coachExerciseName(id)}
                  </button>
                ))}
              </div>
              <h3>Fragen</h3>
              <div className="settings-list">
                {QUESTIONS.map(({ icon, turn, text }) => (
                  <button
                    key={text}
                    type="button"
                    className="settings-place"
                    onClick={() => void submit(text)}
                  >
                    <SettingsIcon icon={icon} turn={turn} />
                    <span className="settings-words">
                      <strong>{text}</strong>
                    </span>
                    <ChevronRight className="settings-place-way" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <Link to="/ai" className="coach-quiet">
                Health Coach direkt in Mira öffnen
              </Link>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} data-speaker={m.role}>
              {m.role === "user" ? <p>{m.content}</p> : <MiraAnswerText text={m.content} />}
              {m.actions?.map((action, j) => (
                <Logged key={j} action={action} />
              ))}
            </div>
          ))}

          {loading && (
            <div role="status" className="coach-thinking" {...exerciseTone("pushup")}>
              <span className="alo-exercise-stage" aria-hidden="true">
                <ExerciseFigure id="pushup" moving />
              </span>
              Coach denkt nach
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="coach-problem">
            <span>{error}</span>
            {messages.at(-1)?.role === "user" && (
              <button type="button" onClick={() => void ask(messages)}>
                Erneut senden
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="alo-coach-composer"
          data-alo-field
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            aria-label="Nachricht an den Coach"
            placeholder="Frag den Coach…"
            rows={1}
            className="max-h-(--alo-composer-max)"
            disabled={loading}
          />
          <button type="submit" disabled={loading || !input.trim()} aria-label="Senden">
            <ArrowUp aria-hidden="true" />
          </button>
        </form>
      </section>
    </main>
  );
}
