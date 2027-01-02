import React, { useState } from "react";
import { Alert, useWindowDimensions } from "react-native";
import Star from "lucide-react-native/icons/star";
import Info from "lucide-react-native/icons/info";
import { View, Text, Pressable, LinearGradient } from "./Theme";
import { GameCover } from "./MarketArt";
import { useLocal, title, sub, panel, Action } from "./MarketBlocks";
import { GameMenu, useGameOptions } from "./NativeGameSettings";
import { Board } from "./ChessBoard";
import { Kupferkern } from "./Kupferkern";
import { GridDefense } from "./GridDefense";
import { NeonStarfighter } from "./NeonStarfighter";
import { games } from "./games";
import {
  gameShelf,
  shelves,
  filterGamesByInput,
  GAME_INPUT_OPTIONS,
  gameInputLabel,
} from "./game-shelf";

const valid = (v) =>
  Array.isArray(v?.favorites) &&
  v.favorites.every((id) => games.some((g) => g.game === id)) &&
  !!v.lastPlayed &&
  typeof v.lastPlayed === "object" &&
  !Array.isArray(v.lastPlayed) &&
  Object.values(v.lastPlayed).every((t) => typeof t === "string");
const row = { flexDirection: "row", flexWrap: "wrap", gap: 12 };
const circle = {
  width: 32,
  height: 32,
  borderRadius: 16,
  backgroundColor: "#0608108c",
  alignItems: "center",
  justifyContent: "center",
};
const button = {
  position: "absolute",
  top: 4,
  width: 44,
  height: 44,
  alignItems: "center",
  justifyContent: "center",
};
const gameStatus = {
  chess: "Android · Zu zweit oder gegen Mira",
  kupferkern: "Android · 60 Rätsel mit Sternen",
  "grid-defense": "Android · Tower Defense, Wellen und Türme",
  "neon-starfighter": "Android · Hangar und Weltraumkämpfe",
};
const playable = new Set(Object.keys(gameStatus));
function GameInfo({ g, uid }) {
  const { value, ready } = useGameOptions(uid, g.game);
  return (
    <View style={{ ...panel, width: "100%" }}>
      <GameMenu reduced={!ready || value.reduceMenuMotion}>
        <Text style={title}>{g.title}</Text>
        <Text style={sub}>{g.description}</Text>
        <Text style={title}>{g.inputs.map(gameInputLabel).join(" · ")}</Text>
        {ready && value.showHints && <Text style={sub}>{g.instructions}</Text>}
        <Text style={sub}>{g.modes}</Text>
        <Text style={sub}>
          {gameStatus[g.game] ?? "Noch nicht auf Android spielbar"}
        </Text>
      </GameMenu>
    </View>
  );
}
function GameSession({ uid, current, game }) {
  const options = useGameOptions(uid, game);
  if (game === "kupferkern")
    return <Kupferkern uid={uid} options={options} current={current} />;
  if (game === "grid-defense")
    return <GridDefense uid={uid} options={options} current={current} />;
  if (game === "neon-starfighter") return <NeonStarfighter current={current} />;
  if (game === "chess")
    return <Board uid={uid} options={options} current={current} />;
  return null;
}
export function GameShelf({ uid, current }) {
  const [store, save, ready] = useLocal(
    "games.shelf." + uid,
    { favorites: [], lastPlayed: {} },
    valid,
  );
  const [shelf, setShelf] = useState("all"),
    [input, setInput] = useState("all"),
    [info, details] = useState(null),
    [playing, play] = useState(null);
  const [size, measure] = useState(useWindowDimensions().width - 32);
  const columns = Math.max(2, Math.floor((size + 12) / 156));
  const ordered = gameShelf(filterGamesByInput(games, input), store, shelf);
  function open(entry) {
    if (!current?.()) return;
    if (!playable.has(entry.game)) {
      details(info === entry.game ? null : entry.game);
      return;
    }
    if (ready)
      save({
        ...store,
        lastPlayed: {
          ...store.lastPlayed,
          [entry.game]: new Date().toISOString(),
        },
      });
    play(entry.game);
  }
  if (playing)
    return (
      <View style={{ gap: 12 }}>
        <Action press={() => play(null)}>Alle Spiele</Action>
        <GameSession key={playing} game={playing} uid={uid} current={current} />
      </View>
    );
  return (
    <View
      style={{ gap: 12 }}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
    >
      <Text style={{ ...title, fontWeight: "700", fontSize: 19.2 }}>
        Alo-Spiele
      </Text>
      <View style={{ ...row, gap: 6 }}>
        {Object.entries(shelves).map(([id, name]) => (
          <Pressable
            key={id}
            accessibilityState={{ selected: id === shelf }}
            onPress={() => {
              setShelf(id);
              details(null);
            }}
            style={{
              minHeight: 44,
              borderRadius: 24,
              justifyContent: "center",
              paddingHorizontal: 12,
              backgroundColor: id === shelf ? "#fafafa" : "#242424",
            }}
          >
            <Text
              style={{
                fontSize: 12,
                color: id === shelf ? "#101010" : "#fafafa",
              }}
            >
              {name}
            </Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityLabel="Steuerung filtern"
          style={{
            minHeight: 44,
            borderRadius: 24,
            justifyContent: "center",
            paddingHorizontal: 12,
            backgroundColor: "#242424",
          }}
          onPress={() =>
            Alert.alert(
              "Steuerung filtern",
              undefined,
              [
                {
                  text: "Jede Steuerung",
                  onPress: () => {
                    setInput("all");
                    details(null);
                  },
                },
                {
                  text: "Touch",
                  onPress: () => {
                    setInput("touch");
                    details(null);
                  },
                },
                {
                  text: "Weitere",
                  onPress: () =>
                    Alert.alert(
                      "Steuerung filtern",
                      undefined,
                      GAME_INPUT_OPTIONS.slice(2).map((o) => ({
                        text: o.label,
                        onPress: () => {
                          setInput(o.id);
                          details(null);
                        },
                      })),
                      { cancelable: true },
                    ),
                },
              ],
              { cancelable: true },
            )
          }
        >
          <Text style={{ color: "#fafafa", fontSize: 12 }}>
            {input === "all" ? "Jede Steuerung" : gameInputLabel(input)} ▾
          </Text>
        </Pressable>
      </View>
      {shelf === "favorites" && (
        <Text style={sub}>Spielfavoriten auf diesem Gerät</Text>
      )}
      {!ordered.length && (
        <Text style={sub}>
          0 Spiele · Wähle eine andere Sammlung oder Steuerung.
        </Text>
      )}
      <View style={row}>
        {ordered.map((g) => {
          const fav = store.favorites.includes(g.game),
            expanded = info === g.game;
          return (
            <React.Fragment key={g.game}>
              <View
                style={{
                  width: Math.floor((size - 12 * (columns - 1)) / columns),
                  aspectRatio: 0.8,
                  overflow: "hidden",
                  borderRadius: 24,
                  backgroundColor: "#10131c",
                }}
              >
                <Pressable
                  style={{ flex: 1 }}
                  onPress={() => open(g)}
                  accessibilityLabel={g.title}
                >
                  <GameCover id={g.game} />
                  <LinearGradient
                    originalColors
                    colors={["transparent", "#0608109e", "#060810db"]}
                    locations={[0, 0.45, 1]}
                    style={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      padding: 14,
                      paddingTop: 52,
                      gap: 2,
                    }}
                  >
                    <Text
                      originalColors
                      style={{
                        fontWeight: "700",
                        color: "white",
                        fontSize: 15,
                        lineHeight: 19,
                      }}
                    >
                      {g.title}
                    </Text>
                    <Text
                      originalColors
                      style={{ fontSize: 12, color: "#ffffffd6" }}
                    >
                      {store.lastPlayed[g.game]
                        ? new Date(store.lastPlayed[g.game]).toLocaleDateString(
                            "de-DE",
                          )
                        : g.description}
                    </Text>
                  </LinearGradient>
                </Pressable>
                <Pressable
                  style={{ ...button, left: 4 }}
                  accessibilityLabel={"Infos zu " + g.title}
                  accessibilityState={{ expanded }}
                  onPress={() => details(expanded ? null : g.game)}
                >
                  <View originalColors style={circle}>
                    <Info size={18} color="white" />
                  </View>
                </Pressable>
                <Pressable
                  disabled={!ready}
                  style={{ ...button, right: 4 }}
                  accessibilityState={{ selected: fav }}
                  accessibilityLabel={
                    g.title +
                    (fav
                      ? " aus Spielfavoriten entfernen"
                      : " als Spielfavorit merken")
                  }
                  onPress={() => {
                    if (!current?.() || !ready) return;
                    save({
                      ...store,
                      favorites: fav
                        ? store.favorites.filter((x) => x !== g.game)
                        : [...store.favorites, g.game],
                    });
                    if (fav && shelf === "favorites") details(null);
                  }}
                >
                  <View originalColors style={circle}>
                    <Star
                      size={18}
                      color={fav ? "#ffd75e" : "white"}
                      fill={fav ? "#ffd75e" : "none"}
                    />
                  </View>
                </Pressable>
              </View>
              {expanded && <GameInfo uid={uid} g={g} />}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}
