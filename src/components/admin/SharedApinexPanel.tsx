import { useEffect, useRef, useState } from "react";
import {
  sharedApinexStatus,
  saveSharedApinexKey,
  sharedApinexChat,
} from "@/lib/admin-apinex.functions";

export function SharedApinexPanel() {
  const [status, setStatus] = useState<{ configured: boolean; revision: number } | null>(null);
  const [secret, setSecret] = useState("");
  const [text, setText] = useState("");
  const [reply, setReply] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    void sharedApinexStatus()
      .then((v) => {
        if (active.current) setStatus(v);
      })
      .catch(() => {
        if (active.current) setNotice("Gemeinsamer KI-Zugang noch nicht verfügbar.");
      });
    return () => {
      active.current = false;
    };
  }, []);
  return (
    <section
      aria-labelledby="admin-apinex-title"
      className="space-y-4 rounded-3xl border border-border p-5 sm:p-7"
    >
      <header>
        <h2 id="admin-apinex-title" className="text-lg font-semibold">
          Mira · APInex
        </h2>
        <p className="text-sm text-muted-foreground">
          Gemeinsamer Gratis-Zugang nur für Admins. Schlüssel bleiben serverseitig verborgen.
        </p>
      </header>
      <p className="text-sm" role="status">
        {status
          ? status.configured
            ? "Cloud-Schlüssel eingerichtet"
            : "Noch kein Schlüssel eingerichtet"
          : "Status nicht bestätigt"}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!status || pending) return;
          if (
            status.configured &&
            !window.confirm("Gemeinsamen Schlüssel für alle Admins ersetzen?")
          )
            return;
          setPending(true);
          setNotice("");
          const submitted = secret;
          setSecret("");
          try {
            const next = await saveSharedApinexKey({
              data: { apiKey: submitted, expectedRevision: status.revision },
            });
            if (active.current) {
              setStatus(next);
              setNotice("Gemeinsamer Schlüssel gespeichert.");
            }
          } catch {
            if (active.current)
              setNotice(
                "Nicht gespeichert. Berechtigung, Kontingent oder Cloud-Schutz konnte nicht bestätigt werden.",
              );
          } finally {
            if (active.current) setPending(false);
          }
        }}
        className="space-y-2"
      >
        <label htmlFor="shared-apinex-key" className="block text-sm font-medium">
          APInex API-Schlüssel
        </label>
        <input
          id="shared-apinex-key"
          type="password"
          autoComplete="new-password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          maxLength={210}
          disabled={!status || pending}
          required
          className="min-h-11 w-full rounded-xl border border-border bg-background px-3"
        />
        <button
          type="submit"
          className="alo-btn min-h-11"
          disabled={!status || pending || !secret.trim()}
        >
          {status?.configured ? "Schlüssel ersetzen" : "In Cloud speichern"}
        </button>
      </form>
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!status?.configured || pending) return;
          setPending(true);
          setNotice("");
          setReply("");
          try {
            const result = await sharedApinexChat({ data: { text } });
            if (active.current) {
              setReply(result.reply);
              setNotice("Antwort über das freigegebene Gratis-Modell.");
            }
          } catch {
            if (active.current)
              setNotice("Keine Antwort. Gratis-Kontingent, Modell oder Zugriff nicht bestätigt.");
          } finally {
            if (active.current) setPending(false);
          }
        }}
      >
        <label htmlFor="shared-apinex-message" className="block text-sm font-medium">
          Mira mit APInex testen
        </label>
        <p className="text-xs text-muted-foreground">
          Nur der hier eingegebene Text geht an APInex. Keine Kontodaten oder Anhänge automatisch
          senden. Keine vertraulichen Inhalte eingeben.
        </p>
        <textarea
          id="shared-apinex-message"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={4000}
          required
          disabled={!status?.configured || pending}
          className="min-h-24 w-full rounded-xl border border-border bg-background p-3"
        />
        <button
          type="submit"
          className="alo-btn min-h-11"
          disabled={!status?.configured || pending || !text.trim()}
        >
          Nachricht an APInex senden
        </button>
      </form>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      {reply && (
        <div
          className="whitespace-pre-wrap break-words rounded-2xl bg-muted p-4"
          aria-live="polite"
        >
          {reply}
        </div>
      )}
    </section>
  );
}
