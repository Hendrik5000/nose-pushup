import { useEffect, useState } from "react";
import { buildAppContext, type AppContextPack } from "@/lib/ai-context";
import { ALO_EVENT, ALO_REMOTE_EVENT, getMiraGrants } from "@/lib/alo-store";
import { describeContext } from "@/lib/mira-context-presentation";

const OFF = "Aus. Mira erhält nur deine Frage und den Verlauf des Chats.";

/** What goes to the AI service with a question, as it stands right now. */
export function MiraSentData({ userId }: { userId: string }) {
  const [grants, setGrants] = useState(() => getMiraGrants(userId));
  const [context, setContext] = useState<AppContextPack | "loading" | "failed">("loading");
  const shared = grants.training || grants.rooms.length > 0;
  useEffect(() => {
    const refresh = () => {
      const next = getMiraGrants(userId);
      setGrants((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    window.addEventListener(ALO_EVENT, refresh);
    window.addEventListener(ALO_REMOTE_EVENT, refresh);
    return () => {
      window.removeEventListener(ALO_EVENT, refresh);
      window.removeEventListener(ALO_REMOTE_EVENT, refresh);
    };
  }, [userId]);
  useEffect(() => {
    if (!shared) return;
    let active = true;
    setContext("loading");
    buildAppContext(userId, grants).then(
      (next) => active && setContext(next),
      () => active && setContext("failed"),
    );
    return () => {
      active = false;
    };
  }, [userId, shared, grants]);
  return (
    <section className="space-y-2 text-sm" aria-label="Daten, die beim Senden mitgehen">
      <p className="whitespace-pre-line" role="status">
        {!shared
          ? OFF
          : context === "loading"
            ? "Freigegebene App-Daten werden geladen …"
            : context === "failed"
              ? "App-Daten sind gerade nicht verfügbar. Mira bekommt dann keine."
              : describeContext(context)}
      </p>
      <p className="text-xs text-muted-foreground">
        Dazu kommen deine Eingabe und die letzten Nachrichten des Chats, so viele auf einmal
        hineinpassen. Fehlende Werte bleiben unbekannt; es werden keine Trainings- oder
        Gesundheitswerte erfunden.
      </p>
      <p className="text-xs text-muted-foreground">
        Die App wählt anhand deiner Frage einen passenden KI-Anbieter und ein Modell.
      </p>
    </section>
  );
}
