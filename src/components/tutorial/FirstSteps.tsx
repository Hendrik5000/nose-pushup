import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Check,
  Dumbbell,
  Gamepad2,
  LayoutGrid,
  MessageCircle,
  MonitorSmartphone,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { MiraSpark } from "@/components/mira/MiraSpark";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  applyTheme,
  applyThemeMode,
  getStoredTheme,
  getStoredThemeMode,
  THEMES,
  type ThemeId,
} from "@/lib/theme";
import "./first-steps.css";

const MODES = [
  ["system", "Automatisch", MonitorSmartphone],
  ["light", "Hell", Sun],
  ["dark", "Dunkel", Moon],
] as const;

const PLACES = [
  [MiraSpark, "Mira", "Deine Assistentin. Frag sie etwas oder lass sie Dinge für dich erledigen."],
  [LayoutGrid, "Apps", "Alles, was Alo kann. Was du oft brauchst, heftest du unten an."],
  [Search, "Suche", "Findet alles und erledigt Kleines sofort, zum Beispiel „Wasser 250“."],
] as const;

const STARTS = [
  { id: "mira", label: "Mira etwas fragen", to: "/ai", Picture: MiraSpark },
  { id: "training", label: "Trainieren", to: "/training", Picture: Dumbbell },
  { id: "chat", label: "Mit Freunden schreiben", to: "/chat", Picture: MessageCircle },
  { id: "games", label: "Spielen", to: "/games", Picture: Gamepad2 },
] as const;

const TITLES = ["So sieht dein Alo aus", "Hier findest du alles", "Womit fängst du an?"] as const;

/** The first minute in Alo: a look, three places, a start. The long tour stays one tap away. */
export function FirstSteps({
  userId,
  onDone,
  onTour,
}: {
  userId: string;
  onDone: () => void;
  onTour: () => void;
}) {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState(getStoredThemeMode);
  const [theme, setTheme] = useState(getStoredTheme);
  const [before] = useState(theme);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (step) title.current?.focus();
  }, [step]);

  const finish = (next: () => void) => {
    // The account remembers the colour, exactly like the choice in the settings.
    if (theme !== before)
      void supabase
        .from("profiles")
        .update({ theme })
        .eq("id", userId)
        .then(undefined, () => undefined);
    next();
  };
  const pick = (id: ThemeId) => {
    setTheme(id);
    applyTheme(id);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && finish(onDone)}>
      <DialogContent className="first-steps" onInteractOutside={(event) => event.preventDefault()}>
        <div className="first-steps-way" role="img" aria-label={`Schritt ${step + 1} von 3`}>
          {TITLES.map((name, index) => (
            <span key={name} data-done={index <= step || undefined} />
          ))}
        </div>
        <DialogTitle ref={title} tabIndex={-1}>
          {TITLES[step]}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Drei kurze Schritte. Alles lässt sich später in den Einstellungen ändern.
        </DialogDescription>

        <div className="first-steps-page" key={step}>
          {step === 0 && (
            <>
              <div className="first-steps-modes" role="group" aria-label="Helligkeit">
                {MODES.map(([id, label, Picture]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={mode === id}
                    onClick={() => {
                      setMode(id);
                      applyThemeMode(id);
                    }}
                  >
                    <Picture aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
              <div className="first-steps-colours" role="group" aria-label="Farbe">
                {THEMES.map(({ id, label, swatch }) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={label}
                    title={label}
                    aria-pressed={theme === id}
                    onClick={() => pick(id)}
                  >
                    <span style={{ background: swatch[0] }}>
                      {theme === id && <Check aria-hidden="true" />}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 1 && (
            <ul className="first-steps-rows">
              {PLACES.map(([Picture, name, text]) => (
                <li key={name}>
                  <span className="first-steps-icon" aria-hidden="true">
                    <Picture />
                  </span>
                  <span>
                    <strong>{name}</strong>
                    {text}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {step === 2 && (
            <ul className="first-steps-rows">
              {STARTS.map(({ id, label, to, Picture }) => (
                <li key={id}>
                  <button
                    type="button"
                    onClick={() =>
                      finish(() => {
                        onDone();
                        void navigate({ to });
                      })
                    }
                  >
                    <span className="first-steps-icon" aria-hidden="true">
                      <Picture />
                    </span>
                    <strong>{label}</strong>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="first-steps-actions">
          {step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)}>
              Zurück
            </button>
          )}
          {step < 2 ? (
            <button type="button" data-main="" onClick={() => setStep(step + 1)}>
              Weiter
            </button>
          ) : (
            <button type="button" onClick={() => finish(onTour)}>
              Rundgang machen
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
