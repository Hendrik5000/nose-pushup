import type { AloBody, AloRecord } from "@/lib/alo-store";
import type { DeviceReminderState } from "@/lib/alo-task-reminder";
import { taskCardSummary } from "@/lib/alo-task-summary";

export function AloTaskSummary({
  body,
  rows,
  today,
  deviceState,
}: {
  body: AloBody;
  rows: readonly AloRecord[];
  today: string;
  deviceState: DeviceReminderState;
}) {
  const summary = taskCardSummary({ body, rows, today, deviceState });
  return (
    <>
      {summary.text && <p className="text-xs text-muted-foreground break-words">{summary.text}</p>}
      {summary.next && (
        <p className="text-xs text-muted-foreground break-words">
          Nächster Schritt: {summary.next}
        </p>
      )}
      {summary.invalidChecklist && (
        <p className="text-xs text-muted-foreground">Teilschritte nicht lesbar.</p>
      )}
    </>
  );
}
