import { useEffect, useRef, useState } from "react";
import { Pin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import type { LocalMessage } from "@/lib/local-chat";
import {
  canChangeSharedPin,
  visibleSharedPins,
  type PinTarget,
  type SharedPin,
} from "@/lib/nexus-shared-pins";

const COLUMNS = "id,user_id,room_id,conversation_id,content,pinned_at" as const;
export function NexusSharedPins({
  owner,
  target,
  messages,
}: {
  owner: string;
  target: PinTarget;
  messages: LocalMessage[];
}) {
  const [expanded, setExpanded] = useState(false);
  const [rows, setRows] = useState<SharedPin[]>([]);
  const [selected, setSelected] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [status, setStatus] = useState("");
  const alive = useRef(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const col = target.kind === "room" ? "room_id" : "conversation_id";
  const other = target.kind === "room" ? "conversation_id" : "room_id";
  async function reload() {
    const epoch = getAloOwnerEpoch(),
      sequence = ++generation.current;
    setReady(false);
    try {
      const { data, error } = await supabase
        .from("messages")
        .select(COLUMNS)
        .eq(col, target.id)
        .is(other, null)
        .not("pinned_at", "is", null)
        .order("pinned_at", { ascending: false })
        .limit(51);
      if (!alive.current || getAloOwnerEpoch() !== epoch || sequence !== generation.current) return;
      if (error) throw error;
      const verified = visibleSharedPins((data ?? []) as SharedPin[], target);
      setRows(verified.slice(0, 50));
      setTruncated(verified.length > 50);
      setReady(true);
      setStatus("");
    } catch {
      if (alive.current && getAloOwnerEpoch() === epoch && sequence === generation.current) {
        setRows([]);
        setReady(false);
        setStatus("Gemeinsame Pins konnten nicht geladen werden.");
      }
    }
  }
  useEffect(() => {
    alive.current = true;
    if (expanded) void reload();
    return () => {
      alive.current = false;
      generation.current++;
    };
    // Parent keys this panel by owner and target.
  }, [expanded, owner, target.id, target.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  async function change(
    row: Pick<LocalMessage, "id" | "user_id" | "room_id" | "conversation_id">,
    prior: string | null,
  ) {
    if (!expanded || !ready || lock.current || !canChangeSharedPin(row, target, owner)) return;
    const epoch = getAloOwnerEpoch();
    lock.current = true;
    setBusy(true);
    try {
      let q = supabase
        .from("messages")
        .update({ pinned_at: prior ? null : new Date().toISOString() })
        .eq("id", row.id)
        .eq("user_id", owner)
        .eq(col, target.id)
        .is(other, null);
      q = prior ? q.eq("pinned_at", prior) : q.is("pinned_at", null);
      const { data, error } = await q.select("id,pinned_at").maybeSingle();
      if (!alive.current || getAloOwnerEpoch() !== epoch) return;
      if (error || !data) throw error ?? new Error("conflict");
      setSelected("");
      await reload();
    } catch {
      if (alive.current && getAloOwnerEpoch() === epoch) {
        await reload();
        if (alive.current && getAloOwnerEpoch() === epoch)
          setStatus("Änderung nicht bestätigt. Bitte aktualisieren.");
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const own = messages
    .filter(
      (m) =>
        canChangeSharedPin(m, target, owner) &&
        m.content.trim() &&
        !rows.some((p) => p.id === m.id),
    )
    .slice(-30)
    .reverse();
  return (
    <details
      className="space-y-2 border-t border-border pt-3"
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium">
        <Pin className="mr-1 inline size-4" aria-hidden="true" /> Gemeinsame Pins
      </summary>
      {expanded && (
        <>
          <p className="text-xs text-muted-foreground">
            Für alle berechtigten Chatteilnehmer sichtbar. Nur eigene Nachrichten können hier
            angeheftet oder gelöst werden. Persönliche Pins bleiben unverändert.
          </p>
          <button
            type="button"
            className="rounded-full border px-3 py-1.5 text-sm"
            disabled={busy}
            onClick={() => void reload()}
          >
            Aktualisieren
          </button>
          {ready && (
            <>
              <ul className="space-y-2">
                {rows.map((row) => (
                  <li key={row.id} className="rounded-lg border p-3 text-sm">
                    <p className="break-words">{row.content.slice(0, 180) || "Anhang"}</p>
                    {canChangeSharedPin(row, target, owner) && (
                      <button
                        type="button"
                        className="mt-2 rounded-full border px-3 py-1.5"
                        disabled={busy}
                        onClick={() => void change(row, row.pinned_at)}
                      >
                        Für alle lösen
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {rows.length === 0 && (
                <p className="text-sm text-muted-foreground">Keine gemeinsamen Pins.</p>
              )}
              {truncated && (
                <p className="text-xs text-muted-foreground">
                  Die neuesten 50 Pins werden angezeigt.
                </p>
              )}
              <label className="block text-sm">
                Eigene geladene Nachricht
                <select
                  className="block w-full rounded-lg border bg-background p-2"
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">Auswählen…</option>
                  {own.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.content.slice(0, 100)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={busy || !own.some((m) => m.id === selected)}
                className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
                onClick={() => {
                  const m = own.find((m) => m.id === selected);
                  if (m) void change(m, null);
                }}
              >
                Für alle anheften
              </button>
            </>
          )}
          {status && (
            <p role="status" className="text-xs">
              {status}
            </p>
          )}
        </>
      )}
    </details>
  );
}
