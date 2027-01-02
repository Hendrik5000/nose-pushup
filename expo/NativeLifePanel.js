import React, { useEffect, useRef, useState } from "react";
import Svg, { Polygon, Circle, G } from "react-native-svg";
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
        fill={tone.ink + "55"}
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
            {React.createElement(icons[skill.id], {
              x: x - 7,
              y: y - 7,
              size: 14,
              color: light ? "#fff" : "#101010",
            })}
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
    <View style={{ gap: 12 }}>
      <View
        originalColors
        style={{
          alignItems: "center",
          gap: 4,
          padding: 12,
          borderRadius: 26,
          backgroundColor: tone.soft,
        }}
      >
        <LifeGraph skills={skills} tone={tone} />
        <Text style={{ ...label, fontSize: 27 }}>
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
            style={{ backgroundColor: tint.soft, borderRadius: 20, padding: 12, gap: 8 }}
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
