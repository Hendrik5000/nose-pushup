import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { checkScope, entries, studios, type Entry, type Scope, type Tool } from "@/lib/studio";
import { Media } from "./Media";
import { Notebook } from "./Notebook";
import { Daily } from "./Daily";
import "./studio.css";

export type Panel = Scope & {
  tool: Tool;
  rows: Entry[];
  busy: boolean;
  run: (job: () => unknown | Promise<unknown>, done?: string) => Promise<boolean>;
  save: (row: Entry, remove?: boolean) => Promise<void>;
  notice: (message: string) => void;
};
type Props = { owner: string; tool: Tool; close: () => void };
export function Studio(props: Props) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, () => -1);
  if (epoch < 0 || getAloOwner() !== props.owner) return <p role="status">Konto wird geprüft …</p>;
  return <Screen {...props} key={props.owner + epoch + props.tool} epoch={epoch} />;
}
function Screen({ owner, epoch, tool, close }: Props & Scope) {
  const [rows, setRows] = useState<Entry[]>([]),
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
      if (done) notice(done);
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
  const local = ["inbox", "study", "prompts", "recipes", "travel", "board", "score"].includes(tool);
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
        });
    return () => {
      current = false;
      active.current = false;
    };
  }, [tool, owner, epoch, local]);
  const panel = { owner, epoch, tool, rows, busy, notice, save, run };
  return (
    <main className="alo-studio">
      <header>
        <button type="button" onClick={close} disabled={busy}>
          ‹ Werkzeuge
        </button>
        <h1 ref={heading} tabIndex={-1}>
          {studios[tool][0]}
        </h1>
      </header>
      <p role="status">{busy ? "Wird verarbeitet …" : status}</p>
      <section aria-label={studios[tool][0]}>
        {["pdf", "image", "qr", "check", "clip"].includes(tool) ? (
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
