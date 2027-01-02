import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path } from "react-native-svg";
import { useLocal } from "./MarketBlocks";
import { GameControls, GameMenu } from "./NativeGameSettings";
import {
  CHAPTERS,
  CHAPTER_SIZE,
  STAGE_COUNT,
  PORT_COORDINATES,
  KIND_NAMES,
  getStage,
  getPiecePorts,
  tracePower,
  starsFor,
  isOpen,
  validProgress,
  firstUnsolved,
  startPuzzle,
  turnPuzzle,
  undoPuzzle,
  hintPuzzle,
  recordStars,
} from "./kupferkern-game";

const fg = "#f5f5f5",
  muted = "#b7b7b7",
  copper = "#fdba74",
  gold = "#fde047";
const title = { color: fg, fontSize: 22, fontWeight: "700" };
const small = { color: muted, fontSize: 13, lineHeight: 18 };
const row = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 };
const words = { N: "Norden", E: "Osten", S: "Süden", W: "Westen" };
function Mark({ ports, color, endpoint }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 48 48">
      {ports.map((port) => (
        <Path
          key={port}
          d={`M24 24 L${PORT_COORDINATES[port].join(" ")}`}
          stroke={color}
          strokeWidth={endpoint ? 7 : 8}
          strokeLinecap="round"
        />
      ))}
      <Circle cx={24} cy={24} r={endpoint ? 9 : 6} fill={color} />
      {endpoint && <Circle cx={24} cy={24} r={4} fill="#0f172a" />}
    </Svg>
  );
}
function Button({ children, press, disabled = false, primary = false, width }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={press}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 13,
        paddingVertical: 8,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: 999,
        backgroundColor: primary ? copper : "#272727",
        opacity: disabled || pressed ? 0.45 : 1,
        ...(width ? { flex: 1 } : {}),
      })}
    >
      <Text
        style={{
          color: primary ? "#2a1509" : fg,
          fontSize: 13,
          fontWeight: "700",
          textAlign: "center",
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}
export function Kupferkern({ uid, options, current }) {
  const [solved, save, ready] = useLocal("kupferkern.progress.v1." + uid, {}, validProgress);
  if (!ready) return <Text style={small}>Rätsel werden geladen …</Text>;
  return <Puzzle key={uid} progress={solved} save={save} options={options} current={current} />;
}
export function Puzzle({ progress, save, options, current }) {
  const [state, set] = useState(() => startPuzzle(firstUnsolved(progress)));
  const live = useRef(state);
  const completed = useRef(progress);
  const [paused, pause] = useState(false);
  const [levels, showLevels] = useState(false);
  const window = useWindowDimensions();
  const [available, measure] = useState(window.width - 32);
  const stage = getStage(state.index);
  const power = tracePower(stage, state.pieces);
  const width = Math.max(100, Math.min(available, 560));
  const size = Math.floor((width - 8 - (stage.cols - 1) * 3) / stage.cols);
  const chapter = CHAPTERS[Math.floor(state.index / CHAPTER_SIZE)];
  useEffect(() => {
    const listener = AppState.addEventListener("change", (value) => {
      if (value !== "active") {
        showLevels(false);
        pause(true);
      }
    });
    return () => listener.remove();
  }, []);
  const allowed = () => current() && !paused && !levels;
  function update(operation) {
    if (!allowed()) return;
    const next = operation(live.current);
    if (next === live.current) return;
    live.current = next;
    set(next);
    const finish = recordStars(completed.current, next);
    if (finish !== completed.current) {
      completed.current = finish;
      save(finish);
    }
  }
  function open(index) {
    if (
      !current() ||
      paused ||
      !isOpen(completed.current, index) ||
      index < 0 ||
      index >= STAGE_COUNT
    )
      return;
    const next = startPuzzle(index);
    live.current = next;
    set(next);
    showLevels(false);
  }
  const byPosition = new Map(state.pieces.map((piece) => [`${piece.x},${piece.y}`, piece]));
  const stars = power.powered ? starsFor(stage, state.moves) : 0;
  return (
    <LinearGradient
      colors={["#4a2410", "#140a05", "#000"]}
      locations={[0, 0.36, 1]}
      style={{ gap: 12, borderRadius: 18, padding: 8 }}
    >
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={title}>
          Kupferkern
        </Text>
        <Text style={{ ...small, fontSize: 14 }}>{chapter.note}</Text>
        <View style={row}>
          <Button primary press={() => current() && showLevels(true)} disabled={paused}>
            Rätsel {state.index + 1} / {STAGE_COUNT} ▾
          </Button>
          <Text
            style={{
              color: fg,
              backgroundColor: "#181818",
              borderRadius: 999,
              padding: 9,
              fontVariant: ["tabular-nums"],
            }}
          >
            {state.moves} {state.moves === 1 ? "Zug" : "Züge"}
          </Text>
          <Button disabled={paused} press={() => current() && pause(true)}>
            Pause
          </Button>
        </View>
      </View>
      <View
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        style={{ width: "100%", alignItems: "center" }}
      >
        <View style={{ gap: 3, padding: 4, backgroundColor: "#2a1509", borderRadius: 20 }}>
          {Array.from({ length: stage.rows }, (_, y) => (
            <View key={y} style={{ flexDirection: "row", gap: 3 }}>
              {Array.from({ length: stage.cols }, (_, x) => {
                const key = `${x},${y}`;
                const source = x === stage.source.x && y === stage.source.y;
                const core = stage.cores.find((c) => c.x === x && c.y === y);
                const piece = byPosition.get(key);
                const powered = power.visited.has(key);
                const base = {
                  width: size,
                  height: size,
                  borderWidth: 1,
                  borderRadius: 10,
                  borderColor: "#ffd9b312",
                  backgroundColor: "#ffd9b30a",
                  justifyContent: "center",
                  alignItems: "center",
                };
                if (source || core) {
                  const part = source ? stage.source : core;
                  return (
                    <View
                      key={key}
                      accessible
                      accessibilityLabel={`${source ? "Generator, Ausgang" : "Kupferkern, Eingang"} nach ${words[part.port]}${core && powered ? "; versorgt" : ""}`}
                      style={{
                        ...base,
                        borderColor: source ? "#fbbf2455" : powered ? "#fde68a" : "#fdba7466",
                        backgroundColor: source ? "#f59e0b19" : powered ? "#fbbf2447" : "#fdba741f",
                      }}
                    >
                      <Mark
                        endpoint
                        ports={[part.port]}
                        color={source ? "#ffedb3" : powered ? "#fff7d6" : copper}
                      />
                    </View>
                  );
                }
                if (!piece)
                  return (
                    <View key={key} style={base}>
                      <View
                        style={{
                          width: 4,
                          height: 4,
                          backgroundColor: "#fdba7433",
                          borderRadius: 2,
                        }}
                      />
                    </View>
                  );
                const ports = getPiecePorts(piece);
                const disabled = paused || power.powered || piece.fixed || levels;
                return (
                  <Pressable
                    key={key}
                    focusable={!disabled}
                    accessibilityRole="button"
                    accessibilityState={{ disabled }}
                    disabled={disabled}
                    accessibilityLabel={`${KIND_NAMES[piece.kind]} in Zeile ${y + 1}, Spalte ${x + 1} ${piece.fixed ? "ist festgeschraubt" : "drehen"}; Ausgänge ${ports.map((port) => words[port]).join(" und ")}${powered ? "; versorgt" : ""}`}
                    onPress={() => update((s) => turnPuzzle(s, piece.id))}
                    style={{
                      ...base,
                      borderStyle: piece.fixed ? "dashed" : "solid",
                      borderColor: piece.fixed ? "#a8a29e88" : powered ? "#fde04788" : "#fdba7444",
                      backgroundColor: piece.fixed
                        ? "#78716c2e"
                        : powered
                          ? "#ca8a0433"
                          : "#f9731614",
                    }}
                  >
                    <Mark ports={ports} color={powered ? gold : copper} />
                    {piece.fixed && (
                      <View
                        style={{
                          position: "absolute",
                          left: 4,
                          top: 4,
                          width: 7,
                          height: 7,
                          borderRadius: 4,
                          backgroundColor: "#d6d3d1",
                        }}
                      />
                    )}
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>
      <View style={{ gap: 8 }}>
        {power.powered && state.index < STAGE_COUNT - 1 && (
          <Button primary press={() => open(state.index + 1)}>
            Nächstes Rätsel
          </Button>
        )}
        <View style={row}>
          <Button
            width
            disabled={paused || power.powered || !state.history.length}
            press={() => update(undoPuzzle)}
          >
            Zurück
          </Button>
          {!power.powered && (
            <Button width disabled={paused} press={() => update(hintPuzzle)}>
              Hinweis (+3)
            </Button>
          )}
          <Button width disabled={paused} press={() => update((s) => startPuzzle(s.index))}>
            Neu starten
          </Button>
        </View>
        {options.value.showHints && !power.powered && (
          <Text style={{ ...small, textAlign: "center" }}>
            Tippe auf eine Leitung zum Drehen. Versorge alle Kerne.
          </Text>
        )}
        {stars > 0 && (
          <Text
            accessibilityLabel={stars + " von 3 Sternen"}
            style={{ fontSize: 22, textAlign: "center", color: "#fbbf24" }}
          >
            {"★".repeat(stars) + "☆".repeat(3 - stars)}
          </Text>
        )}
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...small, textAlign: "center", color: power.powered ? "#fde68a" : muted }}
        >
          {power.powered
            ? (stage.cores.length > 1 ? "Alle Kerne leuchten" : "Der Kern leuchtet") +
              `: ${state.moves} Züge.` +
              (state.index === STAGE_COUNT - 1 ? " Letztes Rätsel gelöst!" : "")
            : stage.cores.length > 1
              ? `${power.lit} von ${stage.cores.length} Kernen versorgt`
              : `Strom in ${power.visited.size - 1} Teilen`}
        </Text>
        <Text style={{ ...small, textAlign: "center" }}>
          Sterne werden auf diesem Gerät gespeichert.
        </Text>
      </View>
      {paused && (
        <Modal visible transparent onRequestClose={() => pause(false)}>
          <View
            style={{ flex: 1, justifyContent: "center", padding: 16, backgroundColor: "#000a" }}
          >
            <View
              style={{
                alignSelf: "center",
                width: "100%",
                maxWidth: 400,
                backgroundColor: "#181818",
                borderRadius: 22,
                padding: 22,
              }}
            >
              <GameMenu reduced={!options.ready || options.value.reduceMenuMotion}>
                <Text style={title}>Rätsel pausiert</Text>
                <Text style={small}>Dein Fortschritt bleibt erhalten.</Text>
                <Button primary press={() => current() && pause(false)}>
                  Weiterspielen
                </Button>
                <GameControls options={options} current={current} />
              </GameMenu>
            </View>
          </View>
        </Modal>
      )}
      {levels && (
        <Modal visible transparent onRequestClose={() => showLevels(false)}>
          <View
            style={{ flex: 1, justifyContent: "center", padding: 12, backgroundColor: "#000c" }}
          >
            <View
              style={{
                width: "100%",
                maxWidth: 560,
                maxHeight: "90%",
                alignSelf: "center",
                backgroundColor: "#17100b",
                borderRadius: 24,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={{ ...row, justifyContent: "space-between" }}>
                <Text style={title}>Rätsel auswählen</Text>
                <Button press={() => showLevels(false)}>Schließen</Button>
              </View>
              <ScrollView>
                {CHAPTERS.map((part, chapterIndex) => {
                  const indexes = Array.from(
                    { length: CHAPTER_SIZE },
                    (_, i) => chapterIndex * CHAPTER_SIZE + i,
                  );
                  return (
                    <View key={part.name} style={{ gap: 8, marginBottom: 18 }}>
                      <View style={{ ...row, justifyContent: "space-between" }}>
                        <Text style={{ color: fg, fontWeight: "700" }}>{part.name}</Text>
                        <Text style={small}>
                          {indexes.filter((i) => progress[i]).length} von {CHAPTER_SIZE}
                        </Text>
                      </View>
                      <View style={{ ...row, gap: 8 }}>
                        {indexes.map((i) => {
                          const count = progress[i] ?? 0;
                          const disabled = !isOpen(progress, i);
                          return (
                            <Pressable
                              key={i}
                              accessibilityRole="button"
                              accessibilityState={{ disabled, selected: state.index === i }}
                              accessibilityLabel={`Rätsel ${i + 1}${count ? `, ${count} von 3 Sternen` : disabled ? ", noch gesperrt" : ""}`}
                              disabled={disabled}
                              onPress={() => open(i)}
                              style={{
                                width: 52,
                                height: 56,
                                borderRadius: 14,
                                alignItems: "center",
                                justifyContent: "center",
                                backgroundColor: count ? "#92400e" : "#ffd9b31a",
                                opacity: disabled ? 0.45 : 1,
                                borderWidth: state.index === i ? 2 : 0,
                                borderColor: copper,
                              }}
                            >
                              <Text style={{ color: fg, fontSize: 17, fontWeight: "700" }}>
                                {i + 1}
                              </Text>
                              <Text style={{ color: "#fbbf24", fontSize: 10, height: 12 }}>
                                {"★".repeat(count)}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </LinearGradient>
  );
}
