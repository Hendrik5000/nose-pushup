import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlarmClock,
  CodeXml,
  Dumbbell,
  Gamepad2,
  Globe,
  Goal,
  GraduationCap,
  HeartPulse,
  LayoutDashboard,
  MessageCircle,
  Store,
  Swords,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { personTurn } from "@/lib/standings";
import { MiraMark } from "@/components/mira/MiraMark";
import { useLife } from "@/hooks/useLife";
import { LifeSourceNotice } from "./LifeSourceNotice";
import { useTurn } from "@/hooks/useTurn";
import { aloAppTurn } from "@/lib/alo-app-sections";
import { feedbackTap } from "@/lib/feedback";
import type { FriendEntry } from "@/lib/friends/friends-client";
import { loadFriendEntries } from "@/lib/friends/supabase-friends";
import { openCloudDm } from "@/lib/nexus-cloud";
import { lifeLevel, SKILLS } from "@/lib/life-rpg";
import {
  FRIEND_ORBIT,
  frontTurn,
  looksAt,
  MAX_FRIENDS,
  nextLook,
  ORBITS,
  placeOf,
  PLANETS,
  TILT,
  type Planet,
} from "@/lib/universe";
import type { ToolProps } from "./ToolKit";
import "./universe.css";

const ICONS: Partial<Record<Planet["id"], LucideIcon>> = {
  training: Dumbbell,
  nexus: MessageCircle,
  games: Gamepad2,
  health: HeartPulse,
  dashboard: LayoutDashboard,
  battle: Swords,
  tools: Wrench,
  sport: Goal,
  marketplace: Store,
  alarm: AlarmClock,
  browser: Globe,
  coach: GraduationCap,
  "alo-code": CodeXml,
};

type Body = { id: string; name: string; orbit: number; at: number; size: number; turn: number } & (
  { app: Planet } | { friend: FriendEntry }
);
const APPS: Body[] = PLANETS.map((app) => ({ ...app, turn: aloAppTurn(app.id) ?? 0, app }));

/** Friends share the outer orbit evenly, whatever their number. */
function useBodies(userId: string): { bodies: Body[]; more: number } {
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  useEffect(() => {
    let active = true;
    loadFriendEntries(userId).then(
      (list) => active && setFriends(list),
      // The apps are there without them as well.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [userId]);
  return useMemo(() => {
    const near = friends.slice(0, MAX_FRIENDS);
    return {
      bodies: [
        ...APPS,
        ...near.map((friend, index) => ({
          id: friend.id,
          name: friend.displayName,
          orbit: FRIEND_ORBIT,
          at: 15 + (index * 360) / near.length,
          size: 0.85,
          turn: personTurn(friend.id),
          friend,
        })),
      ],
      more: friends.length - near.length,
    };
  }, [friends]);
}

export function UniverseTool({ userId, close }: ToolProps) {
  const navigate = useNavigate();
  const { skills, retry } = useLife(userId);
  const { bodies, more } = useBodies(userId);
  const { angle, set, turnTo } = useTurn(24);
  const [tilt, setTilt] = useState(TILT.first);
  const [chosen, setChosen] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; angle: number; tilt: number; moved: boolean } | null>(
    null,
  );
  const known = Array.isArray(skills) ? skills : null;
  const levelOf = (body: Body) =>
    "app" in body ? (known?.find(({ id }) => id === body.app.skill)?.level ?? 1) : 1;
  const own = known && lifeLevel(known);
  const shown = bodies.find(({ id }) => id === chosen);
  const [opening, setOpening] = useState(false);
  const visit = async (body: Body) => {
    if (opening) return;
    if ("app" in body) {
      close();
      void navigate({ href: body.app.href });
      return;
    }
    setOpening(true);
    // Where the chat with this person cannot be opened, Nexus still shows all of them.
    const dm = await openCloudDm(body.friend.id).catch(() => undefined);
    close();
    void navigate({ to: "/chat", search: { dm } });
  };
  const choose = (body: Body) => {
    feedbackTap();
    if (chosen === body.id) return void visit(body);
    setChosen(body.id);
    turnTo(frontTurn(body.at));
  };
  const next = known && shown && "app" in shown ? nextLook(levelOf(shown)) : undefined;
  return (
    <>
      <div
        className="universe"
        data-sky={Math.min(3, Math.floor((own?.level ?? 1) / 12))}
        role="group"
        aria-label="Planeten"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          drag.current = { x: event.clientX, y: event.clientY, angle, tilt, moved: false };
        }}
        onPointerMove={(event) => {
          const from = drag.current;
          if (!from) return;
          const [x, y] = [event.clientX - from.x, event.clientY - from.y];
          if (!from.moved) {
            if (Math.hypot(x, y) < 7) return;
            from.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          set(from.angle - x * 0.5);
          setTilt(Math.min(TILT.max, Math.max(TILT.min, from.tilt + y * 0.3)));
        }}
        onPointerUp={() => {
          // The click that follows a turn still has to be told apart from a tap.
          if (!drag.current?.moved) drag.current = null;
        }}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={(event) => {
          if (drag.current?.moved && event.detail) event.stopPropagation();
          drag.current = null;
        }}
      >
        <svg data-picture="" viewBox="-1 -1 2 2" preserveAspectRatio="none" aria-hidden="true">
          {ORBITS.slice(0, bodies.length > APPS.length ? 4 : 3).map((_, orbit) => (
            <polygon
              key={orbit}
              points={Array.from({ length: 48 }, (_, step) => {
                const { x, y } = placeOf(orbit, step * 7.5, 0, tilt);
                return `${(x * 0.86).toFixed(3)},${(y * 0.86).toFixed(3)}`;
              }).join(" ")}
            />
          ))}
        </svg>
        <span className="universe-sun" aria-hidden="true">
          {own ? own.level : ""}
        </span>
        {bodies.map((body) => {
          const { x, y, near, zoom } = placeOf(body.orbit, body.at, angle, tilt);
          const looks = looksAt(levelOf(body)).length;
          const Icon = "app" in body ? ICONS[body.app.id] : undefined;
          return (
            <button
              key={body.id}
              type="button"
              className="planet"
              data-friend={"friend" in body || undefined}
              data-looks={looks}
              data-planet={body.id}
              data-back={near < -0.12 || undefined}
              aria-pressed={chosen === body.id}
              style={
                {
                  left: `${(50 + x * 43).toFixed(2)}%`,
                  top: `${(50 + y * 43).toFixed(2)}%`,
                  zIndex: Math.round(50 + near * 40),
                  "--size": (body.size * zoom ** 1.6).toFixed(3),
                  "--planet-turn": body.turn,
                } as CSSProperties
              }
              onClick={() => choose(body)}
            >
              <span aria-hidden="true">
                {"friend" in body ? (
                  body.name.trim().slice(0, 1).toUpperCase() || "?"
                ) : Icon ? (
                  <Icon />
                ) : (
                  <MiraMark />
                )}
              </span>
              <em>{body.name}</em>
            </button>
          );
        })}
      </div>
      <label className="universe-turn">
        <span className="sr-only">Universum drehen</span>
        <input
          type="range"
          min={0}
          max={359}
          value={Math.round(angle)}
          aria-valuetext={`${Math.round(angle)} Grad`}
          onChange={(event) => set(Number(event.target.value))}
        />
      </label>
      {known && <LifeSourceNotice skills={known} retry={retry} />}
      <div className="universe-now" role="status">
        {shown ? (
          <>
            <h3>{shown.name}</h3>
            <p>
              {"friend" in shown
                ? "Ein Freund auf deiner äußeren Bahn."
                : !known
                  ? "Dein Fortschritt ist gerade noch nicht verfügbar."
                  : next
                    ? `${next.name} ab ${SKILLS[shown.app.skill].name} Stufe ${next.level}. Du bist auf Stufe ${levelOf(shown)}.`
                    : "Dieser Planet hat alles: Ring, Mond und Leuchten."}
            </p>
          </>
        ) : (
          <p>Zieh zum Drehen und tippe einen Planeten an. In der Mitte steht dein Level.</p>
        )}
      </div>
      {shown && (
        <button
          type="button"
          className="tool-main"
          disabled={opening}
          onClick={() => void visit(shown)}
        >
          {"friend" in shown
            ? opening
              ? "Chat wird geöffnet …"
              : `${shown.name} schreiben`
            : `${shown.name} öffnen`}
        </button>
      )}
      {more > 0 && (
        <p className="tool-note">
          Hier fliegen {MAX_FRIENDS} deiner Freunde. {more} weitere findest du in Nexus.
        </p>
      )}
    </>
  );
}
