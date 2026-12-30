import { FileMinus, FilePenLine, FilePlus2 } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { PathText } from "@/components/work/WorkSteps";
import { countChanges, diffHunks } from "@/lib/alo-code/line-diff";
import { aloCodeSession, type AloCodeState } from "@/lib/alo-code/session";
import type { StagedFile } from "@/lib/alo-code/workspace";
import { cn } from "@/lib/utils";

const MAX_SHOWN_LINES = 400;

const lineCount = (count: number) => (count === 1 ? "1 Zeile" : `${count} Zeilen`);

export function AloCodeChanges({ state }: { state: AloCodeState }) {
  return (
    <section className="work-card" aria-labelledby="alo-code-changes">
      <h2 id="alo-code-changes">
        {state.changes.length === 1
          ? "1 geänderte Datei"
          : `${state.changes.length} geänderte Dateien`}
      </h2>
      <p>
        {state.published
          ? "Dieser Stand liegt auf GitHub."
          : "Entwurf, nur in diesem Tab. Prüfe ihn vor dem Pull Request."}
      </p>
      <ul className="code-files">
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
  const created = file.before === null;
  const gone = file.after === null;
  const cut = file.path.lastIndexOf("/") + 1;
  const [folder, name] = [file.path.slice(0, cut), file.path.slice(cut)];
  const hunks = useMemo(() => diffHunks(file.before, file.after), [file]);
  const { added, removed } = useMemo(() => countChanges(hunks), [hunks]);
  const lines = hunks.flatMap((hunk, index) => [
    {
      key: `h${index}`,
      kind: "place" as const,
      text: `Ab Zeile ${gone ? hunk.oldStart : hunk.newStart}`,
    },
    ...hunk.lines.map((line, at) => ({ key: `${index}-${at}`, ...line })),
  ]);
  const shown = all ? lines : lines.slice(0, MAX_SHOWN_LINES);
  return (
    <li>
      <details className="work-fold" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>
          {created ? (
            <FilePlus2 aria-hidden="true" />
          ) : gone ? (
            <FileMinus aria-hidden="true" />
          ) : (
            <FilePenLine aria-hidden="true" />
          )}
          <span>
            {name}
            <small>
              {folder && <PathText text={folder} />}
              {created && <em>neu</em>}
              {gone && <em>gelöscht</em>}
            </small>
          </span>{" "}
          <span
            className="code-count"
            aria-label={`${lineCount(added)} dazu, ${lineCount(removed)} weg`}
          >
            <b>+{added}</b> <b data-gone="">−{removed}</b>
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
            <div className="work-buttons">
              {shown.length < lines.length && (
                <button type="button" onClick={() => setAll(true)}>
                  Alle {lines.length} Zeilen zeigen
                </button>
              )}
              <button
                type="button"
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
