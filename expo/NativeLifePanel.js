import React, { useEffect, useRef, useState } from "react";
import Svg, { Polygon, Circle, G, Path, Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Brain from "lucide-react-native/icons/brain";
import Puzzle from "lucide-react-native/icons/puzzle";
import Users from "lucide-react-native/icons/users";
import Palette from "lucide-react-native/icons/palette";
import Flame from "lucide-react-native/icons/flame";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Lock from "lucide-react-native/icons/lock-keyhole";
import { View, Text, Pressable, Tint, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeToolColors } from "./app-icon-colors";
import { lifeLevel, lifeRewards, lifeSkills, lifeStatusText, MAX_SKILL, SKILLS } from "./life-rpg";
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
const label = { color: "white", fontSize: 15, fontWeight: "700" };
const number = (v) => v.toLocaleString("de-DE");
const known = (skill) => skill.sources.some((source) => source.status !== "missing");
// The list uses real Lucide icons, but a second Svg inside the radar group
// ignores x/y on Android. Draw six simple vector glyphs directly in the
// existing radar coordinate system, centred at each data-independent corner.
const graphGlyphs = Object.freeze({
  strength: "M3 9v6h3V9z M8 5v14h3V5z M13 5v14h3V5z M18 9v6h3V9z M11 12h2",
  mind: "M12 5c-1-3-5-3-6 0-3 0-4 4-2 6-2 3 0 6 3 6 0 3 4 4 5 1V5z M12 5c1-3 5-3 6 0 3 0 4 4 2 6 2 3 0 6-3 6 0 3-4 4-5 1 M7 10l2 2-1 3 M17 10l-2 2 1 3",
  strategy:
    "M4 5h6v4a2 2 0 1 0 4 0V5h6v6h-3a2 2 0 1 0 0 4h3v5h-6v-3a2 2 0 1 0-4 0v3H4v-6h3a2 2 0 1 0 0-4H4z",
  social:
    "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M2 20v-2a6 6 0 0 1 12 0v2 M15 14a5 5 0 0 1 7 4v2",
  creative:
    "M12 3a9 9 0 0 0 0 18h2c2 0 3-2 2-4s0-3 2-3h1c3 0 3-4 1-7-2-3-5-4-8-4z M7 9h.1 M11 6h.1 M16 7h.1 M5 13h.1",
  discipline: "M12 3c1 5 6 6 7 11 1 4-2 7-7 7-4 0-7-3-7-7 0-3 2-5 3-7 0 4 2 5 3 5 2-3 1-6 1-9z",
});

export function LifeGraph({ skills, tone }) {
  const { light } = useTheme();
  const top = Math.max(5, ...skills.map((skill) => skill.level + skill.share));
  const corner = (index, share) => {
    const turn = ((index * 60 - 90) * Math.PI) / 180;
    return [Math.cos(turn) * 78 * share, Math.sin(turn) * 78 * share];
  };
  const shape = (share) =>
    skills
      .map((_, index) =>
        corner(index, share(index))
          .map((v) => v.toFixed(1))
          .join(","),
      )
      .join(" ");
  return (
    <Svg width="100%" height={272} viewBox="-104 -104 208 208" accessible={false}>
      {[0.33, 0.66, 1].map((share) => (
        <Polygon
          key={share}
          points={shape(() => share)}
          fill="none"
          stroke={light ? "#00000030" : "#ffffff30"}
          strokeWidth={1}
        />
      ))}
      <Polygon
        points={shape((i) => Math.min(1, (skills[i].level + skills[i].share) / top))}
        fill={tone.ink + "61"}
        stroke={tone.ink}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      {skills.map((skill, i) => {
        const [x, y] = corner(i, 1.18);
        const color = nativeToolColors(SKILLS[skill.id].turn, light).ink;
        return (
          <G key={skill.id}>
            <Circle cx={x} cy={y} r={12} fill={known(skill) ? color : "#777"} />
            <G
              transform={`translate(${(x - 7).toFixed(2)} ${(y - 7).toFixed(2)}) scale(0.5833333)`}
            >
              <Path
                d={graphGlyphs[skill.id]}
                fill="none"
                stroke={light ? "#fff" : "#101010"}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          </G>
        );
      })}
    </Svg>
  );
}

export function LifeProgress({ facts, tone }) {
  const { light } = useTheme();
  const [expanded, setExpanded] = useState({});
  const [rewardList, showRewards] = useState(false);
  const skills = lifeSkills(facts);
  const { level, title } = lifeLevel(skills);
  const warning = lifeStatusText(skills);
  const rewards = lifeRewards(skills);
  return (
    <View style={{ gap: 8 }}>
      <View
        originalColors
        style={{
          alignItems: "center",
          gap: 4,
          padding: 12,
          borderRadius: 26,
          overflow: "hidden",
        }}
      >
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="lifeGlow" cx="50%" cy="42%" rx="75%" ry="70%">
                <Stop offset="0%" stopColor={tone.soft} />
                <Stop offset="100%" stopColor={tone.soft} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#lifeGlow)" />
          </Svg>
        </View>
        <LifeGraph skills={skills} tone={tone} />
        <Text style={{ ...label, fontSize: 28, textAlign: "center" }}>
          Stufe {level}
          {warning ? " · Mindestwert" : ""}
        </Text>
        <Text style={sub}>{title}</Text>
      </View>
      {!!warning && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {warning}
        </Text>
      )}
      {skills.map((skill) => {
        const { name, from, turn } = SKILLS[skill.id];
        const tint = nativeToolColors(turn, light);
        const open = !!expanded[skill.id];
        return (
          <View
            key={skill.id}
            originalColors
            style={{
              backgroundColor: tint.ink + "21",
              borderRadius: 20,
              paddingVertical: 10,
              paddingHorizontal: 14,
              gap: 4,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={name + " Details"}
              accessibilityState={{ expanded: open }}
              onPress={() => setExpanded((old) => ({ ...old, [skill.id]: !old[skill.id] }))}
              style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Tint icon={icons[skill.id]} size={23} color={tint.ink} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={label}>{name}</Text>
                <Text style={sub}>{from}</Text>
              </View>
              <Text style={{ ...sub, textAlign: "right", flexShrink: 1 }}>
                {known(skill) ? "Stufe " + skill.level : "Nicht verfügbar"}
              </Text>
              <Tint icon={ChevronDown} size={16} color={tint.ink} />
            </Pressable>
            {known(skill) && (
              <View
                originalColors
                accessibilityRole="progressbar"
                accessibilityLabel={name + " bis zur nächsten Stufe"}
                accessibilityValue={{ min: 0, max: 100, now: Math.round(skill.share * 100) }}
                style={{
                  height: 6,
                  backgroundColor: light ? "#00000020" : "#ffffff20",
                  borderRadius: 3,
                  overflow: "hidden",
                }}
              >
                <View
                  originalColors
                  style={{
                    width: Math.round(skill.share * 100) + "%",
                    height: 6,
                    backgroundColor: tint.ink,
                    borderRadius: 3,
                  }}
                />
              </View>
            )}
            {open && (
              <View style={{ gap: 5 }}>
                {skill.sources.map((source) => (
                  <View
                    key={source.label}
                    style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}
                  >
                    <Text style={{ ...sub, flex: 1 }}>
                      {source.status === "missing"
                        ? source.label
                        : number(source.count) + " " + source.label}
                    </Text>
                    <Text style={{ ...sub, flexShrink: 1, textAlign: "right" }}>
                      {source.status === "missing"
                        ? "Nicht verfügbar"
                        : number(source.points) + " Punkte"}
                    </Text>
                  </View>
                ))}
                {known(skill) && (
                  <Text style={sub}>
                    {skill.level === MAX_SKILL
                      ? "Höchste Stufe erreicht."
                      : "Noch " +
                        number(skill.left) +
                        " Punkte bis Stufe " +
                        (skill.level + 1) +
                        "."}
                  </Text>
                )}
              </View>
            )}
          </View>
        );
      })}
      <ToolButton
        label={rewardList ? "Rahmen und Abzeichen ausblenden" : "Rahmen und Abzeichen ansehen"}
        onPress={() => showRewards(!rewardList)}
        tone={tone}
      />
      {rewardList && (
        <View style={{ gap: 8 }}>
          <Text style={sub}>
            Nur Vorschau. Auswählen und Tragen ist in Android noch nicht verfügbar.
          </Text>
          {rewards.map((reward) => (
            <View key={reward.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Tint icon={Lock} size={16} color="#bbb" />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={label}>{reward.name}</Text>
                <Text style={sub}>
                  {reward.open
                    ? "Schwelle aus bestätigten Quellen erreicht"
                    : "Benötigt: " + reward.needs}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
      <Text style={sub}>
        Android liest derzeit Trainingsanzahl, Battles, Freunde und längste Serie aus dem Alo-Konto.
        Web-lokale Quellen fehlen noch. Keine XP- oder Profiländerung.
      </Text>
    </View>
  );
}

export function NativeLifePanel({ uid, current, tone }) {
  const [state, set] = useState({ status: "loading", facts: null });
  const sequence = useRef(0);
  const active = useRef(false);
  async function refresh() {
    const generation = ++sequence.current;
    set({ status: "loading", facts: null });
    const data = await readNativeLifeFacts(
      db,
      uid,
      () => active.current && current() && generation === sequence.current,
    );
    if (active.current && current() && generation === sequence.current) set(data);
  }
  useEffect(() => {
    active.current = true;
    if (current()) void refresh();
    return () => {
      active.current = false;
      sequence.current++;
    };
  }, [uid]);
  if (!current()) return null;
  return (
    <View style={{ gap: 12 }}>
      {state.status === "ready" && state.facts && <LifeProgress facts={state.facts} tone={tone} />}
      {state.status !== "ready" && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {state.status === "loading"
            ? "Dein Charakter wird geladen …"
            : state.status === "guest"
              ? "Für diese Kontowerte anmelden."
              : "Dein Charakter ist gerade nicht lesbar."}
        </Text>
      )}
      {state.status !== "loading" && (
        <ToolButton label="Charakter aktualisieren" tone={tone} onPress={refresh} />
      )}
    </View>
  );
}
