import React, { useEffect, useRef, useState } from "react";
import Trophy from "lucide-react-native/icons/trophy";
import Users from "lucide-react-native/icons/users";
import Medal from "lucide-react-native/icons/medal";
import Flame from "lucide-react-native/icons/flame";
import Star from "lucide-react-native/icons/star";
import Sparkles from "lucide-react-native/icons/sparkles";
import BicepsFlexed from "lucide-react-native/icons/biceps-flexed";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Footprints from "lucide-react-native/icons/footprints";
import Swords from "lucide-react-native/icons/swords";
import Zap from "lucide-react-native/icons/zap";
import HeartPulse from "lucide-react-native/icons/heart-pulse";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import MessageCircle from "lucide-react-native/icons/message-circle";
import Lock from "lucide-react-native/icons/lock";
import { useWindowDimensions } from "react-native";
import { View, Text, Pressable, TextInput, Tint, useTheme } from "./Theme";
import { Action } from "./MarketBlocks";
import { readNativeProfileSocial } from "./native-profile-social";
import { currentOwner } from "./native-account-privacy";
import { db } from "./client";

const title = { color: "white", fontSize: 16, fontWeight: "700" };
const sub = { color: "#bbb", fontSize: 13, lineHeight: 18 };
const trophyIcons = {
  "🏆": Trophy,
  "🏅": Medal,
  "🥇": Medal,
  "🥈": Medal,
  "🥉": Medal,
  "🔥": Flame,
  "⭐": Star,
  "🌟": Star,
  "✨": Sparkles,
  "💪": BicepsFlexed,
  "🦾": BicepsFlexed,
  "🏋": Dumbbell,
  "🏃": Footprints,
  "👟": Footprints,
  "⚔": Swords,
  "⚡": Zap,
  "💚": HeartPulse,
  "🫀": HeartPulse,
  "🛡": ShieldCheck,
  "💬": MessageCircle,
  "👥": Users,
  "🔒": Lock,
};
const tones = {
  reps: ["#dbeafe", "#1e40af", "#15283e", "#93c5fd"],
  streak: ["#ffedd5", "#9a3412", "#342316", "#fdba74"],
  level: ["#f3e8ff", "#6b21a8", "#2c1c3e", "#d8b4fe"],
  battle: ["#fee2e2", "#991b1b", "#361d21", "#fca5a5"],
  challenge: ["#dcfce7", "#166534", "#183320", "#86efac"],
  social: ["#fce7f3", "#9d174d", "#381e31", "#f9a8d4"],
  pr: ["#fef9c3", "#854d0e", "#352e17", "#fde047"],
  run: ["#cffafe", "#155e75", "#123239", "#67e8f9"],
};
export function ProfileTrophyGrid({ rows }) {
  const { light } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const cols = width < 360 || fontScale > 1.3 ? 3 : 4;
  const groups = [];
  for (let at = 0; at < rows.length; at += cols) groups.push(rows.slice(at, at + cols));
  return (
    <View style={{ gap: 8 }}>
      {groups.map((group) => (
        <View key={group[0].id} style={{ flexDirection: "row", gap: 8, alignItems: "stretch" }}>
          {group.map((row) => {
            const glyph = row.icon?.replaceAll("\uFE0F", "");
            const Icon =
              glyph && Object.hasOwn(trophyIcons, glyph)
                ? trophyIcons[glyph]
                : glyph
                  ? Trophy
                  : Lock;
            const colors =
              row.unlocked && Object.hasOwn(tones, row.category) && tones[row.category];
            const bg = colors ? colors[light ? 0 : 2] : light ? "#f1f1f1" : "#181818";
            const ink = colors ? colors[light ? 1 : 3] : light ? "#585858" : "#bbb";
            return (
              <View
                originalColors
                key={row.id}
                accessible
                accessibilityLabel={
                  row.title + ", " + (row.unlocked ? "Freigeschaltet" : "Noch offen")
                }
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 84,
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: ink + "55",
                  backgroundColor: bg,
                  padding: 7,
                  gap: 5,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon color={ink} size={24} strokeWidth={1.75} />
                <Text
                  originalColors
                  numberOfLines={2}
                  style={{
                    fontSize: 11,
                    lineHeight: 15,
                    fontWeight: "600",
                    color: ink,
                    textAlign: "center",
                  }}
                >
                  {row.title}
                </Text>
              </View>
            );
          })}
          {Array.from({ length: cols - group.length }, (_, i) => (
            <View key={"empty" + i} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}

export function NativeProfileSocial({ uid, account, initial, go }) {
  const [mode, tab] = useState(initial === "trophies" ? "trophies" : "friends");
  const [generation, retry] = useState(0);
  const [state, set] = useState({ status: "loading", rows: [], mode: null });
  const [query, search] = useState("");
  const [show, filter] = useState("all");
  const [limit, setLimit] = useState(48);
  const serial = useRef(0);
  const current = () => currentOwner(account, uid);
  useEffect(() => {
    const version = ++serial.current;
    set({ status: "loading", rows: [], mode });
    if (current())
      void readNativeProfileSocial(db, account, uid, mode).then((result) => {
        if (serial.current === version && current()) set({ ...result, mode });
      });
    return () => {
      serial.current++;
    };
  }, [uid, account, mode, generation]);
  const data = current() && state.mode === mode ? state : { status: "loading", rows: [] };
  const earned = data.rows.filter((row) => row.unlocked).length;
  const rows =
    mode === "trophies"
      ? data.rows.filter((row) => show === "all" || row.unlocked === (show === "unlocked"))
      : data.rows.filter((row) =>
          row.name.toLocaleLowerCase("de").includes(query.trim().toLocaleLowerCase("de")),
        );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="tablist">
        {[
          ["friends", "Freunde"],
          ["trophies", "Trophäen"],
        ].map(([id, name]) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === id }}
            onPress={() => {
              if (current()) {
                tab(id);
                search("");
                filter("all");
                setLimit(48);
              }
            }}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 22,
              backgroundColor: mode === id ? "#203448" : "#191919",
            }}
          >
            <Text style={{ ...title, fontSize: 14 }}>{name}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={sub}>
        {mode === "trophies"
          ? "Deine bereits gespeicherten Erfolge · nur ansehen. Keine neue XP-Vergabe."
          : "Bestätigte, sichtbare Freunde · nur ansehen. Anfragen und Gruppen werden hier noch nicht verwaltet."}
      </Text>
      {data.status === "loading" && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          Wird geladen …
        </Text>
      )}
      {data.status === "guest" && <Text style={sub}>Für ein persönliches Konto verfügbar.</Text>}
      {data.status === "unavailable" && (
        <>
          <Text accessibilityLiveRegion="polite" style={sub}>
            Die Kontodaten konnten nicht geladen werden.
          </Text>
          <Action press={() => retry((n) => n + 1)}>Erneut versuchen</Action>
        </>
      )}
      {data.status === "ready" && mode === "trophies" && (
        <>
          <Text style={title}>
            {earned}/{data.rows.length} freigeschaltet
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[
              ["all", "Alle"],
              ["unlocked", "Freigeschaltet"],
              ["locked", "Noch offen"],
            ].map(([id, name]) => (
              <Action
                key={id}
                on={show === id}
                press={() => {
                  filter(id);
                  setLimit(48);
                }}
              >
                {name}
              </Action>
            ))}
          </View>
        </>
      )}
      {data.status === "ready" && mode === "friends" && (
        <>
          <View style={{ borderRadius: 24, backgroundColor: "#191919", paddingHorizontal: 14 }}>
            <TextInput
              value={query}
              onChangeText={(value) => {
                search(value);
                setLimit(48);
              }}
              accessibilityLabel="Freunde suchen"
              placeholder="Freunde suchen"
              placeholderTextColor="#bbb"
              maxLength={120}
              style={{ minHeight: 48, color: "white", fontSize: 16 }}
            />
          </View>
        </>
      )}
      {data.status === "ready" && !rows.length && (
        <Text style={sub}>
          {mode === "trophies"
            ? "Keine Erfolge für diese Auswahl."
            : "Keine bestätigten sichtbaren Freunde gefunden."}
        </Text>
      )}
      {data.status === "ready" && mode === "trophies" && (
        <ProfileTrophyGrid rows={rows.slice(0, limit)} />
      )}
      {data.status === "ready" &&
        mode === "friends" &&
        rows.slice(0, limit).map((row) => (
          <View
            key={row.id}
            style={{
              borderRadius: 18,
              backgroundColor: "#181818",
              padding: 12,
              flexDirection: "row",
              gap: 12,
              alignItems: "center",
              minHeight: 60,
            }}
          >
            <Tint icon={Users} size={24} color="#ccc" />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={title}>{row.name}</Text>
            </View>
          </View>
        ))}
      {data.status === "ready" && rows.length > limit && (
        <Action press={() => setLimit((before) => before + 48)}>
          Weitere anzeigen ({limit}/{rows.length})
        </Action>
      )}
      {mode === "friends" && (
        <Action
          press={() => {
            if (current()) go("Nexus");
          }}
        >
          Nexus öffnen
        </Action>
      )}
    </View>
  );
}
