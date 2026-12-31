import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { TimeWheel } from "@/components/alarm/TimeWheel";
import { SpaceSwitch } from "@/components/home/SpaceSwitch";
import { Switch } from "@/components/ui/switch";
import { SPACE_IDS, SPACES, useSpaces, type SpaceId } from "@/lib/spaces";
import type { ToolProps } from "./ToolKit";

const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function SpacesTool({ userId, close }: ToolProps) {
  const { state, space, save, sync, stored } = useSpaces(userId);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  const start = (id: SpaceId, minutes: number) => setFailed(!save({ starts: { [id]: minutes } }));
  return (
    <>
      <SpaceSwitch userId={userId} />
      <p className="tool-line">
        {space
          ? `${SPACES[space].line}. Du ordnest die Widgets dort wie sonst auch.`
          : "Deine eigene Übersicht, so wie du sie eingerichtet hast."}
      </p>
      <label className="space-auto">
        <span>
          Nach Uhrzeit wechseln
          <small>Am Wochenende fällt die Schule aus.</small>
        </span>
        <Switch checked={state.auto} onCheckedChange={(auto) => setFailed(!save({ auto }))} />
      </label>
      {state.auto && (
        <div className="space-times">
          {SPACE_IDS.map((id) => {
            const [hour, minute] = [Math.floor(state.starts[id] / 60), state.starts[id] % 60];
            return (
              <details key={id} data-space={id} name="space-times">
                <summary>
                  <span>
                    <strong>{SPACES[id].name}</strong>
                    <small>beginnt um</small>
                  </span>
                  <time>{clock(state.starts[id])}</time>
                </summary>
                <div className="space-wheel">
                  <TimeWheel
                    label={`${SPACES[id].name}, Stunde`}
                    unit="Uhr"
                    count={24}
                    value={hour}
                    onChange={(next) => start(id, next * 60 + minute)}
                  />
                  <span aria-hidden="true">:</span>
                  <TimeWheel
                    label={`${SPACES[id].name}, Minute`}
                    unit={minute === 1 ? "Minute" : "Minuten"}
                    count={60}
                    value={minute}
                    onChange={(next) => start(id, hour * 60 + next)}
                  />
                </div>
              </details>
            );
          })}
        </div>
      )}
      {failed && <p role="alert">Das konnte auf diesem Gerät nicht gespeichert werden.</p>}
      <p className="tool-note" aria-live="polite">
        {sync === "synced"
          ? "Auswahl und Startzeiten sind im Konto gespeichert."
          : sync === "pending"
            ? "Lokal gespeichert. Konto-Synchronisierung ausstehend."
            : sync === "conflict"
              ? "Auf einem anderen Gerät geändert. Wähle erneut, um deine Auswahl zu übernehmen."
              : stored
                ? "Auswahl und Startzeiten sind auf diesem Gerät gespeichert."
                : "Noch keine persönliche Auswahl gespeichert."}{" "}
        Die Uhrzeit richtet sich nach dem jeweiligen Gerät; Widget-Anordnungen werden separat
        abgeglichen.
      </p>
      <button
        type="button"
        className="tool-main"
        onClick={() => {
          close();
          void navigate({ to: "/dashboard" });
        }}
      >
        Zum Dashboard
      </button>
    </>
  );
}
