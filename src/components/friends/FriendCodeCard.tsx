import { useCallback, useEffect, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import {
  describeFriendCodeProblem,
  FRIEND_CODE_PROBLEM_TEXT,
  formatFriendCode,
  formatFriendCodeInput,
} from "@/lib/friends/friend-code";
import { friendsClient } from "@/lib/friends/supabase-friends";
import { BackendNotReadyError, RegisteredAccountRequiredError } from "@/lib/friends/rpc";
import "./friend-pass.css";

function errorText(error: unknown): string {
  if (error instanceof BackendNotReadyError) {
    return "Freundescodes sind auf dem Server noch nicht eingerichtet.";
  }
  if (error instanceof RegisteredAccountRequiredError) {
    return "Für Freunde brauchst du ein registriertes Konto (kein Gastzugang).";
  }
  return "Das hat nicht geklappt. Versuche es erneut.";
}

/** My friend code (copy, share, renew) and the form to invite a friend by entering their code. */
export function FriendCodeCard({ onSent }: { onSent?: () => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [confirmRenew, setConfirmRenew] = useState(false);
  const [entry, setEntry] = useState("");
  const [busy, setBusy] = useState<"send" | "renew" | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadCode = useCallback(async () => {
    try {
      setCode(await friendsClient.getMyCode());
      setCodeError(null);
    } catch (error) {
      setCodeError(errorText(error));
    }
  }, []);

  useEffect(() => {
    void loadCode();
  }, [loadCode]);

  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(formatFriendCode(code));
      setFeedback({ ok: true, text: "Code kopiert." });
    } catch {
      setFeedback({
        ok: false,
        text: "Kopieren nicht möglich. Markiere den Code und kopiere ihn von Hand.",
      });
    }
  };

  const share = async () => {
    if (!code) return;
    const text = `Füge mich in Alo als Freund hinzu. Mein Freundescode: ${formatFriendCode(code)}`;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text });
      } catch {
        // Cancelled by the user.
      }
    } else {
      await copy();
    }
  };

  const renew = async () => {
    setBusy("renew");
    try {
      setCode(await friendsClient.regenerateMyCode());
      setFeedback({ ok: true, text: "Neuer Code erzeugt. Der alte Code funktioniert nicht mehr." });
    } catch (error) {
      setFeedback({ ok: false, text: errorText(error) });
    } finally {
      setConfirmRenew(false);
      setBusy(null);
    }
  };

  const send = async () => {
    const problem = describeFriendCodeProblem(entry);
    if (problem) {
      setFeedback({ ok: false, text: FRIEND_CODE_PROBLEM_TEXT[problem] });
      return;
    }
    setBusy("send");
    setFeedback(null);
    try {
      const result = await friendsClient.sendRequestByCode(entry);
      setFeedback({ ok: result.ok, text: result.message });
      if (result.ok) {
        setEntry("");
        onSent?.();
      }
    } catch (error) {
      setFeedback({ ok: false, text: errorText(error) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="social-pass">
      <section aria-labelledby="my-friend-code-title" className="friend-pass">
        <header>
          <h3 id="my-friend-code-title">Dein Freundescode</h3>
          {code && !codeError && (
            <button
              type="button"
              className="friend-pass-renew"
              data-sure={confirmRenew || undefined}
              disabled={busy !== null}
              onClick={() => (confirmRenew ? void renew() : setConfirmRenew(true))}
            >
              {busy === "renew" ? "…" : confirmRenew ? "Wirklich erneuern?" : "Erneuern"}
            </button>
          )}
        </header>
        {codeError ? (
          <p role="alert" className="mt-2 text-sm">
            {codeError}
          </p>
        ) : (
          <>
            <p aria-live="polite" className="friend-pass-code" data-testid="my-friend-code">
              {code ? formatFriendCode(code) : "…"}
            </p>
            <div className="friend-pass-row">
              <button type="button" data-primary="" onClick={() => void share()} disabled={!code}>
                <Share2 size={18} aria-hidden="true" />
                Teilen
              </button>
              <button type="button" onClick={() => void copy()} disabled={!code}>
                <Copy size={18} aria-hidden="true" />
                Kopieren
              </button>
            </div>
            <p className="friend-pass-hint">
              Wer den Code eingibt, schickt dir eine Einladung. Du nimmst sie im Postfach an.
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="enter-friend-code-title" className="friend-enter">
        <h3 id="enter-friend-code-title">Code eingeben</h3>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <input
            value={entry}
            onChange={(event) => setEntry(formatFriendCodeInput(event.currentTarget.value))}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Freundescode des Freundes"
            placeholder="XXXX-XXXX"
            maxLength={9}
          />
          <button type="submit" data-primary="" disabled={busy !== null}>
            {busy === "send" ? "Sende…" : "Einladen"}
          </button>
        </form>
      </section>
      {feedback && (
        <p
          role={feedback.ok ? "status" : "alert"}
          className={`px-4 text-sm ${feedback.ok ? "text-muted-foreground" : "text-[var(--danger-text)]"}`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
