import { useRef, useState } from "react";
import { buildErrorReportSummary } from "@/lib/error-report-summary";
import {
  clearFixedReports,
  exportErrorReportsJson,
  getErrorReports,
  markReportFixed,
  type ErrorReport,
} from "@/lib/error-reports";
import {
  errorReportPath,
  visibleErrorReports,
  type ErrorReportFilter,
} from "@/lib/error-report-view";

const PAGE_SIZE = 8;
const FILTERS = [
  { id: "open", label: "Offen" },
  { id: "fixed", label: "Markiert" },
  { id: "all", label: "Alle" },
] as const;

export function ErrorReportsPanel() {
  const [reports, setReports] = useState(getErrorReports);
  const [copyStatus, setCopyStatus] = useState("");
  const [copying, setCopying] = useState(false);
  const copyLock = useRef(false);
  const [filter, setFilter] = useState<ErrorReportFilter>("open");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const open = reports.filter((r) => !r.fixed);
  const visible = visibleErrorReports(reports, filter, query);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages - 1);

  const refresh = () => setReports(getErrorReports());

  const copySummary = async () => {
    if (copyLock.current || !visible.length) return;
    copyLock.current = true;
    setCopying(true);
    setCopyStatus("");
    const summary = buildErrorReportSummary(visible);
    try {
      await navigator.clipboard.writeText(JSON.stringify(summary, null, 2));
      setCopyStatus(`Kurzbericht für ${summary.total} ausgewählte Berichte kopiert.`);
    } catch {
      setCopyStatus("Kopieren nicht möglich. Erlaube die Zwischenablage und versuche es erneut.");
    } finally {
      copyLock.current = false;
      setCopying(false);
    }
  };

  const copyAll = async () => {
    if (copyLock.current) return;
    copyLock.current = true;
    setCopying(true);
    setCopyStatus("");
    try {
      await navigator.clipboard.writeText(exportErrorReportsJson());
      setCopyStatus("Vollständige Fehlerberichte kopiert. Prüfe den Inhalt, bevor du ihn teilst.");
    } catch {
      setCopyStatus("Kopieren nicht möglich. Erlaube die Zwischenablage und versuche es erneut.");
    } finally {
      copyLock.current = false;
      setCopying(false);
    }
  };

  if (reports.length === 0) {
    return (
      <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        <p>Keine gespeicherten Fehlerberichte.</p>
        <button
          type="button"
          onClick={refresh}
          className="min-h-11 shrink-0 rounded-full bg-muted px-4 text-xs font-semibold text-foreground"
        >
          Aktualisieren
        </button>
      </div>
    );
  }

  return (
    <div data-studio-detail="reports" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">
          {open.length} offen · {reports.length} gesamt
        </span>
        <button
          type="button"
          onClick={refresh}
          className="min-h-11 rounded-full bg-muted px-4 text-xs font-semibold text-foreground"
        >
          Aktualisieren
        </button>
      </div>
      <input
        type="search"
        aria-label="Fehlerberichte durchsuchen"
        placeholder="Meldung oder Bereich suchen"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setPage(0);
        }}
        className="min-h-11 w-full rounded-full bg-muted/50 px-4 text-base outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground"
      />
      <div className="flex flex-wrap items-center gap-2" aria-label="Fehlerstatus">
        {FILTERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => {
              setFilter(id);
              setPage(0);
            }}
            className={`min-h-11 rounded-full px-3 text-xs font-semibold ${
              filter === id ? "bg-foreground text-background" : "bg-muted text-foreground"
            }`}
          >
            {label} ·{" "}
            {id === "open"
              ? open.length
              : id === "fixed"
                ? reports.length - open.length
                : reports.length}
          </button>
        ))}
      </div>
      <p role="status" className="text-xs text-muted-foreground">
        {visible.length} Treffer
      </p>
      {visible.length ? (
        <ul className="space-y-2">
          {visible.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((r) => (
            <ReportRow key={r.id} report={r} onChange={refresh} />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
          Keine Fehlerberichte für diese Auswahl.
        </p>
      )}
      {pages > 1 && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
            className="min-h-11 rounded-full bg-muted px-3 text-sm disabled:opacity-40"
          >
            Zurück
          </button>
          <span className="text-xs text-muted-foreground">
            Seite {currentPage + 1} von {pages}
          </span>
          <button
            type="button"
            disabled={currentPage >= pages - 1}
            onClick={() => setPage(currentPage + 1)}
            className="min-h-11 rounded-full bg-muted px-3 text-sm disabled:opacity-40"
          >
            Weiter
          </button>
        </div>
      )}
      <p role="note" className="text-xs leading-relaxed text-muted-foreground">
        Kurzbericht: nur Anzahl, Bereich, Quelle, Art, Status und erkannte Fehlerkategorie der
        Treffer. Keine Meldungstexte, Kontokennungen, URLs, Zeitstempel oder technischen Details.
        Kopieren sendet nichts automatisch.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={copying || !visible.length}
          onClick={copySummary}
          className="min-h-11 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background disabled:opacity-40"
        >
          Kurzbericht kopieren ({visible.length})
        </button>
        <button
          type="button"
          disabled={open.length === reports.length}
          onClick={() => {
            clearFixedReports();
            refresh();
          }}
          className="min-h-11 rounded-full border border-border px-4 py-2 text-xs text-muted-foreground disabled:opacity-40"
        >
          Behobene löschen
        </button>
      </div>
      <details className="rounded-xl border border-border px-3 py-1 text-xs text-muted-foreground">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-foreground">
          Vollständiger Export
        </summary>
        <p className="mb-2 leading-relaxed">
          Kann persönliche Inhalte enthalten. Kopiert werden alle auf diesem Gerät gespeicherten
          Berichte, unabhängig vom Filter. Prüfe den Inhalt vor jedem manuellen Teilen.
        </p>
        <button
          type="button"
          disabled={copying}
          onClick={copyAll}
          className="mb-2 min-h-11 rounded-full border border-border px-4 py-2 font-semibold text-foreground disabled:opacity-40"
        >
          Alle Fehlerberichte kopieren
        </button>
      </details>
      {copyStatus && (
        <p role="status" className="text-xs font-medium text-foreground">
          {copyStatus}
        </p>
      )}
    </div>
  );
}

function ReportRow({ report: r, onChange }: { report: ErrorReport; onChange: () => void }) {
  return (
    <li className="space-y-2 rounded-xl bg-muted/40 p-3 text-left">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="break-words text-sm font-semibold text-foreground">
            {r.message.slice(0, 160)}
          </div>
          <div className="mt-1 break-words text-xs text-muted-foreground">
            {new Date(r.ts).toLocaleString("de-DE")} · {r.source} · {errorReportPath(r.route)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {r.fixed ? "Als behoben markiert" : "Offen"} ·{" "}
            {r.severity === "error" ? "Fehler" : r.severity === "warning" ? "Warnung" : "Hinweis"}
          </div>
        </div>
        {!r.fixed && (
          <button
            type="button"
            onClick={() => {
              markReportFixed(r.id);
              onChange();
            }}
            className="min-h-11 shrink-0 rounded-full border border-border px-3 text-xs"
          >
            Als behoben markieren
          </button>
        )}
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="min-h-9 cursor-pointer py-2 font-semibold text-foreground">
          Technische Details
        </summary>
        <p className="break-all">{r.route}</p>
        <p className="break-words">{r.message}</p>
        {r.stack && (
          <pre className="mt-2 whitespace-pre-wrap break-all">{r.stack.slice(0, 600)}</pre>
        )}
      </details>
    </li>
  );
}
