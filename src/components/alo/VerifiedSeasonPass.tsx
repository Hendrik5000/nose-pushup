import { useEffect, useRef, useState } from "react";
import { CheckCircle2, LockKeyhole } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import {
  parseVerifiedSeasonPass,
  passMilestones,
  type VerifiedSeasonPass as Pass,
} from "@/lib/verified-season-pass";

export function VerifiedSeasonPass({ owner, seasonId }: { owner: string; seasonId: string }) {
  const [open, setOpen] = useState(false);
  const [pass, setPass] = useState<Pass | null>(null);
  const [status, setStatus] = useState("");
  const [attempt, setAttempt] = useState(0);
  const request = useRef(0);
  useEffect(() => {
    if (!open) return;
    const generation = ++request.current,
      epoch = getAloOwnerEpoch();
    setPass(null);
    setStatus("Bestätigte Ereignisse werden geladen…");
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      name: string,
      args: Record<string, unknown>,
    ) => Promise<{ data: unknown; error: unknown }>;
    void rpc("alo_verified_season_pass", { p_season_id: seasonId })
      .then(({ data, error }) => {
        if (request.current !== generation || getAloOwnerEpoch() !== epoch) return;
        const parsed = error ? null : parseVerifiedSeasonPass(data, owner, seasonId);
        setPass(parsed);
        setStatus(parsed ? "" : "Der verifizierte Saisonpass ist noch nicht verfügbar.");
      })
      .catch(() => {
        if (request.current === generation && getAloOwnerEpoch() === epoch)
          setStatus("Der verifizierte Saisonpass ist noch nicht verfügbar.");
      });
    return () => {
      request.current++;
    };
  }, [open, owner, seasonId, attempt]);
  return (
    <details className="alo-season-fold" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Kostenloser Saisonpass</summary>
      {open && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Nur separat bestätigte Saisonereignisse schalten persönliche Meilensteine frei. Kein
            Kauf, keine automatische XP- oder Münzvergabe.
          </p>
          {status && (
            <p role="status" className="text-sm">
              {status}
            </p>
          )}
          {pass && (
            <>
              <p className="text-sm font-semibold">
                {pass.verifiedEvents.toLocaleString("de-DE")} bestätigte Ereignisse
              </p>
              <ol className="space-y-2">
                {passMilestones(pass).map((m) => (
                  <li key={m.count} className="flex items-center gap-3 rounded-xl border p-3">
                    {m.unlocked ? (
                      <CheckCircle2 className="size-5 text-foreground" aria-hidden="true" />
                    ) : (
                      <LockKeyhole className="size-5 text-muted-foreground" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <strong className="text-sm">{m.title}</strong>
                      <p className="text-xs text-muted-foreground">
                        {m.count} bestätigte Ereignisse
                      </p>
                    </div>
                    <span className="text-xs">{m.unlocked ? "Freigeschaltet" : "Gesperrt"}</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          <button
            type="button"
            className="rounded-full border px-3 py-1.5 text-sm"
            onClick={() => setAttempt((a) => a + 1)}
          >
            Aktualisieren
          </button>
        </div>
      )}
    </details>
  );
}
