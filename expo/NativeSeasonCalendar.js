import React, { useEffect, useState } from "react";
import { AppState } from "react-native";
import { View, Text, Pressable, Tint, LinearGradient } from "./Theme";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Newspaper from "lucide-react-native/icons/newspaper";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { createNativeSeasonClock } from "./native-season-clock";

const row = { flexDirection: "row", alignItems: "center", gap: 9 };
const ink = { color: "#f8f8f8", fontSize: 15, lineHeight: 21, fontWeight: "600" };
const muted = { color: "#bababa", fontSize: 12, lineHeight: 17 };
const accents = {
  "new-year": ["#2b2316", "#19191c", "#2a1c30"],
  easter: ["#24382a", "#19191c", "#293123"],
  christmas: ["#34232b", "#19191c", "#24362a"],
  valentine: ["#372638", "#19191c", "#352330"],
  community: ["#243548", "#19191c", "#243b3c"],
  summer: ["#382a1b", "#19191c", "#3b3524"],
  halloween: ["#38291f", "#19191c", "#30263d"],
};

export function NativeSeasonCalendar({ account, onOpenPostfach, stackShortcuts = false }) {
  const [snapshot, setSnapshot] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    const clock = createNativeSeasonClock(
      {
        now: Date.now,
        schedule: setTimeout,
        cancel: clearTimeout,
      },
      (value) => {
        if (account?.current()) {
          setSnapshot(value);
          setLoading(false);
        }
      },
    );
    function update(state) {
      if (state === "active" && account?.current()) clock.resume();
      else clock.pause();
    }
    const sub = AppState.addEventListener("change", update);
    update(AppState.currentState);
    return () => {
      clock.pause();
      sub.remove();
    };
  }, [account?.owner, account?.epoch]);

  if (!account?.current()) return null;
  const active = snapshot?.active;
  const next = snapshot?.upcoming[0];
  return (
    <View style={{ gap: 7 }}>
      <Text accessibilityRole="header" style={{ ...ink, fontSize: 18, lineHeight: 23 }}>
        Alo-Events
      </Text>
      {active ? (
        <LinearGradient
          originalColors
          colors={accents[active.id]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 18, padding: 11, gap: 5 }}
        >
          <View originalColors style={row}>
            <Text
              originalColors
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ fontSize: 29 }}
            >
              {active.emoji}
            </Text>
            <View originalColors style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text originalColors style={{ color: "#f0e9fa", fontSize: 12, lineHeight: 17 }}>
                Jetzt aktiv · {active.range}
              </Text>
              <Text
                originalColors
                accessibilityRole="header"
                style={{ color: "#fff", fontWeight: "700", fontSize: 18, lineHeight: 23 }}
              >
                {active.title}
              </Text>
              {active.id === "new-year" && active.description.startsWith("Countdown:") && (
                <Text originalColors style={{ color: "#f0e9fa", fontSize: 14, lineHeight: 20 }}>
                  {active.description}
                </Text>
              )}
            </View>
          </View>
        </LinearGradient>
      ) : (
        <View style={{ backgroundColor: "#181818", borderRadius: 18, padding: 10, gap: 3 }}>
          <Text style={muted}>
            {loading
              ? "Event-Kalender wird geladen …"
              : !snapshot
                ? "Berliner Kalenderzeit nicht verfügbar."
                : "Momentan läuft kein Feiertags-Event."}
          </Text>
          {next && (
            <Text style={ink}>
              Als Nächstes: {next.title} · {next.range}
            </Text>
          )}
        </View>
      )}
      <Text style={muted}>
        Berliner Ortszeit · Kalenderansicht. Event-Spiele sind auf Android noch nicht verfügbar.
      </Text>
      <View
        style={{
          ...row,
          ...(stackShortcuts ? { flexDirection: "column", alignItems: "stretch" } : {}),
        }}
      >
        {!!snapshot && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Event-Kalender"
            accessibilityState={{ expanded }}
            onPress={() => account.current() && setExpanded(!expanded)}
            style={({ pressed }) => ({
              ...row,
              flex: 1,
              minWidth: 0,
              minHeight: 48,
              borderRadius: 22,
              paddingHorizontal: 10,
              paddingVertical: 6,
              backgroundColor: "#ffffff10",
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Tint icon={CalendarDays} color="#f8f8f8" size={18} />
            <Text style={{ ...ink, flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 }}>
              Event-Kalender
            </Text>
            <Tint
              icon={ChevronDown}
              color="#bbb"
              size={17}
              style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
            />
          </Pressable>
        )}
        {onOpenPostfach && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Postfach"
            onPress={() => account.current() && onOpenPostfach()}
            style={({ pressed }) => ({
              ...row,
              flex: 1,
              minWidth: 0,
              minHeight: 48,
              borderRadius: 22,
              paddingHorizontal: 10,
              paddingVertical: 6,
              backgroundColor: "#ffffff10",
              opacity: pressed ? 0.65 : 1,
            })}
          >
            <Tint icon={Newspaper} color="#f8f8f8" size={18} />
            <Text style={{ ...ink, flex: 1, minWidth: 0, fontSize: 14, lineHeight: 19 }}>
              Postfach
            </Text>
            <Tint icon={ChevronRight} color="#bbb" size={17} />
          </Pressable>
        )}
      </View>
      {expanded && snapshot && (
        <View
          style={{
            gap: 5,
            padding: 7,
            borderRadius: 19,
            borderColor: "#ffffff20",
            borderWidth: 1,
            backgroundColor: "#181818",
          }}
        >
          {snapshot.upcoming.map((event) => (
            <View
              key={event.key}
              style={{
                ...row,
                paddingHorizontal: 8,
                paddingVertical: 6,
                backgroundColor: "#ffffff08",
                borderRadius: 14,
              }}
            >
              <Text
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ fontSize: 20 }}
              >
                {event.emoji}
              </Text>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Text style={{ ...ink, fontSize: 14, lineHeight: 19 }}>{event.title}</Text>
                <Text style={muted}>{event.range}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
