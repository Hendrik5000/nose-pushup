import React, { useEffect, useRef, useState } from "react";
import Svg, { Circle, Ellipse, G, Path, Rect } from "react-native-svg";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Brain from "lucide-react-native/icons/brain";
import Puzzle from "lucide-react-native/icons/puzzle";
import Users from "lucide-react-native/icons/users";
import Palette from "lucide-react-native/icons/palette";
import Flame from "lucide-react-native/icons/flame";
import { View, Text, Pressable, Tint, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeToolColors } from "./app-icon-colors";
import { lifeLevel, lifeSkills, lifeStatusText, MAX_SKILL, SKILLS } from "./life-rpg";
import { skyAt, WORLD, WORLD_THINGS, worldOf, worldReach } from "./world";
import { readNativeLifeFacts } from "./native-life";
import { db } from "./client";

const icons = {
  strength: Dumbbell,
  mind: Brain,
  strategy: Puzzle,
  social: Users,
  creative: Palette,
  discipline: Flame,
};
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const known = (skill) => skill.sources.some((source) => source.status !== "missing");
const skyColors = Object.freeze({
  day: ["#a8dcff", "#3f9fd6", "#fff3b8"],
  morning: ["#ffd2c2", "#3f9fd6", "#fff3b8"],
  evening: ["#ff9f7a", "#4a6fb5", "#ffdf8a"],
  night: ["#1b2457", "#23407f", "#f4f1e0"],
});

const SHAPES = {
  strength: () => (
    <>
      <Path d="M-20 0 -3-32 4-22 9-28 22 0Z" fill="#8a8f9e" />
      <Path d="M-3-32 4-22 9-28 22 0H3Z" fill="#6b7080" />
      <Path d="M-3-32-9-20-4-22 0-18 4-22Z" fill="#fff" />
    </>
  ),
  mind: (mood) => (
    <>
      <Path d="M-7 0V-34H7V0Z" fill="#cbb7ee" />
      <Path d="M0 0V-34H7V0Z" fill="#a68fd3" />
      <Path d="M-10-33 0-48 10-33Z" fill="#6a4fb0" />
      <Path d="M-4-26H-1V-20H-4ZM2-16H5V-10H2Z" fill={mood > 0.4 ? "#ffe08a" : "#54408c"} />
    </>
  ),
  strategy: () => (
    <>
      <Path d="M-15 0V-20H-11V-16H-7V-20H-3V-16H3V-20H7V-16H11V-20H15V0Z" fill="#dca6cf" />
      <Path d="M3 0V-20H7V-16H11V-20H15V0Z" fill="#b97cab" />
      <Path d="M-4 0V-7A4 4 0 0 1 4-7V0Z" fill="#5b2f52" />
      <Path d="M0-16V-31L10-27 1-23" fill="#e5487d" stroke="#5b2f52" strokeWidth="1.2" />
    </>
  ),
  social: (mood) => (
    <>
      <Path d="M-10 0V-14H10V0Z" fill="#fff1dc" />
      <Path d="M2 0V-14H10V0Z" fill="#e8cfae" />
      <Path d="M-13-13 0-25 13-13Z" fill={mood > 0.5 ? "#e2694f" : "#2f9e85"} />
      <Path d="M-7-10H-2V-5H-7Z" fill="#ffcf5c" />
      <Path d="M3 0V-8H7V0Z" fill="#7b5333" />
    </>
  ),
  creative: (mood) => (
    <>
      <Path d="M-3 0-1.4-28H1.4L3 0Z" fill="#fff" />
      <G transform={`translate(0 -28) rotate(${mood * 90})`} fill="#ff9d76">
        <Path d="M0 0-3-15H3ZM0 0 15-3V3ZM0 0 3 15H-3ZM0 0-15 3V-3Z" />
        <Circle r="2.4" fill="#c4512d" />
      </G>
    </>
  ),
  discipline: (mood) => (
    <>
      <Path d="M-1.6 0V-8H1.6V0Z" fill="#7b5333" />
      <Path d="M-9-6 0-19 9-6ZM-7-13 0-26 7-13Z" fill={mood > 0.5 ? "#2f8f57" : "#46a86b"} />
      <Path d="M0-19 9-6H0ZM0-26 7-13H0Z" fill="#000" opacity="0.14" />
    </>
  ),
};

export function WorldIsland({ skills, chosen, hour }) {
  const reach = worldReach(skills),
    deep = reach * WORLD.flat,
    { x, y } = WORLD,
    sky = skyAt(hour),
    [skyColor, seaColor, sunColor] = skyColors[sky];
  const knownSkills = new Set(skills.filter(known).map((s) => s.id));
  return (
    <View
      originalColors
      style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 26, overflow: "hidden" }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 400 300" accessible={false}>
        <Rect width="400" height="190" fill={skyColor} />
        <Circle cx="316" cy="52" r="22" fill={sunColor} />
        {sky === "night" && (
          <Path
            d="M40 40h2v2h-2zM92 74h2v2h-2zM150 30h2v2h-2zM206 62h2v2h-2zM250 26h2v2h-2zM366 92h2v2h-2zM24 104h2v2h-2z"
            fill="#fff"
          />
        )}
        <Rect y="118" width="400" height="182" fill={seaColor} />
        <Ellipse cx={x} cy={y + 20} rx={reach + 22} ry={deep + 16} fill="#fff" opacity={0.2} />
        <Path
          d={`M${x - reach - 6} ${y}a${reach + 6} ${deep + 4} 0 0 0 ${2 * reach + 12} 0l-22 26a${reach - 16} ${deep - 2} 0 0 1 ${-2 * reach + 32} 0Z`}
          fill="#a9784f"
        />
        <Ellipse cx={x} cy={y} rx={reach + 6} ry={deep + 4} fill="#f2d9a0" />
        <Ellipse cx={x} cy={y - 2} rx={reach} ry={deep} fill="#7cc46c" />
        <Ellipse cx={x - 10} cy={y - 8} rx={reach * 0.72} ry={deep * 0.64} fill="#94d581" />
        {worldOf(skills).map((item, index) => (
          <G
            key={item.skill + ":" + index}
            transform={`translate(${item.x.toFixed(1)} ${item.y.toFixed(1)}) scale(${item.size.toFixed(2)})`}
            opacity={!knownSkills.has(item.skill) || (chosen && chosen !== item.skill) ? 0.22 : 1}
          >
            <Ellipse cx="3" cy="1" rx="13" ry="4" fill="#000" opacity={0.16} />
            {SHAPES[item.skill](item.mood)}
          </G>
        ))}
        {sky === "night" && <Rect width="400" height="300" fill="#0b1440" opacity={0.32} />}
      </Svg>
    </View>
  );
}

export function WorldProgress({ facts, current = () => true, hour = new Date().getHours() }) {
  const { light } = useTheme();
  const [chosen, setChosen] = useState(null);
  const skills = lifeSkills(facts);
  const warning = lifeStatusText(skills);
  const shown = skills.find((skill) => skill.id === chosen);
  const size = lifeLevel(skills).level;
  const summary = skills
    .map((skill) =>
      known(skill)
        ? skill.level + " " + WORLD_THINGS[skill.id][skill.level === 1 ? "one" : "many"]
        : SKILLS[skill.id].name + ": nicht verfügbar",
    )
    .join(", ");
  function select(id) {
    if (current()) setChosen((old) => (old === id ? null : id));
  }
  if (!current()) return null;
  return (
    <View style={{ gap: 12 }}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={"Deine Insel · " + (warning ? "Mindestwert: " : "") + summary}
      >
        <WorldIsland skills={skills} chosen={chosen} hour={hour} />
      </View>
      {!!warning && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {warning} Nicht verfügbare Bereiche sind nur blasse Grundformen.
        </Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {skills.map((skill) => {
          const { id, level } = skill,
            tint = nativeToolColors(SKILLS[id].turn, light);
          const description = known(skill)
            ? level + " " + WORLD_THINGS[id][level === 1 ? "one" : "many"]
            : SKILLS[id].name + " · Nicht verfügbar";
          return (
            <Pressable
              key={id}
              originalColors
              accessibilityRole="button"
              accessibilityLabel={description}
              accessibilityState={{ selected: chosen === id }}
              onPress={() => select(id)}
              style={{
                flexGrow: 1,
                flexBasis: 136,
                minWidth: 0,
                minHeight: 50,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 16,
                borderWidth: 2,
                borderColor: chosen === id ? tint.ink : "transparent",
                backgroundColor: tint.ink + "24",
              }}
            >
              <Tint icon={icons[id]} size={20} color={known(skill) ? tint.ink : "#888"} />
              <Text
                style={{
                  fontSize: 15,
                  fontWeight: "600",
                  color: "#fafafa",
                  flex: 1,
                  flexShrink: 1,
                }}
              >
                {description}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text
        style={{ color: "#fafafa", fontSize: 16, lineHeight: 24 }}
        accessibilityLiveRegion="polite"
      >
        {shown
          ? !known(shown)
            ? SKILLS[shown.id].name + ": Die nötigen Quellen sind in Android noch nicht verfügbar."
            : shown.level === MAX_SKILL
              ? SKILLS[shown.id].name + " ist nach den verfügbaren Quellen fertig gebaut."
              : SKILLS[shown.id].from +
                " bringt hier etwas Neues. Noch " +
                shown.left.toLocaleString("de-DE") +
                " Punkte" +
                (warning ? " auf Basis des Mindestwerts." : ".")
          : "Größe " +
            size +
            (warning ? " · Mindestwert." : ".") +
            " Tippe auf einen Teil und sieh, wodurch er wächst."}
      </Text>
      <Text style={sub}>
        Die Insel wächst aus denselben verfügbaren Fähigkeiten wie dein Charakter. Web-lokale
        Quellen fehlen noch; es werden keine XP oder Profilwerte verändert.
      </Text>
    </View>
  );
}

export function NativeWorld({ uid, current, tone }) {
  const [state, setState] = useState({ owner: null, status: "loading", facts: null });
  const active = useRef(null),
    lease = useRef({ uid, current });
  lease.current = { uid, current };
  const guard = (token, sequence) =>
    active.current === token &&
    token !== null &&
    token.sequence === sequence &&
    lease.current.uid === uid &&
    lease.current.current();
  async function refresh(token) {
    if (!token || active.current !== token || lease.current.uid !== uid || !lease.current.current())
      return;
    const seq = ++token.sequence;
    setState({ owner: uid, status: "loading", facts: null });
    const result = await readNativeLifeFacts(db, uid, () => guard(token, seq));
    if (guard(token, seq)) setState({ owner: uid, ...result });
  }
  useEffect(() => {
    const token = { sequence: 0 };
    active.current = token;
    void refresh(token);
    return () => {
      if (active.current === token) active.current = null;
    };
  }, [uid]);
  const issued = active.current,
    issuedSequence = issued?.sequence;
  if (!current() || state.owner !== uid || !issued) return null;
  return (
    <View style={{ gap: 12 }}>
      {state.status === "ready" && state.facts && (
        <WorldProgress
          key={uid}
          facts={state.facts}
          current={() => guard(issued, issuedSequence)}
        />
      )}
      {state.status !== "ready" && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {state.status === "loading"
            ? "Deine Welt wird gebaut …"
            : state.status === "guest"
              ? "Für diese Kontowerte anmelden."
              : "Deine Welt ist gerade nicht lesbar."}
        </Text>
      )}
      {state.status !== "loading" && (
        <ToolButton label="Welt aktualisieren" tone={tone} onPress={() => void refresh(issued)} />
      )}
    </View>
  );
}
