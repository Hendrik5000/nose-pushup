import { useEffect, useState, useSyncExternalStore } from "react";
import { ChevronRight } from "lucide-react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  normalizeMiraReplyPreferences,
  miraReplyPreferenceExample,
  type MiraReplyPreferences as Preferences,
} from "@/lib/mira-reply-preferences";
import {
  readMiraReplyPreferences,
  saveMiraReplyPreferences,
  resetMiraReplyPreference,
  subscribeMiraReplyPreferences,
  type MiraReplyPreferenceField,
} from "@/lib/mira-reply-preference-storage";

export function MiraReplyPreferences({ userId }: { userId: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [snapshot, setSnapshot] = useState<{
    userId: string;
    epoch: number;
    draft: Preferences;
    saved: Preferences;
  } | null>(null);
  const [status, setStatus] = useState("");
  const [confirmation, setConfirmation] = useState<{
    field: MiraReplyPreferenceField;
    userId: string;
    epoch: number;
    expected: Preferences;
  } | null>(null);
  useEffect(() => {
    const saved = readMiraReplyPreferences(userId);
    setSnapshot({ userId, epoch, draft: saved, saved });
    setStatus("");
    setConfirmation(null);
    return subscribeMiraReplyPreferences(userId, () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      const updated = readMiraReplyPreferences(userId);
      setSnapshot({ userId, epoch, draft: updated, saved: updated });
      setConfirmation(null);
      setStatus("Antwortstil wurde aktualisiert. Nicht gespeicherte Änderungen wurden verworfen.");
    });
  }, [userId, epoch]);
  const current =
    snapshot !== null &&
    snapshot.userId === userId &&
    snapshot.epoch === epoch &&
    getAloOwner() === userId;
  const draft = current ? snapshot.draft : normalizeMiraReplyPreferences(null);
  const dirty = current && JSON.stringify(snapshot.saved) !== JSON.stringify(draft);
  const pending =
    current &&
    confirmation !== null &&
    confirmation.userId === userId &&
    confirmation.epoch === epoch &&
    !dirty
      ? confirmation
      : null;
  const defaults = normalizeMiraReplyPreferences(null);
  const example = miraReplyPreferenceExample(draft);
  const savedExample = miraReplyPreferenceExample(current ? snapshot.saved : null);
  const fieldLabel = (field: MiraReplyPreferenceField) =>
    ({ length: "Antwortlänge", language: "Antwortsprache", address: "Ansprache", tone: "Ton" })[
      field
    ];
  function startReset(field: MiraReplyPreferenceField) {
    if (
      !current ||
      dirty ||
      getAloOwner() !== userId ||
      getAloOwnerEpoch() !== epoch ||
      snapshot.saved[field] === defaults[field]
    )
      return;
    setConfirmation({ field, userId, epoch, expected: snapshot.saved });
    setStatus("");
  }
  function finishReset() {
    if (!pending || !current || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
    const field = pending.field;
    if (!resetMiraReplyPreference(userId, epoch, field, pending.expected)) {
      setConfirmation(null);
      const saved = readMiraReplyPreferences(userId);
      setSnapshot({ userId, epoch, draft: saved, saved });
      setStatus(
        "Auswahl wurde geändert oder konnte nicht gespeichert werden. Bitte prüfe sie erneut.",
      );
      return;
    }
    const saved = readMiraReplyPreferences(userId);
    setSnapshot({ userId, epoch, draft: saved, saved });
    setConfirmation(null);
    setStatus(fieldLabel(field) + " zurückgesetzt. Die anderen Einstellungen bleiben erhalten.");
  }
  const update = (patch: Partial<Preferences>) => {
    if (!current || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
    setSnapshot({ ...snapshot, draft: normalizeMiraReplyPreferences({ ...draft, ...patch }) });
    setStatus("");
    setConfirmation(null);
  };
  return (
    <section
      className="alo-provider-card alo-provider-settings alo-provider-key-editor"
      aria-label="Antwortstil"
    >
      <div>
        <h3>Antwortstil</h3>
        <p className="alo-provider-save">
          Für normale Mira-Chats. Die Auswahl wird im Konto synchronisiert, sobald die Verbindung
          verfügbar ist. Nicht für Nexus oder App-Entwürfe.
        </p>
      </div>
      <label className="alo-provider-field">
        <span>Antwortlänge</span>
        <select
          value={draft.length}
          disabled={!current}
          onChange={(event) => update({ length: event.target.value as Preferences["length"] })}
        >
          <option value="standard">Standard</option>
          <option value="short">Kurz</option>
          <option value="detailed">Ausführlich</option>
        </select>
      </label>
      <label className="alo-provider-field">
        <span>Antwortsprache</span>
        <select
          value={draft.language}
          disabled={!current}
          onChange={(event) => update({ language: event.target.value as Preferences["language"] })}
        >
          <option value="de">Deutsch</option>
          <option value="en">Englisch</option>
        </select>
      </label>
      <label className="alo-provider-field">
        <span>Ansprache</span>
        <select
          value={draft.address ?? "default"}
          disabled={!current}
          onChange={(event) =>
            update({
              address:
                event.target.value === "default"
                  ? undefined
                  : (event.target.value as Preferences["address"]),
            })
          }
        >
          <option value="default">Standard</option>
          <option value="informal">Du</option>
          <option value="formal">Sie</option>
          <option value="neutral">Ohne direkte Anrede</option>
        </select>
      </label>
      <label className="alo-provider-field">
        <span>Ton</span>
        <select
          value={draft.tone ?? "default"}
          disabled={!current}
          onChange={(event) =>
            update({
              tone:
                event.target.value === "default"
                  ? undefined
                  : (event.target.value as Preferences["tone"]),
            })
          }
        >
          <option value="default">Standard</option>
          <option value="friendly">Freundlich</option>
          <option value="focused">Direkt</option>
          <option value="professional">Professionell</option>
        </select>
      </label>
      {current && (
        <details key={userId + ":" + String(epoch)} className="alo-provider-disclosure">
          <summary>
            Antwortstil ansehen <ChevronRight size={15} aria-hidden="true" />
          </summary>
          <div className="alo-provider-detail">
            <p className="alo-provider-save">
              {dirty
                ? "Vorschau der noch nicht gespeicherten Auswahl"
                : "Vorschau der gespeicherten Auswahl"}
              : {example.lengthLabel} · {example.languageLabel} · {example.addressLabel} ·{" "}
              {example.toneLabel}
            </p>
            {dirty && (
              <p className="alo-provider-save">
                Aktuell gespeichert: {savedExample.lengthLabel} · {savedExample.languageLabel} ·{" "}
                {savedExample.addressLabel} · {savedExample.toneLabel}. Erst Übernehmen ändert
                künftige Chat-Anfragen.
              </p>
            )}
            <p className="alo-provider-save">Festes Beispiel · keine echte KI-Antwort</p>
            <p>
              <b>Beispielfrage:</b> <span lang={draft.language}>{example.question}</span>
            </p>
            <p>
              <b>Mira:</b> <span lang={draft.language}>{example.answer}</span>
            </p>
            <p className="alo-provider-save">
              Diese Vorschau sendet nichts und verbraucht keine KI-Credits.
            </p>
          </div>
        </details>
      )}
      <details
        className="alo-provider-disclosure"
        onToggle={(event) => {
          if (!event.currentTarget.open) setConfirmation(null);
        }}
      >
        <summary>
          Einzelne Einstellung zurücksetzen <ChevronRight size={15} aria-hidden="true" />
        </summary>
        <div className="alo-provider-actions">
          <button
            type="button"
            disabled={!current || dirty || !!pending || draft.length === defaults.length}
            onClick={() => startReset("length")}
          >
            Antwortlänge zurücksetzen
          </button>
          <button
            type="button"
            disabled={!current || dirty || !!pending || draft.language === defaults.language}
            onClick={() => startReset("language")}
          >
            Antwortsprache zurücksetzen
          </button>
          <button
            type="button"
            disabled={!current || dirty || !!pending || draft.address === defaults.address}
            onClick={() => startReset("address")}
          >
            Ansprache zurücksetzen
          </button>
          <button
            type="button"
            disabled={!current || dirty || !!pending || draft.tone === defaults.tone}
            onClick={() => startReset("tone")}
          >
            Ton zurücksetzen
          </button>
        </div>
        {pending && (
          <div className="alo-provider-detail">
            <p>
              Nur {fieldLabel(pending.field)} auf{" "}
              {pending.field === "language" ? "Deutsch" : "Standard"} zurücksetzen? Die anderen
              Einstellungen bleiben erhalten.
            </p>
            <div className="alo-provider-actions">
              <button type="button" onClick={finishReset}>
                Zurücksetzen bestätigen
              </button>
              <button type="button" onClick={() => setConfirmation(null)}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </details>
      <p className="alo-provider-save">
        Nur diese Auswahl wird bei einer normalen Chat-Anfrage mitgesendet. Die App-Sprache bleibt
        unverändert.
      </p>
      <div className="alo-provider-actions">
        <button
          type="button"
          disabled={!dirty}
          onClick={() => {
            if (!current || !dirty) return;
            if (!saveMiraReplyPreferences(userId, epoch, draft, snapshot.saved)) {
              setStatus(
                "Auswahl wurde geändert oder konnte nicht gespeichert werden. Bitte prüfe sie erneut.",
              );
              return;
            }
            setSnapshot({ ...snapshot, saved: draft });
            setStatus("Auf diesem Gerät gespeichert.");
          }}
        >
          Übernehmen
        </button>
        {dirty && (
          <button
            type="button"
            onClick={() => {
              if (!current) return;
              const saved = readMiraReplyPreferences(userId);
              setSnapshot({ userId, epoch, draft: saved, saved });
              setConfirmation(null);
              setStatus("Nicht gespeicherte Änderung verworfen.");
            }}
          >
            Änderungen verwerfen
          </button>
        )}
      </div>
      {current && status && (
        <p className="alo-provider-save" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
