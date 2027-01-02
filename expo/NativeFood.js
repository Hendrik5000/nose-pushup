import React, { useEffect, useRef, useState } from "react";
import { Text, View, TextInput, Pressable } from "./Theme";
import * as vault from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import { ToolButton } from "./NativeToolPanels";
import {
  FOOD_MEALS,
  nativeMealNow,
  foodDay,
  recognizeNativeMeal,
  makeFoodRows,
  foodTotals,
  createFoodStore,
} from "./native-food";
const foodStore = createFoodStore(vault);
const number = (n) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(n);
export function NativeFood({
  uid,
  current,
  tone,
  store = foodStore,
  now = () => new Date(),
  id = randomUUID,
}) {
  const [state, setState] = useState({ owner: null, rows: null, error: "" }),
    [back, setBack] = useState(0),
    [meal, setMeal] = useState(() => nativeMealNow(now())),
    [words, setWords] = useState(""),
    [undo, setUndo] = useState(null),
    [busy, setBusy] = useState(false);
  const scope = useRef(null),
    running = useRef(false),
    latest = useRef(current);
  latest.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.store !== store)
    scope.current = { uid, store, active: false };
  const issued = scope.current;
  const allowed = () => scope.current === issued && issued.active && current() && latest.current();
  useEffect(() => {
    issued.active = true;
    running.current = false;
    setState({ owner: uid, rows: null, error: "" });
    setBack(0);
    setMeal(nativeMealNow(now()));
    setWords("");
    setUndo(null);
    setBusy(false);
    store.read(uid, allowed).then(
      (rows) => {
        if (allowed()) setState({ owner: uid, rows, error: "" });
      },
      () => {
        if (allowed())
          setState({ owner: uid, rows: null, error: "Einträge konnten nicht gelesen werden." });
      },
    );
    return () => {
      issued.active = false;
    };
  }, [issued]);
  async function change(operation, onSuccess) {
    const valid = allowed;
    if (!valid() || running.current || state.owner !== uid || !state.rows) return;
    running.current = true;
    setBusy(true);
    try {
      const rows = await operation(valid);
      if (valid()) {
        setState({ owner: uid, rows, error: "" });
        onSuccess?.();
      }
    } catch (error) {
      if (valid())
        setState((prev) => ({
          ...prev,
          error: error?.message || "Eintrag konnte nicht gespeichert werden.",
        }));
    } finally {
      if (valid()) {
        running.current = false;
        setBusy(false);
      }
    }
  }
  if (!allowed() || state.owner !== uid) return null;
  const day = foodDay(back, now()),
    rows = (state.rows ?? []).filter((r) => r.day === day),
    total = foodTotals(rows),
    parsed = recognizeNativeMeal(words);
  const label =
    back === 0
      ? "Heute"
      : back === 1
        ? "Gestern"
        : new Date(day + "T12:00:00").toLocaleDateString("de-DE");
  const fg = "#fafafa",
    sub = "#bbb";
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Einen Tag zurück"
          disabled={back >= 119 || busy}
          onPress={() => {
            if (allowed() && !running.current) setBack((b) => Math.min(119, b + 1));
          }}
          style={{ minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ fontSize: 24 }}>‹</Text>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={{ fontWeight: "700" }}>
          {label}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Einen Tag weiter"
          disabled={back === 0 || busy}
          onPress={() => {
            if (allowed() && !running.current) setBack((b) => Math.max(0, b - 1));
          }}
          style={{ minWidth: 44, minHeight: 44, justifyContent: "center", alignItems: "center" }}
        >
          <Text style={{ fontSize: 24 }}>›</Text>
        </Pressable>
      </View>
      {state.rows && rows.length > 0 ? (
        <View style={{ gap: 7, padding: 12, borderRadius: 18, backgroundColor: tone.tile }}>
          <Text style={{ fontWeight: "700", fontSize: 26 }}>{number(total.kcal)} kcal</Text>
          <Text style={{ color: sub }}>
            Eiweiß {number(total.protein)} g · Kohlenhydrate {number(total.carbs)} g · Fett{" "}
            {number(total.fat)} g
          </Text>
          <Text style={{ color: sub, fontSize: 12 }}>
            Geschätzte Werte der eingetragenen Lebensmittel, keine Zielvorgabe.
          </Text>
        </View>
      ) : (
        <Text style={{ color: sub }}>
          {state.rows
            ? "Noch keine Einträge für diesen Tag."
            : state.error
              ? ""
              : "Einträge werden geladen …"}
        </Text>
      )}
      <Text style={{ fontWeight: "700" }}>Mahlzeit</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {FOOD_MEALS.map(([key, name]) => (
          <ToolButton
            key={key}
            label={name}
            tone={tone}
            selected={meal === key}
            disabled={busy || !state.rows}
            onPress={() => {
              if (allowed() && !running.current) setMeal(key);
            }}
          />
        ))}
      </View>
      <Text style={{ fontWeight: "700" }}>Was gab es?</Text>
      <TextInput
        accessibilityLabel="Was gab es?"
        value={words}
        editable={!busy && !!state.rows}
        onChangeText={(value) => {
          if (allowed() && !running.current) setWords(value);
        }}
        maxLength={400}
        multiline
        placeholder="2 Brötchen mit Käse und 200 g Quark"
        style={{
          minHeight: 48,
          padding: 12,
          borderRadius: 16,
          backgroundColor: tone.tile,
          color: fg,
        }}
      />
      {parsed.found.map(({ food, grams }, i) => (
        <View key={i} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ flex: 1 }}>{food.name}</Text>
          <Text style={{ color: sub }}>{number(grams)} g</Text>
        </View>
      ))}
      {parsed.unknown.length > 0 && (
        <Text accessibilityLiveRegion="polite" style={{ color: sub }}>
          Nicht erkannt: {parsed.unknown.join(", ")}. Bitte korrigiere den Text. Es wird nichts
          automatisch eingetragen.
        </Text>
      )}
      <ToolButton
        main
        label={parsed.found.length > 1 ? parsed.found.length + " eintragen" : "Eintragen"}
        tone={tone}
        disabled={busy || !state.rows || !parsed.found.length || parsed.unknown.length > 0}
        onPress={() => {
          if (!allowed() || running.current) return;
          try {
            const entries = makeFoodRows(words, day, meal, id);
            void change(
              (valid) => store.add(uid, valid, entries),
              () => setWords(""),
            );
          } catch (error) {
            setState((prev) => ({ ...prev, error: error.message }));
          }
        }}
      />
      {rows.map((row) => (
        <View
          key={row.id}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700" }}>{row.name}</Text>
            <Text style={{ color: sub, fontSize: 12 }}>
              {FOOD_MEALS.find(([k]) => k === row.meal)?.[1]} · {number(row.grams)} g ·{" "}
              {number(row.kcal)} kcal
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={row.name + " löschen"}
            disabled={busy}
            onPress={() =>
              void change(
                (valid) => store.remove(uid, valid, row),
                () => setUndo(row),
              )
            }
            style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: "center" }}
          >
            <Text>Löschen</Text>
          </Pressable>
        </View>
      ))}
      {undo && (
        <ToolButton
          tone={tone}
          label="Löschen rückgängig"
          disabled={busy}
          onPress={() =>
            void change(
              (valid) => store.add(uid, valid, [undo]),
              () => setUndo(null),
            )
          }
        />
      )}
      {!!state.error && <Text accessibilityRole="alert">{state.error}</Text>}
      <Text style={{ color: sub, fontSize: 12 }}>
        Nur verschlüsselt auf diesem Gerät und für dieses Konto. Keine Cloud-Synchronisierung, keine
        KI-Anfrage.
      </Text>
    </View>
  );
}
