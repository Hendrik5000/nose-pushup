import * as Themed from "./Theme";
import { VoiceIsland, Transcript } from "./VoiceDisplay";
import { useNativeMiraLiveStatus } from "./NativeMiraLiveStatus";
import { randomUUID } from "expo-crypto";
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
  Platform,
  AccessibilityInfo,
} from "react-native";
import {
  ExpoSpeechRecognitionModule as Voice,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { LinearGradient } from "expo-linear-gradient";
import { MiraMark } from "./Art";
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
function MiraVoiceMark({ size, phase, beat }) {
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
      <MiraMark size={size} />
    </Animated.View>
  );
}
export function Conversation({
  audio,
  send,
  cancel,
  close,
  small,
  minimize,
  restore,
  controls,
  report,
}) {
  const { width, height } = useWindowDimensions();
  const [phase, set] = useState("connecting"),
    [error, fail] = useState(""),
    [heard, hear] = useState(""),
    [lines, add] = useState([]),
    [said, mark] = useState(null),
    [text, toggle] = useState(true),
    [beat, pulse] = useState(0),
    [alternativeService, offerService] = useState(null);
  const state = useRef("connecting"),
    ticket = useRef(0),
    latest = useRef(send),
    timer = useRef(),
    permissionPrompt = useRef(null),
    pendingForeground = useRef(null),
    recognitionAttempt = useRef(null),
    silentRetries = useRef(0),
    selectedService = useRef(null),
    liveStatusIdentity = useRef({ audio: null, key: null });
  latest.current = send;
  const liveOwnerCurrent = audio?.current?.() === true;
  if (liveOwnerCurrent && liveStatusIdentity.current.audio !== audio) {
    liveStatusIdentity.current = { audio, key: randomUUID() };
  }
  // Keep the notification controller mounted while switching between the
  // full-screen conversation and in-app compact Live island. Identity is
  // random per exclusive lease, never an account identifier or transcript.
  const { control: nowBarControl } = useNativeMiraLiveStatus({
    sessionKey: liveOwnerCurrent ? liveStatusIdentity.current.key : null,
    phase,
    paused: phase === "idle" || phase === "error",
  });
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
    recognitionAttempt.current = null;
    permissionPrompt.current = null;
    pendingForeground.current = null;
    change(message ? "error" : "idle");
    fail(message);
    offerService(null);
    hear("");
    // Also abort a recognizer finishing its last result; a stopped Live lease
    // must not leave the platform microphone active.
    if (audio.owns()) Voice.abort();
    cancel();
    void audio.stop();
  }
  const attemptCurrent = (id) => id === ticket.current && audio.current();
  function availableGoogleService() {
    if (Platform?.OS !== "android") return null;
    try {
      const installed = Voice.getSpeechRecognitionServices?.() ?? [];
      const currentService =
        selectedService.current ?? Voice.getDefaultRecognitionService?.()?.packageName;
      return (
        ["com.google.android.tts", "com.google.android.googlequicksearchbox"].find(
          (name) => name !== currentService && installed.includes(name),
        ) ?? null
      );
    } catch {
      return null;
    }
  }
  function stopWithServiceOption(message) {
    stop(message);
    // Trying a different system provider may change where audio is processed.
    // Offer it visibly, but never choose it or start its microphone automatically.
    if (audio.current() && AppState.currentState === "active")
      offerService(availableGoogleService());
  }
  function openMicrophone(id) {
    if (!attemptCurrent(id) || AppState.currentState !== "active") return;
    if (recognitionAttempt.current !== null) return;
    clearTimeout(timer.current);
    pendingForeground.current = null;
    try {
      if (!selectedService.current && Voice.isRecognitionAvailable?.() === false)
        return stopWithServiceOption(
          "Android-Spracherkennung ist nicht verfügbar. Prüfe deinen Sprachdienst.",
        );
      recognitionAttempt.current = id;
      timer.current = setTimeout(() => {
        if (attemptCurrent(id) && state.current === "connecting")
          stopWithServiceOption(
            "Die Spracherkennung hat nicht gestartet. Tippe auf das Mikrofon, um es erneut zu versuchen.",
          );
      }, 10000);
      Voice.start({
        lang: "de-DE",
        interimResults: true,
        continuous: false,
        ...(selectedService.current
          ? { androidRecognitionServicePackage: selectedService.current }
          : {}),
      });
    } catch {
      if (attemptCurrent(id)) stopWithServiceOption("Spracherkennung nicht verfügbar.");
    }
  }
  async function start(retry = false) {
    if (!audio.current() || AppState.currentState !== "active") return;
    if (
      recognitionAttempt.current !== null ||
      permissionPrompt.current !== null ||
      pendingForeground.current !== null
    )
      return;
    clearTimeout(timer.current);
    if (!retry) silentRetries.current = 0;
    const id = ++ticket.current;
    change("connecting");
    fail("");
    offerService(null);
    try {
      const stopped = await audio.stop();
      if (!attemptCurrent(id)) return;
      if (!stopped) return stop("Sprachausgabe konnte nicht beendet werden.");
      if (AppState.currentState !== "active") return stop();
      // A previously granted Android permission does not need another OS dialog.
      let permission = await Voice.getPermissionsAsync();
      let askedPermission = false;
      if (!attemptCurrent(id)) return;
      if (!permission.granted && permission.canAskAgain !== false) {
        if (AppState.currentState !== "active") return stop();
        permissionPrompt.current = id;
        askedPermission = true;
        permission = await Voice.requestPermissionsAsync();
        if (!attemptCurrent(id)) return;
        permissionPrompt.current = null;
      }
      if (!permission.granted)
        return stop("Mikrofonzugriff erforderlich. Prüfe die Alo-Berechtigungen in Android.");
      if (AppState.currentState === "active") return openMicrophone(id);
      if (!askedPermission) return stop();
      // The OS permission dialog can pause the activity briefly. Do not start
      // recording until foreground returns; never resume after a normal mute/background.
      pendingForeground.current = id;
      timer.current = setTimeout(() => {
        if (attemptCurrent(id) && pendingForeground.current === id)
          stop("Mikrofon bereit. Tippe nach der Rückkehr erneut darauf.");
      }, 8000);
    } catch {
      if (attemptCurrent(id)) stop("Spracherkennung nicht verfügbar.");
    }
  }
  function again(id, retry = false) {
    if (attemptCurrent(id) && AppState.currentState === "active") {
      clearTimeout(timer.current);
      change("connecting");
      timer.current = setTimeout(
        () => {
          if (attemptCurrent(id) && AppState.currentState === "active") void start(retry);
        },
        retry ? 600 : 300,
      );
    }
  }
  function retrySilence() {
    recognitionAttempt.current = null;
    clearTimeout(timer.current);
    hear("");
    if (AppState.currentState !== "active") return stop();
    if (silentRetries.current >= 2)
      return stopWithServiceOption(
        "Keine Sprache erkannt. Tippe auf das Mikrofon, um weiterzusprechen.",
      );
    silentRetries.current++;
    again(ticket.current, true);
  }
  useEffect(() => {
    const listener = AppState.addEventListener("change", (s) => {
      if (s !== "active") {
        // Only a permission dialog may temporarily interrupt this exact,
        // foreground-initiated attempt. No recognizer is active in that state.
        if (permissionPrompt.current === ticket.current && state.current === "connecting") return;
        if (pendingForeground.current === ticket.current && state.current === "connecting") return;
        stop();
      } else if (pendingForeground.current === ticket.current) {
        openMicrophone(ticket.current);
      }
    });
    void start();
    return () => {
      listener.remove();
      ticket.current++;
      state.current = "idle";
      clearTimeout(timer.current);
      permissionPrompt.current = null;
      pendingForeground.current = null;
      recognitionAttempt.current = null;
      if (audio.owns()) Voice.abort();
      cancel();
      void audio.stop();
    };
  }, []);
  useSpeechRecognitionEvent("start", () => {
    if (
      attemptCurrent(ticket.current) &&
      recognitionAttempt.current === ticket.current &&
      state.current === "connecting" &&
      AppState.currentState === "active"
    ) {
      clearTimeout(timer.current);
      change("listening");
    }
  });
  useSpeechRecognitionEvent("end", () => {
    if (
      attemptCurrent(ticket.current) &&
      recognitionAttempt.current === ticket.current &&
      ["listening", "connecting"].includes(state.current)
    )
      retrySilence();
  });
  useSpeechRecognitionEvent("error", (e) => {
    if (
      !attemptCurrent(ticket.current) ||
      recognitionAttempt.current !== ticket.current ||
      !["listening", "connecting"].includes(state.current) ||
      e.error === "aborted"
    )
      return;
    if (e.error === "no-speech" || e.error === "speech-timeout") return retrySilence();
    const messages = {
      "not-allowed": "Mikrofonzugriff blockiert. Prüfe Alo und den Android-Mikrofonzugriff.",
      "audio-capture":
        "Android konnte das Mikrofon nicht aufnehmen. Prüfe den Mikrofonzugriff und andere aktive Apps.",
      "service-not-allowed":
        "Android-Spracherkennung ist nicht verfügbar. Prüfe deinen Sprachdienst.",
      "language-not-supported": "Der Sprachdienst unterstützt Deutsch derzeit nicht.",
      network: "Die Verbindung zum Android-Sprachdienst ist fehlgeschlagen.",
      busy: "Der Sprachdienst ist noch beschäftigt. Tippe erneut auf das Mikrofon.",
    };
    const message = Object.hasOwn(messages, e.error)
      ? messages[e.error]
      : "Spracherkennung nicht verfügbar.";
    if (["service-not-allowed", "language-not-supported", "client", "unknown"].includes(e.error))
      return stopWithServiceOption(message);
    stop(message);
  });
  useSpeechRecognitionEvent("result", async (e) => {
    if (
      !attemptCurrent(ticket.current) ||
      recognitionAttempt.current !== ticket.current ||
      state.current !== "listening" ||
      AppState.currentState !== "active"
    )
      return;
    const q = e.results[0]?.transcript?.trim();
    if (!q) return;
    silentRetries.current = 0;
    pulse((n) => n + 1);
    hear(q);
    if (!e.isFinal) return;
    const id = ticket.current;
    change("thinking");
    recognitionAttempt.current = null;
    clearTimeout(timer.current);
    hear("");
    add((a) => [...a, { who: "Du", value: q }]);
    Voice.stop();
    try {
      const value = await latest.current(q);
      if (ticket.current !== id || !audio.current()) return;
      if (!value) return stop("Keine Antwort erhalten.");
      add((a) => [...a, { who: "Mira", value }]);
      change("speaking");
      const chunks = value.match(/[\s\S]{1,3000}(?:\s|$)|[\s\S]{1,3000}/g);
      let offset = 0;
      function speak() {
        if (ticket.current !== id || !audio.current()) return;
        const part = chunks.shift();
        if (!part) return again(id);
        const start = offset;
        offset += part.length;
        void audio.speak(part, {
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
          <MiraVoiceMark phase={phase} size={size} beat={beat} />
          <Text
            accessibilityLiveRegion="polite"
            style={{ ...ink, textAlign: "center", fontSize: 16 }}
          >
            {phase === "listening" && !lines.length
              ? "Ich höre zu. Sprich einfach los."
              : states[phase]}
          </Text>
          {!!error && <Text style={{ color: "#ffbdbd", textAlign: "center" }}>{error}</Text>}
          {!active && alternativeService && (
            <View style={{ alignItems: "center", gap: 8, maxWidth: 340 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Google-Sprachdienst ausprobieren"
                onPress={() => {
                  if (
                    !audio.current() ||
                    state.current !== "error" ||
                    availableGoogleService() !== alternativeService
                  )
                    return;
                  selectedService.current = alternativeService;
                  offerService(null);
                  void start();
                }}
                style={{
                  padding: 14,
                  minHeight: 48,
                  borderRadius: 24,
                  backgroundColor: "#ffffff20",
                }}
              >
                <Text style={{ ...ink, fontWeight: "600", textAlign: "center" }}>
                  Google-Sprachdienst ausprobieren
                </Text>
              </Pressable>
              <Text style={{ ...ink, color: "#c5c6cf", textAlign: "center", fontSize: 12 }}>
                Optional nutzt Android den installierten Google-Sprachdienst. Audio kann dabei vom
                System-Sprachdienst verarbeitet werden.
              </Text>
            </View>
          )}
        </View>
        {visible && (
          <Transcript lines={lines} heard={heard} said={said} thinking={phase === "thinking"} />
        )}
        {nowBarControl}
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
