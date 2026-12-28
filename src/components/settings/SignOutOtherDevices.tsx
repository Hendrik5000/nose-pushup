import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Ends every other session of this account; this device stays signed in. */
export function SignOutOtherDevices() {
  const [step, setStep] = useState<"idle" | "confirm" | "busy" | "done" | "failed">("idle");
  const signOutOthers = async () => {
    setStep("busy");
    try {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      setStep(error ? "failed" : "done");
    } catch {
      setStep("failed");
    }
  };
  return (
    <div className="space-y-2">
      {step === "confirm" || step === "busy" ? (
        <div className="space-y-2 rounded-xl bg-secondary/60 p-3">
          <p className="text-sm">
            Alle anderen Geräte abmelden? Dort muss man sich neu anmelden. Dieses Gerät bleibt
            angemeldet.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={step === "busy"}
              onClick={() => void signOutOthers()}
              className="min-h-11 rounded-xl bg-foreground px-3 text-background disabled:opacity-50"
            >
              {step === "busy" ? "Wird abgemeldet…" : "Ja, andere abmelden"}
            </button>
            <button
              type="button"
              disabled={step === "busy"}
              onClick={() => setStep("idle")}
              className="min-h-11 px-3"
            >
              Abbrechen
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setStep("confirm")}
          className="min-h-11 rounded-xl border border-border px-3 text-sm font-medium"
        >
          Andere Geräte abmelden
        </button>
      )}
      {step === "done" && (
        <p role="status" className="text-sm">
          Andere Geräte sind abgemeldet. Bis ein Gerät das merkt, kann es bis zu einer Stunde
          dauern.
        </p>
      )}
      {step === "failed" && (
        <p role="alert" className="text-sm text-destructive">
          Abmelden der anderen Geräte hat nicht geklappt. Bitte versuche es erneut.
        </p>
      )}
    </div>
  );
}
