import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { callSocial } from "@/lib/social";
import {
  readActivityConsent,
  writeActivityConsent,
  type ActivityConsentGateway,
  type ActivityConsentScope,
} from "@/lib/friend-activity-consent";
import { BUTTON } from "./parts";

export const activityConsentApi: ActivityConsentGateway = {
  currentOwner: () => ({ id: getAloOwner(), epoch: getAloOwnerEpoch() }),
  authenticatedUser: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw Error("Konto nicht bestätigt.");
    return data.user;
  },
  rpc: (name, args) => callSocial<unknown>(name, args),
};

/** Mounted only on the owner's existing friend-shared training. No implicit grant. */
export function FriendActivityConsent({ scope }: { scope: ActivityConsentScope }) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const request = useRef(0);
  const locked = useRef(false);
  useEffect(() => {
    return () => {
      request.current++;
    };
  }, []);
  const current = (generation: number) =>
    generation === request.current &&
    getAloOwner() === scope.ownerId &&
    getAloOwnerEpoch() === scope.epoch;
  const perform = async (include?: boolean) => {
    if (locked.current) return;
    locked.current = true;
    const generation = ++request.current;
    setBusy(true);
    setAsking(false);
    setStatus("");
    setLoaded(false);
    setChoice(null);
    try {
      const confirmed =
        include === undefined
          ? await readActivityConsent(activityConsentApi, scope)
          : await writeActivityConsent(activityConsentApi, scope, include);
      if (!current(generation)) return;
      setChoice(confirmed);
      setLoaded(true);
      if (include !== undefined)
        setStatus(include ? "Freigabe bestätigt." : "Freigabe widerrufen.");
    } catch {
      if (current(generation)) setStatus("Freigabe nicht bestätigt. Bitte erneut prüfen.");
    } finally {
      if (current(generation)) setBusy(false);
      locked.current = false;
    }
  };

  return (
    <div className="space-y-1 text-xs" aria-label="Zusätzliche Trainingsfreigabe">
      {loaded && choice !== null ? (
        <>
          <p>
            Trainingsübersicht für bestätigte Freunde:{" "}
            <strong>{choice ? "Freigegeben" : "Nicht freigegeben"}</strong>
          </p>
          {choice ? (
            <button
              type="button"
              className={BUTTON}
              disabled={busy}
              onClick={() => void perform(false)}
            >
              Freigabe widerrufen
            </button>
          ) : asking ? (
            <div className="space-y-2" role="group">
              <p>
                Diese Einheit zusätzlich in der Trainingsübersicht deiner bestätigten Freunde
                mitzählen? Das ist freiwillig und vergibt keine Punkte.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={BUTTON}
                  disabled={busy}
                  onClick={() => void perform(true)}
                >
                  Ja, zusätzlich freigeben
                </button>
                <button type="button" className={BUTTON} onClick={() => setAsking(false)}>
                  Abbrechen
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className={BUTTON}
              disabled={busy}
              onClick={() => setAsking(true)}
            >
              Zusätzlich freigeben
            </button>
          )}
        </>
      ) : loaded && choice === null ? (
        <p>Dieses Training ist derzeit nicht für die Freundesübersicht verfügbar.</p>
      ) : null}
      {!asking && (
        <button type="button" className={BUTTON} disabled={busy} onClick={() => void perform()}>
          {busy
            ? "Wird geprüft …"
            : loaded
              ? "Freigabe erneut prüfen"
              : "Trainingsübersicht prüfen"}
        </button>
      )}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
