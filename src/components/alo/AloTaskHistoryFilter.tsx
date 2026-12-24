import type { CompletionFilter } from "@/lib/alo-task-completion";

export function AloTaskHistoryFilter({
  filter,
  onChange,
  count,
  unknownCount,
}: {
  filter: CompletionFilter;
  onChange: (value: CompletionFilter) => void;
  count: number;
  unknownCount: number;
}) {
  return (
    <div className="space-y-1">
      <label className="block text-xs text-muted-foreground">
        Aufgabenansicht
        <select
          aria-label="Aufgabenansicht"
          className="w-full min-h-11"
          value={filter}
          onChange={(event) => {
            const value = event.currentTarget.value;
            if (
              value === "all" ||
              value === "completed" ||
              value === "today" ||
              value === "week" ||
              value === "unknown"
            )
              onChange(value);
          }}
        >
          <option value="all">Alle Aufgaben</option>
          <option value="completed">Alle erledigten Aufgaben</option>
          <option value="today">Heute erledigt</option>
          <option value="week">Diese Woche erledigt (ab Montag)</option>
          <option value="unknown">Erledigt · Datum unbekannt</option>
        </select>
      </label>
      {filter !== "all" && (
        <p role="status" className="text-xs text-muted-foreground">
          {count === 0
            ? "Keine Aufgaben in dieser Ansicht."
            : `${count} erledigte Aufgabe${count === 1 ? "" : "n"}`}
          {(filter === "today" || filter === "week") && unknownCount > 0
            ? ` · ${unknownCount} ohne bekanntes Abschlussdatum nicht im Zeitraum enthalten.`
            : ""}
        </p>
      )}
      {(filter === "today" || filter === "week") && (
        <p className="text-xs text-muted-foreground">Zeitraum in deiner Gerätezeitzone.</p>
      )}
    </div>
  );
}
