import { View, Text, TextInput, Pressable, ScrollView, Tint } from "./Theme";
import { SpaceHero } from "./Control";
import { Workout, Button } from "./Workout";
import { Figure } from "./Figure";
import React, { useEffect, useState } from "react";

import { db } from "./client";
import Chevron from "lucide-react-native/icons/chevron-down";
const label = { fontSize: 16, color: "white", fontWeight: "600" };
const small = { fontSize: 14, color: "#bbb", lineHeight: 20 };
const row = { flexDirection: "row", alignItems: "center", gap: 12 };
const card = { padding: 16, borderRadius: 22, backgroundColor: "#18191c", gap: 10 };
const metrics = {
  XP: "xp",
  Level: "level",
  Serie: "current_streak",
  Rekord: "best_count",
  Siege: "battle_wins",
};
export const pages = ["Übungen", "Rangliste", "Clubs", "Dashboard"];
export function Explore({ page, uid, go, profile, onSaved, foreground, control }) {
  const [exercise, choose] = useState(null);
  const [rows, set] = useState([]),
    [status, L] = useState(""),
    [metric, M] = useState("XP"),
    [refresh, R] = useState(0),
    [filter, Q] = useState(""),
    [focus, F] = useState(null);
  useEffect(() => {
    let alive = true;
    async function run() {
      L("Lädt…");
      set([]);
      try {
        let query;
        if (page === "Übungen")
          query = db.from("exercises").select("id,icon,name,description,unit").order("sort_order");
        if (page === "Rangliste")
          query = db
            .from("public_profiles")
            .select("id,display_name,xp,level,current_streak,best_count,battle_wins")
            .order(metrics[metric], { ascending: false, nullsFirst: false })
            .limit(50);
        if (page === "Clubs") query = db.rpc("club_league");
        if (page === "Dashboard")
          query = db
            .from("daily_stats")
            .select("day,sessions,total_reps")
            .eq("user_id", uid)
            .order("day", { ascending: false })
            .limit(7);
        const { data, error } = await query;
        if (error) throw error;
        if (alive) {
          set(data);
          L(data.length ? "" : "Keine Einträge");
        }
      } catch {
        if (alive) L("Daten konnten nicht geladen werden.");
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, [page, metric, refresh, uid, foreground]);
  return (
    <View style={{ gap: 12 }}>
      {page === "Dashboard" && (
        <>
          <SpaceHero control={control} name={profile.display_name} go={go} />
          <View style={card}>
            <Text style={small}>Deine Serie</Text>
            <Text style={{ ...label, fontSize: 30 }}>{profile.current_streak ?? "–"} Tage</Text>
            <Text style={small}>
              Level {profile.level} · {profile.xp} XP
            </Text>
          </View>
          <Text style={label}>Letzte Trainingstage</Text>
        </>
      )}
      {page === "Rangliste" && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={row}>
          {Object.keys(metrics).map((x) => (
            <Pressable
              key={x}
              onPress={() => M(x)}
              style={{ ...card, backgroundColor: metric === x ? "#234360" : "#191a1c" }}
            >
              <Text style={label}>{x}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {page === "Clubs" && <Text style={{ ...label, fontSize: 24 }}>Club-Liga</Text>}
      {exercise && (
        <Workout uid={uid} exercise={exercise} close={() => choose(null)} saved={onSaved} />
      )}
      {page === "Übungen" && (
        <TextInput
          placeholder={page + " suchen"}
          placeholderTextColor="#aaa"
          style={{ ...card, ...label }}
          value={filter}
          onChangeText={Q}
        />
      )}
      {!!status && <Text style={small}>{status}</Text>}
      {rows
        .filter(
          (x) =>
            !filter ||
            String(x.name || x.title)
              .toLowerCase()
              .includes(filter.toLowerCase()),
        )
        .map((x, i) => {
          const id = x.id || x.club_id || x.day;
          if (page === "Dashboard")
            return (
              <View key={id} style={{ ...card, ...row }}>
                <Text style={{ ...small, flex: 1 }}>
                  {x.day} · {x.sessions} Einheiten
                </Text>
                <Text style={label}>{x.total_reps} Wdh.</Text>
              </View>
            );
          if (page === "Rangliste" || page === "Clubs")
            return (
              <View
                key={id}
                style={{ ...card, ...row, backgroundColor: uid === id ? "#203448" : "#191a1c" }}
              >
                <Text style={small}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={label}>{x.name || x.display_name || "Alo"}</Text>
                  <Text style={small}>
                    {page === "Clubs" ? x.members + " Mitglieder" : "Level " + x.level}
                  </Text>
                </View>
                <Text style={label}>
                  {page === "Clubs"
                    ? x.week_reps + " / " + x.weekly_goal
                    : (x[metrics[metric]] ?? "–")}
                </Text>
              </View>
            );
          return (
            <View key={id} style={card}>
              <Pressable style={row} onPress={() => F(id === focus ? null : id)}>
                <Figure id={x.id} width={66} />
                <Text style={{ ...label, flex: 1 }}>{x.name}</Text>
                <Tint icon={Chevron} color="#ccc" size={18} />
              </Pressable>
              {id === focus && (
                <>
                  <Text style={small}>{x.description}</Text>
                  <Button title="Training öffnen" primary onPress={() => choose(x)} />
                </>
              )}
            </View>
          );
        })}
      <Pressable onPress={() => R((n) => n + 1)} style={{ padding: 14 }}>
        <Text style={{ color: "#bbdcff", textAlign: "center" }}>Aktualisieren</Text>
      </Pressable>
    </View>
  );
}
