import { useEffect, useRef, useState } from "react";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import {
  formatPaidPreviewUsd,
  paidPreviewApproval,
  type PaidPreviewApproval,
  type PaidPreviewBundle,
  type PaidPreviewProvider,
  type PaidPreviewRequest,
  type PaidPreviewScope,
} from "@/lib/mira-paid-preview";

type Props = {
  provider: PaidPreviewProvider;
  scope?: PaidPreviewScope | null;
  request?: PaidPreviewRequest | null;
  bundle?: PaidPreviewBundle | null;
  /** Future server-bound confirmation callback. Never supplied by the current catalogue. */
  onConfirm?: (approval: PaidPreviewApproval) => void | Promise<void>;
};

/** Informational today; a future authenticated quote and encrypted credential response
 * may present a request-bound explicit preview only. The client never unlocks a provider.
 */
export function MiraPaidConsentPreview({
  provider,
  scope = null,
  request = null,
  bundle = null,
  onConfirm,
}: Props) {
  const [, refreshClock] = useState(0);
  const localClaims = useRef(new Set<string>());
  const [submitted, setSubmitted] = useState<ReadonlySet<string>>(new Set());
  const expiry = bundle?.quote?.expiresAt;
  useEffect(() => {
    if (typeof expiry !== "number" || !Number.isSafeInteger(expiry)) return;
    const wait = expiry - Date.now();
    if (wait <= 0 || wait > 120_000) return;
    const timer = setTimeout(() => refreshClock((previous) => previous + 1), wait + 1);
    return () => clearTimeout(timer);
  }, [expiry]);

  const currentScope = () =>
    scope &&
    getAloOwner() === scope.accountId &&
    getAloOwnerEpoch() === scope.ownerEpoch
      ? scope
      : null;
  const currentRequest = request?.provider === provider ? request : null;
  const approval = paidPreviewApproval(
    currentScope(),
    currentRequest,
    bundle,
    typeof onConfirm === "function",
  );
  const confirm = () => {
    const fresh = paidPreviewApproval(
      currentScope(),
      currentRequest,
      bundle,
      typeof onConfirm === "function",
    );
    if (!fresh || !onConfirm || localClaims.current.has(fresh.quoteId)) return;
    // UI duplicate protection only. The independent server performs the atomic claim.
    localClaims.current.add(fresh.quoteId);
    setSubmitted(new Set(localClaims.current));
    try {
      void Promise.resolve(onConfirm(fresh)).catch(() => undefined);
    } catch {
      // No automatic re-submission. Only a new server quote can be confirmed again.
    }
  };

  return (
    <div className="alo-provider-detail" aria-label="Persönliche API-Kostenfreigabe">
      <h5>{provider === "openai" ? "OpenAI API" : "Anthropic Claude API"}</h5>
      <p>
        ChatGPT Plus und Claude Pro schließen keine API-Nutzung ein. Der jeweilige API-Anbieter
        rechnet unabhängig von diesen Abos ab.
      </p>
      {!approval ? (
        <>
          <p role="status">Nur Modellkatalog · Bezahlte Antworten sind gesperrt.</p>
          <p>
            Der einmalige Katalogschlüssel wird nicht im Konto gespeichert. Bezahlte Antworten
            benötigen einen eigenen, aktiven verschlüsselten Kontoschlüssel, ein verbindliches
            aktuelles Kostenangebot und deine ausdrückliche Bestätigung für genau eine Anfrage.
            Mira wechselt nicht automatisch auf bezahlte Modelle.
          </p>
          <div className="alo-provider-actions">
            <button type="button" disabled>
              Kostenfreigabe derzeit nicht verfügbar
            </button>
          </div>
        </>
      ) : (
        <>
          <p role="status">Eigener verschlüsselter Kontoschlüssel · Einzelanfrage</p>
          <p>
            Modell: <strong>{approval.request.model}</strong>
          </p>
          <p>
            Geprüfte Obergrenze für diese Anfrage:{" "}
            <strong>{formatPaidPreviewUsd(approval.quotedUsdMicros)}</strong>
            <br />
            Ausgabelimit: {approval.request.maxOutputTokens} Tokens. Die tatsächliche Rechnung
            kommt vom API-Anbieter; die Obergrenze betrifft nur den überprüften API-Tarif, nicht
            Steuern oder getrennte Kontogebühren.
          </p>
          <p>Genau dieser Text würde übermittelt:</p>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {approval.request.prompt}
          </pre>
          <div className="alo-provider-actions">
            <button
              type="button"
              disabled={submitted.has(approval.quoteId)}
              onClick={confirm}
            >
              {submitted.has(approval.quoteId)
                ? "Freigabe einmalig übergeben"
                : "Diese Anfrage kostenpflichtig bestätigen"}
            </button>
          </div>
          <p className="alo-provider-save">
            Keine automatische Wiederholung, keine pauschale Kostenfreigabe für weitere Anfragen.
          </p>
        </>
      )}
    </div>
  );
}
