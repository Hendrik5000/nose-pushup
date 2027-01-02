import React, { useEffect, useRef, useState } from "react";
import { Modal, PermissionsAndroid, Platform, useWindowDimensions } from "react-native";
import { View, Text, ScrollView, Pressable, LinearGradient, useTheme } from "./Theme";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import X from "lucide-react-native/icons/x";
import MessageSquareText from "lucide-react-native/icons/message-square-text";
import AudioLines from "lucide-react-native/icons/audio-lines";
import PawPrint from "lucide-react-native/icons/paw-print";
import KeyRound from "lucide-react-native/icons/key-round";
import ListChecks from "lucide-react-native/icons/list-checks";
import CodeXml from "lucide-react-native/icons/code-xml";
import Brain from "lucide-react-native/icons/brain";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Send from "lucide-react-native/icons/send";
import Mic from "lucide-react-native/icons/mic";
import ChartNoAxesColumn from "lucide-react-native/icons/chart-no-axes-column";
import Moon from "lucide-react-native/icons/moon";
import { Robot, MiraMark } from "./Art";
import { Pets, SelectedCompanion } from "./Welcome";
import { MIRA_MASCOTS } from "./SoftPets";
import { settingsStops } from "./app-icon-colors";
import { NativeMiraModelNotice } from "./NativeMiraModelNotice";
import { NativeMiraReplySettings } from "./NativeMiraReplySettings";
import { NativeMiraVoiceChoice } from "./NativeMiraVoiceChoice";
import { NativeMiraMemorySettings } from "./NativeMiraMemorySettings";
import { NativeMiraActivity } from "./NativeMiraActivity";

const typography = {
  color: "#fafafa",
  fontWeight: "600",
  fontSize: 16,
  lineHeight: 22,
};
const sub = { color: "#b9b9b9", fontSize: 14, lineHeight: 20 };
const row = { flexDirection: "row", alignItems: "center", gap: 14 };
const missing = "In Android noch nicht verfügbar";

export function NativeMiraSettingsHeader({ close }) {
  const { width } = useWindowDimensions();
  const { light } = useTheme();
  return (
    <View
      style={{
        ...row,
        paddingHorizontal: 16,
        paddingTop: 4,
        paddingBottom: 8,
        minHeight: 54,
        gap: 8,
      }}
    >
      <Pressable
        originalColors
        accessibilityRole="button"
        accessibilityLabel="Mira-Einstellungen schließen"
        onPress={close}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: light ? "#ededed" : "#161616",
        }}
      >
        <ArrowLeft color={light ? "#171717" : "#fafafa"} size={20} />
      </Pressable>
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          ...typography,
          flex: 1,
          minWidth: 0,
          textAlign: "center",
          fontSize: width < 360 ? 18 : 21,
          fontWeight: "700",
        }}
      >
        Mira-Einstellungen
      </Text>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <MiraMark size={24} />
      </View>
    </View>
  );
}
function Picture({ icon: Icon, turn, light }) {
  const colors = settingsStops(turn, light);
  return (
    <LinearGradient
      originalColors
      colors={colors.background}
      start={{ x: 0.18, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={{
        width: 44,
        height: 44,
        borderRadius: 15,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon color={colors.ink} size={21} />
    </LinearGradient>
  );
}
function Place({ item, light, open, current }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title}
      accessibilityHint={item.state}
      accessibilityState={{
        disabled: !item.action,
        expanded: item.action ? open === item.id : undefined,
      }}
      disabled={!item.action}
      onPress={() => {
        if (item.action && current()) item.action();
      }}
      style={({ pressed }) => ({
        ...row,
        minHeight: 60,
        paddingVertical: 8,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ opacity: item.action ? 1 : 0.52 }}>
        <Picture icon={item.icon} turn={item.turn} light={light} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ ...typography, opacity: item.action ? 1 : 0.66 }}>{item.title}</Text>
        <Text style={sub}>{item.state}</Text>
      </View>
      {item.action && <ChevronRight color={light ? "#686868" : "#aaa"} size={16} />}
    </Pressable>
  );
}
function Button({ label, press, disabled = false, main = false }) {
  const { light } = useTheme();
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={press}
      style={({ pressed }) => ({
        minHeight: 44,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 14,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: main ? (light ? "#171717" : "#fafafa") : light ? "#eeeeee" : "#292929",
        opacity: disabled || pressed ? 0.55 : 1,
      })}
    >
      <Text
        originalColors
        style={{
          fontSize: 14,
          fontWeight: "600",
          color: main ? (light ? "white" : "#171717") : light ? "#171717" : "#fafafa",
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function SimpleSwitch({ label, hint, checked, ready, onPress }) {
  const { light } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ checked: !!checked, disabled: !ready }}
      disabled={!ready}
      onPress={onPress}
      style={{ ...row, minHeight: 56 }}
    >
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={typography}>{label}</Text>
        <Text style={sub}>{hint}</Text>
      </View>
      <View
        originalColors
        style={{
          width: 34,
          height: 20,
          padding: 2,
          borderRadius: 10,
          backgroundColor: checked ? (light ? "#252525" : "#e1e1e1") : light ? "#777" : "#5f5f5f",
          alignItems: checked ? "flex-end" : "flex-start",
        }}
      >
        <View
          originalColors
          style={{
            width: 16,
            height: 16,
            borderRadius: 8,
            backgroundColor: checked && !light ? "#151515" : "#fff",
          }}
        />
      </View>
    </Pressable>
  );
}
export function NativeMiraSettings({
  account,
  gateway,
  replyClient,
  activityStore,
  openWork,
  receipt,
  voiceChoice,
  tempoCloud,
  loadTempoCloud,
  saveTempoCloud,
  applyTempoFromAccount,
  bottomInset = 0,
  voiceReady,
  voiceError,
  listVoices,
  saveVoiceChoice,
  previewVoice,
  current,
  localReady,
  localError,
  mascot,
  mascotStatus,
  scene,
  readReplies,
  onMascot,
  onLoadMascot,
  onRetry,
  onScene,
  onReadReplies,
  sessionCount,
  go,
}) {
  const { width, height } = useWindowDimensions();
  const { light } = useTheme();
  const [open, setOpen] = useState(null);
  const [mic, setMic] = useState(null);
  const [checking, setChecking] = useState(false);
  const live = useRef(true),
    sequence = useRef(0);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      sequence.current++;
    };
  }, []);
  const choose = (id) => {
    if (current()) {
      sequence.current++;
      setMic(null);
      setChecking(false);
      setOpen(id);
    }
  };
  const close = () => {
    sequence.current++;
    setMic(null);
    setChecking(false);
    setOpen(null);
  };
  async function checkMic() {
    if (!current() || checking) return;
    const seq = ++sequence.current;
    setChecking(true);
    let result = "Auf diesem Gerät nicht verfügbar.";
    try {
      if (Platform.OS === "android")
        result = (await PermissionsAndroid.check("android.permission.RECORD_AUDIO"))
          ? "Mikrofonberechtigung erteilt."
          : "Mikrofonberechtigung fehlt.";
    } catch {
      result = "Berechtigungsstatus konnte nicht gelesen werden.";
    }
    if (live.current && sequence.current === seq && current()) {
      setMic(result);
      setChecking(false);
    }
  }
  const petName = MIRA_MASCOTS.find((x) => x.id === mascot)?.label;
  const confirmed =
    receipt?.owner === account?.owner &&
    receipt?.epoch === account?.epoch &&
    receipt?.provider === "google" &&
    receipt?.model === "gemini-3.1-flash-lite" &&
    current();
  const groups = [
    {
      title: "So ist Mira",
      rows: [
        {
          id: "reply",
          title: "Antwortstil",
          icon: MessageSquareText,
          turn: 0,
          state: replyClient ? "Länge, Sprache, Ansprache und Ton" : missing,
          action: replyClient ? () => choose("reply") : undefined,
        },
        {
          id: "voice",
          title: "Miras Stimme",
          icon: AudioLines,
          turn: 40,
          state: localReady
            ? voiceReady && voiceChoice
              ? (voiceChoice.voice ? "Gerätestimme" : "Standardstimme") +
                ", Tempo " +
                (voiceChoice.tempo === "calm"
                  ? "ruhig"
                  : voiceChoice.tempo === "brisk"
                    ? "zügig"
                    : "normal")
              : readReplies
                ? "Antworten vorlesen · Ein"
                : "Antworten vorlesen · Aus"
            : "Wird geladen",
          action: () => choose("voice"),
        },
        {
          id: "pet",
          title: "Alo Pets",
          icon: PawPrint,
          turn: 140,
          state: localReady ? (petName ?? "Persönliche Auswahl") : "Wird geladen",
          action: () => choose("pet"),
        },
      ],
    },
    {
      title: "Zugang zur KI",
      rows: [
        {
          id: "access",
          title: "KI-Anbieter",
          icon: KeyRound,
          turn: 70,
          state: "Google Gemini · Android-Modell",
          action: () => choose("access"),
        },
      ],
    },
    {
      title: "Agent und Alo Code",
      rows: [
        {
          id: "agent",
          title: "Agent",
          icon: ListChecks,
          turn: -20,
          state: openWork ? "Textaufträge · noch keine externen Aktionen" : missing,
          action: openWork
            ? () => {
                if (current()) openWork("agent");
              }
            : undefined,
        },
        {
          id: "code",
          title: "Alo Code",
          icon: CodeXml,
          turn: 85,
          state: openWork ? "Codevorschläge · kein Repositoryzugriff" : missing,
          action: openWork
            ? () => {
                if (current()) openWork("code");
              }
            : undefined,
        },
      ],
    },
    {
      title: "Deine Daten",
      rows: [
        {
          id: "memory",
          title: "Mira-Gedächtnis",
          icon: Brain,
          turn: -95,
          state: replyClient ? "Kontonotizen anzeigen und verwalten" : missing,
          action: replyClient ? () => choose("memory") : undefined,
        },
        {
          id: "grants",
          title: "Datenfreigaben",
          icon: ShieldCheck,
          turn: -125,
          state: missing,
        },
        {
          id: "sent",
          title: "Daten, die beim Senden mitgehen",
          icon: Send,
          turn: 170,
          state: "Nur deine Frage und der Verlauf des Chats",
          action: () => choose("sent"),
        },
        {
          id: "mic",
          title: "Spracheingabe",
          icon: Mic,
          turn: -60,
          state: "Mikrofonberechtigung prüfen",
          action: () => choose("mic"),
        },
        {
          id: "usage",
          title: "Nutzung und Aktivität",
          icon: ChartNoAxesColumn,
          turn: 20,
          state: `${sessionCount} lokale ${sessionCount === 1 ? "Unterhaltung" : "Unterhaltungen"}`,
          action: () => choose("usage"),
        },
      ],
    },
    {
      title: "Geräteeinstellungen",
      rows: [
        {
          id: "scene",
          title: "Mondlandschaft",
          icon: Moon,
          turn: 60,
          state: localReady ? (scene ? "Ein" : "Aus") : "Wird geladen",
          action: () => choose("scene"),
        },
      ],
    },
  ];
  const active = groups.flatMap((g) => g.rows).find((item) => item.id === open && item.action);
  const colors = settingsStops(confirmed ? 0 : 60, light);
  const useColumns = width >= 768;
  const navigate = (page) => {
    if (current()) {
      close();
      go(page);
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <LinearGradient
        originalColors
        colors={colors.background}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ ...row, flexWrap: "wrap", padding: 18, borderRadius: 24, minHeight: 122 }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ width: 66, alignItems: "center", justifyContent: "center" }}
        >
          {localReady && petName ? (
            <Robot variant={mascot} width={66} happy />
          ) : (
            <MiraMark size={42} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 120, gap: 2 }}>
          <Text
            originalColors
            style={{
              color: colors.ink,
              fontSize: 18,
              fontWeight: "700",
              lineHeight: 23,
            }}
          >
            {confirmed ? "Mira ist erreichbar" : "Miras Zugang prüfen"}
          </Text>
          <Text originalColors style={{ color: colors.ink, fontSize: 14, lineHeight: 20 }}>
            {confirmed
              ? "Letzte Antwort: Google Gemini bestätigt"
              : "Android nutzt Gemini 3.1 Flash-Lite. Zugang und Kontingent noch nicht bestätigt."}
          </Text>
        </View>
      </LinearGradient>
      <View
        style={{
          flexDirection: useColumns ? "row" : "column",
          flexWrap: useColumns ? "wrap" : "nowrap",
          columnGap: 32,
          rowGap: 8,
        }}
      >
        {groups.map((group) => (
          <View
            key={group.title}
            style={{
              flexBasis: useColumns ? "46%" : undefined,
              flexGrow: useColumns ? 1 : 0,
              minWidth: 0,
              paddingTop: 16,
              paddingBottom: 8,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{
                ...typography,
                fontSize: 20,
                lineHeight: 26,
                fontWeight: "700",
                marginBottom: 4,
              }}
            >
              {group.title}
            </Text>
            {group.rows.map((item) => (
              <Place key={item.id} item={item} light={light} open={open} current={current} />
            ))}
          </View>
        ))}
      </View>
      <Modal transparent visible={!!active} onRequestClose={close} animationType="none">
        {active && (
          <View
            style={{
              flex: 1,
              justifyContent: width >= 640 ? "center" : "flex-end",
              alignItems: "center",
              backgroundColor: "#000000b3",
            }}
          >
            <Pressable
              accessibilityLabel="Mira-Detail schließen"
              onPress={close}
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                right: 0,
                left: 0,
              }}
            />
            <View
              originalColors
              accessibilityViewIsModal
              style={{
                backgroundColor: light ? "#ffffff" : "#191919",
                width: width >= 640 ? Math.min(width - 48, 672) : "100%",
                maxHeight: Math.min(height * 0.88, 736),
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                borderBottomLeftRadius: width >= 640 ? 24 : 0,
                borderBottomRightRadius: width >= 640 ? 24 : 0,
                borderWidth: 1,
                borderColor: light ? "#dddddd" : "#343434",
                overflow: "hidden",
                paddingTop: width >= 640 ? 16 : 8,
                paddingBottom: width >= 640 ? 12 : Math.max(12, bottomInset),
              }}
            >
              {width < 640 && (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  originalColors
                  style={{
                    width: 38,
                    height: 4,
                    borderRadius: 8,
                    alignSelf: "center",
                    backgroundColor: light ? "#b9b9b9" : "#4c4c4c",
                    marginBottom: 9,
                  }}
                />
              )}
              <View
                style={{ ...row, paddingHorizontal: 18, paddingBottom: 12, alignItems: "center" }}
              >
                <Picture icon={active.icon} turn={active.turn} light={light} />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text
                    accessibilityRole="header"
                    style={{ ...typography, fontSize: 20, lineHeight: 25, fontWeight: "700" }}
                  >
                    {active.title}
                  </Text>
                  <Text style={sub}>{active.state}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Einstellungsfenster schließen"
                  onPress={close}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 24,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: light ? "#ededed" : "#080808",
                  }}
                >
                  <X color={light ? "#232323" : "#bbb"} size={19} />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  paddingHorizontal: 18,
                  paddingBottom: 18,
                  gap: 12,
                }}
              >
                {open === "reply" && (
                  <NativeMiraReplySettings
                    client={replyClient}
                    account={account}
                    current={current}
                    receipt={receipt}
                  />
                )}
                {open === "voice" && (
                  <>
                    {voiceChoice && (
                      <NativeMiraVoiceChoice
                        choice={voiceChoice}
                        ready={voiceReady}
                        error={voiceError}
                        current={current}
                        listVoices={listVoices}
                        saveChoice={saveVoiceChoice}
                        tempoCloud={tempoCloud}
                        loadTempoCloud={loadTempoCloud}
                        saveTempoCloud={saveTempoCloud}
                        applyTempoFromAccount={applyTempoFromAccount}
                        previewVoice={previewVoice}
                      />
                    )}
                    <SimpleSwitch
                      label="Antworten vorlesen"
                      hint="Systemstimme auf diesem Gerät"
                      checked={readReplies}
                      ready={localReady}
                      onPress={() => {
                        if (current()) onReadReplies();
                      }}
                    />
                  </>
                )}
                {open === "pet" && (
                  <>
                    {localReady && <SelectedCompanion selected={mascot} />}
                    <Pets
                      selected={mascot}
                      pick={(pet) => {
                        if (current() && localReady) onMascot(pet);
                      }}
                    />
                    <Text accessibilityLiveRegion="polite" style={sub}>
                      {mascotStatus}
                    </Text>
                    {localError && (
                      <Button
                        label="Geräteeinstellungen erneut laden"
                        press={() => {
                          if (current()) onRetry();
                        }}
                      />
                    )}
                    <Button
                      label="Kontowert laden"
                      disabled={!localReady}
                      press={() => {
                        if (current()) onLoadMascot();
                      }}
                    />
                  </>
                )}
                {open === "access" && (
                  <NativeMiraModelNotice
                    account={account}
                    gateway={gateway}
                    receipt={receipt}
                    initialExpanded
                  />
                )}
                {open === "memory" && (
                  <NativeMiraMemorySettings
                    client={replyClient}
                    account={account}
                    current={current}
                  />
                )}
                {open === "sent" && (
                  <>
                    <Text style={typography}>Was an Alo gesendet wird</Text>
                    <Text style={sub}>
                      Bei einer Online-Frage: die aktuelle Nachricht und bis zu sieben vollständige
                      vorherige Frage-Antwort-Paare. Alo bestätigt dein Konto serverseitig.
                    </Text>
                    <Text style={typography}>Was Gemini erhält</Text>
                    <Text style={sub}>
                      Die Gesprächsnachrichten und Miras Systemanweisung. Kein automatisch
                      hinzugefügter Kalender, Gesundheitsverlauf oder Nexus-Inhalt. Lokale
                      Werkzeugaktionen können ohne Anbieteraufruf funktionieren.
                    </Text>
                    <Text style={sub}>
                      Der API-Schlüssel bleibt serverseitig; diese Ansicht lädt keine Schlüssel und
                      keinen Gesprächsinhalt.
                    </Text>
                  </>
                )}
                {open === "mic" && (
                  <>
                    <Text style={sub}>
                      Spracheingabe verwendet die Android-Spracherkennung nur während des
                      ausdrücklich gestarteten Sprachdialogs oder Diktats. Kein Hintergrundmikrofon.
                    </Text>
                    <Button
                      label={checking ? "Wird geprüft …" : "Mikrofonberechtigung prüfen"}
                      disabled={checking}
                      press={checkMic}
                    />
                    {mic && (
                      <Text style={sub} accessibilityLiveRegion="polite">
                        {mic}
                      </Text>
                    )}
                    <Text style={sub}>
                      Die tatsächliche Audioverarbeitung hängt vom gewählten Android-Sprachdienst
                      ab. Diese Prüfung nimmt nichts auf.
                    </Text>
                  </>
                )}
                {open === "usage" && (
                  <>
                    <Text style={sub}>
                      Lokale Unterhaltungen auf diesem Gerät: {sessionCount}. Die
                      Web-Nutzungsstatistik und Provider-Kontingente werden hier noch nicht
                      bestätigt.
                    </Text>
                    <NativeMiraActivity store={activityStore} account={account} current={current} />
                    <Button
                      label="Gesprächsverlauf öffnen"
                      main
                      press={() => navigate("Verlauf")}
                    />
                    <Button
                      label="Aufgaben & Beispiele öffnen"
                      press={() => navigate("Aufgaben")}
                    />
                    <Button label="Profil öffnen" press={() => navigate("Profil")} />
                  </>
                )}
                {open === "scene" && (
                  <SimpleSwitch
                    label="Mondlandschaft"
                    hint="Hintergrund in Mira auf diesem Gerät"
                    checked={scene}
                    ready={localReady}
                    onPress={() => {
                      if (current()) onScene();
                    }}
                  />
                )}
              </ScrollView>
            </View>
          </View>
        )}
      </Modal>
    </View>
  );
}
