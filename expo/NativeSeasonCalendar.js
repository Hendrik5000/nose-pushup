import React, { useEffect, useState } from "react";
import { AppState } from "react-native";
import { View, Text, Pressable, Tint, LinearGradient } from "./Theme";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import { createNativeSeasonClock } from "./native-season-clock";

const row = { flexDirection: "row", alignItems: "center", gap: 12 };
const ink = { color: "#f8f8f8", fontSize: 15, lineHeight: 21, fontWeight: "600" };
const muted = { color: "#bababa", fontSize: 13, lineHeight: 19 };
const accents = {
  "new-year": ["#654318", "#342c47"],
  easter: ["#234c35", "#3b5130"],
  christmas: ["#5b2833", "#294a37"],
  valentine: ["#5d3150", "#4b283f"],
  community: ["#22415c", "#274e51"],
  summer: ["#67411e", "#615025"],
  halloween: ["#5e3a23", "#3b2a57"],
};

export function NativeSeasonCalendar({ account }) {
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
    <View style={{ gap: 9 }}>
      <Text accessibilityRole="header" style={{ ...ink, fontSize: 19, lineHeight: 25 }}>
        Alo-Events
      </Text>
      {active ? (
        <LinearGradient
          originalColors
          colors={accents[active.id]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 22, padding: 14, gap: 8 }}
        >
          <View originalColors style={row}>
            <Text
              originalColors
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ fontSize: 36 }}
            >
              {active.emoji}
            </Text>
            <View originalColors style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text originalColors style={{ color: "#f0e9fa", fontSize: 12, lineHeight: 17 }}>
                Jetzt aktiv · {active.range}
              </Text>
              <Text
                originalColors
                accessibilityRole="header"
                style={{ color: "#fff", fontWeight: "700", fontSize: 19, lineHeight: 25 }}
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
        <View style={{ backgroundColor: "#ffffff10", borderRadius: 18, padding: 12, gap: 3 }}>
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
      {!!snapshot && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Event-Kalender"
          accessibilityState={{ expanded }}
          onPress={() => account.current() && setExpanded(!expanded)}
          style={({ pressed }) => ({
            ...row,
            minHeight: 48,
            borderRadius: 16,
            paddingHorizontal: 12,
            backgroundColor: "#ffffff10",
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Tint icon={CalendarDays} color="#f8f8f8" size={19} />
          <Text style={{ ...ink, flex: 1 }}>Event-Kalender</Text>
          <Tint
            icon={ChevronDown}
            color="#bbb"
            size={19}
            style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
          />
        </Pressable>
      )}
      {expanded &&
        snapshot?.upcoming.map((event) => (
          <View
            key={event.key}
            style={{ ...row, padding: 10, backgroundColor: "#ffffff10", borderRadius: 14 }}
          >
            <Text
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ fontSize: 22 }}
            >
              {event.emoji}
            </Text>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text style={ink}>{event.title}</Text>
              <Text style={muted}>{event.range}</Text>
            </View>
          </View>
        ))}
    </View>
  );
}
