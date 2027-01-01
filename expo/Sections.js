import { View, Pressable, Text, useTheme } from "./Theme";
import React, { useEffect, useState } from "react";
import { Alert, Vibration } from "react-native";
import { suggestRest, adjustRestSeconds, formatRest } from "./rest-timer";
import { db } from "./client";
import { NativeLiveRestTimer } from "./NativeLiveRestTimer";
const text = { fontSize: 16, color: "white", paddingVertical: 12 };
function Action({ name, act }) {
  return (
    <Pressable onPress={act}>
      <Text style={{ ...text, color: "#aed9ff" }}>{name}</Text>
    </Pressable>
  );
}
const initial = suggestRest({}).seconds;
export function Daily({ uid, refresh }) {
  const { haptic } = useTheme();
  const [stats, set] = useState(null),
    [end, E] = useState(null),
    [left, L] = useState(initial);
  useEffect(() => {
    let alive = true;
    const now = new Date();
    const day = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    db.from("daily_stats")
      .select("sessions,total_reps")
      .eq("day", day)
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data }) => {
        if (alive) set(data);
      });
    return () => {
      alive = false;
    };
  }, [uid, refresh]);
  useEffect(() => {
    if (!end) return;
    const interval = setInterval(() => {
      const n = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      L(n);
      if (!n) {
        clearInterval(interval);
        E(null);
        if (haptic) Vibration.vibrate(200);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [end, haptic]);
  return (
    <View>
      {stats && (
        <Text style={text}>
          Heute · {stats.sessions} Einheiten · {stats.total_reps} Wiederholungen
        </Text>
      )}
      <Text style={{ ...text, fontSize: 24 }}>Satzpause · {formatRest(left)}</Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Action
          name={end ? "Pause" : "Start"}
          act={() => E(end ? null : Date.now() + 1000 * (left || initial))}
        />
        {[-15, 15].map((d) => (
          <Action
            key={d}
            name={d > 0 ? "+15 s" : "−15 s"}
            act={() => {
              const next = adjustRestSeconds(left, d);
              L(next);
              if (end) E(Date.now() + next * 1000);
            }}
          />
        ))}
        <Action
          name="Zurücksetzen"
          act={() => {
            E(null);
            L(initial);
          }}
        />
      </View>
      {!!end && <NativeLiveRestTimer key={uid} deadline={end} />}
    </View>
  );
}
