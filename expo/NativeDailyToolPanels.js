import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { randomUUID } from "expo-crypto";
import { LinearGradient, Pressable, Text, TextInput, View, useTheme } from "./Theme";
import { nativeCountdownStops } from "./app-icon-colors";
import { ToolButton } from "./NativeToolPanels";
import {
  addShopping,
  countdownKey,
  daysUntil,
  shoppingGroups,
  shoppingKey,
  sortedCountdowns,
  validDay,
} from "./native-daily-tools";
import { ingredients } from "./studio-recipe";
import { makeRecipe, recipeToShopping } from "./native-recipe";

import { nativeDailyStore as store } from "./native-daily-store";
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const field = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  color: "#fafafa",
  fontSize: 16,
};
export const dayNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dateText = (date) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
export function useDaily(kind, uid, current) {
  const [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const alive = useRef(null),
    lock = useRef(false),
    lease = useRef(current);
  lease.current = current;
  const scope = uid + ":" + kind;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const checked = (token) => () =>
    alive.current === token && token !== null && scopeRef.current === scope && lease.current();
  useEffect(() => {
    const token = {};
    alive.current = token;
    const allowed = checked(token);
    setReady(false);
    setRows([]);
    setError("");
    store
      .read(uid, kind, allowed)
      .then((value) => {
        if (allowed()) {
          setRows(value);
          setReady(true);
        }
      })
      .catch(() => {
        if (allowed()) setError("Gerätedaten nicht lesbar. Vorhandene Daten bleiben unverändert.");
      });
    return () => {
      if (alive.current === token) alive.current = null;
    };
  }, [uid, kind]);
  const change = async (update, done) => {
    const allowed = checked(alive.current);
    if (!ready || lock.current || !allowed()) return false;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await store.change(uid, kind, allowed, update);
      if (!allowed()) return false;
      setRows(next);
      done?.();
      return true;
    } catch (e) {
      if (allowed()) setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen.");
      return false;
    } finally {
      lock.current = false;
      if (allowed()) setBusy(false);
    }
  };
  return { rows, ready, busy, error, change };
}
function LocalNote({ model }) {
  return (
    <>
      {!model.ready && !model.error && <Text style={sub}>Gerätedaten werden geladen …</Text>}
      {!!model.error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {model.error}
        </Text>
      )}
      <Text style={sub}>
        Einträge bleiben in diesem Konto auf diesem Gerät. Noch keine Synchronisierung mit der
        Website.
      </Text>
    </>
  );
}
function CheckRow({ item, model, tone, remove }) {
  const { light } = useTheme();
  const disabled = !model.ready || model.busy;
  return (
    <View style={row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={item.name}
        accessibilityState={{ checked: item.done, disabled }}
        disabled={disabled}
        onPress={() =>
          model.change((rows) =>
            rows.map((r) =>
              shoppingKey(r.name) === shoppingKey(item.name) ? { ...r, done: !r.done } : r,
            ),
          )
        }
        style={{ ...row, flex: 1, minHeight: 52, gap: 14, paddingVertical: 6 }}
      >
        <View
          originalColors
          style={{
            width: 26,
            height: 26,
            borderRadius: 9,
            borderWidth: 2,
            borderColor: tone.ink,
            backgroundColor: item.done ? tone.ink : "transparent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {item.done && (
            <Text
              originalColors
              style={{ color: light ? "#ffffff" : "#101010", fontSize: 18, fontWeight: "700" }}
            >
              ✓
            </Text>
          )}
        </View>
        <Text
          style={{
            ...label,
            flex: 1,
            fontWeight: "500",
            fontSize: 16,
            color: item.done ? "#aaa" : "#fafafa",
            textDecorationLine: item.done ? "line-through" : "none",
          }}
        >
          {item.name}
        </Text>
      </Pressable>
      {!item.done && (
        <ToolButton
          label="×"
          accessibilityLabel={`${item.name} entfernen`}
          disabled={disabled}
          tone={tone}
          onPress={() => remove([item])}
        />
      )}
    </View>
  );
}
export function ShoppingPanel({ tone, uid, current }) {
  const model = useDaily("shopping", uid, current),
    [input, setInput] = useState(""),
    [undo, setUndo] = useState(null);
  const done = model.rows.filter((r) => r.done),
    disabled = !model.ready || model.busy;
  function remove(items) {
    const keys = new Set(items.map((r) => shoppingKey(r.name)));
    void model.change(
      (rows) => rows.filter((r) => !keys.has(shoppingKey(r.name))),
      () => setUndo(items),
    );
  }
  function restore() {
    const items = undo;
    void model.change(
      (rows) => [
        ...rows,
        ...items.filter((r) => !rows.some((x) => shoppingKey(x.name) === shoppingKey(r.name))),
      ],
      () => setUndo(null),
    );
  }
  const add = () => {
    const value = input;
    if (!value.trim()) return;
    void model.change(
      (rows) => addShopping(rows, value),
      () => setInput(""),
    );
  };
  return (
    <View style={{ gap: 14 }}>
      <View style={row}>
        <TextInput
          value={input}
          onChangeText={setInput}
          editable={!disabled}
          accessibilityLabel="Was fehlt?"
          placeholder="Milch, 6 Eier und Brot"
          placeholderTextColor="#999"
          maxLength={500}
          returnKeyType="done"
          onSubmitEditing={add}
          style={{ ...field, flex: 1, minWidth: 0 }}
        />
        <ToolButton
          label="+"
          accessibilityLabel="Hinzufügen"
          tone={tone}
          disabled={disabled || !input.trim()}
          onPress={add}
          main
        />
      </View>
      {!model.rows.length && model.ready && (
        <Text style={sub}>Schreib mehrere Dinge auf einmal, Alo sortiert sie.</Text>
      )}
      {shoppingGroups(model.rows).map(([aisle, items]) => (
        <View key={aisle} style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={label}>
            {aisle}
          </Text>
          {items.map((item) => (
            <CheckRow key={item.name} {...{ item, model, tone, remove }} />
          ))}
        </View>
      ))}
      {!!done.length && (
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={label}>
            Im Wagen
          </Text>
          {done.map((item) => (
            <CheckRow key={item.name} {...{ item, model, tone, remove }} />
          ))}
          <ToolButton
            label="Einkauf abschließen"
            tone={tone}
            main
            disabled={disabled}
            onPress={() => remove(done)}
          />
        </View>
      )}
      {!!undo && (
        <ToolButton label="Rückgängig" tone={tone} disabled={disabled} onPress={restore} />
      )}
      <LocalNote model={model} />
    </View>
  );
}
export function CountdownPanel({ tone, uid, current }) {
  const { light } = useTheme(),
    model = useDaily("countdown", uid, current);
  const [title, setTitle] = useState(""),
    [date, setDate] = useState(""),
    [today, setToday] = useState(dayNow),
    [undo, setUndo] = useState(null);
  useEffect(() => {
    const refresh = () => setToday(dayNow());
    const timer = setInterval(refresh, 30000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  const disabled = !model.ready || model.busy;
  const rows = sortedCountdowns(model.rows, today);
  function add() {
    const entry = { title: title.trim(), date };
    if (!entry.title || !validDay(date)) return;
    void model.change(
      (rows) =>
        rows.some((r) => countdownKey(r) === countdownKey(entry)) ? rows : [...rows, entry],
      () => {
        setTitle("");
        setDate("");
      },
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {rows.map((entry, index) => {
        const days = daysUntil(entry.date, today);
        const colors =
          days < 0
            ? light
              ? ["#eee", "#f0f0f0"]
              : ["#252525", "#252525"]
            : nativeCountdownStops(index, light);
        const ink = light ? "#171717" : "#fafafa";
        return (
          <LinearGradient
            originalColors
            key={countdownKey(entry)}
            colors={colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: 24, padding: 16, gap: 5 }}
          >
            <View style={row}>
              <Text
                originalColors
                style={{
                  color: ink,
                  fontSize: 36,
                  fontWeight: "700",
                  fontVariant: ["tabular-nums"],
                }}
              >
                {Math.abs(days) || "Heute"}
              </Text>
              <Text originalColors style={{ color: ink, flex: 1 }}>
                {days > 0
                  ? days === 1
                    ? "Tag"
                    : "Tage"
                  : days < 0
                    ? days === -1
                      ? "Tag her"
                      : "Tage her"
                    : "ist es so weit"}
              </Text>
              <ToolButton
                label="×"
                accessibilityLabel={`${entry.title} entfernen`}
                disabled={disabled}
                tone={tone}
                onPress={() =>
                  model.change(
                    (rows) => rows.filter((r) => countdownKey(r) !== countdownKey(entry)),
                    () => setUndo(entry),
                  )
                }
              />
            </View>
            <Text originalColors style={{ color: ink, fontSize: 16, fontWeight: "600" }}>
              {entry.title}
            </Text>
            <Text originalColors style={{ color: ink, fontSize: 13 }}>
              {dateText(entry.date)}
            </Text>
          </LinearGradient>
        );
      })}
      <Text style={label}>Worauf freust du dich?</Text>
      <TextInput
        accessibilityLabel="Name des Countdowns"
        value={title}
        onChangeText={setTitle}
        editable={!disabled}
        maxLength={80}
        placeholder="Ferien"
        placeholderTextColor="#999"
        style={field}
      />
      <Text style={label}>Datum</Text>
      <TextInput
        accessibilityLabel="Datum (JJJJ-MM-TT)"
        value={date}
        onChangeText={setDate}
        editable={!disabled}
        autoCapitalize="none"
        maxLength={10}
        placeholder="JJJJ-MM-TT"
        placeholderTextColor="#999"
        style={field}
      />
      {!!date && !validDay(date) && (
        <Text style={sub}>Bitte ein gültiges Datum als JJJJ-MM-TT eingeben.</Text>
      )}
      <ToolButton
        label="Countdown hinzufügen"
        main
        tone={tone}
        disabled={disabled || !title.trim() || !validDay(date)}
        onPress={add}
      />
      {!!undo && (
        <ToolButton
          label="Rückgängig"
          tone={tone}
          disabled={disabled}
          onPress={() =>
            model.change(
              (rows) =>
                rows.some((r) => countdownKey(r) === countdownKey(undo)) ? rows : [...rows, undo],
              () => setUndo(null),
            )
          }
        />
      )}
      <LocalNote model={model} />
    </View>
  );
}
function portion(value) {
  return /^\d{1,3}$/.test(value) && Number(value) >= 1 && Number(value) <= 100
    ? Number(value)
    : null;
}
export function RecipePanel({ tone, uid, current }) {
  const recipes = useDaily("recipes", uid, current),
    shopping = useDaily("shopping", uid, current);
  const [name, setName] = useState(""),
    [opened, setOpened] = useState(null),
    [targets, setTargets] = useState({}),
    [notice, setNotice] = useState(""),
    [undo, setUndo] = useState(null),
    [raw, setRaw] = useState(""),
    [from, setFrom] = useState("2"),
    [to, setTo] = useState("4"),
    [method, setMethod] = useState("");
  const a = portion(from),
    b = portion(to);
  let result = [],
    error = "";
  if (raw.trim() && a !== null && b !== null)
    try {
      result = ingredients(raw, a, b);
    } catch (e) {
      error = e.message;
    }
  function resetDraft() {
    setName("");
    setRaw("");
    setMethod("");
    setFrom("2");
    setTo("4");
  }
  function save() {
    if (!current() || !recipes.ready || recipes.busy || a === null || !name.trim()) return;
    let recipe;
    try {
      recipe = makeRecipe(randomUUID(), name, a, raw, method);
    } catch (e) {
      setNotice(e.message);
      return;
    }
    setNotice("");
    void recipes.change(
      (rows) => [...rows, recipe],
      () => {
        setTargets((old) => ({ ...old, [recipe.id]: String(b ?? a) }));
        resetDraft();
        setOpened(false);
        setNotice("Rezept gespeichert.");
      },
    );
  }
  function remove(recipe) {
    setNotice("");
    void recipes.change(
      (rows) => {
        if (!rows.some((r) => r.id === recipe.id && JSON.stringify(r) === JSON.stringify(recipe)))
          throw Error("Das Rezept wurde inzwischen geändert.");
        return rows.filter((r) => r.id !== recipe.id);
      },
      () => {
        setUndo(recipe);
        setNotice("Rezept entfernt.");
      },
    );
  }
  function restore() {
    const recipe = undo;
    if (!recipe) return;
    void recipes.change(
      (rows) => {
        if (rows.some((r) => r.id === recipe.id)) throw Error("Rezept ist bereits vorhanden.");
        return [...rows, recipe];
      },
      () => {
        setUndo(null);
        setNotice("Rezept wiederhergestellt.");
      },
    );
  }
  function transfer(recipe, target) {
    if (!current() || target === null) return;
    setNotice("");
    void shopping.change(
      (rows) => recipeToShopping(rows, recipe, target),
      () => {
        setNotice("Zutaten stehen auf deiner Einkaufsliste.");
      },
    );
  }
  const formOpen = opened ?? !recipes.rows.length;
  return (
    <View style={{ gap: 14 }}>
      <ToolButton
        label={formOpen ? "Neues Rezept einklappen" : "Neues Rezept"}
        tone={tone}
        onPress={() => {
          if (current()) setOpened(!formOpen);
        }}
      />
      {formOpen && (
        <View style={{ gap: 10 }}>
          <Text style={label}>Rezept</Text>
          <TextInput
            accessibilityLabel="Rezept"
            placeholder="Gebratener Reis"
            placeholderTextColor="#999"
            value={name}
            onChangeText={(v) => {
              if (current()) setName(v);
            }}
            maxLength={100}
            style={field}
          />
          <Text style={label}>Portionen umrechnen</Text>
          <View style={row}>
            {[
              ["Ausgangsportionen", from, setFrom],
              ["Zielportionen", to, setTo],
            ].map(([name, value, write]) => (
              <View key={name} style={{ flex: 1, gap: 6 }}>
                <Text style={sub}>{name}</Text>
                <TextInput
                  accessibilityLabel={name}
                  value={value}
                  onChangeText={(v) => {
                    if (current()) write(v);
                  }}
                  keyboardType="number-pad"
                  maxLength={3}
                  style={field}
                />
              </View>
            ))}
          </View>
          {(a === null || b === null) && <Text style={sub}>1 bis 100 Portionen wählen.</Text>}
          <Text style={label}>Zutaten, eine je Zeile</Text>
          <TextInput
            accessibilityLabel="Zutaten"
            multiline
            maxLength={2500}
            value={raw}
            onChangeText={(v) => {
              if (current()) setRaw(v);
            }}
            placeholder={"200 g Reis\n1 Paprika"}
            placeholderTextColor="#999"
            style={{
              ...field,
              minHeight: 140,
              textAlignVertical: "top",
              paddingVertical: 12,
            }}
          />
          {!!error && (
            <Text accessibilityLiveRegion="polite" style={sub}>
              {error}
            </Text>
          )}
          {!!result.length && (
            <View
              originalColors
              style={{
                backgroundColor: tone.soft,
                borderRadius: 20,
                padding: 14,
                gap: 8,
              }}
            >
              <Text style={label}>{b} Portionen</Text>
              {result.map((line, i) => (
                <Text key={i} style={{ ...label, fontWeight: "400" }}>
                  {line}
                </Text>
              ))}
            </View>
          )}
          <Text style={label}>Zubereitung</Text>
          <TextInput
            accessibilityLabel="Zubereitung"
            multiline
            value={method}
            onChangeText={(v) => {
              if (current()) setMethod(v);
            }}
            maxLength={2000}
            style={{
              ...field,
              minHeight: 88,
              textAlignVertical: "top",
              paddingVertical: 12,
            }}
          />
          <ToolButton
            label="Zurücksetzen"
            tone={tone}
            disabled={!raw && !method && !name}
            onPress={() => {
              if (current()) {
                resetDraft();
              }
            }}
          />
          <ToolButton
            label="Rezept speichern"
            tone={tone}
            main
            disabled={
              !recipes.ready || recipes.busy || !name.trim() || !raw.trim() || a === null || !!error
            }
            onPress={save}
          />
        </View>
      )}
      {recipes.rows.map((recipe) => {
        const targetText = targets[recipe.id] ?? String(recipe.base),
          target = portion(targetText);
        let scaled = [],
          invalid = "";
        if (target !== null) {
          try {
            scaled = ingredients(recipe.raw, recipe.base, target);
          } catch (e) {
            invalid = e.message;
          }
        }
        return (
          <View
            key={recipe.id}
            style={{
              gap: 8,
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: "#ffffff24",
            }}
          >
            <View style={row}>
              <Text accessibilityRole="header" style={{ ...label, flex: 1, fontSize: 17 }}>
                {recipe.title}
              </Text>
              <ToolButton
                label="×"
                accessibilityLabel={recipe.title + " entfernen"}
                tone={tone}
                disabled={recipes.busy || shopping.busy}
                onPress={() => remove(recipe)}
              />
            </View>
            <Text style={sub}>Gewünschte Portionen</Text>
            <TextInput
              accessibilityLabel={recipe.title + " Portionen"}
              value={targetText}
              maxLength={3}
              keyboardType="number-pad"
              style={field}
              onChangeText={(v) => {
                if (current()) setTargets((old) => ({ ...old, [recipe.id]: v }));
              }}
            />
            {target === null && <Text style={sub}>1 bis 100 Portionen wählen.</Text>}
            {!!invalid && (
              <Text accessibilityLiveRegion="polite" style={sub}>
                {invalid}
              </Text>
            )}
            {scaled.map((item, index) => (
              <Text key={index} style={{ ...label, fontWeight: "400" }}>
                {item}
              </Text>
            ))}
            {!!recipe.method && <Text style={sub}>{recipe.method}</Text>}
            <ToolButton
              label="Auf die Einkaufsliste"
              accessibilityLabel={recipe.title + " auf die Einkaufsliste"}
              tone={tone}
              main
              disabled={
                !shopping.ready ||
                shopping.busy ||
                recipes.busy ||
                target === null ||
                !scaled.length
              }
              onPress={() => transfer(recipe, target)}
            />
          </View>
        );
      })}
      {!!undo && (
        <ToolButton label="Rückgängig" tone={tone} disabled={recipes.busy} onPress={restore} />
      )}
      {!!notice && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {notice}
        </Text>
      )}
      {!!shopping.error && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {shopping.error}
        </Text>
      )}
      <LocalNote model={recipes} />
      <Text style={sub}>
        Die Zutaten gehen in deine lokale Alo-Einkaufsliste. Übernahme als synchronisierte Aufgabe
        fehlt noch.
      </Text>
    </View>
  );
}
