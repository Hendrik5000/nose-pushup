import { useState } from "react";
import { getAloOwner, listAlo } from "@/lib/alo-store";
import { readLocal } from "@/lib/local-store";
import { dateKeyOffset, recordedSleepHours, type LogStore } from "@/lib/sleep-log";
export function DaySummary({ owner }: { owner: string }) {
  const [report, setReport] = useState("");
  return (
    <details
      onToggle={(event) => {
        if (!event.currentTarget.open || getAloOwner() !== owner) {
          setReport("");
          return;
        }
        const tasks = listAlo("task", owner).filter((item) => !item.body.done).length;
        const hours = recordedSleepHours(readLocal<LogStore>("sleep-log", {})?.[dateKeyOffset(0)]);
        setReport(
          tasks +
            " offene Aufgaben · " +
            (hours === null
              ? "Heute keine Schlafdauer eingetragen"
              : hours.toLocaleString("de-DE") + " h Schlaf eingetragen"),
        );
      }}
    >
      <summary className="cursor-pointer py-2">Aufgaben und Schlaf auf diesem Gerät</summary>
      {report && <p>{report}</p>}
    </details>
  );
}
