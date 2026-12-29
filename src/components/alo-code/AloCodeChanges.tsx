import { memo, useMemo, useState } from "react";
import { countChanges, diffHunks } from "@/lib/alo-code/line-diff";
import { aloCodeSession, type AloCodeState } from "@/lib/alo-code/session";
import type { StagedFile } from "@/lib/alo-code/workspace";
import { cn } from "@/lib/utils";

const MAX_SHOWN_LINES = 400;

export function AloCodeChanges({ state }: { state: AloCodeState }) {
  return (
    <section
      className="mt-4 min-w-0 rounded-2xl border border-border/70 bg-card/75 p-4"
      aria-labelledby="alo-code-changes"
    >
      <h2 id="alo-code-changes" className="text-sm font-bold">
        {state.changes.length === 1
          ? "1 geänderte Datei"
          : `${state.changes.length} geänderte Dateien`}
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {state.published
          ? "Dieser Stand liegt auf GitHub."
          : "Entwurf, nur in diesem Tab. Prüfe ihn vor dem Pull Request."}
      </p>
      <ul className="mt-2 divide-y divide-border">
        {state.changes.map((file) => (
          <ChangedFile key={file.path} file={file} locked={state.busy !== null} />
        ))}
      </ul>
    </section>
  );
}

const ChangedFile = memo(function ChangedFile({
  file,
  locked,
}: {
  file: StagedFile;
  locked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const hunks = useMemo(() => diffHunks(file.before, file.after), [file]);
  const { added, removed } = useMemo(() => countChanges(hunks), [hunks]);
  const lines = hunks.flatMap((hunk, index) => [
    {
      key: `h${index}`,
      kind: "place" as const,
      text: `Ab Zeile ${file.after === null ? hunk.oldStart : hunk.newStart}`,
    },
    ...hunk.lines.map((line, at) => ({ key: `${index}-${at}`, ...line })),
  ]);
  const shown = all ? lines : lines.slice(0, MAX_SHOWN_LINES);
  return (
    <li className="min-w-0 py-1">
      <details onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className="min-h-11 cursor-pointer break-all py-3 text-sm">
          {file.path}{" "}
          <span className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
            {file.before === null ? "neu, " : file.after === null ? "gelöscht, " : ""}+{added} −
            {removed}
          </span>
        </summary>
        {open && (
          <>
            <div
              role="region"
              aria-label={`Änderungen in ${file.path}`}
              tabIndex={0}
              className="max-h-[60dvh] overflow-auto rounded-xl border border-border bg-background font-mono text-xs leading-5"
            >
              <div className="w-max min-w-full py-1">
                {shown.map(({ key, kind, text }) => (
                  <div
                    key={key}
                    className={cn(
                      "whitespace-pre px-3 text-foreground",
                      kind === "place" && "bg-muted py-1 font-sans text-muted-foreground",
                      kind === "add" && "bg-emerald-500/15",
                      kind === "remove" && "bg-red-500/15",
                    )}
                  >
                    {kind === "add" ? "+ " : kind === "remove" ? "− " : kind === "same" ? "  " : ""}
                    {text}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 py-2">
              {shown.length < lines.length && (
                <button
                  type="button"
                  className="min-h-11 rounded-xl border border-border px-4 text-sm"
                  onClick={() => setAll(true)}
                >
                  Alle {lines.length} Zeilen zeigen
                </button>
              )}
              <button
                type="button"
                className="min-h-11 rounded-xl border border-border px-4 text-sm disabled:opacity-40"
                disabled={locked}
                onClick={() => aloCodeSession.revert(file.path)}
              >
                Änderung verwerfen
              </button>
            </div>
          </>
        )}
      </details>
    </li>
  );
});
