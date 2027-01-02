import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { View, Text, TextInput } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { useDaily } from "./NativeDailyToolPanels";
import { cardKey } from "./native-daily-tools";
import { studySeconds, studyClock } from "./native-study";
const label = { fontSize: 15, fontWeight: "600", color: "#fafafa" };
const sub = { fontSize: 13, lineHeight: 19, color: "#bbb" };
const field = {
  minHeight: 48,
  paddingHorizontal: 12,
  borderWidth: 1,
  borderRadius: 14,
  borderColor: "#ffffff24",
  fontSize: 16,
  color: "#fafafa",
};
const row = { flexDirection: "row", flexWrap: "wrap", gap: 8 };
const monotonic = () => performance.now();
export function NativeStudy({ tone, uid, current, openCards, now = monotonic }) {
  const cards = useDaily("cards", uid, current),
    sessions = useDaily("study", uid, current);
  const [task, setTask] = useState(""),
    [deck, pick] = useState(""),
    [seconds, setSeconds] = useState(0),
    [running, setRunning] = useState(false),
    [shown, reveal] = useState(false),
    [order, setOrder] = useState([]),
    [status, setStatus] = useState(""),
    [undo, setUndo] = useState(null);
  const initialOwner = useRef(uid),
    timer = useRef(null),
    active = useRef(current),
    saving = useRef(false);
  active.current = current;
  useEffect(() => {
    if (!running) return;
    const update = () => {
      if (active.current() && timer.current) {
        const next = studySeconds(timer.current.start, now());
        if (next === null) {
          setStatus("Lernblock zu lang oder Uhr nicht verfügbar. Bitte verwerfen.");
          return;
        }
        setSeconds(next);
      }
    };
    const handle = setInterval(update, 500);
    return () => clearInterval(handle);
  }, [running, now]);
  useEffect(
    () => () => {
      timer.current = null;
    },
    [uid],
  );
  const disabled = !current() || !sessions.ready || sessions.busy;
  const decks = [...new Set(cards.rows.map((c) => c.deck))];
  const inDeck = cards.rows.filter((c) => !deck || c.deck === deck);
  const ordered = [
    ...order.map((k) => inDeck.find((c) => cardKey(c) === k)).filter(Boolean),
    ...inDeck.filter((c) => !order.includes(cardKey(c))),
  ];
  const card = ordered[0];
  const start = () => {
    if (disabled || timer.current || saving.current) return;
    const time = now();
    if (!Number.isFinite(time)) return;
    timer.current = {
      id: randomUUID(),
      start: time,
      title: task.trim() || "Freies Lernen",
      deck: deck || "Alle Karten",
    };
    setSeconds(0);
    setRunning(true);
    setStatus("");
  };
  const stop = async () => {
    if (disabled || !timer.current || saving.current) return;
    const ref = timer.current,
      elapsed = studySeconds(ref.start, now());
    if (elapsed === null) {
      setStatus("Lernzeit konnte nicht bestimmt werden.");
      return;
    }
    const { id, title, deck } = ref,
      endedAt = new Date().toISOString();
    saving.current = true;
    try {
      await sessions.change(
        (rows) =>
          rows.some((r) => r.id === id)
            ? rows
            : [{ id, title, deck, endedAt, seconds: elapsed }, ...rows],
        () => {
          if (timer.current === ref && current()) {
            timer.current = null;
            setRunning(false);
            setSeconds(0);
            setStatus("Lernzeit gespeichert.");
          }
        },
      );
    } finally {
      saving.current = false;
    }
  };
  const discard = () => {
    if (disabled || saving.current) return;
    timer.current = null;
    setSeconds(0);
    setRunning(false);
    setStatus("Lernblock verworfen.");
  };
  const rate = (rating) => {
    if (!card || !shown || !current()) return;
    const ids = ordered.map(cardKey),
      first = ids.shift();
    if (rating === "again") ids.splice(Math.min(1, ids.length), 0, first);
    else ids.push(first);
    setOrder(ids);
    reveal(false);
  };
  if (initialOwner.current !== uid || !current()) return null;
  return (
    <View style={{ gap: 14 }}>
      <View
        originalColors
        style={{ backgroundColor: tone.soft, borderRadius: 20, padding: 15, gap: 12 }}
      >
        <Text
          accessibilityLabel="Lernzeit"
          style={{
            fontSize: 40,
            fontWeight: "700",
            textAlign: "center",
            fontVariant: ["tabular-nums"],
            color: tone.ink,
          }}
        >
          {studyClock(seconds)}
        </Text>
        <ToolButton
          label={running ? "Stopp und speichern" : "Lernblock starten"}
          tone={tone}
          main
          disabled={disabled}
          onPress={running ? stop : start}
        />
        {running && (
          <ToolButton
            label="Lernblock verwerfen"
            tone={tone}
            disabled={disabled}
            onPress={discard}
          />
        )}
      </View>
      <Text style={label}>Aufgabe</Text>
      <TextInput
        accessibilityLabel="Aufgabe"
        style={field}
        value={task}
        onChangeText={setTask}
        maxLength={160}
        placeholder="Freies Lernen"
        editable={!disabled && !running}
      />
      <Text style={label}>Stapel</Text>
      <View style={row}>
        {["", ...decks].map((d) => (
          <ToolButton
            key={d || "all"}
            label={d || "Alle Karten"}
            tone={tone}
            selected={d === deck}
            disabled={running || !cards.ready}
            onPress={() => {
              pick(d);
              setOrder([]);
              reveal(false);
            }}
          />
        ))}
      </View>
      {!cards.ready ? (
        <Text style={sub}>Lernkarten werden geladen …</Text>
      ) : card ? (
        <View style={{ gap: 10, padding: 14, borderRadius: 18, backgroundColor: "#202020" }}>
          <Text style={sub}>
            {card.deck} · {inDeck.length} {inDeck.length === 1 ? "Karte" : "Karten"}
          </Text>
          <Text style={{ ...label, fontSize: 21 }}>{card.front}</Text>
          {shown ? (
            <>
              <Text>{card.back}</Text>
              <View style={row}>
                {[
                  ["again", "Wiederholen"],
                  ["good", "Gut"],
                  ["easy", "Leicht"],
                ].map(([id, label]) => (
                  <ToolButton key={id} {...{ tone, label }} onPress={() => rate(id)} />
                ))}
              </View>
            </>
          ) : (
            <ToolButton label="Antwort zeigen" main tone={tone} onPress={() => reveal(true)} />
          )}
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Text>Noch keine Lernkarten.</Text>
          <ToolButton
            label="Aus einem Text erstellen"
            tone={tone}
            disabled={running || !openCards}
            onPress={openCards}
          />
        </View>
      )}
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {status}
        </Text>
      )}
      {!!cards.error && <Text style={sub}>{cards.error}</Text>}
      {!!sessions.error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {sessions.error}
        </Text>
      )}
      {!!sessions.rows.length && (
        <Text accessibilityRole="header" style={label}>
          Bisher gelernt
        </Text>
      )}
      {sessions.rows.map((r) => (
        <View
          key={r.id}
          style={{ gap: 4, borderTopWidth: 1, borderColor: "#ffffff24", paddingTop: 8 }}
        >
          <Text style={label}>{r.title}</Text>
          <Text style={sub}>
            {r.deck} · {new Date(r.endedAt).toLocaleString("de-DE")} · {studyClock(r.seconds)}
          </Text>
          <ToolButton
            label="Löschen"
            accessibilityLabel={r.title + " löschen"}
            tone={tone}
            disabled={disabled}
            onPress={() =>
              sessions.change(
                (rows) => rows.filter((x) => x.id !== r.id),
                () => setUndo(r),
              )
            }
          />
        </View>
      ))}
      {undo && (
        <ToolButton
          label="Löschen rückgängig machen"
          tone={tone}
          disabled={disabled}
          onPress={() =>
            sessions.change(
              (rows) => (rows.some((r) => r.id === undo.id) ? rows : [undo, ...rows]),
              () => setUndo(null),
            )
          }
        />
      )}
      <Text style={sub}>
        Private Lernzeit und Karten auf diesem Gerät. Die Bewertung ordnet Karten nur in dieser
        Lernsitzung; Web-Aufgaben, Fokusmodus und Synchronisierung fehlen noch.
      </Text>
    </View>
  );
}
