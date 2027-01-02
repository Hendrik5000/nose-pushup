import React, { useEffect, useMemo, useState } from "react";
import { Alert, AppState, Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Chess } from "chess.js";
import { useTheme } from "./Theme";
import { GameMenu, GameControls } from "./NativeGameSettings";
import { useLocal } from "./MarketBlocks";
import { pieceArt, PRACTICE_PUZZLES } from "./chess-web";
import { initialMatch, replay, validMatch, takeBack, think } from "./chess-match";

const names = { k: "König", q: "Dame", r: "Turm", b: "Läufer", n: "Springer", p: "Bauer" };
const side = (c) => (c === "w" ? "Weiß" : "Schwarz");
const row = { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 };
function Piece({ piece }) {
  const [body, detail] = pieceArt[piece.type];
  const [fill, stroke, cut] =
    piece.color === "w" ? ["#fff5da", "#594934", "#9b7850"] : ["#232d2a", "#111b17", "#b6c4ac"];
  return (
    <Svg width="88%" height="88%" viewBox="0 0 48 48" strokeLinecap="round" strokeLinejoin="round">
      <Path d={body} fill={fill} stroke={stroke} strokeWidth={1.55} />
      <Path d="M13 34h22l5 5v4H8v-4Z" fill={fill} stroke={stroke} strokeWidth={1.55} />
      <Path d={detail + " M12 39h24"} fill="none" stroke={cut} strokeWidth={1.65} />
    </Svg>
  );
}
export function Board({ uid, options, current }) {
  const [match, save, ready] = useLocal("chess.v1." + uid, initialMatch, validMatch);
  const [paused, pause] = useState(false),
    [flipped, flip] = useState(false),
    [from, select] = useState(null),
    [promotion, promote] = useState(null),
    [review, seek] = useState(null),
    [notice, say] = useState(""),
    [puzzle, practice] = useState(null),
    [solution, solve] = useState(null),
    [help, explain] = useState(false),
    [error, failed] = useState(false);
  const { light } = useTheme();
  const bg = light ? "#f3f7f5" : "#091114",
    fg = light ? "#1b2927" : "#eff8f7",
    line = light ? "#bdceca" : "#2c454a",
    accent = light ? "#3c762d" : "#a5ed65",
    muted = light ? "#536965" : "#94a9aa";
  const text = { color: fg, fontSize: 14 },
    small = { color: muted, fontSize: 13, lineHeight: 18 };
  const task = PRACTICE_PUZZLES[puzzle];
  const live = useMemo(() => replay(match), [match]);
  const history = useMemo(() => live.history({ verbose: true }), [live]);
  const game = useMemo(() => {
    if (task) {
      const board = new Chess(task.placement + " " + task.side + " - - 0 1");
      if (solution) board.move(solution);
      return board;
    }
    return review === null ? live : replay(match, review);
  }, [live, review, task, solution]);
  const mira = match.mode === "mira",
    over = live.isGameOver();
  const thinking = !task && mira && !over && live.turn() !== match.color;
  const locked =
    !ready || paused || thinking || review !== null || !!promotion || game.isGameOver();
  const last = task ? game.history({ verbose: true })[0] : history[(review ?? history.length) - 1];
  const moves = from ? game.moves({ square: from, verbose: true }) : [];
  function clear() {
    select(null);
    promote(null);
    say("");
    failed(false);
  }
  function update(next) {
    clear();
    seek(null);
    save(next);
  }
  function record(move) {
    const position = new Chess(live.fen());
    const m = position.move(move);
    update({ ...match, moves: [...match.moves, m.from + m.to + (m.promotion || "")] });
    say(thinking ? "Mira spielt " + m.san + "." : m.san + " — Zug ausgeführt.");
  }
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") pause(true);
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!thinking || paused || !ready || error || review !== null) return;
    return think(match, record, () => failed(true));
  }, [match, thinking, paused, ready, error, review]);
  function play(m) {
    const move = { from: m.from, to: m.to, promotion: m.promotion };
    if (!task) return record(move);
    const attempt = new Chess(game.fen());
    attempt.move(move);
    clear();
    if (attempt.isCheckmate()) {
      solve(move);
      say("Schachmatt!");
    } else say("Noch kein Matt. Versuche es erneut.");
  }
  function tap(square) {
    if (locked) return;
    const targets = moves.filter((m) => m.to === square);
    if (targets.length > 1) return promote(targets);
    if (targets.length) return play(targets[0]);
    select(game.get(square)?.color === game.turn() && from !== square ? square : null);
    say("");
  }
  function reset(mode = match.mode, color = match.color) {
    function start() {
      update({ mode, color, moves: [] });
      flip(mode === "mira" && color === "b");
    }
    if (over || !history.length) return start();
    Alert.alert("Laufende Partie beenden?", "Deine bisherige Stellung geht verloren.", [
      { text: "Weiterspielen", style: "cancel" },
      { text: "Neue Partie", onPress: start },
    ]);
  }
  function changePuzzle(index) {
    clear();
    seek(null);
    practice(index);
    solve(null);
  }
  function button(label, act, on = false, disabled = false) {
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityState={{ selected: on, disabled }}
        disabled={disabled}
        onPress={act}
        style={{
          minHeight: 44,
          justifyContent: "center",
          paddingHorizontal: 11,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: on ? accent : line,
          backgroundColor: on ? accent : bg,
          opacity: disabled && !on ? 0.45 : 1,
        }}
      >
        <Text style={{ fontWeight: "600", fontSize: 13, color: on ? bg : fg }}>{label}</Text>
      </Pressable>
    );
  }
  const status = game.isCheckmate()
    ? "Schachmatt · " + side(game.turn() === "w" ? "b" : "w") + " gewinnt"
    : game.isStalemate()
      ? "Patt"
      : game.isDraw()
        ? "Remis"
        : side(game.turn()) + " am Zug" + (game.isCheck() ? " · Schach" : "");
  if (!ready) return <Text style={text}>Partie wird geladen …</Text>;
  if (paused)
    return (
      <View style={{ gap: 12 }}>
        <Text style={text}>Partie pausiert</Text>
        <Text style={small}>
          Deine aktuelle Stellung bleibt unverändert. Mira wartet, bis du fortsetzt.
        </Text>
        {button("Weiterspielen", () => pause(false), true)}
        {options && (
          <GameMenu reduced={!options.ready || options.value.reduceMenuMotion}>
            <GameControls options={options} current={current} />
          </GameMenu>
        )}
      </View>
    );
  return (
    <View style={{ backgroundColor: bg, gap: 10, padding: 8, borderRadius: 16 }}>
      <View style={row}>
        <Text style={{ ...text, fontWeight: "700", fontSize: 19, flex: 1 }}>Alo Schach</Text>
        {button("Pause", () => pause(true))}
      </View>
      <Text accessibilityLiveRegion="polite" style={{ ...text, color: accent, fontWeight: "700" }}>
        {status}{" "}
        {!task && " · " + history.length + (history.length === 1 ? " Halbzug" : " Halbzüge")}
      </Text>
      {task && <Text style={text}>Matt in einem Zug · {task.title}</Text>}
      <Text style={small}>
        {flipped ? "Weiß" : "Schwarz"}
        {review !== null ? " · Stellung nach " + review + " Halbzügen" : ""}
      </Text>
      <View style={{ borderRadius: 8, overflow: "hidden" }}>
        {Array.from({ length: 8 }, (_, i) => (
          <View key={i} style={{ flexDirection: "row" }}>
            {Array.from({ length: 8 }, (_, j) => {
              const square = "abcdefgh"[flipped ? 7 - j : j] + (flipped ? i + 1 : 8 - i),
                piece = game.get(square),
                dark = (i + j) % 2;
              const target = moves.some((m) => m.to === square);
              const color =
                last && (last.from === square || last.to === square)
                  ? light
                    ? "#d6d88a"
                    : "#c5c76b"
                  : dark
                    ? light
                      ? "#9ab596"
                      : "#71916f"
                    : light
                      ? "#f3f0dc"
                      : "#e8e8d5";
              const coords = {
                position: "absolute",
                fontSize: 9,
                fontWeight: "700",
                color: dark ? "#edf4d8" : "#49624a",
              };
              return (
                <Pressable
                  key={square}
                  accessibilityRole="button"
                  disabled={locked}
                  accessibilityState={{ selected: from === square }}
                  accessibilityLabel={[
                    square,
                    piece && side(piece.color),
                    piece && names[piece.type],
                    target && "Zielfeld",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onPress={() => tap(square)}
                  style={{
                    width: "12.5%",
                    aspectRatio: 1,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: color,
                  }}
                >
                  {piece && <Piece piece={piece} />}
                  {target && (
                    <View
                      style={{
                        position: "absolute",
                        width: piece ? "90%" : "23%",
                        aspectRatio: 1,
                        borderRadius: 99,
                        borderWidth: piece ? 4 : 0,
                        borderColor: "#173f2d88",
                        backgroundColor: piece ? "transparent" : "#173f2d88",
                      }}
                    />
                  )}
                  {square === from && (
                    <View
                      style={{
                        position: "absolute",
                        inset: 0,
                        borderWidth: 4,
                        borderColor: "#d9ff8a",
                      }}
                    />
                  )}
                  {j === 0 && <Text style={{ ...coords, left: 1, top: 0 }}>{square[1]}</Text>}
                  {i === 7 && <Text style={{ ...coords, right: 1, bottom: 0 }}>{square[0]}</Text>}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Text style={small}>{flipped ? "Schwarz" : "Weiß"}</Text>
      {promotion && (
        <View style={row}>
          <Text style={text}>Umwandeln:</Text>
          {promotion.map((m) => button(names[m.promotion], () => play(m)))}
          {button("Abbrechen", clear)}
        </View>
      )}
      <Text accessibilityLiveRegion="polite" style={small}>
        {error
          ? "Mira konnte keinen legalen Zug finden."
          : thinking
            ? "Mira überlegt einen Zug …"
            : notice ||
              (!options || (options.ready && options.value.showHints)
                ? "Wähle eine eigene Figur. Alle legalen Zielfelder werden markiert."
                : "")}
      </Text>
      {error && button("Erneut versuchen", () => failed(false))}
      {task ? (
        <View style={row}>
          {button("Hinweis", () => say(task.hint))}
          {button("Wiederholen", () => changePuzzle(puzzle))}
          {button("Nächste Übung", () => changePuzzle((puzzle + 1) % PRACTICE_PUZZLES.length))}
          {button("Zur Partie", () => changePuzzle(null))}
        </View>
      ) : (
        <>
          <View style={row}>
            {button(
              "Zurück",
              () => update(takeBack(match)),
              false,
              thinking || review !== null || takeBack(match) === match,
            )}
            {button("Brett drehen", () => flip(!flipped))}
            {button("Neue Partie", () => reset())}
          </View>
          <Text style={text}>Partie-Einstellungen</Text>
          <View style={row}>
            {button("Zu zweit am Gerät", () => reset("local", "w"), !mira, !mira)}
            {button("Gegen Mira (lokaler Bot)", () => reset("mira"), mira, mira)}
          </View>
          {mira && (
            <View style={row}>
              <Text style={small}>Deine Farbe</Text>
              {["w", "b"].map((c) =>
                button(side(c), () => reset("mira", c), match.color === c, match.color === c),
              )}
            </View>
          )}
          <Text style={text}>Zugverlauf</Text>
          <View style={row}>
            {button(
              "Startstellung",
              () => {
                clear();
                seek(0);
              },
              review === 0,
              !history.length || thinking,
            )}
            {button(
              "Aktuelle Stellung",
              () => {
                clear();
                seek(null);
              },
              review === null,
            )}
          </View>
          <View style={row}>
            {!history.length && <Text style={small}>Noch keine Züge gespielt.</Text>}
            {history.map((m, i) => (
              <Pressable
                disabled={thinking}
                key={i}
                onPress={() => {
                  clear();
                  seek(i + 1);
                }}
                style={{ minHeight: 44, paddingHorizontal: 7, justifyContent: "center" }}
              >
                <Text style={{ ...text, color: review === i + 1 ? accent : fg }}>
                  {i % 2 === 0 ? i / 2 + 1 + ". " : ""}
                  {m.san}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={row}>
            {button("Spielhilfe", () => explain(!help), help)}
            {button("Matt in einem Zug", () => changePuzzle(0))}
          </View>
          {help && (
            <Text style={small}>
              Wähle eine Figur und dann ein markiertes Zielfeld. Rochade, en passant und
              Bauernumwandlung werden geprüft. Die Partie bleibt auf diesem Gerät.
            </Text>
          )}
        </>
      )}
    </View>
  );
}
