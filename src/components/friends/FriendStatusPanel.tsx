import { MessageCircleMore } from "lucide-react";
import { SettingsPlace } from "@/components/settings/SettingsPieces";
import { useEffect, useRef, useState } from "react";
import { FieldLeft, LineField } from "@/components/alo/AloLineField";
import { supabase } from "@/integrations/supabase/client";
import type { FriendEntry } from "@/lib/friends/friends-client";

type Status = { user_id: string; body: string; expires_at: string };
type Result = PromiseLike<{ data: unknown; error: unknown }>;
type Table = {
  select(columns: string): { in(column: string, values: string[]): Result };
  insert(values: Record<string, unknown>): Result;
  update(values: Record<string, unknown>): { eq(column: string, value: string): Result };
  delete(): { eq(column: string, value: string): Result };
};
const table = () => (supabase as unknown as { from(name: string): Table }).from("friend_statuses");

export function FriendStatusPanel({ userId, friends }: { userId: string; friends: FriendEntry[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Status[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [duration, setDuration] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now);
  const generation = useRef(0);
  const lock = useRef(false);
  const ids = [...new Set([userId, ...friends.map((f) => f.id)])].sort().join(",");
  useEffect(() => {
    generation.current += 1;
    setRows([]);
    setLoaded(false);
    setError("");
    setBusy(false);
    lock.current = false;
    return () => {
      generation.current += 1;
    };
  }, [ids, open]);
  useEffect(() => {
    if (!open) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [open]);

  async function run(action: "refresh" | "publish" | "delete") {
    if (
      !open ||
      lock.current ||
      (action === "publish" && (!loaded || !text.trim() || [...text.trim()].length > 120))
    )
      return;
    const ticket = generation.current;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const session = await supabase.auth.getUser();
      if (ticket !== generation.current) return;
      if (session.error || session.data.user?.id !== userId || session.data.user.is_anonymous)
        throw new Error();
      const own = rows.some((r) => r.user_id === userId);
      if (action === "publish") {
        const values = { body: text.trim(), duration_hours: duration };
        const result = await (own
          ? table().update(values).eq("user_id", userId)
          : table().insert({ ...values, user_id: userId }));
        if (result.error) throw new Error();
      } else if (action === "delete") {
        const result = await table().delete().eq("user_id", userId);
        if (result.error) throw new Error();
      }
      if (ticket !== generation.current) return;
      const { data, error: readError } = await table()
        .select("user_id,body,expires_at")
        .in("user_id", ids.split(","));
      if (readError || !Array.isArray(data)) throw new Error();
      if (ticket !== generation.current) return;
      if (
        action === "publish" &&
        !data.some((r) => r?.user_id === userId && r.body === text.trim())
      )
        throw new Error();
      if (action === "delete" && data.some((r) => r?.user_id === userId)) throw new Error();
      setRows(
        data.filter(
          (r): r is Status =>
            !!r &&
            typeof r.user_id === "string" &&
            ids.split(",").includes(r.user_id) &&
            typeof r.body === "string" &&
            typeof r.expires_at === "string" &&
            Number.isFinite(Date.parse(r.expires_at)),
        ),
      );
      setLoaded(true);
      setNow(Date.now());
      if (action === "publish" || action === "delete") setText("");
    } catch {
      if (ticket !== generation.current) return;
      setRows([]);
      setLoaded(false);
      setError("Status nicht verfügbar. Änderungen gegebenenfalls durch Aktualisieren prüfen.");
    } finally {
      if (ticket === generation.current) {
        lock.current = false;
        setBusy(false);
      }
    }
  }

  return (
    <section className="settings-fold space-y-2" data-open={open || undefined}>
      <button
        type="button"
        className="settings-place"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <SettingsPlace icon={MessageCircleMore} turn={140} title="Freundesstatus">
          Sag Freunden, was du gerade machst
        </SettingsPlace>
      </button>
      {open && (
        <>
          <p className="text-xs text-muted-foreground">
            Nur bestätigte Freunde sehen deinen Status bis zum Ablauf. Kein automatischer Versand.
          </p>
          <button
            type="button"
            disabled={busy}
            className="text-sm underline"
            onClick={() => void run("refresh")}
          >
            Status aktualisieren
          </button>
          {error && (
            <p role="status" className="text-xs text-muted-foreground">
              {error}
            </p>
          )}
          {loaded && (
            <>
              {rows
                .filter(
                  (r) =>
                    Date.parse(r.expires_at) > now &&
                    (r.user_id === userId || friends.some((f) => f.id === r.user_id)),
                )
                .map((r) => (
                  <p key={r.user_id} className="break-words text-sm">
                    <strong>
                      {r.user_id === userId
                        ? "Du"
                        : friends.find((f) => f.id === r.user_id)?.displayName}
                      :
                    </strong>{" "}
                    {r.body}
                  </p>
                ))}
              <label className="block text-xs">
                Neuer Status
                <LineField
                  maxLength={120}
                  className="block w-full rounded-xl border border-border bg-background p-2 text-sm"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <FieldLeft value={text} max={120} />
              <label className="block text-xs">
                Sichtbar für
                <select
                  className="ml-2 bg-background p-2"
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
                >
                  <option value={1}>1 Stunde</option>
                  <option value={4}>4 Stunden</option>
                  <option value={24}>24 Stunden</option>
                </select>
              </label>
              <button
                type="button"
                className="rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
                disabled={busy || !text.trim()}
                onClick={() => void run("publish")}
              >
                Für bestätigte Freunde veröffentlichen
              </button>
              {rows.some((r) => r.user_id === userId) && (
                <button
                  type="button"
                  className="block text-sm underline"
                  disabled={busy}
                  onClick={() => void run("delete")}
                >
                  Eigenen Status löschen (auch abgelaufenen)
                </button>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
