import React, { useEffect, useRef, useState } from "react";
import { Modal, AccessibilityInfo, Animated, useWindowDimensions } from "react-native";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import Next from "lucide-react-native/icons/chevron-right";
import { Text, View, ScrollView, Pressable, SafeAreaView, Tint, useTheme } from "./Theme";
import { Illustration } from "./MarketArt";
import { games } from "./games";
import * as vault from "expo-secure-store";
import { gameOptionsStore, defaultOptions } from "./game-options";
const storage = gameOptionsStore(vault);
const label = { fontSize: 15, fontWeight: "600", color: "#fafafa" };
const small = { fontSize: 13, color: "#bbb", lineHeight: 18.2 };
const row = { flexDirection: "row", alignItems: "center", gap: 16 };
export function useGameOptions(uid, game) {
  const [state, set] = useState(null);
  const [revision, retry] = useState(0);
  const owner = useRef(null);
  useEffect(() => {
    const token = { uid, game, version: 0 };
    owner.current = token;
    storage
      .read(uid, game)
      .then((value) => {
        if (owner.current !== token) return;
        token.value = value;
        set({ token, value });
      })
      .catch(() => {
        if (owner.current === token) set({ token, failed: true });
      });
    return () => {
      owner.current = null;
    };
  }, [uid, game, revision]);
  const token = state?.token;
  const ready = !!state?.value && token.uid === uid && token.game === game;
  function toggle(key) {
    if (!ready || owner.current !== token || !Object.hasOwn(defaultOptions, key)) return;
    const value = { ...token.value, [key]: !token.value[key] };
    const version = ++token.version;
    token.value = value;
    set({ token, value, pending: true });
    storage
      .write(uid, game, value)
      .then(() => {
        if (owner.current === token && token.version === version)
          set({ token, value, saved: true });
      })
      .catch(() => {
        if (owner.current === token && token.version === version) set({ token, failed: true });
      });
  }
  return {
    value: ready ? state.value : defaultOptions,
    ready,
    toggle,
    failed: state?.failed,
    saved: state?.saved,
    pending: state?.pending,
    reload: () => {
      set(null);
      retry((n) => n + 1);
    },
  };
}
// Only animate menu content. The board and its timers are never delayed.
export function GameMenu({ reduced, children }) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let alive = true;
    function finish() {
      alive = false;
      opacity.stopAnimation();
      opacity.setValue(1);
    }
    if (reduced) return;
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => {
      if (v) finish();
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (!alive || v) return;
        opacity.setValue(0.65);
        Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
      })
      .catch(() => {});
    return () => {
      alive = false;
      sub.remove();
      opacity.stopAnimation();
    };
  }, [opacity, reduced]);
  return <Animated.View style={{ opacity, gap: 12 }}>{children}</Animated.View>;
}
export function GameControls({ options, current }) {
  const { light } = useTheme();
  const { value, ready, toggle } = options;
  return (
    <View accessibilityLabel="Spieleinstellungen">
      <Text accessibilityRole="header" style={{ ...small, fontWeight: "600", fontSize: 14 }}>
        Darstellung &amp; Hilfen
      </Text>
      {[
        ["showHints", "Steuerungshinweise", "Optionale Bedienungshinweise im Spiel anzeigen."],
        [
          "reduceMenuMotion",
          "Menübewegungen reduzieren",
          "Weniger Animationen und Übergänge in Menüs. Spieltempo bleibt gleich.",
        ],
      ].map(([key, title, description], i) => (
        <Pressable
          key={key}
          accessibilityRole="switch"
          accessibilityState={{ checked: value[key], disabled: !ready }}
          accessibilityLabel={title}
          accessibilityHint={description}
          disabled={!ready}
          onPress={() => {
            if (current()) toggle(key);
          }}
          style={{
            ...row,
            minHeight: 64,
            paddingVertical: 10,
            borderTopWidth: i,
            borderTopColor: light ? "#e6e6e6" : "#262626",
          }}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={label}>{title}</Text>
            <Text style={small}>{description}</Text>
          </View>
          <View
            originalColors
            style={{
              width: 44,
              height: 24,
              borderRadius: 12,
              padding: 2,
              alignItems: value[key] ? "flex-end" : "flex-start",
              backgroundColor: value[key]
                ? light
                  ? "#24556d"
                  : "#a4dfff"
                : light
                  ? "#aaa"
                  : "#555",
              opacity: ready ? 1 : 0.5,
            }}
          >
            <View
              originalColors
              style={{
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: value[key] && !light ? "#101010" : "white",
              }}
            />
          </View>
        </Pressable>
      ))}
      <Text accessibilityLiveRegion="polite" style={{ ...small, marginTop: 8 }}>
        {options.failed
          ? "Einstellungen nicht verfügbar. Prüfe den lokalen Speicher und versuche es erneut."
          : !ready
            ? "Einstellungen werden geladen …"
            : options.pending
              ? "Wird gespeichert …"
              : options.saved
                ? "Auf diesem Gerät gespeichert."
                : "Gilt für dieses Spiel und dein Konto auf diesem Gerät."}
      </Text>
      {options.failed && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (current()) options.reload();
          }}
          style={{ justifyContent: "center", minHeight: 44 }}
        >
          <Text style={label}>Erneut versuchen</Text>
        </Pressable>
      )}
    </View>
  );
}
function Detail({ entry, uid, current }) {
  const options = useGameOptions(uid, entry.game);
  return <GameControls options={options} current={current} />;
}
export function NativeGameSettings({ uid, current, close }) {
  const [entry, select] = useState(null);
  const { width } = useWindowDimensions();
  const { light } = useTheme();
  const back = () => {
    if (current()) {
      if (entry) select(null);
      else close();
    }
  };
  return (
    <Modal visible animationType="none" onRequestClose={back}>
      <SafeAreaView originalColors style={{ flex: 1, backgroundColor: light ? "#fff" : "#000" }}>
        <ScrollView
          key={entry?.game ?? "games"}
          contentContainerStyle={{
            paddingHorizontal: width >= 1024 ? 40 : 16,
            paddingTop: 16,
            paddingBottom: 112,
          }}
        >
          <View style={{ ...row, gap: 12, marginBottom: 20 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={entry ? "Zurück zu Spielen" : "Zurück zu Apps"}
              onPress={back}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "#191919",
              }}
            >
              <Tint icon={ArrowLeft} size={20} color="#fff" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ ...label, fontSize: 20 }}>
                {entry?.title ?? "Spiele"}
              </Text>
              {!entry && <Text style={small}>Darstellung und Steuerungshinweise</Text>}
            </View>
          </View>
          {entry ? (
            <Detail key={entry.game} entry={entry} uid={uid} current={current} />
          ) : (
            games.map((g) => (
              <Pressable
                key={g.game}
                accessibilityRole="button"
                accessibilityLabel={g.title + " öffnen"}
                onPress={() => {
                  if (current()) select(g);
                }}
                style={{ ...row, minHeight: 64, paddingVertical: 10 }}
              >
                <Illustration id={g.game} color={light ? "#151515" : "#fafafa"} size={32} />
                <Text style={{ ...label, flex: 1, fontSize: 16 }}>{g.title}</Text>
                <Tint icon={Next} size={16} color="#aaa" />
              </Pressable>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
