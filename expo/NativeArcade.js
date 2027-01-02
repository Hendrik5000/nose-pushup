import React, { useEffect, useRef, useState } from "react";
import { AppState, useWindowDimensions } from "react-native";
import * as vault from "expo-secure-store";
import { Text, View, TextInput, Pressable, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { ARCADE_GAMES, DUEL_NAMES, DUEL_ROUNDS, gameOfDay, totalOf } from "./arcade";
import { arcadeDay, createNativeArcadeStore, localArcadeStreak } from "./native-arcade-store";
import { createNativeArcadeEngine } from "./native-arcade-engine";
const storeDefault = createNativeArcadeStore(vault);
const defaultClock = () => performance.now();
const note = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const heading = { fontWeight: "700", fontSize: 19, textAlign: "center" };
const PAD_NAMES = ["Oben links", "Oben rechts", "Unten links", "Unten rechts"];
const PAD_COLORS = ["#528ce6", "#eac45a", "#5ac89a", "#ce76df"];

function RoundGrid({ width, tiles, renderTile }) {
  // At 320dp, six 44dp targets + five 2dp gaps fit within the dialog.
  const gap = tiles >= 5 && width < 400 ? 2 : 6;
  const size = Math.max(
    44,
    Math.min(96, Math.floor((Math.min(width, 480) - 44 - (tiles - 1) * gap) / tiles)),
  );
  return (
    <View
      style={{
        alignSelf: "center",
        width: tiles * size + (tiles - 1) * gap,
        flexDirection: "row",
        flexWrap: "wrap",
        gap,
      }}
    >
      {Array.from({ length: tiles * tiles }, (_, i) => renderTile(i, size))}
    </View>
  );
}
export function NativeArcadeRound({
  game,
  seed,
  current,
  tone,
  done,
  cancelled,
  clock = defaultClock,
}) {
  const { width } = useWindowDimensions();
  const { light } = useTheme();
  const engineRef = useRef(null);
  if (!engineRef.current) engineRef.current = createNativeArcadeEngine(game, seed, clock());
  const engine = engineRef.current;
  const [s, set] = useState(engine.snapshot());
  const mounted = useRef(false),
    delivered = useRef(false),
    latest = useRef({ current, done, cancelled });
  latest.current = { current, done, cancelled };
  const allowed = () =>
    mounted.current && !delivered.current && current() && latest.current.current();
  const present = (next) => {
    if (!allowed()) return;
    set(next);
    if (next.phase === "done") {
      delivered.current = true;
      latest.current.done(next.score);
    }
  };
  const abort = () => {
    if (!allowed()) return;
    engine.cancel();
    delivered.current = true;
    latest.current.cancelled();
  };
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(
      () => {
        if (allowed()) present(engine.tick(clock()));
      },
      game === "timing" ? 32 : 60,
    );
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") abort();
    });
    return () => {
      mounted.current = false;
      // Unmount revokes callbacks; do not mutate a still-mounted StrictMode replay.
      clearInterval(timer);
      sub?.remove();
    };
  }, [engine]);
  const act = (event, value) => {
    if (allowed()) present(engine.action(event, clock(), value));
  };
  let content = null;
  if (game === "react") {
    const label =
      s.phase === "wait"
        ? "Warte …"
        : s.phase === "go"
          ? "Jetzt!"
          : s.times.at(-1) === 999
            ? "Zu früh"
            : s.times.at(-1) + " ms";
    content = (
      <Pressable
        originalColors
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => act("tap")}
        style={{
          height: 220,
          borderRadius: 24,
          justifyContent: "center",
          alignItems: "center",
          gap: 8,
          backgroundColor: s.phase === "go" ? "#70e1a4" : tone.soft,
        }}
      >
        <Text
          originalColors
          accessibilityLiveRegion="assertive"
          style={{
            fontWeight: "800",
            fontSize: 30,
            color: s.phase === "go" ? "#101010" : light ? "#202020" : "#fff",
          }}
        >
          {label}
        </Text>
        <Text originalColors style={{ color: s.phase === "go" || light ? "#202020" : "#ddd" }}>
          {s.phase === "shown"
            ? s.times.length === 3
              ? "Tippe für dein Ergebnis"
              : "Tippe für die nächste Runde"
            : "Runde " + (s.times.length + 1) + " von 3"}
        </Text>
      </Pressable>
    );
  } else if (game === "timing") {
    const held = s.phase === "held",
      off = s.stops.at(-1) ?? 1;
    content = (
      <View style={{ gap: 14 }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          originalColors
          style={{
            height: 54,
            borderRadius: 18,
            backgroundColor: tone.soft,
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          <View
            originalColors
            style={{
              position: "absolute",
              left: "46%",
              width: "8%",
              height: 54,
              backgroundColor: "#76dcaa",
              opacity: 0.7,
            }}
          />
          <View
            originalColors
            style={{
              position: "absolute",
              left: Math.min(0.97, Math.max(0, s.position)) * 100 + "%",
              width: 5,
              height: 42,
              borderRadius: 4,
              backgroundColor: light ? "#141414" : "#fff",
            }}
          />
        </View>
        <Text accessibilityLiveRegion="polite" style={{ ...heading, fontSize: 15 }}>
          {held
            ? off < 0.06
              ? "Volltreffer!"
              : off < 0.25
                ? "Knapp daneben"
                : "Ein gutes Stück daneben"
            : "Runde " + (s.stops.length + 1) + " von 3"}
        </Text>
        <ToolButton
          main
          tone={tone}
          label={held ? (s.stops.length === 3 ? "Ergebnis zeigen" : "Weiter") : "Stopp"}
          onPress={() => act("tap")}
        />
      </View>
    );
  } else if (game === "memory") {
    content = (
      <View style={{ gap: 12 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...heading, fontSize: 15 }}>
          {s.phase === "show"
            ? "Schau zu: " + s.length + " Lichter"
            : "Jetzt du: " + s.typed + " von " + s.length}
        </Text>
        <RoundGrid
          width={width}
          tiles={2}
          renderTile={(i, size) => (
            <Pressable
              key={i}
              originalColors
              accessibilityRole="button"
              accessibilityLabel={PAD_NAMES[i]}
              accessibilityState={{ disabled: s.phase === "show" }}
              disabled={s.phase === "show"}
              onPress={() => act("pad", i)}
              style={{
                width: size,
                height: size,
                borderRadius: 20,
                backgroundColor: PAD_COLORS[i],
                opacity: s.phase === "show" && s.lit !== i ? 0.22 : 1,
                borderWidth: s.lit === i ? 4 : 0,
                borderColor: "#fff",
              }}
            />
          )}
        />
        {s.phase === "show" && s.lit !== null && (
          <Text accessibilityLiveRegion="polite" style={{ ...note, textAlign: "center" }}>
            {PAD_NAMES[s.lit]}
          </Text>
        )}
      </View>
    );
  } else if (game === "sums") {
    content = (
      <View style={{ gap: 14 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...heading, fontSize: 15 }}>
          {s.right} richtig · noch {s.left} s
        </Text>
        <View
          style={{ height: 6, borderRadius: 3, backgroundColor: tone.soft, overflow: "hidden" }}
        >
          <View
            originalColors
            style={{ width: (s.left / 30) * 100 + "%", height: 6, backgroundColor: tone.ink }}
          />
        </View>
        <Text style={{ ...heading, fontSize: 28 }}>{s.task.text} =</Text>
        <TextInput
          accessibilityLabel="Antwort"
          keyboardType="number-pad"
          maxLength={4}
          value={s.typed}
          onChangeText={(value) => act("answer", value)}
          style={{
            minHeight: 54,
            borderRadius: 16,
            backgroundColor: tone.tile,
            textAlign: "center",
            fontSize: 25,
            padding: 8,
          }}
        />
        <ToolButton tone={tone} label="Andere Aufgabe" onPress={() => act("skip")} />
      </View>
    );
  } else if (game === "odd") {
    const board = s.board;
    content = (
      <View style={{ gap: 12 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...heading, fontSize: 15 }}>
          {s.found} gefunden · noch {s.left} s
        </Text>
        <View
          style={{ height: 6, borderRadius: 3, backgroundColor: tone.soft, overflow: "hidden" }}
        >
          <View
            originalColors
            style={{ width: (s.left / 30) * 100 + "%", height: 6, backgroundColor: tone.ink }}
          />
        </View>
        <RoundGrid
          width={width}
          tiles={board.wide}
          renderTile={(i, size) => (
            <Pressable
              key={i}
              originalColors
              accessibilityRole="button"
              accessibilityLabel={"Feld " + (i + 1)}
              onPress={() => act("pad", i)}
              style={{
                width: size,
                height: size,
                borderRadius: 10,
                backgroundColor:
                  "hsl(" +
                  board.turn +
                  ", 58%, " +
                  Math.round(52 + (i === board.odd ? board.off * 100 : 0)) +
                  "%)",
              }}
            />
          )}
        />
      </View>
    );
  } else {
    content = (
      <View style={{ gap: 10 }}>
        <Text style={{ ...note, textAlign: "center" }}>Frage {s.turn + 1} von 5</Text>
        <Text style={heading}>{s.question.text}</Text>
        {s.question.answers.map((answer, i) => (
          <ToolButton
            key={i}
            tone={tone}
            label={answer}
            selected={s.picked === i}
            disabled={s.picked !== null}
            onPress={() => act("pick", i)}
          />
        ))}
        {s.picked !== null && (
          <View style={{ gap: 8 }}>
            <Text accessibilityLiveRegion="polite" style={{ ...heading, fontSize: 15 }}>
              {s.picked === s.question.right
                ? "Richtig!"
                : "Richtig wäre: " + s.question.answers[s.question.right]}
            </Text>
            <ToolButton
              main
              tone={tone}
              label={s.turn === 4 ? "Ergebnis zeigen" : "Weiter"}
              onPress={() => act("next")}
            />
          </View>
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {content}
      <ToolButton tone={tone} label="Spiel abbrechen" onPress={abort} />
    </View>
  );
}

export function NativeArcade({
  uid,
  current,
  tone,
  duel = false,
  store = storeDefault,
  now = () => new Date(),
  clock = defaultClock,
}) {
  const [loaded, setLoaded] = useState(null),
    [rows, setRows] = useState(null),
    [day, setDay] = useState(() => arcadeDay(now())),
    [session, setSession] = useState(null),
    [pending, setPending] = useState(null),
    [busy, setBusy] = useState(false),
    [last, setLast] = useState(null),
    [message, setMessage] = useState("");
  const scope = useRef(null),
    latest = useRef(current),
    active = useRef(null),
    saveRef = useRef(null),
    lock = useRef(null),
    serial = useRef(0);
  latest.current = current;
  if (
    !scope.current ||
    scope.current.uid !== uid ||
    scope.current.store !== store ||
    scope.current.duel !== duel
  )
    scope.current = { uid, store, duel, active: false };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && latest.current();
  useEffect(() => {
    issued.active = true;
    active.current = null;
    saveRef.current = null;
    lock.current = null;
    setLoaded(issued);
    setRows(null);
    setDay(arcadeDay(now()));
    setSession(null);
    setPending(null);
    setBusy(false);
    setLast(null);
    setMessage("");
    store.read(uid, allowed).then(
      (r) => {
        if (allowed()) setRows(r);
      },
      () => {
        if (allowed()) setMessage("Ergebnisse konnten nicht gelesen werden.");
      },
    );
    const refreshDay = () => {
      if (!allowed() || active.current || saveRef.current || lock.current) return;
      const next = arcadeDay(now());
      setDay((previous) => (previous === next ? previous : next));
    };
    const timer = setInterval(refreshDay, 30000);
    const sub = AppState.addEventListener("change", (value) => {
      if (value === "active") refreshDay();
    });
    return () => {
      issued.active = false;
      clearInterval(timer);
      sub?.remove();
    };
  }, [issued]);
  if (!allowed() || loaded !== issued) return null;
  const kind = duel ? "duel" : "game";
  const game = gameOfDay(day);
  const own = rows?.find((r) => r.day === day && r.kind === kind);
  const streak = rows ? localArcadeStreak(rows, day) : 0;
  const latestScore = last?.day === day ? last.score : null;
  function stop(s) {
    if (!allowed() || active.current !== s) return;
    active.current = null;
    setSession(null);
    setMessage("Spiel unterbrochen. Kein Ergebnis gespeichert.");
  }
  async function persist(entry) {
    if (!allowed() || lock.current || saveRef.current !== entry) return;
    const token = {};
    lock.current = token;
    setBusy(true);
    setMessage("");
    try {
      const next = await store.record(uid, allowed, entry);
      if (allowed() && lock.current === token && saveRef.current === entry) {
        setRows(next);
        saveRef.current = null;
        setPending(null);
        const saved = next.find((row) => row.day === entry.day && row.kind === entry.kind);
        if (saved && saved.scores.every((value, i) => value === entry.scores[i])) {
          setMessage("Lokales Ergebnis gespeichert.");
        } else if (saved && entry.kind === "duel") {
          setLast({ day: entry.day, score: totalOf(saved) });
          setMessage(
            "Heutiges Duell bereits abgeschlossen. Das vorherige Ergebnis bleibt erhalten.",
          );
        } else {
          setMessage("Dein bisheriger Tagesbestwert bleibt erhalten.");
        }
      }
    } catch (error) {
      if (allowed() && lock.current === token)
        setMessage(error?.message || "Ergebnis konnte nicht gespeichert werden.");
    } finally {
      if (allowed() && lock.current === token) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  function start() {
    if (!allowed() || lock.current || active.current || saveRef.current || !rows) return;
    const actualDay = arcadeDay(now());
    if (actualDay !== day) {
      setDay(actualDay);
      setLast(null);
      setMessage("Neuer Tag. Wähle dein heutiges Spiel.");
      return;
    }
    if (duel && own) return;
    const next = { day, kind, round: 0, scores: [], key: ++serial.current };
    active.current = next;
    setSession(next);
    setMessage("");
    setLast(null);
  }
  function finish(s, score) {
    if (!allowed() || active.current !== s || !Number.isInteger(score) || score < 0 || score > 100)
      return;
    if (arcadeDay(now()) !== s.day) {
      stop(s);
      setDay(arcadeDay(now()));
      setMessage("Der Tag hat gewechselt. Kein Ergebnis gespeichert.");
      return;
    }
    const scores = [...s.scores, score];
    if (duel && scores.length < DUEL_ROUNDS.length) {
      const next = { ...s, scores, round: s.round + 1, key: ++serial.current };
      active.current = next;
      setSession(next);
      return;
    }
    active.current = null;
    setSession(null);
    setLast({ day: s.day, score: totalOf({ scores }) });
    const entry = { day: s.day, kind: s.kind, scores };
    saveRef.current = entry;
    setPending(entry);
    void persist(entry);
  }
  async function reload() {
    if (!allowed() || lock.current || active.current || rows !== null) return;
    const token = {};
    lock.current = token;
    setBusy(true);
    setMessage("");
    try {
      const restored = await store.read(uid, allowed);
      if (allowed() && lock.current === token) setRows(restored);
    } catch {
      if (allowed() && lock.current === token)
        setMessage("Ergebnisse konnten nicht gelesen werden.");
    } finally {
      if (allowed() && lock.current === token) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  function discard() {
    if (!allowed() || lock.current) return;
    saveRef.current = null;
    setPending(null);
    setMessage("Nicht gespeichertes Ergebnis verworfen.");
  }
  if (session && active.current === session) {
    const id = duel ? DUEL_ROUNDS[session.round] : gameOfDay(session.day);
    return (
      <View style={{ gap: 12 }}>
        {duel && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {DUEL_ROUNDS.map((round, i) => (
              <View
                key={round}
                style={{
                  padding: 8,
                  borderRadius: 12,
                  backgroundColor: tone.tile,
                  flexGrow: 1,
                  alignItems: "center",
                }}
              >
                <Text style={note}>{DUEL_NAMES[round]}</Text>
                <Text style={{ fontWeight: "700" }}>{session.scores[i] ?? "–"}</Text>
              </View>
            ))}
          </View>
        )}
        <Text style={heading}>{ARCADE_GAMES[id].name}</Text>
        <Text style={{ ...note, textAlign: "center" }}>{ARCADE_GAMES[id].hint}</Text>
        <NativeArcadeRound
          key={session.key}
          game={id}
          seed={duel ? "duel " + session.day : session.day}
          current={() => allowed() && active.current === session}
          tone={tone}
          done={(score) => finish(session, score)}
          cancelled={() => stop(session)}
          clock={clock}
        />
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          padding: 16,
          borderRadius: 20,
          backgroundColor: tone.soft,
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text style={note}>
          {new Date(day + "T12:00:00").toLocaleDateString("de-DE", {
            day: "numeric",
            month: "short",
          })}
        </Text>
        <Text style={heading}>{duel ? "Duell des Tages" : ARCADE_GAMES[game].name}</Text>
        <Text style={{ ...note, textAlign: "center" }}>
          {duel
            ? "Wissen, Reaktion, Logik und Geschick. Alle bekommen heute dieselben Aufgaben."
            : ARCADE_GAMES[game].hint}
        </Text>
        {(latestScore !== null || own) && (
          <Text style={{ fontWeight: "800", fontSize: 28 }}>
            {latestScore ?? totalOf(own)} / {duel ? 400 : 100} Punkte
          </Text>
        )}
        {own && (
          <Text style={note}>
            {duel ? "Heutiges Duell abgeschlossen" : "Dein Tagesbestwert: " + totalOf(own)}
          </Text>
        )}
        {duel && own && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {DUEL_ROUNDS.map((round, i) => (
              <View key={round} style={{ padding: 6, alignItems: "center", flexGrow: 1 }}>
                <Text style={note}>{DUEL_NAMES[round]}</Text>
                <Text>{own.scores[i]}</Text>
              </View>
            ))}
          </View>
        )}
        {streak > 1 && <Text style={note}>{streak} Tage in Folge gespielt</Text>}
      </View>
      {!rows && !!message && (
        <ToolButton label="Ergebnisse neu laden" tone={tone} disabled={busy} onPress={reload} />
      )}
      {(!duel || !own) && (
        <ToolButton
          main
          tone={tone}
          label={duel ? "Duell beginnen" : own ? "Noch einmal" : "Spielen"}
          disabled={!rows || busy || !!pending}
          onPress={start}
        />
      )}
      {pending && (
        <View style={{ gap: 8 }}>
          <Text style={note}>Ergebnis noch nicht gespeichert.</Text>
          <ToolButton
            tone={tone}
            label="Speichern erneut versuchen"
            disabled={busy}
            onPress={() => void persist(pending)}
          />
          <ToolButton tone={tone} label="Ergebnis verwerfen" disabled={busy} onPress={discard} />
        </View>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={note}>
          {message}
        </Text>
      )}
      <Text style={note}>
        Persönliche Ergebnisse verschlüsselt auf diesem Gerät.{" "}
        {duel ? "Ein abgeschlossenes Duell pro Tag. " : ""}Freundescodes, gemeinsame Rangliste und
        Web-Abgleich sind hier noch nicht verfügbar. Keine Wettbewerbs- oder XP-Punkte.
      </Text>
    </View>
  );
}
