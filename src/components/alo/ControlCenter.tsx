import { useEffect, useState } from "react";
import { ChevronRight, Orbit } from "lucide-react";
import { SpaceSwitch } from "@/components/home/SpaceSwitch";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { calendarDate } from "@/lib/alo-calendar";
import { openAloTool } from "@/lib/alo-tools";
import {
  isHapticsEnabled,
  isSoundEnabled,
  setHapticsEnabled,
  setSoundEnabled,
} from "@/lib/feedback";
import { readWaiting, type IslandItem } from "@/lib/island";
import { applyThemeMode, getStoredThemeMode, type ThemeMode } from "@/lib/theme";
import { ISLAND_ICONS } from "./island-icons";
import { IslandClock } from "./IslandParts";

const MODES: [ThemeMode, string][] = [
  ["light", "Hell"],
  ["dark", "Dunkel"],
  ["system", "Automatisch"],
];

function Items({ items, go }: { items: IslandItem[]; go: (item: IslandItem) => void }) {
  return (
    <ul>
      {items.map((item) => {
        const Icon = ISLAND_ICONS[item.kind];
        return (
          <li key={item.id}>
            <button type="button" data-kind={item.kind} onClick={() => go(item)}>
              <Icon aria-hidden="true" />
              <span>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </span>
              {item.clock ? <IslandClock {...item.clock} /> : <ChevronRight aria-hidden="true" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Centre({
  userId,
  running,
  go,
  close,
}: {
  userId: string;
  running: IslandItem[];
  go: (item: IslandItem) => void;
  close: () => void;
}) {
  const [waiting] = useState(() => readWaiting(userId, calendarDate()));
  const [mode, setMode] = useState(getStoredThemeMode);
  const [sound, setSound] = useState(isSoundEnabled);
  const [haptics, setHaptics] = useState(isHapticsEnabled);
  useEffect(() => {
    const look = () => setMode(getStoredThemeMode());
    window.addEventListener("np-theme-change", look);
    return () => window.removeEventListener("np-theme-change", look);
  }, []);
  return (
    <div className="alo-control">
      <section aria-labelledby="alo-control-running">
        <h3 id="alo-control-running">Läuft gerade</h3>
        {running.length ? (
          <Items items={running} go={go} />
        ) : (
          <p>
            Gerade läuft nichts. Timer, Workouts, Nexus-Anrufe und Aufträge an Mira erscheinen hier.
          </p>
        )}
      </section>
      {waiting.length > 0 && (
        <section aria-labelledby="alo-control-waiting">
          <h3 id="alo-control-waiting">Wartet auf dich</h3>
          <Items items={waiting} go={go} />
        </section>
      )}
      <section aria-labelledby="alo-control-space">
        <h3 id="alo-control-space">Dein Dashboard</h3>
        <SpaceSwitch userId={userId} onTimes={close} />
      </section>
      <section aria-labelledby="alo-control-look">
        <h3 id="alo-control-look">Darstellung</h3>
        <div className="alo-control-modes" role="group" aria-label="Hell oder dunkel">
          {MODES.map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => applyThemeMode(id)}
            >
              {name}
            </button>
          ))}
        </div>
        <label>
          Töne
          <Switch
            checked={sound}
            onCheckedChange={(on) => {
              setSoundEnabled(on);
              setSound(isSoundEnabled());
            }}
          />
        </label>
        <label>
          Vibrieren
          <Switch
            checked={haptics}
            onCheckedChange={(on) => {
              setHapticsEnabled(on);
              setHaptics(isHapticsEnabled());
            }}
          />
        </label>
      </section>
      <button
        type="button"
        className="alo-control-universe"
        onClick={() => {
          close();
          openAloTool("universe");
        }}
      >
        <Orbit aria-hidden="true" />
        <span>
          <strong>Alo Universum</strong>
          <small>Deine Apps und Freunde als Planeten</small>
        </span>
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}

export function ControlCenter({
  open,
  onOpenChange,
  ...rest
}: {
  userId: string;
  running: IslandItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  go: (item: IslandItem) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="alo-control-dialog">
        <DialogTitle>Kontrollzentrum</DialogTitle>
        <DialogDescription>Was läuft, was wartet und wie Alo aussieht</DialogDescription>
        <Centre {...rest} close={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
