import { useId, useState } from "react";
import { FieldLeft } from "@/components/alo/AloLineField";
import { callSocial, REPORT_REASONS } from "@/lib/social";
import { BUTTON, FIELD, STRONG_BUTTON } from "./parts";

/** One report per content and account. Nobody but Alo's admins sees who sent it. */
export function ReportContent({
  kind,
  target,
  open: startOpen = false,
  onDone,
}: {
  kind: "message" | "club_post" | "app";
  target: string;
  open?: boolean;
  onDone?: () => void;
}) {
  const [open, setOpen] = useState(startOpen);
  const [reason, setReason] = useState<string>(REPORT_REASONS[0][0]);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"" | "busy" | "sent" | string>("");
  const id = useId();
  if (state === "sent")
    return (
      <p role="status" className="text-sm">
        Danke. Die Meldung wird von Alo geprüft.
      </p>
    );
  if (!open)
    return (
      <button type="button" className={BUTTON} onClick={() => setOpen(true)}>
        Melden
      </button>
    );
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        setState("busy");
        callSocial("report_content", {
          p_kind: kind,
          p_target: target,
          p_reason: reason,
          p_note: note,
        }).then(
          () => setState("sent"),
          (error: Error) => setState(error.message),
        );
      }}
    >
      <label className="block text-sm">
        Warum meldest du das?
        <select
          className={FIELD}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        >
          {REPORT_REASONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm" htmlFor={id}>
        Hinweis (freiwillig)
      </label>
      <textarea
        id={id}
        className={`${FIELD} py-2`}
        rows={2}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <FieldLeft value={note} max={500} />
      <p className="text-xs text-muted-foreground">
        Gesendet werden Grund, Hinweis und ein kurzer Ausschnitt des Inhalts.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={STRONG_BUTTON} disabled={state === "busy"}>
          {state === "busy" ? "Wird gesendet …" : "Meldung senden"}
        </button>
        <button
          type="button"
          className={BUTTON}
          onClick={() => {
            setOpen(false);
            onDone?.();
          }}
        >
          Abbrechen
        </button>
      </div>
      {state && state !== "busy" && (
        <p role="alert" className="text-sm">
          {state}
        </p>
      )}
    </form>
  );
}
