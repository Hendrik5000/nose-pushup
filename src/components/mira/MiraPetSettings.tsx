import { Lock } from "lucide-react";
import { usePetLife } from "@/hooks/usePetLife";
import { feedbackPick } from "@/lib/feedback";
import { MIRA_MASCOTS } from "@/lib/mira-mascot";
import { nextPet, PET_JOINS, petJoined } from "@/lib/pet-life";
import { MiraPetNameEditor, useMiraMascotPreference } from "./MiraCompanion";
import { MiraMascot } from "./MiraMascot";
import { PetCard } from "./PetCard";

/** Dedicated setting: no chooser or editing controls in the conversation. */
export function MiraPetSettings({ userId }: { userId: string }) {
  const preference = useMiraMascotPreference(userId);
  const life = usePetLife(userId);
  const workouts = life !== null && life !== "failed" ? life.workouts : null;
  const next = workouts === null ? null : nextPet(workouts);
  return (
    <div className="alo-mira-pet-settings">
      <PetCard userId={userId} />
      <div className="pet-choices" role="group" aria-label="Alo Pet auswählen">
        {MIRA_MASCOTS.map(({ id, label }) => {
          const chosen = preference.mascot === id;
          // One that was chosen stays, whatever can be loaded right now.
          const here = chosen || petJoined(id, workouts ?? 0);
          return (
            <button
              key={id}
              type="button"
              className="pet-choice"
              data-mascot={id}
              disabled={!preference.ready || !here}
              aria-pressed={chosen}
              onClick={() => {
                feedbackPick();
                preference.choose(id);
              }}
            >
              <MiraMascot variant={id} emotion={chosen ? "happy" : "idle"} size="choice" />
              {label}
              {!here && (
                <small>
                  <Lock aria-hidden="true" /> ab {PET_JOINS[id]} Trainings
                </small>
              )}
            </button>
          );
        })}
      </div>
      {next && (
        <p>
          {next.missing === 1 ? "Noch ein Training" : `Noch ${next.missing} Trainings`}, dann kommt{" "}
          {MIRA_MASCOTS.find(({ id }) => id === next.id)!.label} dazu.
        </p>
      )}
      <MiraPetNameEditor
        key={`${preference.identity}:${preference.mascot}`}
        preference={preference}
      />
      <p className="alo-mira-companion-footnote">
        Pet und Name bleiben auf diesem Gerät. Die Laune kommt aus deinen Trainingstagen, nicht aus
        einer Analyse deiner Gefühle.
      </p>
      {preference.error && <p role="alert">{preference.error}</p>}
    </div>
  );
}
