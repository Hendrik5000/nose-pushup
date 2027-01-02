import { useProgress } from "./health-progress";
import React, { useEffect, useState } from "react";
import { AppState, useWindowDimensions } from "react-native";
import { View, Text, Pressable } from "./Theme";
import { db } from "./client";
import {
  buildRecoveryWeek,
  summarizeJoints,
  summarizeJointLoadTrend,
  JOINT_ICONS,
  JOINT_LABELS,
} from "./recovery-calendar";
import { loadWorkoutHistory } from "./workout-history";
import { localDateKey } from "./training-dates";

export async function readRecovery(client, uid, current) {
  if (!uid || !current()) return null;
  const now = new Date(),
    start = new Date(now);
  start.setDate(start.getDate() - 6);
  start.setHours(0, 0, 0, 0);
  async function verified() {
    if (!current()) return false;
    const session = await client.auth.getUser();
    return current() && !session.error && session.data?.user?.id === uid;
  }
  const rows = await loadWorkoutHistory(
    async (from, to) => {
      const allowed = await verified();
      if (!current()) return { data: null, error: true };
      if (from > 10000 || !allowed) throw Error("Konto oder Verlauf nicht verfügbar");
      return client
        .from("workouts")
        .select("id,user_id,created_at,exercise_id,count")
        .eq("user_id", uid)
        .gte("created_at", start.toISOString())
        .lte("created_at", now.toISOString())
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to);
    },
    () => !current(),
  );
  if (!rows || !current()) return null;
  const confirmed = await verified();
  if (!current()) return null;
  if (rows.length > 10000 || !confirmed || localDateKey(new Date()) !== localDateKey(now))
    throw Error("Verlauf nicht bestätigt");
  const ids = new Set();
  for (const r of rows) {
    const time = Date.parse(r?.created_at);
    if (
      r?.user_id !== uid ||
      typeof r.id !== "string" ||
      !r.id.trim() ||
      ids.has(r.id) ||
      typeof r.exercise_id !== "string" ||
      !r.exercise_id.trim() ||
      !Number.isSafeInteger(r.count) ||
      r.count < 0 ||
      !Number.isFinite(time) ||
      time < start.getTime() ||
      time > now.getTime()
    )
      throw Error("Ungültiger Verlauf");
    ids.add(r.id);
  }
  return rows.length ? buildRecoveryWeek(rows) : [];
}

const muted = { fontSize: 12, lineHeight: 16, color: "#c1c4cb" };
const ink = { ...muted, color: "#f8f8f8", fontWeight: "500" };
const tones = { red: "#f87171", yellow: "#facc15", green: "#4ade80" };
export function RecoveryCard({ week, failed, retry }) {
  const progress = useProgress(week);
  const [expanded, toggle] = useState(false);
  const { width } = useWindowDimensions();
  const tiles = week?.length ? summarizeJoints(week) : [];
  const columns = width >= 640 ? 4 : 2;
  return (
    <View
      style={{
        borderRadius: 16,
        padding: 12.8,
        backgroundColor: "#19191b",
      }}
    >
      <Text
        style={{ ...ink, fontWeight: "700", fontSize: 15.68, lineHeight: 20, letterSpacing: -0.31 }}
      >
        Gelenke &amp; Belastung
      </Text>
      <Text style={{ ...muted, marginTop: 4 }}>
        Trainingsschätzung, keine gemessene Gelenkbelastung oder Regeneration.
      </Text>
      <View style={{ marginTop: 12 }}>
        {failed ? (
          <Pressable accessibilityRole="button" onPress={retry} style={{ minHeight: 44 }}>
            <Text accessibilityRole="alert" style={muted}>
              Trainingsdaten konnten nicht geladen werden.
            </Text>
            <Text style={ink}>Erneut versuchen</Text>
          </Pressable>
        ) : !week ? (
          <Text style={muted}>Lade…</Text>
        ) : !week.length ? (
          <Text style={muted}>
            Noch keine Daten. Nach dem ersten gespeicherten Training erscheint eine vorsichtige
            Belastungsschätzung.
          </Text>
        ) : (
          <>
            <View style={{ gap: 8 }}>
              {tiles
                .filter((_, i) => i % columns === 0)
                .map((first, i) => (
                  <View key={first.joint} style={{ flexDirection: "row", gap: 8 }}>
                    {tiles.slice(i * columns, (i + 1) * columns).map(({ joint, level, label }) => {
                      const trend = summarizeJointLoadTrend(week, joint);
                      const color = tones[level];
                      return (
                        <View
                          key={joint}
                          accessible
                          accessibilityLabel={[
                            JOINT_LABELS[joint],
                            label,
                            trend.consecutiveLoadDays + " Tage in Folge",
                            "Trend: " + trend.direction,
                          ].join(", ")}
                          style={{
                            flex: 1,
                            borderRadius: 16,
                            borderWidth: 1,
                            borderColor: color + "66",
                            backgroundColor: color + "1a",
                            padding: 8,
                            alignItems: "center",
                          }}
                        >
                          <Text style={{ fontSize: 18 }}>{JOINT_ICONS[joint]}</Text>
                          <Text style={{ ...ink, textAlign: "center", marginTop: 4 }}>
                            {JOINT_LABELS[joint]}
                          </Text>
                          <Text style={{ ...muted, textAlign: "center", marginTop: 2 }}>
                            {label}
                          </Text>
                          <Text style={{ ...muted, textAlign: "center", marginTop: 4 }}>
                            {trend.consecutiveLoadDays} Tage in Folge
                          </Text>
                          <Text style={{ ...muted, textAlign: "center" }}>
                            Trend: {trend.direction}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ))}
            </View>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: 16,
                marginBottom: 4,
              }}
            >
              <Text style={muted}>7 Tage</Text>
              <Text style={muted}>Belastung</Text>
            </View>
            <View
              style={{ flexDirection: "row", gap: 4 }}
              accessibilityRole="list"
              accessibilityLabel="Belastung der letzten sieben Tage"
            >
              {week.map(({ day, loads }) => {
                const total = loads.wrist + loads.shoulder + loads.elbow + loads.core;
                const ratio = Math.min(1, total / 8);
                return (
                  <View
                    accessible
                    accessibilityLabel={day + ": " + total + " Belastungseinheiten"}
                    key={day}
                    style={{ flex: 1, gap: 4, alignItems: "center" }}
                  >
                    <View
                      style={{
                        width: "100%",
                        borderRadius: 6,
                        height: (12 + ratio * 28) * progress,
                        opacity: 0.35 + ratio * 0.65,
                        backgroundColor:
                          ratio > 0.7 ? "#e94f49" : ratio > 0.35 ? "#e4b934" : "#58c578",
                      }}
                    />
                    <Text style={{ ...muted, fontSize: 9, fontVariant: ["tabular-nums"] }}>
                      {day.slice(8)}
                    </Text>
                  </View>
                );
              })}
            </View>
          </>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel="Berechnung & Datenstand"
        onPress={() => toggle(!expanded)}
        style={{
          marginTop: 8,
          minHeight: 44,
          flexDirection: "row",
          alignItems: "center",
          gap: 6.4,
        }}
      >
        <Text style={{ ...ink, flex: 1 }}>Berechnung &amp; Datenstand</Text>
        <Text
          style={{
            ...ink,
            fontSize: 19.2,
            lineHeight: 20,
            transform: [{ rotate: expanded ? "90deg" : "0deg" }],
          }}
        >
          ›
        </Text>
      </Pressable>
      {expanded && (
        <Text style={{ ...muted, marginTop: 8 }}>
          Die Schätzung verwendet gespeicherte Übungen der letzten sieben Tage. Lokale
          Selbsteinschätzungen werden nicht als Kontodaten verwendet.
        </Text>
      )}
    </View>
  );
}

export function NativeRecovery({ uid, account, day }) {
  const [state, set] = useState({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let generation = 0;
    function refresh() {
      const ticket = ++generation;
      const current = () => ticket === generation && account?.owner === uid && account.current();
      if (!current()) return;
      set({});
      readRecovery(db, uid, current)
        .then((week) => {
          if (current()) set({ week });
        })
        .catch(() => {
          if (current()) set({ failed: true });
        });
    }
    refresh();
    const listener = AppState.addEventListener("change", (mode) => {
      if (mode === "active") refresh();
      else {
        generation++;
        set({});
      }
    });
    return () => {
      generation++;
      listener.remove();
    };
  }, [uid, account?.epoch, day, attempt]);
  if (!uid || account?.owner !== uid || !account.current()) return null;
  return <RecoveryCard {...state} retry={() => retry((x) => x + 1)} />;
}
