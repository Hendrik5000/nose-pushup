import { useEffect, useState, useSyncExternalStore } from "react";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import {
  normalizeMiraReplyPreferences,
  type MiraReplyPreferences as Preferences,
} from "@/lib/mira-reply-preferences";
import {
  readMiraReplyPreferences,
  saveMiraReplyPreferences,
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
  useEffect(() => {
    const saved = readMiraReplyPreferences(userId);
    setSnapshot({ userId, epoch, draft: saved, saved });
    setStatus("");
  }, [userId, epoch]);
  const current =
    snapshot !== null &&
    snapshot.userId === userId &&
    snapshot.epoch === epoch &&
    getAloOwner() === userId;
  const draft = current ? snapshot.draft : normalizeMiraReplyPreferences(null);
  const dirty = current && JSON.stringify(snapshot.saved) !== JSON.stringify(draft);
  const update = (patch: Partial<Preferences>) => {
    if (!current || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
    setSnapshot({ ...snapshot, draft: normalizeMiraReplyPreferences({ ...draft, ...patch }) });
    setStatus("");
  };
  return (
    <section
      className="alo-provider-card alo-provider-settings alo-provider-key-editor"
      aria-label="Antwortstil"
    >
      <div>
        <h3>Antwortstil</h3>
        <p className="alo-provider-save">
          Für normale Mira-Chats auf diesem Gerät. Nicht für Nexus oder App-Entwürfe.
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
            if (!saveMiraReplyPreferences(userId, epoch, draft)) {
              setStatus("Konnte nicht gespeichert werden.");
              return;
            }
            setSnapshot({ ...snapshot, saved: draft });
            setStatus("Auf diesem Gerät gespeichert.");
          }}
        >
          Übernehmen
        </button>
      </div>
      {current && status && (
        <p className="alo-provider-save" role="status">
          {status}
        </p>
      )}
    </section>
  );
}
