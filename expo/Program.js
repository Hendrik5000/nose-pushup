import { View, Text, Pressable, LinearGradient, useTheme } from "./Theme";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Share, Vibration } from "react-native";

import { db } from "./client";
import { Figure } from "./Figure";
import { Button, copy, row, useClock, accent } from "./Workout";
import {
  dayFocus,
  dayPlan,
  programText,
  programLevel,
  secondsLeft,
  isRestDay,
  setSize,
} from "./programs";
import { formatRest } from "./rest-timer";
import { NativeLiveRestTimer } from "./NativeLiveRestTimer";
const small = { ...copy, fontSize: 14, color: "#bbb", lineHeight: 20 };
const card = { padding: 18, gap: 12, borderRadius: 24, backgroundColor: "#161616" };
export function Sets({ day }) {
  const { haptic } = useTheme();
  const [done, D] = useState(0),
    [until, U] = useState(null);
  const now = useClock(!!until);
  const left = until ? secondsLeft(until, Math.max(now, until - day.rest_s * 1000)) : 0;
  useEffect(() => {
    if (until && left === 0) {
      U(null);
      if (haptic) Vibration.vibrate(140);
    }
  }, [left, until, haptic]);
  return (
    <>
      <View style={{ ...row, flexWrap: "wrap" }}>
        {Array.from({ length: day.sets }, (_, i) => i + 1).map((n) => (
          <Pressable
            key={n}
            accessibilityLabel={"Satz " + n + " von " + day.sets}
            accessibilityState={{ checked: n <= done }}
            onPress={() => {
              const next = done === n ? n - 1 : n;
              U(
                next > done && next < day.sets && day.rest_s
                  ? Date.now() + day.rest_s * 1000
                  : null,
              );
              D(next);
            }}
            style={{
              backgroundColor: n <= done ? accent : "#ffffff16",
              borderColor: n === done + 1 ? accent : "transparent",
              borderWidth: 1,
              borderRadius: 16,
              minWidth: 48,
              padding: 14,
            }}
          >
            <Text style={{ ...copy, textAlign: "center", color: n <= done ? "black" : "white" }}>
              {n <= done ? "✓" : setSize(day).value}
            </Text>
          </Pressable>
        ))}
      </View>
      {day.rest_s > 0 && (
        <Button
          title={
            until ? "Noch " + formatRest(left) + " · Pause beenden" : "Pause · " + day.rest_s + " s"
          }
          onPress={() => U(until ? null : Date.now() + day.rest_s * 1000)}
        />
      )}
      {until && left > 0 && day.rest_s <= 600 && <NativeLiveRestTimer deadline={until} />}
    </>
  );
}
function localDay() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function Programs({ uid, foreground }) {
  const [data, set] = useState(null),
    [info, I] = useState("Lädt …"),
    [refresh, R] = useState(0),
    [open, O] = useState(null),
    [busy, B] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const results = await Promise.all([
          db.from("programs").select("id,title,level,weeks,icon,description").order("sort_order"),
          db
            .from("program_days")
            .select("id,program_id,exercise_id,focus,day_index,sets,reps,rest_s,note")
            .order("day_index"),
          db
            .from("user_programs")
            .select("id,program_id,current_day,completed_at,updated_at")
            .eq("user_id", uid)
            .order("updated_at", { ascending: false }),
        ]);
        if (results.some((r) => r.error)) throw Error();
        const [programs, days, runs] = results.map((r) => r.data);
        const active = runs.find((x) => !x.completed_at);
        const ticks = active
          ? await db
              .from("user_program_days")
              .select("day_index")
              .eq("user_id", uid)
              .eq("user_program_id", active.id)
          : { data: [] };
        if (ticks.error) throw ticks.error;
        if (alive) {
          set({ programs, days, runs, active, ticks: ticks.data.map((t) => t.day_index) });
          I(programs.length ? "" : "Keine Programme verfügbar.");
        }
      } catch {
        if (alive) {
          set(null);
          I("Programme konnten nicht geladen werden.");
        }
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [refresh, uid, foreground]);
  const reload = () => {
    set(null);
    I("Lädt …");
    R((n) => n + 1);
  };
  if (!data)
    return (
      <View style={card}>
        <Text style={copy}>{info}</Text>
        {info !== "Lädt …" && <Button title="Aktualisieren" onPress={reload} />}
      </View>
    );
  const { programs, days, runs, active, ticks } = data;
  const plan = programs.find((p) => p.id === active?.program_id);
  const schedule = days.filter((d) => d.program_id === plan?.id);
  const today = schedule.find((d) => d.day_index === active?.current_day);
  const last = today && today.day_index === schedule.at(-1)?.day_index;
  async function change(job) {
    if (lock.current) return;
    lock.current = true;
    B(true);
    try {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (session?.user.id !== uid) throw Error();
      await job();
      reload();
    } catch {
      Alert.alert("Änderung nicht bestätigt", "Bitte den aktuellen Stand neu laden.");
      reload();
    } finally {
      lock.current = false;
      B(false);
    }
  }
  async function start(p) {
    const { error } = await db.from("user_programs").insert({
      user_id: uid,
      program_id: p.id,
      started_on: localDay(),
      current_day: 1,
      completed_at: null,
    });
    if (error) throw error;
  }
  async function advance(skip) {
    if (!skip) {
      const { error } = await db.from("user_program_days").insert({
        user_id: uid,
        user_program_id: active.id,
        day_index: today.day_index,
        reps_done: isRestDay(today) ? 0 : today.sets * today.reps,
      });
      if (error && error.code !== "23505") throw error;
    }
    const next = schedule.find((d) => d.day_index > today.day_index);
    const { error } = await db
      .from("user_programs")
      .update(next ? { current_day: next.day_index } : { completed_at: new Date().toISOString() })
      .eq("id", active.id)
      .eq("user_id", uid)
      .eq("current_day", today.day_index)
      .is("completed_at", null)
      .select("id")
      .single();
    if (error) throw error;
    if (!next) Alert.alert("Programm abgeschlossen", plan.title);
  }
  return (
    <View style={{ gap: 14 }}>
      {!!info && <Text style={small}>{info}</Text>}
      {plan && today && (
        <LinearGradient colors={["#263b26", "#233d3a"]} style={card}>
          <Text style={{ ...copy, fontWeight: "600" }}>
            {plan.title} · Tag {today.day_index} von {schedule.length}
          </Text>
          <View style={{ height: 6, backgroundColor: "#ffffff21", borderRadius: 8 }}>
            <View
              style={{
                width: Math.min(100, (ticks.length / schedule.length) * 100) + "%",
                height: 6,
                borderRadius: 8,
                backgroundColor: "#c7efab",
              }}
            />
          </View>
          <View style={{ alignItems: "center" }}>
            <Figure id={today.exercise_id} width={156} />
          </View>
          <Text style={{ ...copy, fontWeight: "700", fontSize: 24 }}>{dayFocus(today)}</Text>
          <Text style={copy}>{dayPlan(today)}</Text>
          {!!today.note && <Text style={small}>{today.note}</Text>}
          {!isRestDay(today) && <Sets key={uid + ":" + today.id} day={today} />}
          <Button
            primary
            disabled={busy}
            title={isRestDay(today) ? "Ruhetag abschließen" : "Tag abschließen"}
            onPress={() =>
              Alert.alert("Tag abschließen?", dayPlan(today), [
                { text: "Abbrechen" },
                { text: "Bestätigen", onPress: () => change(() => advance(false)) },
              ])
            }
          />
          {!last && (
            <Button
              disabled={busy}
              title="Tag überspringen"
              onPress={() =>
                Alert.alert("Diesen Tag überspringen?", dayFocus(today), [
                  { text: "Zurück" },
                  { text: "Überspringen", onPress: () => change(() => advance(true)) },
                ])
              }
            />
          )}
        </LinearGradient>
      )}
      {programs.map((p, i) => {
        const list = days.filter((d) => d.program_id === p.id);
        const run = runs.find((r) => r.program_id === p.id);
        return (
          <View key={p.id} style={card}>
            <Pressable onPress={() => O(p.id === open ? null : p.id)} style={{ gap: 10 }}>
              <View
                style={{
                  backgroundColor: ["#1b3248", "#462b2c", "#193b37"][i % 3],
                  borderRadius: 18,
                  alignItems: "center",
                  padding: 10,
                }}
              >
                <Figure id={list.find((d) => d.exercise_id)?.exercise_id} width={110} />
              </View>
              <Text style={{ ...copy, fontSize: 21, fontWeight: "700" }}>{p.title}</Text>
              <Text style={small}>
                {programLevel(p)} · {p.weeks} Wochen ·{" "}
                {run?.completed_at ? "Abgeschlossen" : run ? "Aktiv" : list.length + " Tage"}
              </Text>
              <Text style={copy}>{p.description}</Text>
            </Pressable>
            {!active && !run && list[0]?.day_index === 1 && (
              <Button
                title="Programm starten"
                disabled={busy}
                primary
                onPress={() => change(() => start(p))}
              />
            )}
            <Button
              title={open === p.id ? "Plan ausblenden" : "Plan ansehen"}
              onPress={() => O(open === p.id ? null : p.id)}
            />
            {open === p.id && (
              <>
                {list.map((d) => (
                  <View
                    key={d.id}
                    style={{
                      paddingVertical: 10,
                      borderTopColor: "#343438",
                      borderTopWidth: 1,
                      gap: 5,
                    }}
                  >
                    <Text style={copy}>
                      {run?.id === active?.id && ticks.includes(d.day_index) && run ? "✓ " : ""}Tag{" "}
                      {d.day_index} · {dayFocus(d)}
                    </Text>
                    <Text style={small}>
                      {dayPlan(d)} {d.note}
                    </Text>
                  </View>
                ))}
                <Button
                  title="Plan teilen"
                  onPress={() => Share.share({ message: programText(p, list) })}
                />
              </>
            )}
          </View>
        );
      })}
      <Button disabled={busy} title="Aktualisieren" onPress={reload} />
    </View>
  );
}
