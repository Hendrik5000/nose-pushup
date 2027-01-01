import React, { useEffect, useRef, useState } from "react";
import { Text, View, TextInput, Pressable } from "./Theme";
import { Alert } from "react-native";
import * as vault from "expo-secure-store";
import {
  calculateMarketplaceResult,
  parseCalculatorNumber,
  parseCalculatorExpression,
} from "./marketplace-calculator";
export const title = { color: "#fafafa", fontSize: 16, fontWeight: "600" },
  sub = { color: "#bbb", fontSize: 14, lineHeight: 20 },
  panel = { backgroundColor: "#181818", padding: 14, borderRadius: 18, gap: 10 },
  field = {
    ...title,
    fontWeight: "400",
    backgroundColor: "#242424",
    borderRadius: 14,
    minHeight: 46,
    padding: 12,
  };
export function Action({ children, press, on, disabled }) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      onPress={press}
      style={({ pressed }) => ({
        minHeight: 44,
        backgroundColor: on ? "#badcff" : "#242424",
        opacity: disabled || pressed ? 0.55 : 1,
        borderRadius: 20,
        paddingHorizontal: 13,
        paddingVertical: 9,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Text style={{ fontWeight: "600", color: on ? "#101820" : "#fafafa", textAlign: "center" }}>
        {children}
      </Text>
    </Pressable>
  );
}
export function useLocal(key, initial, valid) {
  const [value, set] = useState(initial),
    [ready, enable] = useState(false),
    pending = useRef(Promise.resolve());
  useEffect(() => {
    let alive = true;
    vault
      .getItemAsync(key)
      .then((raw) => {
        if (!alive) return;
        if (raw) {
          const v = JSON.parse(raw);
          if (!valid(v)) throw Error();
          set(v);
        }
        enable(true);
      })
      .catch(() => {
        if (alive)
          Alert.alert("Gerätedaten nicht lesbar", "Die vorhandenen Daten bleiben unverändert.");
      });
    return () => {
      alive = false;
    };
  }, [key]);
  function save(next) {
    if (!ready || !valid(next)) return;
    set(next);
    pending.current = pending.current
      .then(() => vault.setItemAsync(key, JSON.stringify(next)))
      .catch(() => Alert.alert("Speichern auf diesem Gerät fehlgeschlagen."));
  }
  return [value, save, ready];
}
function Timer({ b }) {
  const [left, time] = useState(b.seconds),
    [until, set] = useState(0);
  useEffect(() => {
    if (!until) return;
    function tick() {
      const n = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      time(n);
      if (!n) set(0);
    }
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [until]);
  return (
    <View style={panel}>
      <Text style={title}>{b.title}</Text>
      <Text style={{ ...title, fontSize: 32, fontVariant: ["tabular-nums"] }}>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </Text>
      <Action press={() => set(until ? 0 : Date.now() + left * 1000)} disabled={!left}>
        {until ? "Pause" : left ? "Start" : "Fertig"}
      </Action>
      <Action
        press={() => {
          set(0);
          time(b.seconds);
        }}
      >
        Zurücksetzen
      </Action>
    </View>
  );
}
function Calculator({ b }) {
  const [values, set] = useState({});
  const ids = b.inputs.map((x) => x.id),
    numbers = Object.fromEntries(ids.map((id) => [id, parseCalculatorNumber(values[id] || "")]));
  return (
    <View style={panel}>
      <Text style={title}>{b.title}</Text>
      {typeof b.instructions === "string" && <Text style={sub}>{b.instructions}</Text>}
      {b.inputs.map((x, i) => (
        <View key={i}>
          <Text style={sub}>
            {x.label} {x.unit}
          </Text>
          <TextInput
            style={field}
            accessibilityLabel={x.label}
            keyboardType="numeric"
            maxLength={25}
            value={values[x.id] || ""}
            onChangeText={(v) => set({ ...values, [x.id]: v })}
          />
        </View>
      ))}
      {b.results.map((r, i) => {
        let n = null;
        try {
          n = calculateMarketplaceResult(parseCalculatorExpression(r.expression, ids), numbers);
        } catch {}
        return (
          <Text key={i} style={title}>
            {r.label} ·{" "}
            {Number.isFinite(n) ? n.toFixed(r.decimals).replace(".", ",") + " " + r.unit : "–"}
          </Text>
        );
      })}
    </View>
  );
}
function Saved({ b, scope }) {
  const check = b.type === "checklist",
    schema = JSON.stringify(check ? b.items : b.fields);
  const [data, save, ready] = useLocal(
    scope,
    { schema, rows: [] },
    (v) =>
      v?.schema === schema &&
      Array.isArray(v.rows) &&
      v.rows.every((x) =>
        check ? Number.isInteger(x) : Array.isArray(x) && x.every((y) => typeof y === "string"),
      ),
  );
  const [draft, set] = useState({});
  const rows = data.rows;
  if (check)
    return (
      <View style={panel}>
        <Text style={title}>{b.title}</Text>
        {b.items.map((v, i) => (
          <Action
            key={i}
            disabled={!ready}
            on={rows.includes(i)}
            press={() =>
              save({ schema, rows: rows.includes(i) ? rows.filter((n) => n !== i) : [...rows, i] })
            }
          >
            {rows.includes(i) ? "✓ " : "○ "}
            {v}
          </Action>
        ))}
      </View>
    );
  function add() {
    const values = b.fields.map((f, i) => draft[i]?.trim() || "");
    if (
      values.some(
        (v, i) =>
          !v ||
          (b.fields[i].type === "number" && parseCalculatorNumber(v) === null) ||
          (b.fields[i].type === "date" &&
            (!/^\d{4}-\d{2}-\d{2}$/.test(v) ||
              !Number.isFinite(Date.parse(v)) ||
              new Date(v).toISOString().slice(0, 10) !== v)),
      )
    )
      return Alert.alert("Bitte alle Felder prüfen.");
    save({ schema, rows: [values, ...rows] });
    set({});
  }
  return (
    <View style={panel}>
      <Text style={title}>{b.title}</Text>
      <Text style={sub}>Auf diesem Gerät · {rows.length}/30</Text>
      {b.fields.map((f, i) => (
        <TextInput
          key={i}
          style={field}
          placeholderTextColor="#aaa"
          accessibilityLabel={f.label}
          placeholder={f.label + (f.type === "date" ? " (JJJJ-MM-TT)" : "")}
          keyboardType={f.type === "number" ? "numeric" : "default"}
          maxLength={100}
          value={draft[i] || ""}
          onChangeText={(v) => set({ ...draft, [i]: v })}
        />
      ))}
      <Action disabled={!ready || rows.length >= 30} on press={add}>
        {b.submitLabel}
      </Action>
      {rows.map((entry, i) => (
        <View key={i}>
          <Text style={title}>{entry.join(" · ")}</Text>
          <Action
            press={() =>
              Alert.alert("Eintrag löschen?", entry.join(" · "), [
                { text: "Abbrechen" },
                {
                  text: "Löschen",
                  onPress: () => save({ schema, rows: rows.filter((_, j) => i !== j) }),
                },
              ])
            }
          >
            Löschen
          </Action>
        </View>
      ))}
    </View>
  );
}
function Quiz({ q }) {
  const [answers, set] = useState([]),
    [i, next] = useState(0),
    question = q.questions[i],
    chosen = answers[i];
  if (!question)
    return (
      <View style={panel}>
        <Text style={title}>
          {q.title} · {answers.filter((n, j) => q.questions[j].correctIndex === n).length}/
          {answers.length}
        </Text>
        {typeof q.completionMessage === "string" && <Text style={sub}>{q.completionMessage}</Text>}
        <Action
          press={() => {
            set([]);
            next(0);
          }}
        >
          Nochmal
        </Action>
      </View>
    );
  return (
    <View style={panel}>
      <Text style={title}>
        {q.title} · {i + 1}/{q.questions.length}
      </Text>
      <Text style={title}>{question.prompt}</Text>
      {question.choices.map((x, j) => (
        <Action
          key={j}
          on={chosen === j}
          press={() => {
            if (chosen == null) set([...answers, j]);
          }}
        >
          {x}
        </Action>
      ))}
      {chosen != null && (
        <>
          <Text style={title}>
            {chosen === question.correctIndex
              ? "Richtig"
              : "Richtig ist " + question.choices[question.correctIndex]}
          </Text>
          {typeof question.explanation === "string" && (
            <Text style={sub}>{question.explanation}</Text>
          )}
          <Action press={() => next(i + 1)} on>
            Weiter
          </Action>
        </>
      )}
    </View>
  );
}
export function Blocks({ app, uid }) {
  return (
    <View style={{ gap: 16 }}>
      {app.blocks.map((b, i) => {
        switch (b?.type) {
          case "heading":
          case "paragraph":
            return (
              <Text key={i} style={b.type === "heading" ? title : sub}>
                {b.text}
              </Text>
            );
          case "list":
          case "stats":
            return (
              <View key={i}>
                {b.items.map((x, j) => (
                  <Text key={j} style={sub}>
                    {b.type === "list" ? "• " + x : x.label + " · " + x.value}
                  </Text>
                ))}
              </View>
            );
          case "divider":
            return <View key={i} style={{ height: 1, backgroundColor: "#ffffff30" }} />;
          case "checklist":
          case "entry-log":
            return (
              <Saved key={i} b={b} scope={["market", uid, app.id, app.version || 1, i].join(".")} />
            );
          case "calculator":
            return <Calculator key={i} b={b} />;
          case "timer":
            return <Timer key={i} b={b} />;
          default:
            return (
              <Text style={sub} key={i}>
                Dieser Baustein ist in der Android-Version noch nicht verfügbar.
              </Text>
            );
        }
      })}
      {app.quiz && <Quiz q={app.quiz} />}
    </View>
  );
}
