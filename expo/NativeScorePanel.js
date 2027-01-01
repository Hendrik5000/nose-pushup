import React, { useState } from "react";
import Trophy from "lucide-react-native/icons/trophy";
import { randomUUID } from "expo-crypto";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { useDaily } from "./NativeDailyToolPanels";
import { scoreboard } from "./studio-score";
import {
  createScore,
  editScore,
  parseScorePoints,
  scoreTitle,
  MAX_SCORE_GAMES,
  MAX_SCORE_ROUNDS,
} from "./native-score";

const hint = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const heading = { color: "#fafafa", fontSize: 18, fontWeight: "700" };
const input = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  color: "#fafafa",
  fontSize: 16,
};

export function ScorePanel({ uid, current, tone }) {
  const model = useDaily("score", uid, current);
  const [raw, setRaw] = useState(""),
    [id, select] = useState(null),
    [points, setPoints] = useState([]),
    [error, fail] = useState(""),
    [undo, setUndo] = useState(null);
  const disabled = !model.ready || model.busy;
  const match = model.rows.find((row) => row.id === id);
  const parsed = parseScorePoints(points);
  function open(game) {
    if (!current()) return;
    select(game.id);
    setUndo(null);
    setPoints(game.names.map(() => ""));
    fail("");
  }
  function start() {
    if (disabled || !current()) return;
    try {
      const game = createScore(randomUUID(), new Date().toISOString(), raw);
      void model.change(
        (rows) => {
          if (rows.length >= MAX_SCORE_GAMES) throw Error("Maximal 10 Partien auf diesem Gerät.");
          return [game, ...rows];
        },
        () => {
          setRaw("");
          setUndo(null);
          open(game);
        },
      );
    } catch (e) {
      fail(e.message);
    }
  }
  function changeMatch(next, message) {
    if (!match || disabled || !current()) return;
    const before = match;
    void model.change(
      (rows) => editScore(rows, before, next),
      () => {
        setUndo(message ? { before, after: next, message } : null);
        if (!next) select(null);
        setPoints(before.names.map(() => ""));
        fail("");
      },
    );
  }
  function restore() {
    if (!undo || disabled || !current()) return;
    const captured = undo;
    void model.change(
      (rows) => {
        if (captured.after) return editScore(rows, captured.after, captured.before);
        if (rows.some((r) => r.id === captured.before.id) || rows.length >= MAX_SCORE_GAMES)
          throw Error("Partie konnte nicht wiederhergestellt werden.");
        return [captured.before, ...rows];
      },
      () => {
        open(captured.before);
        setUndo(null);
      },
    );
  }
  return (
    <View style={{ gap: 16 }}>
      {!match && (
        <>
          <Text style={heading}>Neue Partie</Text>
          <Text style={hint}>Wer spielt mit? Eine Person je Zeile</Text>
          <TextInput
            accessibilityLabel="Wer spielt mit?"
            multiline
            value={raw}
            onChangeText={setRaw}
            placeholder={"Ada\nBea"}
            placeholderTextColor="#aaa"
            maxLength={510}
            style={{ ...input, minHeight: 100, paddingVertical: 12, textAlignVertical: "top" }}
          />
          <ToolButton
            label="Partie starten"
            Icon={Trophy}
            main
            tone={tone}
            disabled={disabled || raw.split("\n").filter((n) => n.trim()).length < 2}
            onPress={start}
          />
          {model.rows.map((game) => (
            <View
              key={game.id}
              style={{
                gap: 6,
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderColor: "#ffffff18",
              }}
            >
              <Text style={heading}>{scoreTitle(game)}</Text>
              <Text style={hint}>
                {game.names.join(" · ")} · {game.rounds.length} Runden
              </Text>
              <ToolButton
                label="Partie öffnen"
                accessibilityLabel={
                  "Partie öffnen · " + scoreTitle(game) + " · " + game.names.join(", ")
                }
                tone={tone}
                disabled={disabled}
                onPress={() => open(game)}
              />
            </View>
          ))}
        </>
      )}
      {!!match && (
        <>
          <Text style={heading}>{scoreTitle(match)}</Text>
          <ToolButton
            label="Alle Partien"
            tone={tone}
            disabled={disabled}
            onPress={() => {
              select(null);
              setPoints([]);
              fail("");
            }}
          />
          <View style={{ gap: 6, borderRadius: 20, backgroundColor: "#161616", padding: 16 }}>
            {scoreboard(match.names, match.rounds).map((person, index) => (
              <View
                key={person.name}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 }}
              >
                <Text style={{ color: "#bbb", fontSize: 14 }}>{index + 1}</Text>
                <Text style={{ ...heading, flex: 1, fontSize: 16 }}>{person.name}</Text>
                <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 20 }}>
                  {match.rounds.length ? person.total.toLocaleString("de-DE") : "–"}
                </Text>
              </View>
            ))}
          </View>
          <Text style={heading}>Runde {match.rounds.length + 1}</Text>
          {match.names.map((name, index) => (
            <View key={name} style={{ gap: 5 }}>
              <Text style={hint}>{name}</Text>
              <TextInput
                accessibilityLabel={name + " Punkte"}
                value={points[index] ?? ""}
                keyboardType="numbers-and-punctuation"
                maxLength={6}
                onChangeText={(value) =>
                  setPoints((old) => old.map((p, i) => (i === index ? value : p)))
                }
                style={input}
                placeholder="0"
                placeholderTextColor="#aaa"
              />
            </View>
          ))}
          <ToolButton
            label="Runde werten"
            main
            tone={tone}
            disabled={
              disabled ||
              !parsed ||
              parsed.length !== match.names.length ||
              match.rounds.length >= MAX_SCORE_ROUNDS
            }
            onPress={() => {
              if (parsed && parsed.length === match.names.length)
                changeMatch({ ...match, rounds: [...match.rounds, parsed] }, null);
            }}
          />
          {match.rounds.length > 0 && (
            <ToolButton
              label="Letzte Runde zurücknehmen"
              tone={tone}
              disabled={disabled}
              onPress={() =>
                changeMatch(
                  { ...match, rounds: match.rounds.slice(0, -1) },
                  "Runde " + match.rounds.length + " zurückgenommen",
                )
              }
            />
          )}
          <ToolButton
            label="Partie löschen"
            tone={tone}
            disabled={disabled}
            onPress={() => changeMatch(null, "Partie gelöscht")}
          />
          {match.rounds.length >= MAX_SCORE_ROUNDS && (
            <Text style={hint}>Maximal 40 Runden pro Partie auf diesem Gerät.</Text>
          )}
        </>
      )}
      {!!undo && (
        <View style={{ gap: 6 }}>
          <Text style={hint}>{undo.message}</Text>
          <ToolButton label="Rückgängig" tone={tone} disabled={disabled} onPress={restore} />
        </View>
      )}
      {!model.ready && !model.error && <Text style={hint}>Gerätedaten werden geladen …</Text>}
      {!!(error || model.error) && (
        <Text accessibilityLiveRegion="polite" style={hint}>
          {model.error || error}
        </Text>
      )}
      <Text style={hint}>
        Nur in diesem Konto auf diesem Gerät. Zählt nicht für XP oder Ranglisten. Keine
        Synchronisierung mit der Website.
      </Text>
    </View>
  );
}
