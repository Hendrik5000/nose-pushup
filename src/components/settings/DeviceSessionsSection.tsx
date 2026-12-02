/**
 * Alo Phase 5: Geräte & Sitzungen. Liest nur eigene Sitzungen über die
 * auth.uid()-gebundene RPC list_my_sessions; Beenden nutzt ausschließlich
 * Supabase-Auth signOut (scope "others" bzw. "local") — kein Service-Key.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type SessionRow = {
  session_id: string;
  user_agent: string | null;
  created_at: string;
  last_active_at: string | null;
  is_current: boolean;
};

export function describeUserAgent(ua: string | null): string {
  if (!ua) return "Unbekanntes Gerät";
  const os = /iPhone|iPad/.test(ua)
    ? "iPhone/iPad"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "Mac"
        : /Windows/.test(ua)
          ? "Windows"
          : /Linux/.test(ua)
            ? "Linux"
            : "Gerät";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  return `${browser} auf ${os}`;
}

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }) : "–";

export function DeviceSessionsSection() {
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const { data, error: err } = await supabase.rpc("list_my_sessions");
    if (err) {
      setError("Sitzungen konnten nicht geladen werden. Bitte später erneut versuchen.");
      setRows([]);
      return;
    }
    setRows((data ?? []) as SessionRow[]);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signOutOthers = async () => {
    setBusy(true);
    const { error: err } = await supabase.auth.signOut({ scope: "others" });
    setBusy(false);
    setConfirming(false);
    if (err) {
      setError("Andere Geräte konnten nicht abgemeldet werden.");
      return;
    }
    setNotice("Alle anderen Geräte wurden abgemeldet.");
    void load();
  };

  const others = rows?.filter((r) => !r.is_current).length ?? 0;

  return (
    <div className="space-y-2">
      {rows === null ? (
        <p className="text-sm text-muted-foreground">Sitzungen werden geladen…</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li
              key={r.session_id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-border px-3 py-2"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{describeUserAgent(r.user_agent)}</p>
                <p className="text-xs text-muted-foreground">
                  Angemeldet {fmt(r.created_at)} · zuletzt aktiv {fmt(r.last_active_at)}
                </p>
              </div>
              {r.is_current ? (
                <span className="shrink-0 rounded-full bg-[var(--menu-accent)]/15 px-2 py-0.5 text-xs font-semibold">
                  Dieses Gerät
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      ) : null}
      {others > 0 && !confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 py-3 text-sm font-semibold transition hover:border-destructive"
        >
          Alle anderen Geräte abmelden ({others})
        </button>
      ) : null}
      {confirming ? (
        <div className="space-y-2 rounded-xl border border-destructive/50 p-3">
          <p className="text-sm">
            Wirklich alle anderen Geräte abmelden? Dieses Gerät bleibt angemeldet.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void signOutOthers()}
              className="min-h-11 rounded-xl bg-destructive px-4 text-sm font-semibold text-destructive-foreground disabled:opacity-50"
            >
              {busy ? "Wird abgemeldet…" : "Ja, abmelden"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold"
            >
              Abbrechen
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
