import { NativeWork } from "./NativeWork";
import { muscleExerciseIntent } from "./native-muscles";
import { useLocal } from "./MarketBlocks";
import { groupNexusDays } from "./nexus-groups";
import { nexusDayName } from "./nexus-date";
import { Marketplace } from "./Marketplace";
import { View, Text, Pressable, TextInput, ScrollView, SafeAreaView, Tint, Theme } from "./Theme";
import { Control, useControl } from "./Control";
import { labels as voiceLabels } from "./VoiceDisplay";
import { Conversation, Fold, Picker } from "./Composer";
import { askMira } from "./mira-request";
import { runNativeMiraTurn, nativeMiraTurnMessages } from "./mira-local-turn";
import { nativeDailyStore } from "./native-daily-store";
import { runNativeMiraDailyAction } from "./native-mira-daily-action";
import {
  NativeMiraLocalBadge,
  NativeMiraTrainingCard,
  NativeMiraLocalExamples,
  NativeMiraLocalMetricCard,
  NativeMiraLocalRecipeCard,
} from "./NativeMiraLocalTools";
import { NativeMiraSettings, NativeMiraSettingsHeader } from "./NativeMiraSettings";
import { createNativeMiraPreferenceGateway } from "./mira-native-model";
import { createMiraChatTitle } from "./mira-chat-title";
import { Health, NativeHealthSettings } from "./Health";
import { NativeAlarm } from "./NativeAlarm";
import { isValidAlarmTime } from "./alarm-time";
import { Inbox } from "./Inbox";
import { News } from "./News";
import { NativeMiraSeasonHeader } from "./NativeMiraSeasonHeader";
import { NexusInbox } from "./NexusInbox";
import { MorePages, morePages } from "./MorePages";
import { Bubble } from "./Nexus";
import { target, writable, inboxWithPreviews, transcript, deliver } from "./nexus-data";
import { randomUUID } from "expo-crypto";
import { Programs } from "./Program";
import { getProfileSettingsCategory } from "./profile-settings";
import { Account, NativeSettingsHeader } from "./Preferences";
import * as vault from "expo-secure-store";
import { createNativeMiraActivityStore } from "./native-mira-activity";
import { createNativeTempoAccount } from "./native-mira-tempo-account";
import { useChats, ChatHistory, Sidebar, QuickTools, CloudHistory } from "./Mira";
import { createSpotlightAccountScope } from "./spotlight-scope";
import {
  createLauncherRouteReceiver,
  launcherIntentCurrent,
  launcherNavigationMode,
} from "./native-launcher-route";
import { subscribeLauncherLinks } from "./native-launcher-linking";
import { createIncomingShareReceiver } from "./native-incoming-share";
import { nativeIncomingShareBridge } from "./native-incoming-share-bridge";
import { NativeShareReview } from "./NativeShareReview";
import { prepareSpotlightMiraDraft } from "./spotlight-mira-draft";
import { preparePromptMiraDraft } from "./native-prompt-shelf";
import {
  composerKeyboardAvoidanceEnabled,
  observeAndroidKeyboardVisibility,
} from "./composer-keyboard";
import {
  createMascotAccountPreference,
  readMascotDevicePreferences,
} from "./mira-mascot-preference";
import { Explore, pages } from "./Explore";
import { NativeExerciseLibrary, TrainingTabs, checkExerciseStages } from "./NativeExerciseLibrary";
import { NativeToolsApp, NativeWorkspaceTabs } from "./NativeToolsApp";
import { nativeCaliPath } from "./native-exercise-library";
import { Library, LibraryGlow, useDock, Dock } from "./Library";
import { NativeTrainingOverview, NativeTrainingOverviewHeader } from "./NativeTrainingOverview";
import React, { useEffect, useLayoutEffect, useState, useRef } from "react";
import { registerRootComponent } from "expo";
import {
  StatusBar,
  AppState,
  BackHandler,
  Alert,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import * as Browser from "expo-web-browser";
import {
  ExpoSpeechRecognitionModule as Voice,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import * as Speech from "expo-speech";
import PanelLeft from "lucide-react-native/icons/panel-left";
import UserRound from "lucide-react-native/icons/user-round";
import Settings2 from "lucide-react-native/icons/settings-2";
import Plus from "lucide-react-native/icons/plus";
import Mic from "lucide-react-native/icons/mic";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import AudioLines from "lucide-react-native/icons/audio-lines";

import ArrowLeft from "lucide-react-native/icons/arrow-left";

import { Answer, Question } from "./Answer";
import { NativeMiraAnswerActions } from "./NativeMiraAnswerActions";
import { NativeMiraFollowupTools } from "./NativeMiraFollowupTools";
import { nativeMiraFollowupSnapshot, chooseNativeMiraFollowup } from "./native-mira-followups";
import { createMiraSpeechCoordinator } from "./mira-answer-reader";
import {
  createNativeMiraVoiceStorage,
  DEFAULT_NATIVE_MIRA_VOICE,
} from "./native-mira-voice-choice";
import Square from "lucide-react-native/icons/square";
import { Horizon } from "./Horizon";
import { MiraMark } from "./Art";
import { db } from "./client";
const miraSpeech = createMiraSpeechCoordinator(Speech);
const row = { flexDirection: "row", alignItems: "center", gap: 12 };
const card = { padding: 16, borderRadius: 22, backgroundColor: "#191a20", marginVertical: 5 };
const blue = "#badcff";
function T({ children, size = 16, color = "white", bold = false }) {
  return (
    <Text style={{ fontSize: size, color, fontWeight: bold ? "700" : "400" }}>{children}</Text>
  );
}
function Btn({ children, onPress, disabled }) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ ...card, opacity: pressed || disabled ? 0.5 : 1 })}
    >
      <T color={blue}>{children}</T>
    </Pressable>
  );
}
function Icon({ I, label, onPress, color = "white", bg = "transparent", size = 20 }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={{
        width: 45,
        height: 45,
        borderRadius: 24,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Tint icon={I} size={size} color={color} strokeWidth={1.8} />
    </Pressable>
  );
}
import { Welcome } from "./Welcome";
import { MIRA_MASCOTS } from "./SoftPets";
function Login() {
  const [email, E] = useState(""),
    [password, P] = useState(""),
    [busy, B] = useState(false);
  async function login(mode, name) {
    if (mode === "signUp" && !name) return Alert.alert("Bitte gib einen Anzeigenamen ein.");
    if (mode === "signUp" && (password.length < 6 || password.length > 72))
      return Alert.alert("Bitte 6 bis 72 Zeichen als Passwort eingeben.");
    B(true);
    try {
      if (mode === "Google") {
        const redirectTo = "app.lovable.nosypushup://auth/callback";
        const { data, error } = await db.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo, skipBrowserRedirect: true },
        });
        if (error) throw error;
        const res = await Browser.openAuthSessionAsync(data.url, redirectTo);
        if (res.type !== "success") return;
        const url = new URL(res.url);
        if (
          url.protocol + "//" + url.host + url.pathname !== redirectTo ||
          !url.searchParams.get("code")
        )
          throw Error();
        const result = await db.auth.exchangeCodeForSession(url.searchParams.get("code"));
        if (result.error) throw result.error;
      } else {
        const { data, error } = await db.auth[mode]({
          email: email.trim(),
          password,
          ...(mode === "signUp" ? { options: { data: { display_name: name } } } : {}),
        });
        if (error) throw error;
        if (!data.session) Alert.alert("Bitte bestätige deine E-Mail-Adresse.");
      }
    } catch {
      Alert.alert("Anmeldung fehlgeschlagen", "Prüfe deine Angaben und die Internetverbindung.");
    } finally {
      B(false);
      P("");
    }
  }
  return <Welcome {...{ login, email, password, E, P, busy }} />;
}
const miraActivityStore = createNativeMiraActivityStore(vault);

function Shell({
  uid,
  spotlightAccount,
  accountContact,
  registeredAccount,
  launcherIntent,
  incomingShare,
  sharePending,
  shareDone,
}) {
  const [stack, S] = useState(["Mira"]),
    page = stack.at(-1),
    [peer, C] = useState(null),
    [profile, F] = useState({}),
    [items, D] = useState([]),
    [state, L] = useState(""),
    [refresh, R] = useState(0);
  const [section, setSection] = useState(null);
  const [caliPath, setCaliPath] = useState(null);
  const [settingsQuery, setSettingsQuery] = useState("");
  const detail = page === "Einstellungen" ? getProfileSettingsCategory(section) : null;
  const dock = useDock(uid, page);
  const [marks, saveMarks, marksReady] = useLocal(
    "nexus.read." + uid,
    {},
    (v) =>
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      Object.values(v).every((t) => typeof t === "string"),
  );
  const inboxEvent = useRef(null);
  const currentMarks = useRef(marks);
  currentMarks.current = marks;
  useEffect(() => {
    if (page !== "Chat" || !marksReady || !items.length) return;
    const t = target(peer),
      last = items.at(-1),
      key = t.column + "." + t.id;
    if (
      last[t.column] !== t.id ||
      !last.created_at ||
      Date.parse(last.created_at) <= (Date.parse(marks[key]) || 0)
    )
      return;
    saveMarks(
      Object.fromEntries([
        ...Object.entries(marks)
          .filter(([id]) => id !== key)
          .slice(-99),
        [key, last.created_at],
      ]),
    );
  }, [page, peer, items, marksReady]);
  const control = useControl(uid, spotlightAccount);
  const [voicePhase, reportVoice] = useState("connecting");
  function controls() {
    control.show("Kontrollzentrum");
  }
  function restore() {
    go("Mira");
    minimize(false);
  }
  function dm(x) {
    if (sending.current) return;
    reply(null);
    C(x);
    A("");
    go("Chat");
  }

  const [history, H] = useState([]),
    [prompt, setPrompt] = useState(""),
    [draft, A] = useState(""),
    [busy, B] = useState(false);
  const [reading, setReading] = useState(null);
  const voiceChoiceNow = useRef(DEFAULT_NATIVE_MIRA_VOICE);
  const [voiceChoice, setVoiceChoice] = useState(DEFAULT_NATIVE_MIRA_VOICE);
  const [voiceReady, setVoiceReady] = useState(false);
  const [voiceError, setVoiceError] = useState(false);
  const [voiceStorage] = useState(() => createNativeMiraVoiceStorage(vault, spotlightAccount));
  const [tempoGateway] = useState(() => createNativeTempoAccount(db, spotlightAccount));
  const voiceDecision = useRef(0);
  const tempoBusy = useRef(false);
  const tempoNow = useRef({ status: registeredAccount ? "loading" : "guest", row: null });
  const [tempoCloud, setTempoCloud] = useState(tempoNow.current);
  function showTempoCloud(value) {
    if (!spotlightAccount.current()) return;
    tempoNow.current = value;
    setTempoCloud(value);
  }
  function showVoiceChoice(value) {
    if (!spotlightAccount.current()) return;
    voiceChoiceNow.current = value;
    setVoiceChoice(value);
  }
  const [answerReader] = useState(() =>
    miraSpeech.createOwner({
      current: () => spotlightAccount.current() && spotlightAccount.owner === uid,
      report: setReading,
      choice: () => voiceChoiceNow.current,
    }),
  );
  const routeNow = useRef(page);
  useEffect(() => {
    let live = true;
    void voiceStorage.read().then((result) => {
      if (!live || !spotlightAccount.current()) return;
      if (result.status !== "ready") {
        setVoiceError(true);
        return;
      }
      showVoiceChoice(result.value);
      setVoiceReady(true);
      void readTempoCloud(true);
    });
    return () => {
      live = false;
    };
  }, [voiceStorage]);
  async function readTempoCloud(restore = false) {
    if (!registeredAccount || !spotlightAccount.current() || tempoBusy.current)
      return { status: !registeredAccount ? "guest" : "busy" };
    if (!restore && routeNow.current !== "Mira-Einstellungen") return { status: "stale" };
    const before = voiceDecision.current;
    tempoBusy.current = true;
    showTempoCloud({ status: "loading", row: null });
    try {
      const result = await tempoGateway.read();
      if (!spotlightAccount.current()) return { status: "stale" };
      showTempoCloud(result.status === "ready" ? result : { status: result.status, row: null });
      const canRestore = () => spotlightAccount.current() && voiceDecision.current === before;
      if (
        restore &&
        result.status === "ready" &&
        result.row &&
        routeNow.current !== "Mira-Einstellungen" &&
        canRestore()
      ) {
        const local = await voiceStorage.applyTempo(result.row.value, canRestore);
        if (local.status === "saved" && canRestore()) showVoiceChoice(local.value);
      }
      return result;
    } finally {
      tempoBusy.current = false;
    }
  }
  async function saveTempoCloud(value) {
    const current = () =>
      registeredAccount && spotlightAccount.current() && routeNow.current === "Mira-Einstellungen";
    if (!current()) return { status: "stale" };
    if (tempoBusy.current) return { status: "busy" };
    const basis = tempoNow.current;
    if (basis.status !== "ready") return { status: "unavailable" };
    tempoBusy.current = true;
    showTempoCloud({ status: "saving", row: basis.row });
    try {
      const result = await tempoGateway.save(value, basis.row?.revision ?? 0);
      if (!spotlightAccount.current()) return { status: "stale" };
      showTempoCloud(
        result.status === "saved" || result.status === "unchanged"
          ? { status: "ready", row: result.row }
          : { status: result.status, row: null },
      );
      return result;
    } finally {
      tempoBusy.current = false;
    }
  }
  async function applyTempoFromAccount() {
    const basis = tempoNow.current;
    const token = ++voiceDecision.current;
    const current = () =>
      registeredAccount &&
      spotlightAccount.current() &&
      routeNow.current === "Mira-Einstellungen" &&
      voiceDecision.current === token &&
      tempoNow.current === basis;
    if (!current() || basis.status !== "ready" || !basis.row) return { status: "unavailable" };
    const result = await voiceStorage.applyTempo(basis.row.value, current);
    if (result.status === "saved" && current()) showVoiceChoice(result.value);
    return result;
  }
  async function saveVoiceChoice(value, voices) {
    if (!voiceReady || !spotlightAccount.current() || routeNow.current !== "Mira-Einstellungen")
      return { status: "stale" };
    ++voiceDecision.current;
    const tempoChanged = value.tempo !== voiceChoiceNow.current.tempo;
    const result = await voiceStorage.save(value, voices);
    if (result.status === "saved" && spotlightAccount.current()) {
      showVoiceChoice(result.value);
      if (tempoChanged && registeredAccount) {
        const cloud = await saveTempoCloud(result.value.tempo);
        return { ...result, accountStatus: cloud.status };
      }
    }
    return result;
  }
  function previewVoice(value, language, report) {
    if (
      !voiceReady ||
      !spotlightAccount.current() ||
      routeNow.current !== "Mira-Einstellungen" ||
      AppState.currentState !== "active"
    )
      return null;
    const lease = answerReader.claim("preview");
    if (!lease) return null;
    let active = true;
    const allowed = () =>
      active &&
      spotlightAccount.current() &&
      routeNow.current === "Mira-Einstellungen" &&
      AppState.currentState === "active";
    const stop = () => {
      active = false;
      void lease.release();
    };
    const finish = (message) => {
      if (allowed()) report(message);
      stop();
    };
    void lease.ready
      .then(async (ready) => {
        if (!ready || !allowed()) {
          finish("Wiedergabe nicht verfügbar.");
          return;
        }
        const sample = language.startsWith("en")
          ? "Hello, I am Mira. This is how my voice sounds."
          : "Hallo, ich bin Mira. Morgen um neun Uhr passt dein Lauf am besten. Soll ich ihn eintragen?";
        const started = await lease.speak(sample, {
          voiceChoice: value,
          language,
          onStart: () => {
            if (allowed()) report("Beispiel wird vorgelesen.");
          },
          onDone: () => finish("Beispiel beendet."),
          onError: () => finish("Stimme konnte nicht abgespielt werden."),
          onStopped: () => finish("Wiedergabe gestoppt."),
        });
        if (!started && allowed()) finish("Wiedergabe nicht verfügbar.");
      })
      .catch(() => finish("Wiedergabe nicht verfügbar."));
    return stop;
  }

  const boardNavigation = useRef(null);
  const [boardDrawing, setBoardDrawing] = useState(false);
  const historyNow = useRef(history);
  const readGeneration = useRef(0);
  const liveSpeech = useRef(null);
  const dictation = useRef(null);
  // Keep the latest draft available even before React commits a queued input update.
  const promptRef = useRef("");
  function P(value) {
    const next = typeof value === "function" ? value(promptRef.current) : value;
    promptRef.current = next;
    setPrompt(next);
  }
  const store = useChats(uid);
  const ratingGeneration = readGeneration.current;
  const ratingEpoch = spotlightAccount.epoch;
  function rateAnswer(message, direction) {
    const updated = store.rate({
      message,
      direction,
      account: spotlightAccount,
      owner: uid,
      epoch: ratingEpoch,
      current: () =>
        routeNow.current === "Mira" &&
        ratingGeneration === readGeneration.current &&
        !sending.current &&
        !spokenRequest.current,
      history: historyNow.current,
    });
    if (updated) H([...historyNow.current]);
  }
  const [quote, reply] = useState(null);
  const pendingMessage = useRef(null);
  const sending = useRef(false);
  const request = useRef(null);
  const fresh = useRef(null);
  useEffect(() => () => request.current?.abort(), []);
  const [picker, showPicker] = useState(null),
    [talk, talking] = useState(false),
    [small, minimize] = useState(false);
  const spokenRequest = useRef(null);
  useEffect(() => () => spokenRequest.current?.abort(), []);
  const [modelReceipt, setModelReceipt] = useState(null);
  const [modelGateway] = useState(() => createNativeMiraPreferenceGateway(db));
  function modelReceiptOptions() {
    return {
      account: spotlightAccount,
      onReceipt: (value) => {
        if (spotlightAccount.current() && value.owner === uid) setModelReceipt(value);
      },
    };
  }
  function closeLive() {
    const active = liveSpeech.current;
    liveSpeech.current = null;
    if (!active) return;
    if (active.started && active.lease.owns()) Voice.abort();
    void active.lease.release();
  }
  function endVoice() {
    spokenRequest.current?.abort();
    closeLive();
    talking(false);
    minimize(false);
  }
  function releaseDictation(abort = false) {
    const active = dictation.current;
    dictation.current = null;
    if (!active) return;
    if (abort && active.started && active.lease.owns()) Voice.abort();
    void active.lease.release();
  }
  function cancelDictation() {
    releaseDictation(true);
    listen(false);
  }
  function invalidateReading() {
    readGeneration.current++;
    void answerReader.stop();
  }
  function readAnswer(message, auto = false, generation = readGeneration.current) {
    const allowed = () =>
      spotlightAccount.current() &&
      routeNow.current === "Mira" &&
      generation === readGeneration.current &&
      historyNow.current.includes(message) &&
      !liveSpeech.current &&
      !dictation.current &&
      (!auto || localOptions.current.read);
    if (!auto && sending.current) return;
    return answerReader.start(message, allowed, !auto);
  }
  useLayoutEffect(() => {
    answerReader.mount();
    return () => {
      readGeneration.current++;
      closeLive();
      releaseDictation(true);
      answerReader.dispose();
    };
  }, [answerReader]);
  const composer = useRef(),
    field = useRef();
  const [androidKeyboardVisible, setAndroidKeyboardVisible] = useState(
    () => Platform.OS === "android" && Keyboard.isVisible(),
  );
  useEffect(() => {
    if (Platform.OS === "android")
      return observeAndroidKeyboardVisibility(Keyboard, setAndroidKeyboardVisible);
  }, []);
  function insert(text) {
    const next = prompt.trim() ? prompt + "\n" + text : text;
    if (next.length > 6000)
      return Alert.alert("Entwurf zu lang", "Maximal 6.000 Zeichen einschließlich Datei.");
    P(next);
    showPicker(null);
    requestAnimationFrame(() => field.current?.focus());
  }
  const [workMode, showWork] = useState(null);
  const [sidebar, showSidebar] = useState(false);
  const [readReplies, read] = useState(false);
  const [scene, showScene] = useState(true);
  const [mascot, setMascot] = useState("pixel");
  const [localReady, setLocalReady] = useState(false);
  const [localError, setLocalError] = useState(false);
  const [mascotStatus, setMascotStatus] = useState("Geräteeinstellungen werden geladen …");
  const [mascotSync] = useState(() =>
    createMascotAccountPreference(
      db,
      spotlightAccount,
      MIRA_MASCOTS.map((item) => item.id),
    ),
  );
  const preferenceKey = "alo.preferences." + uid;
  const localOptions = useRef({ scene: true, read: false, mascot: "pixel" });
  const localWrites = useRef(Promise.resolve());
  const localRead = useRef(0);
  const mascotDecision = useRef(0);
  const checkingMascot = useRef(false);

  function showPreferences(options) {
    localOptions.current = options;
    setMascot(options.mascot);
    showScene(options.scene);
    read(options.read);
  }

  function persistPreferences(options) {
    if (!spotlightAccount.current() || spotlightAccount.owner !== uid) return;
    showPreferences(options);
    // Serialize writes so an earlier tap cannot replace a newer device selection.
    localWrites.current = localWrites.current
      .catch(() => {})
      .then(async () => {
        if (!spotlightAccount.current()) return;
        try {
          await vault.setItemAsync(preferenceKey, JSON.stringify(options));
        } catch {
          if (spotlightAccount.current())
            Alert.alert("Einstellungen konnten nicht gespeichert werden.");
        }
      });
  }

  async function loadMascot() {
    if (!spotlightAccount.current() || checkingMascot.current) return;
    const version = ++mascotDecision.current;
    checkingMascot.current = true;
    setMascotStatus("Kontowert wird geprüft …");
    const result = await mascotSync.read();
    checkingMascot.current = false;
    if (!spotlightAccount.current() || version !== mascotDecision.current) return;
    if (result.status === "ready") {
      if (result.row) {
        persistPreferences({ ...localOptions.current, mascot: result.row.value });
        setMascotStatus("Maskottchen aus dem Konto geladen.");
      } else {
        setMascotStatus("Noch keine Kontoauswahl. Wähle ein Maskottchen, um es zu speichern.");
      }
    } else {
      setMascotStatus(
        result.status === "guest"
          ? "Gastkonto: Diese Auswahl bleibt auf dem Gerät."
          : "Nur auf diesem Gerät. Kontoabgleich nicht verfügbar.",
      );
    }
  }

  async function loadLocalPreferences() {
    if (!spotlightAccount.current() || spotlightAccount.owner !== uid) return;
    const generation = ++localRead.current;
    setLocalError(false);
    setMascotStatus("Geräteeinstellungen werden geladen …");
    const result = await readMascotDevicePreferences(
      vault,
      spotlightAccount,
      uid,
      MIRA_MASCOTS.map((item) => item.id),
    );
    if (!spotlightAccount.current() || generation !== localRead.current) return;
    if (result.status !== "ready") {
      setLocalError(true);
      setMascotStatus("Geräteeinstellungen konnten nicht geladen werden.");
      return;
    }
    showPreferences(result.options);
    setLocalReady(true);
    void loadMascot();
  }

  useEffect(() => {
    void loadLocalPreferences();
    return () => {
      localRead.current++;
    };
  }, [preferenceKey]);

  function prefer(visible, speak) {
    if (!localReady || !spotlightAccount.current()) return;
    persistPreferences({ ...localOptions.current, scene: visible, read: speak });
  }

  async function chooseMascot(pet) {
    if (!localReady || !spotlightAccount.current() || !MIRA_MASCOTS.some((item) => item.id === pet))
      return;
    const version = ++mascotDecision.current;
    persistPreferences({ ...localOptions.current, mascot: pet });
    setMascotStatus("Kontoabgleich wird geprüft …");
    const result = await mascotSync.save(pet);
    if (!spotlightAccount.current() || version !== mascotDecision.current) return;
    setMascotStatus(
      result.status === "saved"
        ? "Maskottchen im Konto gespeichert."
        : result.status === "conflict"
          ? "Anderes Gerät hat die Auswahl geändert. Kontowert laden, dann erneut wählen."
          : result.status === "busy"
            ? "Nur lokal gewählt. Nach der Prüfung erneut wählen, um im Konto zu speichern."
            : "Nur lokal gewählt. Kontowert laden und Auswahl erneut bestätigen.",
    );
  }
  const targetMessage = useRef(-1);
  function open(id, messages = [], hit = -1) {
    if (busy) return;
    if (routeNow.current === "Werkzeuge" && boardNavigation.current)
      return boardNavigation.current.leave(() => openChat(id, messages, hit));
    openChat(id, messages, hit);
  }
  function openChat(id, messages, hit) {
    if (busy) return;
    invalidateReading();
    cancelDictation();
    endVoice();
    routeNow.current = "Mira";
    fresh.current = null;
    targetMessage.current = hit;
    store.choose(id);
    historyNow.current = messages;
    H(messages);
    P("");
    S(["Mira"]);
  }
  const [listening, listen] = useState(false);
  useSpeechRecognitionEvent("start", () => {
    if (dictation.current?.started && dictation.current.lease.current()) listen(true);
  });
  useSpeechRecognitionEvent("end", () => {
    if (!dictation.current?.started) return;
    releaseDictation();
    listen(false);
  });
  useSpeechRecognitionEvent("result", (e) => {
    if (
      dictation.current?.started &&
      dictation.current.lease.current() &&
      !talk &&
      e.isFinal &&
      e.results[0]
    )
      P((previous) => (previous + " " + e.results[0].transcript).trim().slice(0, 6000));
  });
  useSpeechRecognitionEvent("error", (e) => {
    if (!dictation.current?.started) return;
    releaseDictation();
    listen(false);
    if (!talk && e.error !== "aborted") Alert.alert("Diktat nicht verfügbar", e.message);
  });
  async function dictate() {
    if (listening && dictation.current?.started) return Voice.stop();
    if (dictation.current || liveSpeech.current || busy || routeNow.current !== "Mira") return;
    const lease = answerReader.claim("dictation");
    if (!lease) return;
    const active = { lease, started: false };
    dictation.current = active;
    const valid = () =>
      dictation.current === active && lease.current() && routeNow.current === "Mira";
    const fail = (message) => {
      if (dictation.current !== active) return;
      cancelDictation();
      if (message) Alert.alert(message);
    };
    try {
      if (!(await lease.ready)) return fail("Diktat nicht verfügbar");
      if (!valid()) return fail();
      const permission = await Voice.requestPermissionsAsync();
      if (!valid()) return fail();
      if (!permission.granted) return fail("Mikrofonzugriff erforderlich");
      if (AppState.currentState !== "active") return fail();
      active.started = true;
      Voice.start({ lang: "de-DE", interimResults: false });
    } catch {
      fail("Spracherkennung nicht verfügbar");
    }
  }
  async function startLive() {
    if (talk) return minimize(false);
    if (busy || listening || promptRef.current.trim() || liveSpeech.current || dictation.current)
      return;
    if (!store.ready && store.current !== "temp")
      return Alert.alert("Verlauf nicht verfügbar", "Du kannst einen temporären Chat öffnen.");
    const lease = answerReader.claim("live");
    if (!lease) return;
    const active = { lease, started: false };
    liveSpeech.current = active;
    const ready = await lease.ready;
    if (liveSpeech.current !== active) return;
    if (
      !ready ||
      !lease.current() ||
      routeNow.current !== "Mira" ||
      AppState.currentState !== "active"
    ) {
      closeLive();
      if (!ready) Alert.alert("Sprachgespräch nicht verfügbar.");
      return;
    }
    active.started = true;
    field.current?.blur();
    minimize(false);
    talking(true);
  }
  const scroll = useRef(),
    float = useRef(new Animated.Value(0)).current;
  function refreshProfile() {
    db.from("profiles")
      .select("display_name,avatar_url,level,xp,current_streak,daily_goal,share_activity")
      .eq("id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!error && data && spotlightAccount.current()) F(data);
      })
      .catch(() => {});
  }
  const settingsGeneration = readGeneration.current;
  function settingsCurrent() {
    return (
      spotlightAccount.current() &&
      routeNow.current === "Einstellungen" &&
      settingsGeneration === readGeneration.current
    );
  }
  function openSettingsSection(id) {
    if (settingsCurrent() && (id === null || getProfileSettingsCategory(id))) setSection(id);
  }
  function filterSettings(query) {
    if (settingsCurrent()) setSettingsQuery(query);
  }
  function resetSettings() {
    setSection(null);
    setSettingsQuery("");
  }
  const pendingTool = useRef(null);
  const pendingAlarmTime = useRef(null);
  const [appSettings, showAppSettings] = useState(null);
  const pendingMuscleExercise = useRef(null);
  const go = (p, pathId) => {
    if (routeNow.current === "Werkzeuge" && boardNavigation.current) {
      if (p === "Werkzeuge") {
        if (typeof pathId === "string") boardNavigation.current.openTool(pathId);
        return;
      }
      return boardNavigation.current.leave(() => navigate(p, pathId));
    }
    navigate(p, pathId);
  };
  function navigate(p, pathId) {
    if (p === "Spieleinstellungen" || p === "Health-Einstellungen") {
      if (settingsCurrent()) {
        Keyboard.dismiss();
        showAppSettings(p);
      }
      return;
    }
    if (appSettings) showAppSettings(null);
    if (
      (p === "Einstellungen" || page === "Einstellungen") &&
      (!spotlightAccount.current() || routeNow.current !== page)
    )
      return;
    if (p === "Werkzeuge") pendingTool.current = typeof pathId === "string" ? pathId : null;
    if (p === "Wecker") pendingAlarmTime.current = isValidAlarmTime(pathId) ? pathId : null;
    pendingMuscleExercise.current =
      p === "Übungen" && routeNow.current === "Werkzeuge"
        ? muscleExerciseIntent(pathId, spotlightAccount)
        : null;
    if (p === "Calisthenics") setCaliPath(nativeCaliPath(pathId));
    if (p === page) {
      if (detail && settingsCurrent()) setSection(null);
      return;
    }
    if (p === "Einstellungen" || page === "Einstellungen") resetSettings();
    if (
      p === "Einstellungen" &&
      page === "Werkzeuge" &&
      (pathId === "privacy" || pathId === "security")
    )
      setSection(pathId);
    invalidateReading();
    cancelDictation();
    if (liveSpeech.current && !liveSpeech.current.started) closeLive();
    showWork(null);
    routeNow.current = p;
    fresh.current = null;
    D([]);
    L("");
    S((s) => (s.includes(p) ? s.slice(0, s.indexOf(p) + 1) : [...s, p]));
  }
  const lastLauncher = useRef(0);
  const launcherConfirming = useRef(false);
  const launcherContext = useRef(null);
  launcherContext.current = {
    page,
    intent: launcherIntent,
    go,
    blocked: () =>
      !!(
        busy ||
        sending.current ||
        request.current ||
        talk ||
        listening ||
        liveSpeech.current ||
        dictation.current ||
        spokenRequest.current ||
        reading ||
        picker
      ),
    draft: () => !!(promptRef.current.trim() || draft.trim() || quote),
  };
  useEffect(() => {
    const intent = launcherIntent;
    if (!launcherIntentCurrent(intent, spotlightAccount) || intent.id <= lastLauncher.current)
      return;
    lastLauncher.current = intent.id;
    const context = launcherContext.current;
    const start = routeNow.current;
    const mode = launcherNavigationMode({
      current: start,
      target: intent.page,
      busy: context.blocked(),
      draft: context.draft(),
      warm: intent.warm,
    });
    if (mode === "same" || mode === "blocked") return;
    function open() {
      const now = launcherContext.current;
      if (
        !launcherIntentCurrent(intent, spotlightAccount) ||
        now.intent?.id !== intent.id ||
        routeNow.current !== start ||
        now.page !== start ||
        now.blocked() ||
        now.draft()
      )
        return;
      now.go(intent.page);
    }
    if (mode === "open") {
      open();
    } else if (!launcherConfirming.current) {
      launcherConfirming.current = true;
      Alert.alert(
        "Schnellzugriff",
        intent.page + " öffnen? Deine aktuelle Ansicht wird geschlossen.",
        [
          {
            text: "Abbrechen",
            style: "cancel",
            onPress: () => {
              launcherConfirming.current = false;
            },
          },
          {
            text: "Öffnen",
            onPress: () => {
              launcherConfirming.current = false;
              open();
            },
          },
        ],
        {
          cancelable: true,
          onDismiss: () => {
            launcherConfirming.current = false;
          },
        },
      );
    }
  }, [launcherIntent, spotlightAccount]);
  function draftFromSpotlight(query, source) {
    if (spotlightAccount.owner !== uid) return "stale";
    const result = prepareSpotlightMiraDraft(
      source,
      spotlightAccount,
      query,
      promptRef.current,
      busy ||
        sending.current ||
        Boolean(request.current) ||
        talk ||
        listening ||
        Boolean(spokenRequest.current),
    );
    if (result.status !== "ready") return result.status;
    // Do not open or clear a chat, start voice, or send a provider request.
    P(result.draft);
    showPicker(null);
    go("Mira");
    return "ready";
  }
  function draftFromPrompt(text, source) {
    if (spotlightAccount.owner !== uid || routeNow.current !== "Werkzeuge") return "stale";
    const result = preparePromptMiraDraft(
      source,
      spotlightAccount,
      text,
      promptRef.current,
      busy ||
        sending.current ||
        Boolean(request.current) ||
        talk ||
        listening ||
        Boolean(spokenRequest.current),
    );
    if (result.status !== "ready") return result.status;
    P(result.draft);
    showPicker(null);
    go("Mira");
    return "ready";
  }
  const back = () => {
    if (routeNow.current === "Werkzeuge" && boardNavigation.current)
      return boardNavigation.current.leave();
    if (
      (page === "Einstellungen" || stack.at(-2) === "Einstellungen") &&
      (!spotlightAccount.current() || routeNow.current !== page)
    )
      return;
    if (detail) {
      if (settingsCurrent()) setSection(null);
      return;
    }
    if (stack.length > 1) {
      if (page === "Einstellungen" || stack.at(-2) === "Einstellungen") resetSettings();
      invalidateReading();
      cancelDictation();
      if (liveSpeech.current && !liveSpeech.current.started) closeLive();
      routeNow.current = stack.at(-2);
      D([]);
      L("");
      S((s) => s.slice(0, -1));
    }
  };
  useEffect(() => {
    const a = Animated.loop(
      Animated.sequence(
        [0, -3].map((toValue) =>
          Animated.timing(float, { toValue, duration: 1600, useNativeDriver: true }),
        ),
      ),
    );
    a.start();
    refreshProfile();
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        refreshProfile();
        R((n) => n + 1);
      } else {
        invalidateReading();
        cancelDictation();
        if (liveSpeech.current && !liveSpeech.current.started) closeLive();
      }
    });
    const channel = db
      .channel("profile-" + uid)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "profiles", filter: "id=eq." + uid },
        refreshProfile,
      )
      .subscribe();
    return () => {
      foreground.remove();
      db.removeChannel(channel);
      a.stop();
    };
  }, []);
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!boardNavigation.current && !detail && stack.length < 2) return false;
      back();
      return true;
    });
    return () => h.remove();
  }, [stack, detail]);
  useEffect(() => {
    let alive = true,
      channel,
      generation = 0;
    D([]);
    L("");
    async function load() {
      if (!spotlightAccount.current()) return;
      const current = ++generation;
      let q;
      switch (page) {
        case "Nexus":
          q = inboxWithPreviews(db, uid, currentMarks.current, spotlightAccount);
          break;
        case "Chat":
          q = transcript(db, peer);
          break;
        case "Training":
          q = db
            .from("workouts")
            .select("count,duration_ms,created_at,exercises(name)")
            .eq("user_id", uid)
            .order("created_at", { ascending: false })
            .limit(60);
          break;
        default:
          return;
      }
      const { data, error } = await Promise.resolve(q).catch(() => ({ error: true }));
      if (alive && generation === current && spotlightAccount.current()) {
        D(page === "Chat" ? data?.reverse() || [] : data || []);
        L(
          error
            ? typeof error === "string"
              ? error
              : "Laden fehlgeschlagen"
            : data?.length
              ? ""
              : "Keine Einträge",
        );
      }
    }
    load();
    let debounce;
    if (page === "Nexus")
      channel = db
        .channel("nexus-inbox-" + uid)
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, (event) => {
          if (!alive || !spotlightAccount.current() || routeNow.current !== "Nexus") return;
          if (AppState.currentState === "active") inboxEvent.current?.(event);
          if (debounce) return;
          debounce = setTimeout(() => {
            debounce = null;
            if (alive && spotlightAccount.current()) load();
          }, 900);
        })
        .subscribe();
    if (page === "Chat")
      channel = db
        .channel(target(peer).column + "-" + target(peer).id)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "messages",
            filter: target(peer).column + "=eq." + target(peer).id,
          },
          load,
        )
        .subscribe();
    return () => {
      alive = false;
      clearTimeout(debounce);
      if (channel) db.removeChannel(channel);
    };
  }, [page, peer, refresh, page === "Nexus" && marksReady]);
  function runMira(content, controller) {
    return runNativeMiraTurn({
      account: spotlightAccount,
      expectedOwner: uid,
      signal: controller.signal,
      content,
      history,
      localAction: (command, text, current) =>
        runNativeMiraDailyAction({
          command,
          input: text,
          store: nativeDailyStore,
          makeId: randomUUID,
          owner: uid,
          current,
          onConfirmed: registeredAccount
            ? (kind, count) => miraActivityStore.append(uid, current, kind, count)
            : undefined,
        }),
      provider: (text, providerHistory) =>
        askMira(
          db,
          uid,
          providerHistory,
          text,
          controller.signal,
          undefined,
          modelReceiptOptions(),
        ),
    });
  }
  async function sendSpoken(content) {
    if (!talk || spokenRequest.current) return;
    const controller = new AbortController();
    spokenRequest.current = controller;
    try {
      const result = await runMira(content, controller);
      if (controller.signal.aborted || !spotlightAccount.current()) return;
      const reply = result.reply;
      if (result.local) setModelReceipt(null);
      const completed = [...history, ...nativeMiraTurnMessages(result)];
      targetMessage.current = -1;
      historyNow.current = completed;
      H(completed);
      store.record(completed);
      return reply;
    } finally {
      if (spokenRequest.current === controller) spokenRequest.current = null;
    }
  }
  async function send() {
    const ai = page === "Mira",
      content = ai ? prompt : draft.trim();
    if (ai && (talk || liveSpeech.current || dictation.current)) return;
    if (!content.trim() || busy || sending.current) return;
    if (ai && !store.ready && store.current !== "temp") {
      Alert.alert("Verlauf nicht verfügbar", "Du kannst einen temporären Chat öffnen.");
      return;
    }
    const controller = ai ? new AbortController() : null;
    if (ai) {
      invalidateReading();
      targetMessage.current = -1;
    }
    const answerGeneration = readGeneration.current;
    request.current = controller;
    sending.current = true;
    B(true);
    try {
      if (ai) {
        const result = await runMira(content, controller);
        if (controller.signal.aborted || !spotlightAccount.current()) return;
        const reply = result.reply;
        if (result.local) setModelReceipt(null);
        const completed = [...history, ...nativeMiraTurnMessages(result)];
        fresh.current = completed.at(-1);
        historyNow.current = completed;
        H(completed);
        store.record(completed);
        if (localOptions.current.read) readAnswer(completed.at(-1), true, answerGeneration);
        P("");
        return reply;
      } else {
        const {
          data: { session },
        } = await db.auth.getSession();
        if (session?.user.id !== uid) throw Error();
        const t = target(peer);
        const payload = {
          user_id: uid,
          content,
          [t.column]: t.id,
          [t.other]: null,
          reply_to_id: quote?.id ?? null,
        };
        const signature = JSON.stringify(payload);
        if (pendingMessage.current?.signature !== signature)
          pendingMessage.current = { signature, id: randomUUID() };
        await deliver(db, peer, { ...payload, id: pendingMessage.current.id });
        pendingMessage.current = null;
        reply(null);
        A("");
        R((x) => x + 1);
      }
    } catch (e) {
      if (controller?.signal.aborted || (ai && !spotlightAccount.current())) return;

      Alert.alert(
        ai ? "Mira" : "Nachricht konnte nicht bestätigt werden.",
        ai ? e.message : undefined,
      );
    } finally {
      request.current = null;
      sending.current = false;
      B(false);
    }
  }
  const ai = page === "Mira",
    chat = page === "Chat",
    empty = ai && !history.length;
  const activeTab =
    page === "Chat"
      ? "Nexus"
      : ["Verlauf", "Aufgaben"].includes(page)
        ? "Mira"
        : ["Profil", "Mira-Einstellungen"].includes(page)
          ? "Einstellungen"
          : page;
  const menu = (names) =>
    names.map((x) => (
      <Btn key={x} onPress={() => go(x)}>
        {x}
      </Btn>
    ));
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = width < 360;
  const chatTitle =
    ai && history.length && store.current !== "temp"
      ? createMiraChatTitle(
          store.sessions.find((item) => item.id === store.current)?.title || history[0].content,
        )
      : "";
  function followupContext(historyValue, draftValue) {
    return {
      account: spotlightAccount,
      owner: uid,
      generation: readGeneration.current,
      history: historyValue,
      route: routeNow.current,
      draft: draftValue,
      blocked: Boolean(
        busy ||
        sending.current ||
        request.current ||
        talk ||
        listening ||
        liveSpeech.current ||
        dictation.current ||
        spokenRequest.current ||
        picker ||
        (!store.ready && store.current !== "temp"),
      ),
    };
  }
  const followups = nativeMiraFollowupSnapshot(followupContext(history, prompt));
  function chooseFollowup(snapshot, id) {
    const next = chooseNativeMiraFollowup(
      snapshot,
      id,
      followupContext(historyNow.current, promptRef.current),
    );
    if (!next) return;
    P(next);
    showPicker(null);
    requestAnimationFrame(() => {
      if (
        spotlightAccount.current() &&
        routeNow.current === "Mira" &&
        readGeneration.current === snapshot.generation &&
        historyNow.current.at(-1) === snapshot.answer &&
        promptRef.current === next
      )
        field.current?.focus();
    });
  }
  const name = profile.display_name || "";
  return (
    <Theme.Provider value={control}>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
        <StatusBar barStyle={control.light ? "dark-content" : "light-content"} />
        {/* Edge-to-edge Android needs IME padding while the keyboard is visible.
            A hidden keyboard frame can retain a system-bar-sized residual inset.
            Keep the same frame and composer mounted; iOS keeps its normal behavior. */}
        <KeyboardAvoidingView
          behavior="padding"
          enabled={composerKeyboardAvoidanceEnabled(
            ai || (chat && writable(peer)),
            Platform.OS,
            androidKeyboardVisible,
          )}
          style={{ flex: 1 }}
        >
          {empty && !busy && scene && (
            <Horizon light={control.light} bottom={height > 650 ? 62 : 66} />
          )}
          {ai && picker && (
            <Picker anchor={picker} close={() => showPicker(null)} insert={insert} />
          )}
          {talk && liveSpeech.current?.lease && (
            <Conversation
              audio={liveSpeech.current.lease}
              send={sendSpoken}
              cancel={() => spokenRequest.current?.abort()}
              close={endVoice}
              small={small}
              minimize={() => minimize(true)}
              restore={restore}
              controls={controls}
              report={reportVoice}
            />
          )}
          <Control
            control={control}
            uid={uid}
            level={profile.level}
            go={go}
            dm={dm}
            voice={talk && small ? voiceLabels[voicePhase] : null}
            restore={restore}
            end={endVoice}
          />
          {workMode && ai && (
            <NativeWork
              key={uid + ":" + spotlightAccount.epoch + ":" + workMode}
              uid={uid}
              mode={workMode}
              account={spotlightAccount}
              close={() => showWork(null)}
              settings={() => {
                showWork(null);
                go("Mira-Einstellungen");
              }}
            />
          )}
          <Sidebar
            work={showWork}
            visible={sidebar}
            close={() => showSidebar(false)}
            go={go}
            open={open}
            busy={busy}
          />
          {page === "Einstellungen" && appSettings === "Spieleinstellungen" && (
            <NativeGameSettings
              uid={uid}
              current={settingsCurrent}
              close={() => showAppSettings(null)}
            />
          )}
          {page === "Einstellungen" && appSettings === "Health-Einstellungen" && (
            <NativeHealthSettings
              uid={uid}
              account={spotlightAccount}
              close={() => showAppSettings(null)}
              home={() => {
                if (settingsCurrent()) go("Apps");
              }}
            />
          )}
          {page === "Werkzeuge" && <LibraryGlow />}
          {["Übungen", "Training"].includes(page) && <LibraryGlow training />}
          {page === "Apps" ? (
            <Library
              go={go}
              dock={dock}
              controls={controls}
              spotlightAccount={spotlightAccount}
              onAskMira={draftFromSpotlight}
            />
          ) : (
            <>
              {page === "Einstellungen" && (
                <NativeSettingsHeader
                  title={detail?.title ?? "Einstellungen"}
                  detail={!!detail}
                  back={back}
                  home={() => go("Mira")}
                  mira={() => go("Mira")}
                />
              )}
              {page === "Mira-Einstellungen" && <NativeMiraSettingsHeader close={back} />}
              {page === "Training" && (
                <NativeTrainingOverviewHeader home={() => go("Mira")} mira={() => go("Mira")} />
              )}
              {page !== "Training" &&
                page !== "Einstellungen" &&
                page !== "Mira-Einstellungen" &&
                page !== "Nexus" &&
                page !== "Übungen" &&
                page !== "Werkzeuge" && (
                  <View
                    style={{ height: ai ? (chatTitle ? 94 : 78) : 60, justifyContent: "center" }}
                  >
                    <View
                      style={{
                        ...row,
                        paddingHorizontal: compact ? 6 : 13,
                        justifyContent: "space-between",
                        height: 44,
                      }}
                    >
                      <Icon
                        I={ai ? PanelLeft : ArrowLeft}
                        size={18}
                        label={ai ? "Menü" : detail ? "Zurück zu Einstellungen" : "Zurück"}
                        onPress={() => (ai ? showSidebar(true) : back())}
                      />
                      {!detail && (
                        <View style={{ ...row, gap: compact ? 0 : 6 }}>
                          <Icon
                            I={UserRound}
                            size={19}
                            label="Profil"
                            onPress={() => go("Profil")}
                          />
                          <Icon
                            I={Settings2}
                            size={19}
                            label="Einstellungen"
                            onPress={() => go(ai ? "Mira-Einstellungen" : "Einstellungen")}
                          />
                        </View>
                      )}
                    </View>
                    {ai ? (
                      <NativeMiraSeasonHeader
                        account={spotlightAccount}
                        visible={!talk}
                        translateY={float}
                        onMenu={() => showSidebar(true)}
                        onOpen={() => {
                          if (routeNow.current === "Mira" && spotlightAccount.current())
                            go("Alo News");
                        }}
                      />
                    ) : (
                      <Pressable
                        disabled={!!detail}
                        onPress={() => go("Apps")}
                        style={{
                          position: "absolute",
                          left: detail ? 58 : compact ? 70 : 84,
                          right: detail ? 12 : compact ? 94 : 110,
                          top: 0,
                          height: 60,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 5,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            color: "#fafafa",
                            fontSize: 15.2,
                            fontWeight: "700",
                            flexShrink: 1,
                          }}
                        >
                          {detail
                            ? detail.title
                            : chat
                              ? peer.other_name
                              : page === "Health"
                                ? "Gesundheit"
                                : page === "Marketplace"
                                  ? "Alo"
                                  : page}
                        </Text>
                      </Pressable>
                    )}
                    {!!chatTitle && (
                      <Text
                        numberOfLines={1}
                        style={{
                          position: "absolute",
                          bottom: 21,
                          alignSelf: "center",
                          maxWidth: "52%",
                          fontSize: 12,
                          color: "#fafafa",
                          fontWeight: "700",
                        }}
                      >
                        {chatTitle}
                      </Text>
                    )}
                    {ai && (
                      <Text
                        numberOfLines={1}
                        style={{
                          position: "absolute",
                          bottom: 5,
                          alignSelf: "center",
                          color: "#c8c8c8",
                          fontSize: 11.2,
                          includeFontPadding: false,
                        }}
                      >
                        {store.current === "temp"
                          ? "Temporärer Chat"
                          : "Gemini 3.1 Flash-Lite · eigener API-Key"}
                      </Text>
                    )}
                  </View>
                )}
              <View style={{ flex: 1, minHeight: 0 }}>
                {page === "Nexus" && (
                  <NexusInbox
                    inboxEvent={inboxEvent}
                    current={() => spotlightAccount.current() && routeNow.current === "Nexus"}
                    key={uid}
                    items={items}
                    go={(p) => {
                      if (spotlightAccount.current() && routeNow.current === "Nexus") go(p);
                    }}
                    state={state}
                    uid={uid}
                    refresh={() => {
                      if (spotlightAccount.current() && routeNow.current === "Nexus")
                        R((x) => x + 1);
                    }}
                    select={(x) => {
                      if (
                        !spotlightAccount.current() ||
                        routeNow.current !== "Nexus" ||
                        sending.current
                      )
                        return;
                      reply(null);
                      C(x);
                      A("");
                      go("Chat");
                    }}
                  />
                )}
                {page !== "Nexus" &&
                  (empty && !busy ? (
                    <View style={{ flex: 1, justifyContent: "center" }}>
                      <Text
                        style={{
                          color: "white",
                          fontSize: compact ? 19 : 21,
                          lineHeight: compact ? 21 : 23,
                          paddingHorizontal: 20,
                          includeFontPadding: false,
                          fontWeight: "700",
                          textAlign: "center",
                          letterSpacing: -0.6,
                        }}
                      >
                        Hallo{name ? " " + name : ""}.{"\n"}Wobei kann ich helfen?
                      </Text>
                    </View>
                  ) : (
                    <ScrollView
                      keyboardShouldPersistTaps="handled"
                      onScroll={page === "Übungen" ? checkExerciseStages : undefined}
                      scrollEventThrottle={100}
                      scrollEnabled={page !== "Werkzeuge" || !boardDrawing}
                      key={detail?.id || page}
                      ref={scroll}
                      contentContainerStyle={{
                        padding: 16,
                        ...(page === "Einstellungen" && !detail
                          ? {
                              paddingHorizontal: width <= 640 ? 12 : 16,
                              width: "100%",
                              maxWidth: 768,
                              alignSelf: "center",
                            }
                          : {}),
                        ...(page === "Mira-Einstellungen"
                          ? {
                              width: "100%",
                              alignSelf: "center",
                              maxWidth: 980,
                              paddingHorizontal: width < 640 ? 16 : 24,
                              paddingTop: 4,
                            }
                          : {}),
                        ...(page === "Training"
                          ? {
                              width: "100%",
                              alignSelf: "center",
                              maxWidth: 1152,
                              paddingHorizontal: width < 360 ? 20 : 30,
                              paddingTop: 16,
                              paddingBottom: 22,
                            }
                          : {}),
                        ...(page === "Übungen" || page === "Werkzeuge"
                          ? {
                              width: "100%",
                              alignSelf: "center",
                              maxWidth: 1152,
                              paddingHorizontal: width >= 640 ? 32 : page === "Übungen" ? 24 : 20,
                              paddingTop: page === "Übungen" ? 20 : 12,
                              paddingBottom: 0,
                            }
                          : {}),
                        ...(ai
                          ? {
                              width: "100%",
                              alignSelf: "center",
                              maxWidth: width >= 900 ? 832 : 512,
                              paddingHorizontal: compact ? 20 : 28,
                            }
                          : {}),
                      }}
                      onContentSizeChange={() => {
                        if ((ai && targetMessage.current < 0) || chat)
                          scroll.current?.scrollToEnd();
                      }}
                    >
                      {page === "Programme" && <Programs uid={uid} foreground={refresh} />}
                      {page === "Werkzeuge" && (
                        <NativeToolsApp
                          pendingTool={pendingTool}
                          boardNavigation={boardNavigation}
                          onBoardOpen={() => scroll.current?.scrollTo({ y: 0, animated: false })}
                          onBoardDrawing={setBoardDrawing}
                          openMira={draftFromPrompt}
                          openUniverse={() => control.show("Werkzeuge/Universum")}
                          openSpaces={() => {
                            if (spotlightAccount.current() && routeNow.current === "Werkzeuge")
                              control.show("Werkzeuge/Spaces");
                          }}
                          openSettings={(id) => {
                            if (
                              spotlightAccount.current() &&
                              routeNow.current === "Werkzeuge" &&
                              (id === "privacy" || id === "security")
                            )
                              go("Einstellungen", id);
                          }}
                          openExercises={(id) => {
                            if (spotlightAccount.current() && routeNow.current === "Werkzeuge")
                              go("Übungen", id);
                          }}
                          uid={uid}
                          account={spotlightAccount}
                          routeCurrent={() => routeNow.current === "Werkzeuge"}
                          back={() => {
                            if (spotlightAccount.current() && routeNow.current === "Werkzeuge")
                              go("Apps");
                          }}
                        />
                      )}
                      {page === "Übungen" && (
                        <NativeExerciseLibrary
                          pendingMuscleExercise={pendingMuscleExercise}
                          uid={uid}
                          account={spotlightAccount}
                          foreground={refresh}
                          goPath={(path) => {
                            if (
                              spotlightAccount.current() &&
                              routeNow.current === "Übungen" &&
                              nativeCaliPath(path)
                            )
                              go("Calisthenics", path);
                          }}
                          onSaved={() => {
                            if (!spotlightAccount.current() || routeNow.current !== "Übungen")
                              return;
                            refreshProfile();
                            go("Training");
                            Alert.alert("Training gespeichert");
                          }}
                        />
                      )}
                      {pages.includes(page) && (
                        <Explore
                          control={control}
                          foreground={refresh}
                          page={page}
                          uid={uid}
                          go={go}
                          profile={profile}
                        />
                      )}
                      {page === "Verlauf" && (
                        <>
                          <ChatHistory store={store} busy={busy} open={open} />
                          <CloudHistory uid={uid} busy={busy} open={open} />
                        </>
                      )}
                      {page === "Aufgaben" && (
                        <>
                          <NativeMiraLocalExamples
                            disabled={busy || talk || prompt.length > 0}
                            pick={(value) => {
                              if (
                                spotlightAccount.current() &&
                                !busy &&
                                !talk &&
                                !sending.current &&
                                !spokenRequest.current &&
                                !promptRef.current
                              ) {
                                P(value);
                                go("Mira");
                              }
                            }}
                          />
                          <QuickTools
                            pick={(value) => {
                              if (!busy) {
                                P(value);
                                go("Mira");
                              }
                            }}
                          />
                        </>
                      )}
                      {page === "Mira-Einstellungen" && (
                        <NativeMiraSettings
                          key={uid + ":" + spotlightAccount.epoch}
                          account={spotlightAccount}
                          gateway={modelGateway}
                          replyClient={db}
                          activityStore={registeredAccount ? miraActivityStore : undefined}
                          openWork={(mode) => {
                            if (
                              routeNow.current !== "Mira-Einstellungen" ||
                              !spotlightAccount.current() ||
                              !["agent", "code"].includes(mode)
                            )
                              return;
                            go("Mira");
                            showWork(mode);
                          }}
                          receipt={modelReceipt}
                          voiceChoice={voiceChoice}
                          tempoCloud={tempoCloud}
                          loadTempoCloud={() => readTempoCloud()}
                          saveTempoCloud={() => saveTempoCloud(voiceChoiceNow.current.tempo)}
                          applyTempoFromAccount={applyTempoFromAccount}
                          bottomInset={insets.bottom}
                          voiceReady={voiceReady}
                          voiceError={voiceError}
                          listVoices={() => miraSpeech.listVoices(true)}
                          saveVoiceChoice={saveVoiceChoice}
                          previewVoice={previewVoice}
                          current={() =>
                            routeNow.current === "Mira-Einstellungen" && spotlightAccount.current()
                          }
                          {...{
                            localReady,
                            localError,
                            mascot,
                            mascotStatus,
                            scene,
                            readReplies,
                            go,
                          }}
                          onMascot={chooseMascot}
                          onLoadMascot={loadMascot}
                          onRetry={loadLocalPreferences}
                          onScene={() => prefer(!scene, readReplies)}
                          onReadReplies={() => {
                            invalidateReading();
                            prefer(scene, !readReplies);
                          }}
                          sessionCount={store.sessions.length}
                        />
                      )}
                      {ai &&
                        history.map((m, i) => (
                          <View
                            key={i}
                            onLayout={(e) => {
                              if (targetMessage.current !== i) return;
                              const y = e.nativeEvent.layout.y;
                              requestAnimationFrame(() => {
                                if (targetMessage.current === i)
                                  scroll.current?.scrollTo({
                                    y: Math.max(0, y - 16),
                                    animated: false,
                                  });
                              });
                            }}
                          >
                            {m.role === "user" ? (
                              <Question text={m.content} />
                            ) : (
                              <>
                                {m.localTool === true && <NativeMiraLocalBadge />}
                                {m.localTool === true && (
                                  <NativeMiraTrainingCard
                                    previous={history[i - 1]}
                                    message={m}
                                    account={spotlightAccount}
                                    owner={uid}
                                    open={(id) => {
                                      if (routeNow.current === "Mira" && spotlightAccount.current())
                                        go("Werkzeuge", id);
                                    }}
                                  />
                                )}
                                <Answer text={m.content} animate={m === fresh.current} />
                                {m.localTool === true && (
                                  <NativeMiraLocalMetricCard
                                    previous={history[i - 1]}
                                    message={m}
                                    account={spotlightAccount}
                                    owner={uid}
                                  />
                                )}
                                {m.localTool === true && (
                                  <NativeMiraLocalRecipeCard
                                    previous={history[i - 1]}
                                    message={m}
                                    account={spotlightAccount}
                                    owner={uid}
                                  />
                                )}
                                <NativeMiraAnswerActions
                                  message={m}
                                  account={spotlightAccount}
                                  owner={uid}
                                  reader={readAnswer}
                                  reading={reading}
                                  readDisabled={busy || talk || listening}
                                  rating={store.ratings.get(m)}
                                  rate={rateAnswer}
                                  ratingDisabled={busy || !store.canRate(m)}
                                />
                              </>
                            )}
                          </View>
                        ))}
                      {ai && followups && (
                        <NativeMiraFollowupTools
                          key={store.current + ":" + readGeneration.current}
                          snapshot={followups}
                          onChoose={chooseFollowup}
                        />
                      )}
                      {ai && busy && request.current && (
                        <>
                          <Question text={prompt.trim()} />
                          <View style={row}>
                            <MiraMark size={26.4} />
                            <T color="#bbb">Mira denkt nach …</T>
                          </View>
                        </>
                      )}

                      {["Einstellungen", "Profil"].includes(page) && (
                        <Account
                          section={detail?.id}
                          openSection={openSettingsSection}
                          query={settingsQuery}
                          filter={filterSettings}
                          uid={uid}
                          account={spotlightAccount}
                          control={control}
                          refreshProfile={refreshProfile}
                          profile={profile}
                          go={go}
                          contact={spotlightAccount.current() ? accountContact : undefined}
                          details={page === "Profil"}
                        />
                      )}
                      {page === "Alo News" && (
                        <News
                          key={uid}
                          uid={uid}
                          go={go}
                          account={spotlightAccount}
                          foreground={refresh}
                        />
                      )}
                      {page === "Postfach" && (
                        <Inbox
                          uid={uid}
                          open={(x) => {
                            if (sending.current) return;
                            reply(null);
                            C(x);
                            A("");
                            go("Chat");
                          }}
                        />
                      )}
                      {morePages.includes(page) && (
                        <MorePages
                          key={uid + page + (page === "Calisthenics" ? ":" + (caliPath ?? "") : "")}
                          caliPath={caliPath}
                          {...{
                            page,
                            go,
                            uid,
                            profile,
                            account: spotlightAccount,
                            foreground: refresh,
                          }}
                          ask={(value) => draftFromSpotlight(value, spotlightAccount)}
                        />
                      )}
                      {page === "Training" && (
                        <NativeTrainingOverview
                          key={uid + ":" + spotlightAccount.epoch}
                          uid={uid}
                          account={spotlightAccount}
                          current={() =>
                            spotlightAccount.current() && routeNow.current === "Training"
                          }
                          refresh={refresh}
                          go={go}
                          history={items}
                          historyStatus={state}
                          onSaved={() => {
                            if (spotlightAccount.current() && routeNow.current === "Training") {
                              refreshProfile();
                              R((x) => x + 1);
                            }
                          }}
                          reloadHistory={() => R((x) => x + 1)}
                        />
                      )}
                      {page === "Spiele" && (
                        <GameShelf
                          key={uid + ":" + spotlightAccount.epoch}
                          uid={uid}
                          current={() =>
                            spotlightAccount.current() && routeNow.current === "Spiele"
                          }
                        />
                      )}
                      {page === "Health" && <Health uid={uid} go={go} account={spotlightAccount} />}
                      {page === "Wecker" && (
                        <NativeAlarm
                          key={uid + ":" + spotlightAccount.epoch}
                          uid={uid}
                          initialTime={pendingAlarmTime.current}
                          account={spotlightAccount}
                        />
                      )}
                      {page === "Marketplace" && (
                        <Marketplace key={uid} uid={uid} go={go} foreground={refresh} />
                      )}
                      {page === "Chat" && <Btn onPress={() => R((x) => x + 1)}>Aktualisieren</Btn>}
                      {page !== "Nexus" && page !== "Training" && !!state && <T>{state}</T>}
                      {chat &&
                        groupNexusDays(items).map((day) => (
                          <View key={day.key}>
                            <View style={{ alignItems: "center", marginVertical: 12 }}>
                              <T size={13} color="#bbb">
                                {nexusDayName(day.at)}
                              </T>
                            </View>
                            {day.bubbles.map(({ message, first, last }) => (
                              <Bubble
                                key={message.id}
                                m={message}
                                first={first}
                                last={last}
                                uid={uid}
                                peer={peer}
                                reply={(m) => {
                                  if (!sending.current) reply(m);
                                }}
                                reload={() => R((x) => x + 1)}
                              />
                            ))}
                          </View>
                        ))}
                    </ScrollView>
                  ))}
              </View>
              {chat && quote && (
                <Pressable
                  disabled={busy}
                  onPress={() => reply(null)}
                  style={{ margin: 12, borderLeftWidth: 3, borderColor: blue, padding: 8 }}
                >
                  <T color={blue} size={13}>
                    Antwort an {quote.user_id === uid ? "dich" : quote.name} · Abbrechen ×
                  </T>
                  <Text numberOfLines={1} style={{ color: "white" }}>
                    {quote.content || "Anhang"}
                  </Text>
                </Pressable>
              )}
              {(ai || (chat && writable(peer))) && (
                <View
                  ref={composer}
                  collapsable={false}
                  style={{
                    ...row,
                    gap: compact ? 0 : 3,
                    width: Math.min(width - 24, width >= 900 ? 832 : 512),
                    alignSelf: "center",
                    marginHorizontal: 12,
                    marginBottom: height > 650 ? Math.max(0, 18 - insets.bottom) : 0,
                    backgroundColor: "#222222",
                    borderRadius: 32,
                    padding: 6,
                  }}
                >
                  {ai && (
                    <Icon
                      I={Plus}
                      label="Anhänge und Werkzeuge öffnen"
                      onPress={() => {
                        if (!busy && !listening && !talk)
                          composer.current?.measureInWindow((x, y) => showPicker({ x: x + 6, y }));
                      }}
                    />
                  )}
                  <TextInput
                    style={{
                      flex: 1,
                      color: "white",
                      fontSize: compact ? 14 : 16,
                      paddingHorizontal: 6,
                      includeFontPadding: false,
                      paddingVertical: 9,
                      maxHeight: 120,
                    }}
                    multiline
                    ref={field}
                    onFocus={() => {
                      if (ai && talk) endVoice();
                    }}
                    maxLength={ai ? 6000 : 2000}
                    editable={!busy}
                    placeholder={busy ? "…" : ai ? "Frag Mira …" : "Nachricht"}
                    placeholderTextColor="#bbb"
                    value={ai ? (request.current ? "" : prompt) : draft}
                    onChangeText={ai ? P : A}
                  />
                  {ai && (
                    <Icon
                      I={Mic}
                      label="Diktat"
                      color={listening ? "#ff6969" : "white"}
                      onPress={() => (talk ? minimize(false) : dictate())}
                    />
                  )}
                  <Icon
                    I={ai && request.current ? Square : ArrowUp}
                    label={ai && request.current ? "Antwort stoppen" : "Senden"}
                    size={22}
                    bg={(ai ? prompt : draft).trim() ? blue : "#828282"}
                    color="#141414"
                    onPress={ai && request.current ? () => request.current?.abort() : send}
                  />
                  {ai && (
                    <Fold away={!!prompt.trim()}>
                      <Icon
                        I={AudioLines}
                        label="Sprachgespräch mit Mira starten"
                        bg="#c1dfff"
                        color="#101820"
                        onPress={startLive}
                      />
                    </Fold>
                  )}
                </View>
              )}
            </>
          )}
          <TrainingTabs page={page} go={go} keyboardVisible={androidKeyboardVisible} />
          <NativeWorkspaceTabs
            page={page}
            go={go}
            current={() => spotlightAccount.current() && routeNow.current === page}
            keyboardVisible={androidKeyboardVisible}
          />
          <Dock dock={dock} go={go} active={activeTab} page={page} />
        </KeyboardAvoidingView>
      </SafeAreaView>
      <NativeShareReview
        record={incomingShare}
        account={spotlightAccount}
        accountLabel={accountContact || profile.display_name || "Aktuell angemeldetes Alo-Konto"}
        isPending={sharePending}
        finish={shareDone}
      />
    </Theme.Provider>
  );
}
import { GameShelf } from "./GameShelf";
import { NativeGameSettings } from "./NativeGameSettings";
function App() {
  const [session, set] = useState(undefined);
  const [launcherIntent, setLauncherIntent] = useState(null);
  const [incomingShare, setIncomingShare] = useState(null);
  const shareReceiver = useRef(null);
  const accountScope = useRef(createSpotlightAccountScope()).current;
  useEffect(() => {
    const launcher = createLauncherRouteReceiver(setLauncherIntent);
    const stopLauncher = subscribeLauncherLinks(launcher);
    const share = createIncomingShareReceiver(
      nativeIncomingShareBridge(),
      randomUUID,
      setIncomingShare,
      AppState.currentState === "active",
    );
    shareReceiver.current = share;
    const { data } = db.auth.onAuthStateChange((_, s) => {
      accountScope.update(s?.user.id ?? null);
      launcher.account(s ? accountScope.capture(s.user.id) : null);
      // Anonymous or signed-out sessions never arm the external share target.
      share.account(s?.user.is_anonymous === false ? accountScope.capture(s.user.id) : null);
      set(s);
    });
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        db.auth.startAutoRefresh();
        share.foreground();
      } else {
        db.auth.stopAutoRefresh();
        share.background();
      }
    });
    return () => {
      accountScope.update(null);
      stopLauncher();
      launcher.close();
      if (shareReceiver.current === share) shareReceiver.current = null;
      share.close();
      data.subscription.unsubscribe();
      sub.remove();
    };
  }, [accountScope]);
  const spotlightAccount = session && accountScope.capture(session.user.id);
  return (
    <SafeAreaProvider>
      {session ? (
        <Shell
          key={session.user.id + ":" + spotlightAccount.epoch}
          uid={session.user.id}
          accountContact={session.user.is_anonymous === false ? session.user.email : undefined}
          registeredAccount={session.user.is_anonymous === false}
          spotlightAccount={spotlightAccount}
          launcherIntent={launcherIntent}
          incomingShare={incomingShare}
          sharePending={(record) => shareReceiver.current?.isCurrent(record) === true}
          shareDone={(record) => shareReceiver.current?.dismiss(record) === true}
        />
      ) : (
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
          <StatusBar barStyle="light-content" />
          {session === null ? <Login /> : null}
        </SafeAreaView>
      )}
    </SafeAreaProvider>
  );
}
registerRootComponent(App);
