import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { AppIcon } from "@/components/alo/AppIcon";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { feedbackSuccess } from "@/lib/feedback";
import { checkScope, entries, studios, type Entry, type Scope, type Tool } from "@/lib/studio";
import { toolTurn } from "@/lib/tool-groups";
import { offerUndo } from "@/lib/undo";
import { Media } from "./Media";
import { Notebook } from "./Notebook";
import { Daily } from "./Daily";
import { STUDIO_ICONS } from "./studio-icons";
import "@/components/tools/tools.css";
import "./studio.css";

export type Panel = Scope & {
  tool: Tool;
  rows: Entry[];
  busy: boolean;
  run: (job: () => unknown | Promise<unknown>, done?: string) => Promise<boolean>;
  save: (row: Entry, remove?: boolean) => Promise<void>;
  /** Removes at once; for a few seconds it can be taken back. */
  remove: (row: Entry, then?: () => void) => void;
  /** Changes the text of an entry, and offers the way back. */
  rewrite: (row: Entry, text: string, message: string) => void;
  notice: (message: string) => void;
};
type Props = { owner: string; tool: Tool; close: () => void };
export function Studio(props: Props) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, () => -1);
  if (epoch < 0 || getAloOwner() !== props.owner) return <p role="status">Konto wird geprüft …</p>;
  return <Screen {...props} key={props.owner + epoch + props.tool} epoch={epoch} />;
}
const LOCAL: readonly Tool[] = ["inbox", "study", "prompts", "recipes", "travel", "board", "score"];
function Screen({ owner, epoch, tool, close }: Props & Scope) {
  const local = LOCAL.includes(tool);
  const [rows, setRows] = useState<Entry[]>([]),
    [ready, setReady] = useState(!local),
    [busy, setBusy] = useState(false),
    [status, notice] = useState("");
  const lock = useRef(false),
    active = useRef(true);
  const scope = { owner, epoch };
  const run: Panel["run"] = async (job, done = "") => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    notice("");
    try {
      checkScope(scope);
      await job();
      checkScope(scope);
      if (!active.current) return false;
      if (done) {
        notice(done);
        feedbackSuccess();
      }
      return true;
    } catch (e) {
      if (active.current) notice(e instanceof Error ? e.message : "Aktion fehlgeschlagen.");
      return false;
    } finally {
      lock.current = false;
      if (active.current) setBusy(false);
    }
  };
  const save: Panel["save"] = async (row, remove = false) => {
    if (!active.current) throw Error();
    setRows(await entries(scope, tool, row, remove));
  };
  // The way back also works when the tool was closed in the meantime.
  const takeBack = (job: () => Promise<Entry[]>) => () => {
    job()
      .then((items) => {
        if (active.current) setRows(items);
      })
      .catch((error) =>
        toast.error(error instanceof Error ? error.message : "Das ging nicht mehr."),
      );
  };
  const remove: Panel["remove"] = (row, then) =>
    void run(async () => {
      await save(row, true);
      then?.();
      offerUndo(
        `„${row.title}“ gelöscht`,
        takeBack(() => entries(scope, tool, { ...row, version: "" })),
      );
    });
  const rewrite: Panel["rewrite"] = (row, text, message) =>
    void run(async () => {
      await save({ ...row, text });
      offerUndo(
        message,
        takeBack(async () => {
          const now = (await entries(scope, tool)).find(({ id }) => id === row.id);
          if (now?.text !== text) throw Error("Der Eintrag wurde inzwischen geändert.");
          return entries(scope, tool, { ...now, text: row.text });
        }),
      );
    });
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    active.current = true;
    heading.current?.focus();
    let current = true;
    if (local)
      void entries({ owner, epoch }, tool)
        .then((items) => {
          if (current && !lock.current) setRows(items);
        })
        .catch(() => {
          if (current) notice("Gerätespeicher nicht verfügbar.");
        })
        .finally(() => {
          if (current) setReady(true);
        });
    return () => {
      current = false;
      active.current = false;
    };
  }, [tool, owner, epoch, local]);
  const panel = { owner, epoch, tool, rows, busy, notice, save, remove, rewrite, run };
  return (
    <main className="alo-studio" style={{ "--tool-turn": toolTurn(tool) } as CSSProperties}>
      <header>
        <button type="button" aria-label="Zurück zu den Werkzeugen" onClick={close} disabled={busy}>
          <ChevronLeft aria-hidden="true" />
        </button>
        <h1 ref={heading} tabIndex={-1}>
          {studios[tool][0]}
        </h1>
        <AppIcon id={tool} Icon={STUDIO_ICONS[tool]} turn={toolTurn(tool)} />
      </header>
      <p role="status" className="studio-status">
        {busy ? "Wird verarbeitet …" : status}
      </p>
      <section className="alo-tool-body" aria-label={studios[tool][0]} data-tool={tool}>
        {!ready ? null : ["pdf", "image", "qr", "check", "clip"].includes(tool) ? (
          <Media {...panel} />
        ) : ["inbox", "prompts", "travel", "board"].includes(tool) ? (
          <Notebook {...panel} />
        ) : (
          <Daily {...panel} />
        )}
      </section>
    </main>
  );
}
