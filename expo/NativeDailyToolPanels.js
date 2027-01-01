import React, { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as vault from "expo-secure-store";
import { LinearGradient, Pressable, Text, TextInput, View, useTheme } from "./Theme";
import { nativeCountdownStops } from "./app-icon-colors";
import { ToolButton } from "./NativeToolPanels";
import {
  addShopping,
  countdownKey,
  createNativeDailyStore,
  daysUntil,
  shoppingGroups,
  shoppingKey,
  sortedCountdowns,
  validDay,
} from "./native-daily-tools";
import { ingredients } from "./studio-recipe";

const store = createNativeDailyStore(vault);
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
const dayNow = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dateText = (date) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
function useDaily(kind, uid, current) {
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
export function RecipePanel({ tone, current }) {
  const [raw, setRaw] = useState(""),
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
  return (
    <View style={{ gap: 14 }}>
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
        style={{ ...field, minHeight: 140, textAlignVertical: "top", paddingVertical: 12 }}
      />
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {error}
        </Text>
      )}
      {!!result.length && (
        <View
          originalColors
          style={{ backgroundColor: tone.soft, borderRadius: 20, padding: 14, gap: 8 }}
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
        style={{ ...field, minHeight: 88, textAlignVertical: "top", paddingVertical: 12 }}
      />
      <ToolButton
        label="Zurücksetzen"
        tone={tone}
        disabled={!raw && !method}
        onPress={() => {
          if (current()) {
            setRaw("");
            setMethod("");
            setFrom("2");
            setTo("4");
          }
        }}
      />
      <Text style={sub}>
        Nur Portionsrechner. Das Rezeptbuch, Speichern und die Übergabe an die Einkaufsliste fehlen
        noch. Der Entwurf bleibt flüchtig.
      </Text>
    </View>
  );
}
