import * as Themed from "./Theme";
import { VoiceIsland, Transcript } from "./VoiceDisplay";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  View,
  ScrollView,
  Text,
  Pressable,
  Modal,
  NativeModules,
  Alert,
  useWindowDimensions,
  AppState,
  AccessibilityInfo,
} from "react-native";
import {
  ExpoSpeechRecognitionModule as Voice,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import * as Speech from "expo-speech";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import File from "lucide-react-native/icons/file-plus-2";
import Chevron from "lucide-react-native/icons/chevron-down";
import Mic from "lucide-react-native/icons/mic";
import Off from "lucide-react-native/icons/mic-off";
import Close from "lucide-react-native/icons/x";
import Captions from "lucide-react-native/icons/captions";
import Square from "lucide-react-native/icons/square";
import { SUPER_TOOLS } from "./Tools";
const row = { flexDirection: "row", alignItems: "center", gap: 10 };
const ink = { color: "#fafafa", fontSize: 14 };
const option = {
  ...row,
  minHeight: 44,
  paddingVertical: 8,
  paddingHorizontal: 10,
  borderRadius: 10,
};
export function Picker({ close, insert, anchor }) {
  const { width, height } = useWindowDimensions();
  const [tools, show] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function pick() {
    try {
      const text = await NativeModules.AloTextPicker.pick();
      if (!mounted.current || !text) return;
      if (text.length > 6000)
        return Alert.alert("Text zu lang", "Bitte eine Datei mit maximal 6.000 Zeichen auswählen.");
      Alert.alert(
        "Text in den Entwurf einfügen?",
        text.slice(0, 200) +
          (text.length > 200 ? "…" : "") +
          "\n\nErst beim Senden wird der Text an Mira übermittelt.",
        [
          { text: "Abbrechen" },
          {
            text: "Einfügen",
            onPress: () => {
              if (mounted.current) insert(text);
            },
          },
        ],
      );
    } catch {
      if (mounted.current)
        Alert.alert("Datei nicht lesbar", "Bitte eine UTF-8-Textdatei bis 128 KB wählen.");
    }
  }
  const w = Math.min(280, width - 42);
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <Themed.Pressable style={{ flex: 1 }} accessibilityLabel="Schließen" onPress={close} />
      <Themed.ScrollView
        accessibilityLabel="Mira-Eingabeoptionen"
        style={{
          position: "absolute",
          left: Math.min(anchor.x, width - w - 12),
          bottom: Math.max(8, height - anchor.y + 8),
          width: w,
          maxHeight: Math.max(60, Math.min(anchor.y - 18, height * 0.6, 360)),
          backgroundColor: "#191919",
          borderRadius: 16,
          borderWidth: 1,
          borderColor: "#353535",
          elevation: 10,
        }}
        contentContainerStyle={{ padding: 6 }}
      >
        <Themed.Pressable style={option} onPress={pick}>
          <Themed.Tint icon={File} color="white" size={20} />
          <Themed.Text style={ink}>Dateien vom Gerät</Themed.Text>
        </Themed.Pressable>
        <Themed.Text
          style={{ color: "#aaa", fontSize: 12, paddingHorizontal: 10, paddingBottom: 8 }}
        >
          TXT, MD, JSON, CSV oder TSV als Text einfügen
        </Themed.Text>
        <Themed.Pressable
          accessibilityState={{ expanded: tools }}
          onPress={() => show(!tools)}
          style={{ ...option, borderTopWidth: 1, borderColor: "#373737", paddingHorizontal: 8 }}
        >
          <Themed.Text style={{ ...ink, fontSize: 13 }}>Werkzeuge</Themed.Text>
          <Themed.View
            style={{
              ...row,
              flex: 1,
              justifyContent: "space-between",
              paddingHorizontal: 10,
              minHeight: 44,
              borderRadius: 10,
              backgroundColor: "#282828",
            }}
          >
            <Themed.Text style={ink}>Auswählen</Themed.Text>
            <Themed.Tint icon={Chevron} color="white" size={16} />
          </Themed.View>
        </Themed.Pressable>
        {tools &&
          SUPER_TOOLS.map((t) => (
            <Themed.Pressable key={t.id} style={option} onPress={() => insert(t.prompt)}>
              <Themed.Text style={ink}>{t.label}</Themed.Text>
            </Themed.Pressable>
          ))}
      </Themed.ScrollView>
    </Modal>
  );
}
export function Fold({ away, children }) {
  const value = useRef(new Animated.Value(away ? 0 : 1)).current;
  useEffect(() => {
    const a = Animated.timing(value, {
      toValue: away ? 0 : 1,
      duration: 190,
      useNativeDriver: false,
    });
    a.start();
    return () => a.stop();
  }, [away]);
  return (
    <Animated.View
      pointerEvents={away ? "none" : "auto"}
      importantForAccessibility={away ? "no-hide-descendants" : "auto"}
      style={{
        width: value.interpolate({ inputRange: [0, 1], outputRange: [0, 45] }),
        opacity: value,
        overflow: "hidden",
        transform: [{ scale: value }],
      }}
    >
      {children}
    </Animated.View>
  );
}
const states = {
  connecting: "Mikrofon wird verbunden …",
  listening: "Ich höre zu.",
  thinking: "Mira denkt nach …",
  speaking: "Mira spricht. Du kannst sie unterbrechen.",
  idle: "Das Mikrofon ist aus.",
  error: "Das Gespräch ist angehalten.",
};
function Orb({ size, phase, beat }) {
  const scale = useRef(new Animated.Value(1)).current;
  const inactive = ["idle", "error"].includes(phase);
  useEffect(() => {
    if (!beat) return;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!live || reduced) return;
      const duration = phase === "speaking" ? 130 : 170;
      Animated.sequence(
        [1.08, 1].map((toValue) =>
          Animated.timing(scale, { toValue, duration, useNativeDriver: true }),
        ),
      ).start();
    });
    return () => {
      live = false;
      scale.stopAnimation();
      scale.setValue(1);
    };
  }, [beat, phase]);
  return (
    <Animated.View
      style={{ width: size, height: size, opacity: inactive ? 0.75 : 1, transform: [{ scale }] }}
    >
      <LinearGradient
        colors={["#75d9dc", "#8baff9", "#aa89ee"]}
        start={{ x: 0, y: 0.15 }}
        end={{ x: 1, y: 0.8 }}
        style={{
          flex: 1,
          borderRadius: size * 0.43,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <View
          style={{
            ...row,
            width: "34%",
            height: "27%",
            justifyContent: "space-between",
            transform: [
              { translateY: phase === "thinking" ? -size * 0.09 : 0 },
              { scaleY: inactive ? 0.14 : phase === "speaking" ? 0.84 : 1 },
            ],
          }}
        >
          {[0, 1].map((i) => (
            <View
              key={i}
              style={{ width: "32%", height: "100%", backgroundColor: "white", borderRadius: 99 }}
            />
          ))}
        </View>
      </LinearGradient>
      <Svg
        width={size * 0.27}
        height={size * 0.27}
        style={{ position: "absolute", top: -size * 0.07, right: -size * 0.07 }}
        viewBox="0 0 24 24"
      >
        <Path
          fill="#bd9eff"
          d="M12 0c1.3 7.3 4.7 10.7 12 12-7.3 1.3-10.7 4.7-12 12-1.3-7.3-4.7-10.7-12-12 7.3-1.3 10.7-4.7 12-12Z"
        />
      </Svg>
    </Animated.View>
  );
}
export function Conversation({ send, cancel, close, small, minimize, restore, controls, report }) {
  const { width, height } = useWindowDimensions();
  const [phase, set] = useState("connecting"),
    [error, fail] = useState(""),
    [heard, hear] = useState(""),
    [lines, add] = useState([]),
    [said, mark] = useState(null),
    [text, toggle] = useState(true),
    [beat, pulse] = useState(0);
  const state = useRef("connecting"),
    ticket = useRef(0),
    latest = useRef(send),
    timer = useRef();
  latest.current = send;
  useEffect(() => {
    report?.(phase);
  }, [phase, report]);
  function change(next) {
    if (next !== "speaking") mark(null);
    state.current = next;
    set(next);
  }
  function stop(message = "") {
    ticket.current++;
    clearTimeout(timer.current);
    change(message ? "error" : "idle");
    fail(message);
    hear("");
    Voice.abort();
    cancel();
    Speech.stop();
  }
  async function start() {
    const id = ++ticket.current;
    change("connecting");
    fail("");
    try {
      const permission = await Voice.requestPermissionsAsync();
      if (id !== ticket.current) return;
      if (!permission.granted) return stop("Mikrofonzugriff erforderlich.");
      if (AppState.currentState !== "active") return stop();
      Voice.start({ lang: "de-DE", interimResults: true, continuous: false });
      timer.current = setTimeout(() => {
        if (state.current === "connecting") stop("Mikrofon nicht verfügbar.");
      }, 10000);
    } catch {
      if (id === ticket.current) stop("Spracherkennung nicht verfügbar.");
    }
  }
  function again(id) {
    if (id === ticket.current) {
      change("connecting");
      timer.current = setTimeout(() => {
        if (id === ticket.current) start();
      }, 300);
    }
  }
  useEffect(() => {
    const listener = AppState.addEventListener("change", (s) => {
      if (s !== "active") stop();
    });
    start();
    return () => {
      listener.remove();
      ticket.current++;
      state.current = "idle";
      clearTimeout(timer.current);
      Voice.abort();
      cancel();
      Speech.stop();
    };
  }, []);
  useSpeechRecognitionEvent("start", () => {
    if (state.current === "connecting") {
      clearTimeout(timer.current);
      change("listening");
    }
  });
  useSpeechRecognitionEvent("end", () => {
    if (state.current === "listening") stop();
  });
  useSpeechRecognitionEvent("error", (e) => {
    if (["listening", "connecting"].includes(state.current) && e.error !== "aborted")
      stop(e.error === "no-speech" ? "" : "Spracherkennung nicht verfügbar.");
  });
  useSpeechRecognitionEvent("result", async (e) => {
    if (state.current !== "listening") return;
    const q = e.results[0]?.transcript?.trim();
    if (!q) return;
    pulse((n) => n + 1);
    hear(q);
    if (!e.isFinal) return;
    const id = ticket.current;
    change("thinking");
    hear("");
    add((a) => [...a, { who: "Du", value: q }]);
    Voice.stop();
    try {
      const value = await latest.current(q);
      if (ticket.current !== id) return;
      if (!value) return stop("Keine Antwort erhalten.");
      add((a) => [...a, { who: "Mira", value }]);
      change("speaking");
      const chunks = value.match(/[\s\S]{1,3000}(?:\s|$)|[\s\S]{1,3000}/g);
      let offset = 0;
      function speak() {
        if (ticket.current !== id) return;
        const part = chunks.shift();
        if (!part) return again(id);
        const start = offset;
        offset += part.length;
        Speech.speak(part, {
          language: "de-DE",
          onBoundary: (event) => {
            if (ticket.current !== id) return;
            if (Number.isFinite(event?.charIndex)) mark(start + event.charIndex);
            pulse((n) => n + 1);
          },
          onDone: speak,
          onError: () => {
            if (ticket.current === id) stop("Vorlesen nicht verfügbar.");
          },
        });
      }
      speak();
    } catch (e) {
      if (ticket.current === id) stop(e.message || "Mira ist nicht erreichbar.");
    }
  });
  const active = !["idle", "error"].includes(phase),
    speaking = phase === "speaking",
    visible = text && !!(heard || lines.length);
  const size = visible
    ? Math.min(width * 0.3, height * 0.17, 144)
    : Math.min(width * 0.58, height * 0.34, 304);
  function action() {
    if (!active) return start();
    stop();
    if (speaking) again(ticket.current);
  }
  function end() {
    stop();
    close();
  }
  if (small) return <VoiceIsland controls={controls} phase={phase} restore={restore} end={end} />;
  return (
    <Modal animationType="fade" onRequestClose={end}>
      <LinearGradient
        colors={["#101526", "#202944", "#08090e", "#151727"]}
        style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 24 }}
      >
        <Pressable
          onPress={minimize}
          accessibilityRole="button"
          accessibilityLabel="Gespräch verkleinern und weiter sprechen"
          style={{
            position: "absolute",
            zIndex: 2,
            left: 16,
            top: 16,
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#ffffff1a",
          }}
        >
          <Chevron color="white" size={22} />
        </Pressable>
        <View
          style={{
            flex: visible ? 0 : 1,
            alignItems: "center",
            justifyContent: "center",
            gap: 20,
            paddingTop: 14,
          }}
        >
          <Orb phase={phase} size={size} beat={beat} />
          <Text
            accessibilityLiveRegion="polite"
            style={{ ...ink, textAlign: "center", fontSize: 16 }}
          >
            {phase === "listening" && !lines.length
              ? "Ich höre zu. Sprich einfach los."
              : states[phase]}
          </Text>
          {!!error && <Text style={{ color: "#ffbdbd", textAlign: "center" }}>{error}</Text>}
        </View>
        {visible && (
          <Transcript lines={lines} heard={heard} said={said} thinking={phase === "thinking"} />
        )}
        <View style={{ ...row, justifyContent: "center", gap: 24, paddingTop: 16 }}>
          {[
            [Captions, "Transkript", () => toggle(!text), text],
            [
              speaking ? Square : active ? Mic : Off,
              speaking
                ? "Mira unterbrechen und weiter zuhören"
                : active
                  ? "Sprachgespräch beenden und Mikrofon ausschalten"
                  : "Sprachgespräch mit Mira starten",
              action,
              active,
            ],
            [Close, "Zum Mira-Chat zurückkehren", end, false],
          ].map(([Icon, label, press, on], i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={press}
              style={{
                width: i === 1 ? 76 : 56,
                height: i === 1 ? 76 : 56,
                borderRadius: 50,
                backgroundColor: on ? (i === 1 ? "white" : "#afb0b3") : "#ffffff1a",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon color={on ? "#08090e" : "white"} size={i === 1 ? 28 : 22} />
            </Pressable>
          ))}
        </View>
      </LinearGradient>
    </Modal>
  );
}
