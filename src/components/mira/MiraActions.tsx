import { useEffect, useState } from "react";
import { ALO_EVENT, ALO_REMOTE_EVENT } from "@/lib/alo-store";
import {
  notesForMira,
  previewMode,
  previewTask,
  confirmAction,
  undoAction,
  openTask,
  type Plan,
  type Result,
} from "@/lib/mira-actions";
import "./MiraActions.css";

type Props = { userId: string; question?: string };
export function MiraActions({ userId, question }: Props) {
  return <Actions key={JSON.stringify([userId, question])} userId={userId} question={question} />;
}
function Actions({ userId, question = "" }: Props) {
  const [picker, setPicker] = useState<ReturnType<typeof notesForMira>>();
  const [plan, setPlan] = useState<Plan>();
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Was möchtest du ändern?");
  function run(action: () => void) {
    setError("");
    try {
      action();
    } catch (e) {
      setPlan(undefined);
      setError(
        e instanceof Error && !(e instanceof DOMException) && !(e instanceof SyntaxError)
          ? e.message
          : "Bitte prüfe den Gerätespeicher und versuche es erneut.",
      );
    }
  }
  useEffect(() => {
    // Prepare a reversible proposal only. Reading notes still requires the picker.
    if (/notiz|aufgabe|nicht|kein/i.test(question)) return;
    const dark = /dunkelmodus|dark mode/i.test(question);
    const light = /hellmodus|light mode/i.test(question);
    if (dark !== light) run(() => setPlan(previewMode(userId, dark ? "dark" : "light")));
  }, [question, userId]);
  useEffect(() => {
    if (!picker && plan?.kind !== "task") return;
    function refresh() {
      run(() => {
        setPicker(undefined);
        if (plan?.kind === "task") {
          setPlan(undefined);
          setPlan(previewTask(userId, plan.note));
        } else setPicker(notesForMira(userId));
      });
    }
    const events = [ALO_EVENT, ALO_REMOTE_EVENT, "storage", "focus"];
    events.forEach((event) => window.addEventListener(event, refresh));
    return () => events.forEach((event) => window.removeEventListener(event, refresh));
  }, [userId, picker, plan]);
  function reset() {
    setPicker(undefined);
    setPlan(undefined);
    setResult(undefined);
    setError("");
    setStatus("Was möchtest du ändern?");
  }
  const modeLabel = (mode: string) => (mode === "dark" ? "Dunkel" : "Hell");
  const message =
    error ||
    (plan
      ? plan.kind === "task"
        ? `Aufgabe „${plan.note.title}“ in der Tagesübersicht erstellen? Die Notiz bleibt erhalten. Bei aktiver Synchronisierung wird die Aufgabe synchronisiert.`
        : `Alo auf diesem Gerät dauerhaft auf „${modeLabel(plan.target)}“ stellen?`
      : picker
        ? picker.notes.length
          ? "Wähle eine Notiz für den Aufgabentitel."
          : "Keine passenden Notizen gefunden."
        : status);
  return (
    <section className="mira-actions" aria-label="Mira-Aktionen">
      <strong>Mira-Aktionen</strong>
      <p role="status" aria-atomic="true">
        <span key={message}>{message}</span>
      </p>
      <div>
        {plan ? (
          <>
            <button
              type="button"
              onClick={() =>
                run(() => {
                  const saved = confirmAction(plan);
                  setPlan(undefined);
                  setResult(saved);
                  setStatus(
                    saved.kind === "mode"
                      ? `„${modeLabel(saved.target)}“ ist aktiv und gespeichert.`
                      : "Aufgabe in der Tagesübersicht gespeichert.",
                  );
                })
              }
            >
              {plan.kind === "mode" ? "Modus übernehmen" : "Aufgabe erstellen"}
            </button>
            <button type="button" onClick={reset}>
              Abbrechen
            </button>
          </>
        ) : picker ? (
          <>
            {picker.notes.length > 0 && (
              <select
                aria-label="Notiz auswählen"
                value=""
                onChange={(event) => {
                  const note = picker.notes.find((n) => n.id === event.target.value);
                  if (note)
                    run(() => {
                      setPlan(previewTask(userId, note));
                      setPicker(undefined);
                    });
                }}
              >
                <option value="" disabled>
                  Notiz auswählen …
                </option>
                {picker.notes.map((note) => (
                  <option key={note.id} value={note.id}>
                    {note.kind === "note" ? "Training" : "Alo"} · {note.title}
                  </option>
                ))}
              </select>
            )}
            {!picker.training && (
              <small>
                Trainingsnotizen benötigen die Freigabe „Training & Gesundheit“ unter Quellen.
              </small>
            )}
            <button type="button" onClick={reset}>
              Abbrechen
            </button>
          </>
        ) : result ? (
          <>
            {result.kind === "task" && (
              <button type="button" onClick={() => run(() => openTask(result))}>
                Aufgabe öffnen
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                run(() => {
                  undoAction(result);
                  reset();
                  setStatus("Änderung rückgängig gemacht.");
                })
              }
            >
              Rückgängig
            </button>
            <button type="button" onClick={reset}>
              Fertig
            </button>
          </>
        ) : (
          <>
            {(["dark", "light"] as const).map((target) => (
              <button
                type="button"
                key={target}
                onClick={() => run(() => setPlan(previewMode(userId, target)))}
              >
                {modeLabel(target)}
              </button>
            ))}
            <button type="button" onClick={() => run(() => setPicker(notesForMira(userId)))}>
              Notiz → Aufgabe
            </button>
          </>
        )}
      </div>
    </section>
  );
}
