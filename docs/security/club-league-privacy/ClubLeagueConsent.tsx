import { useEffect, useRef, useState } from "react";

export type ConsentState = {
  clubPublic: boolean;
  activityPublic: boolean;
  owner: boolean;
};
export type ConsentKind = "club" | "activity";
export type ConsentPort = {
  read: (accountId: string, clubId: string) => Promise<ConsentState>;
  write: (accountId: string, clubId: string, kind: ConsentKind, value: boolean) => Promise<void>;
};

export function ClubLeagueConsent({
  accountId,
  clubId,
  port,
}: {
  accountId: string;
  clubId: string;
  port: ConsentPort;
}) {
  // A new membership must never inherit the previous account's view or consent intent.
  return (
    <ConsentPanel key={JSON.stringify([accountId, clubId])} {...{ accountId, clubId, port }} />
  );
}

function ConsentPanel({
  accountId,
  clubId,
  port,
}: {
  accountId: string;
  clubId: string;
  port: ConsentPort;
}) {
  const [state, setState] = useState<ConsentState | null>(null);
  const [pending, setPending] = useState<ConsentKind | null>(null);
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<ConsentKind | null>(null);
  const [reload, setReload] = useState(0);
  const version = useRef(0);
  const writing = useRef(false);

  useEffect(() => {
    const current = ++version.current;
    setState(null);
    setNotice("");
    void port.read(accountId, clubId).then(
      (value) => {
        if (version.current === current) setState(value);
      },
      () => {
        if (version.current === current) setNotice("Datenschutzeinstellungen nicht verfügbar.");
      },
    );
    return () => {
      version.current++;
    };
  }, [accountId, clubId, port, reload]);

  async function save(kind: ConsentKind, next: boolean) {
    if (!state || writing.current || (kind === "club" && !state.owner)) return;
    if (next && confirm !== kind) return;
    writing.current = true;
    const current = version.current;
    setConfirm(null);
    setPending(kind);
    setNotice("");
    try {
      await port.write(accountId, clubId, kind, next);
      const actual = await port.read(accountId, clubId);
      if (version.current !== current) return;
      setState(actual);
      const saved = kind === "club" ? actual.clubPublic : actual.activityPublic;
      setNotice(saved === next ? "Gespeichert." : "Änderung nicht bestätigt. Bitte erneut prüfen.");
    } catch {
      if (version.current !== current) return;
      // The write could have arrived even if the response did not; do not show stale state.
      setState(null);
      setNotice("Speicherstatus unklar. Bitte neu laden.");
    } finally {
      writing.current = false;
      if (version.current === current) setPending(null);
    }
  }

  return (
    <details className="club-consent">
      <summary>Datenschutz der Club-Liga</summary>
      <p>Der Club bleibt intern nutzbar, auch wenn du nichts öffentlich teilst.</p>
      {!state ? (
        notice ? (
          <div>
            <p role="alert">{notice}</p>
            <button type="button" onClick={() => setReload((n) => n + 1)}>
              Neu laden
            </button>
          </div>
        ) : (
          <p role="status">Einstellungen werden geprüft …</p>
        )
      ) : (
        <>
          <p>
            Nur Clubs mit Freigabe und mindestens drei zustimmenden Mitgliedern erscheinen in der
            globalen Liga. Angezeigt werden Clubname, Ziel, Anzahl zustimmender Mitglieder und ihre
            gemeinsame Wochenleistung. Keine einzelnen Namen oder Werte.
          </p>
          <div className="consent-row">
            <div>
              <strong>Club in der Liga</strong>
              <small>
                {state.clubPublic ? "Freigegeben" : "Privat"}
                {state.owner ? "" : " · Nur die Clubleitung kann das ändern"}
              </small>
            </div>
            {state.owner && (
              <button
                type="button"
                aria-pressed={state.clubPublic}
                disabled={pending !== null}
                onClick={() => (state.clubPublic ? void save("club", false) : setConfirm("club"))}
              >
                {state.clubPublic ? "Freigabe entziehen" : "Freigeben"}
              </button>
            )}
          </div>
          <div className="consent-row">
            <div>
              <strong>Meine Wochenleistung</strong>
              <small>{state.activityPublic ? "Freigegeben" : "Nicht freigegeben"}</small>
            </div>
            <button
              type="button"
              aria-pressed={state.activityPublic}
              disabled={pending !== null}
              onClick={() =>
                state.activityPublic ? void save("activity", false) : setConfirm("activity")
              }
            >
              {state.activityPublic ? "Nicht mehr teilen" : "Teilen"}
            </button>
          </div>
          {confirm && (
            <div className="consent-confirm" role="group" aria-label="Freigabe bestätigen">
              <p>
                {confirm === "club"
                  ? "Du gibst den Clubnamen, das Wochenziel und die aggregierte Leistung der zustimmenden Mitglieder für angemeldete Alo-Nutzer frei."
                  : "Deine Wochenleistung wird künftig in die globale Club-Summe aufgenommen, sobald auch die Clubleitung und mindestens drei Mitglieder zugestimmt haben."}{" "}
                Die Freigabe kann jederzeit entzogen werden.
              </p>
              <button
                type="button"
                disabled={pending !== null}
                onClick={() => void save(confirm, true)}
              >
                Freigabe bestätigen
              </button>
              <button type="button" onClick={() => setConfirm(null)}>
                Abbrechen
              </button>
            </div>
          )}
          <p role="status">{pending ? "Wird gespeichert …" : notice}</p>
        </>
      )}
    </details>
  );
}
