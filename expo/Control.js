import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  Text,
  View,
  ScrollView,
  TextInput,
  Switch,
  useColorScheme,
  Alert,
} from "react-native";
import { playNativeTap } from "./native-haptic-feedback";
import { SvgXml } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import * as vault from "expo-secure-store";
import Home from "lucide-react-native/icons/house";
import School from "lucide-react-native/icons/graduation-cap";
import Gym from "lucide-react-native/icons/dumbbell";
import Games from "lucide-react-native/icons/gamepad-2";
import Night from "lucide-react-native/icons/moon";
import Clock from "lucide-react-native/icons/clock-3";
import AudioLines from "lucide-react-native/icons/audio-lines";
import Arrow from "lucide-react-native/icons/chevron-right";
import Orbit from "lucide-react-native/icons/orbit";
import Close from "lucide-react-native/icons/x";
import Back from "lucide-react-native/icons/arrow-left";
import { Universe } from "./Universe";
import {
  DEFAULT_SPACES,
  parseSpaces,
  spaceAt,
  SPACE_IDS,
  spaceScheduleFromState,
  spaceScheduleToState,
} from "./space-schedule";
import { NativeSpaceAccount } from "./NativeSpaceAccount";
import { sameSpaceSchedule } from "./native-space-account";
import skies from "./skies.json";
const spaces = {
  own: ["Alltag", Home, "#c3ccd8", null, "", ["Training", "Health", "Nexus"]],
  school: ["Schule", School, "#ffbd66", "dawn", "Stundenplan und Aufgaben zuerst", ["Mira"]],
  gym: [
    "Gym",
    Gym,
    "#6fe3a1",
    "forest",
    "Alles für dein Training",
    ["Training", "Übungen", "Programme"],
  ],
  gaming: [
    "Gaming",
    Games,
    "#d59bff",
    "ocean",
    "Spiele, Duelle und Freunde",
    ["Spiele", "Rangliste", "Nexus"],
  ],
  night: ["Nacht", Night, "#a9b7ff", "aurora", "Ruhig in den Feierabend", ["Health"]],
  times: ["Zeiten", Clock, "#c3ccd8"],
};
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const center = { justifyContent: "center", alignItems: "center" };
const text = { fontSize: 15, fontWeight: "700" };
const defaults = { schedule: DEFAULT_SPACES, sound: true, haptic: true, mode: "dark" };
export function useControl(uid, account) {
  const key = "alo.control." + uid;
  const [prefs, set] = useState(defaults),
    [ready, enable] = useState(false),
    [panel, setPanel] = useState(null),
    [now, time] = useState(new Date());
  const writes = useRef(Promise.resolve());
  const applyingSpace = useRef(false);
  const latest = useRef(defaults);
  const mounted = useRef(false);
  const current = () => mounted.current && account.owner === uid && account.current();
  function show(next) {
    if (current()) setPanel(next);
  }
  useEffect(() => {
    let alive = true;
    mounted.current = true;
    vault
      .getItemAsync(key)
      .then((raw) => {
        if (!alive || !current()) return;
        if (raw) {
          const p = JSON.parse(raw);
          latest.current = {
            schedule: parseSpaces(JSON.stringify(p.schedule)),
            sound: p.sound !== false,
            haptic: p.haptic !== false,
            mode: ["system", "light", "dark"].includes(p.mode) ? p.mode : "dark",
          };
          set(latest.current);
        }
        enable(true);
      })
      .catch(() => {
        if (alive && current()) Alert.alert("Kontrollzentrum konnte nicht geladen werden.");
      });
    const timer = setInterval(() => time(new Date()), 15000);
    return () => {
      alive = false;
      mounted.current = false;
      clearInterval(timer);
    };
  }, [key]);
  function save(patch) {
    if (!ready || !current() || applyingSpace.current) return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    set(next);
    time(new Date());
    writes.current = writes.current
      .then(() => {
        if (current()) return vault.setItemAsync(key, JSON.stringify(next));
      })
      .catch(() => {
        if (current()) Alert.alert("Einstellungen konnten nicht gespeichert werden.");
      });
  }
  function getSpaceSchedule() {
    return ready && current() ? spaceScheduleFromState(latest.current.schedule) : null;
  }
  async function applySpaceSchedule(value, expected, scopeCurrent) {
    const schedule = spaceScheduleToState(value);
    const valid = () => ready && current() && scopeCurrent?.() === true;
    if (
      !schedule ||
      applyingSpace.current ||
      !valid() ||
      !sameSpaceSchedule(getSpaceSchedule(), expected)
    )
      return false;
    applyingSpace.current = true;
    try {
      await writes.current;
      if (!valid() || !sameSpaceSchedule(getSpaceSchedule(), expected)) return false;
      const next = { ...latest.current, schedule };
      const payload = JSON.stringify(next);
      await vault.setItemAsync(key, payload);
      if (!valid()) return false;
      const observed = await vault.getItemAsync(key);
      if (!valid() || observed !== payload) return false;
      latest.current = next;
      set(next);
      time(new Date());
      return true;
    } catch {
      return false;
    } finally {
      applyingSpace.current = false;
    }
  }
  const scheme = useColorScheme();
  const light = prefs.mode === "light" || (prefs.mode === "system" && scheme === "light");
  const active = spaceAt(prefs.schedule, now) || "own";
  return {
    ...prefs,
    light,
    ready,
    current,
    active,
    show,
    panel,
    save,
    getSpaceSchedule,
    applySpaceSchedule,
    spaceAccountEpoch: account.epoch,
    ink: light ? "#16171a" : "#fafafa",
    bg: light ? "#fff" : "#17181b",
    sub: light ? "#585a60" : "#bbbdc4",
    surface: light ? "#ededf0" : "#292a30",
    tap() {
      playNativeTap({ enabled: ready && latest.current.haptic, current });
    },
  };
}
function Spaces({ control: c, timesPanel = "Zeiten" }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 4, flexGrow: 1 }}
    >
      {Object.entries(spaces).map(([id, [label, Icon, color]]) => {
        const on = c.active === id || (id === "times" && c.schedule.auto);
        const hue =
          c.bg === "#fff"
            ? { school: "#a85b00", gym: "#0f7a43", gaming: "#8a2fc4", night: "#3b4cc0" }[id] ||
              "#4f5b6b"
            : color;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={"Space " + label}
            accessibilityState={{ selected: on }}
            disabled={!c.ready}
            android_disableSound={!c.sound}
            onPress={() => {
              c.tap();
              if (id === "times") c.show(timesPanel);
              else
                c.save({
                  schedule: { ...c.schedule, chosen: id === "own" ? null : id, auto: false },
                });
            }}
            style={{
              ...center,
              gap: 3,
              flexGrow: 1,
              minHeight: 58,
              borderRadius: 18,
              paddingHorizontal: 4,
              backgroundColor: on ? hue + "33" : "transparent",
              borderWidth: 1.5,
              borderColor: on ? hue : "transparent",
            }}
          >
            <Icon color={hue} size={22} style={{ transform: [{ scale: on ? 1.16 : 1 }] }} />
            <Text style={{ fontWeight: "600", fontSize: 12, color: c.ink }}>{label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
export function SpaceHero({ control: c, name, go }) {
  const [title, , color, sky, line, links] = spaces[c.active];
  return (
    <View style={{ gap: 14 }}>
      <View
        style={{
          borderRadius: 24,
          overflow: "hidden",
          backgroundColor: c.bg,
          padding: 18,
          gap: 8,
          borderColor: color + "88",
          borderWidth: sky ? 2 : 0,
        }}
      >
        {sky && (
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
          >
            <SvgXml
              xml={skies[sky]}
              width="100%"
              height="100%"
              preserveAspectRatio="xMidYMid slice"
            />
            <View
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: "#0006",
              }}
            />
          </View>
        )}
        <Text style={{ ...text, fontSize: 26, color: sky ? "white" : c.ink }}>Hallo {name}</Text>
        {!!sky && (
          <Text style={{ ...text, color: "white" }}>
            {title} · {line}
          </Text>
        )}
        <View style={{ ...row, flexWrap: "wrap" }}>
          {links.map((link) => (
            <Pressable
              key={link}
              android_disableSound={!c.sound}
              style={{
                ...center,
                minHeight: 44,
                backgroundColor: sky ? "#151521dd" : c.surface,
                paddingHorizontal: 12,
                borderRadius: 18,
              }}
              onPress={() => {
                c.tap();
                go(link);
              }}
            >
              <Text style={{ color: sky ? "white" : c.ink, fontWeight: "600" }}>{link}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Spaces control={c} />
    </View>
  );
}
function Times({ control: c, backPanel = "Kontrollzentrum" }) {
  const [values, set] = useState(
    Object.fromEntries(
      SPACE_IDS.map((id) => {
        const t = c.schedule.starts[id];
        return [id, [Math.floor(t / 60), t % 60].map((n) => String(n).padStart(2, "0")).join(":")];
      }),
    ),
  );
  function save() {
    const starts = {};
    for (const id of SPACE_IDS) {
      if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(values[id]))
        return Alert.alert("Uhrzeit im Format 07:00 eingeben.");
      const [h, m] = values[id].split(":").map(Number);
      starts[id] = h * 60 + m;
    }
    if (new Set(Object.values(starts)).size !== 4)
      return Alert.alert("Wähle unterschiedliche Startzeiten.");
    c.save({ schedule: { ...c.schedule, starts } });
    c.show(backPanel);
  }
  return (
    <View style={{ gap: 16 }}>
      <View style={{ ...row, justifyContent: "space-between" }}>
        <Text style={{ ...text, color: c.ink }}>Automatisch wechseln</Text>
        <Switch
          accessibilityLabel="Automatisch wechseln"
          value={c.schedule.auto}
          disabled={!c.ready}
          onValueChange={(auto) => c.save({ schedule: { ...c.schedule, auto } })}
        />
      </View>
      {SPACE_IDS.map((id) => (
        <View key={id} style={{ ...row, justifyContent: "space-between" }}>
          <Text style={{ ...text, color: c.ink }}>{spaces[id][0]}</Text>
          <TextInput
            accessibilityLabel={"Start " + spaces[id][0]}
            value={values[id]}
            onChangeText={(t) => set({ ...values, [id]: t })}
            maxLength={5}
            selectTextOnFocus
            style={{
              fontSize: 18,
              color: c.ink,
              paddingHorizontal: 16,
              minHeight: 46,
              backgroundColor: c.surface,
              borderRadius: 16,
            }}
          />
        </View>
      ))}
      <Text style={{ color: c.sub }}>Am Wochenende bleibt statt Schule dein Alltag aktiv.</Text>
      <Pressable
        onPress={save}
        disabled={!c.ready}
        style={{ ...center, minHeight: 48, backgroundColor: c.ink, borderRadius: 22 }}
      >
        <Text style={{ ...text, color: c.bg }}>Speichern</Text>
      </Pressable>
    </View>
  );
}
export function Control({ control: c, uid, level, go, dm, voice, restore, end }) {
  if (!c.current() || !c.panel) return null;
  const main = c.panel === "Kontrollzentrum",
    fromTools = c.panel === "Werkzeuge/Universum",
    spaceTool = c.panel === "Werkzeuge/Spaces",
    spaceTimes = c.panel === "Werkzeuge/Spaces/Zeiten",
    universe = fromTools || c.panel === "Alo Universum";
  function close() {
    c.show(null);
  }
  function back() {
    c.show(
      spaceTimes ? "Werkzeuge/Spaces" : main || fromTools || spaceTool ? null : "Kontrollzentrum",
    );
  }
  const title = { ...text, color: c.ink, marginBottom: 8 };
  function item(Icon, label, detail, press, isSky = false) {
    const inner = (
      <View style={{ ...row, gap: 12, minHeight: 58, paddingVertical: 9, paddingHorizontal: 16 }}>
        <Icon color={isSky ? "#ffd98a" : "#7cc7ff"} size={22} />
        <View style={{ flex: 1 }}>
          <Text style={{ ...text, color: "white" }}>{label}</Text>
          <Text style={{ color: "#ddd", fontSize: 13 }}>{detail}</Text>
        </View>
        <Arrow color="white" size={22} />
      </View>
    );
    return (
      <Pressable
        android_disableSound={!c.sound}
        onPress={() => {
          c.tap();
          press();
        }}
        style={{
          borderRadius: 20,
          overflow: "hidden",
          backgroundColor: "black",
          borderWidth: 1,
          borderColor: "#ffffff2e",
        }}
      >
        {isSky ? (
          <LinearGradient
            colors={["#5b3fa8", "#1a1546", "#0a0a20"]}
            start={{ x: 0.85, y: 0 }}
            end={{ x: 0, y: 0.9 }}
          >
            {inner}
          </LinearGradient>
        ) : (
          inner
        )}
      </Pressable>
    );
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={back}>
      <View style={{ ...center, flex: 1, backgroundColor: "#000a", paddingHorizontal: 16 }}>
        <Pressable
          accessibilityLabel="Schließen"
          style={{ position: "absolute", width: "100%", height: "100%" }}
          onPress={close}
        />
        <View
          style={{
            width: "100%",
            maxWidth: universe ? 688 : 490,
            maxHeight: "88%",
            borderRadius: 28,
            padding: 20,
            backgroundColor: universe ? "#101020" : c.bg,
          }}
        >
          <View style={{ ...row, marginBottom: 14 }}>
            {!main && (
              <Pressable accessibilityLabel="Zurück" hitSlop={10} onPress={back}>
                <Back size={22} color={universe ? "white" : c.ink} />
              </Pressable>
            )}
            <Text style={{ ...text, fontSize: 21, color: universe ? "white" : c.ink, flex: 1 }}>
              {universe
                ? "Alo Universum"
                : spaceTool
                  ? "Alo Spaces"
                  : spaceTimes
                    ? "Zeiten"
                    : c.panel}
            </Text>
            <Pressable accessibilityLabel="Kontrollzentrum schließen" hitSlop={12} onPress={close}>
              <Close size={22} color={universe ? "white" : c.ink} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 22 }}>
            {universe ? (
              <Universe
                uid={uid}
                level={level}
                feedback={c}
                visit={(p) => {
                  close();
                  go(p);
                }}
                dm={(x) => {
                  close();
                  dm(x);
                }}
              />
            ) : spaceTool ? (
              <View style={{ gap: 16 }}>
                <Text style={{ color: c.sub }}>Wähle die passende Ansicht für deinen Alltag.</Text>
                <Text style={title}>
                  {c.ready ? "Aktiv: " + spaces[c.active][0] : "Einstellungen werden geladen …"}
                </Text>
                <Spaces control={c} timesPanel="Werkzeuge/Spaces/Zeiten" />
                <Text style={{ color: c.sub }}>
                  Keine automatische Web-Synchronisierung. Der Kontoabgleich erfolgt nur nach deiner
                  Auswahl.
                </Text>
                {Number.isSafeInteger(c.spaceAccountEpoch) &&
                  c.spaceAccountEpoch >= 0 &&
                  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(uid) && (
                    <NativeSpaceAccount control={c} uid={uid} />
                  )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (!c.current()) return;
                    close();
                    go("Dashboard");
                  }}
                  style={{ ...center, minHeight: 48, backgroundColor: c.ink, borderRadius: 22 }}
                >
                  <Text style={{ ...text, color: c.bg }}>Dashboard öffnen</Text>
                </Pressable>
              </View>
            ) : !main ? (
              <Times control={c} backPanel={spaceTimes ? "Werkzeuge/Spaces" : "Kontrollzentrum"} />
            ) : (
              <>
                <Text style={{ color: c.sub }}>Was läuft, was wartet und wie Alo aussieht</Text>
                <View>
                  <Text style={title}>Läuft gerade</Text>
                  {voice ? (
                    <>
                      {item(AudioLines, voice, "Gespräch mit Mira", () => {
                        close();
                        restore();
                      })}
                      <Pressable onPress={end} style={{ paddingVertical: 12 }}>
                        <Text style={{ color: c.bg === "#fff" ? "#a12119" : "#ffaca5" }}>
                          Gespräch mit Mira beenden
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <Text style={{ color: c.sub }}>Gerade läuft nichts.</Text>
                  )}
                </View>
                <View>
                  <Text style={title}>Dein Dashboard</Text>
                  <Spaces control={c} />
                  <Pressable
                    onPress={() => {
                      close();
                      go("Dashboard");
                    }}
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <Text style={{ ...text, color: c.ink }}>Dashboard öffnen →</Text>
                  </Pressable>
                </View>
                <View>
                  <Text style={title}>Darstellung</Text>
                  <View
                    style={{
                      ...row,
                      gap: 4,
                      padding: 4,
                      borderRadius: 18,
                      backgroundColor: c.surface,
                    }}
                  >
                    {[
                      ["light", "Hell"],
                      ["dark", "Dunkel"],
                      ["system", "Automatisch"],
                    ].map(([mode, label]) => (
                      <Pressable
                        key={mode}
                        disabled={!c.ready}
                        accessibilityState={{ selected: c.mode === mode }}
                        android_disableSound={!c.sound}
                        style={{
                          ...center,
                          flexGrow: 1,
                          minHeight: 44,
                          borderRadius: 14,
                          backgroundColor: c.mode === mode ? c.bg : "transparent",
                        }}
                        onPress={() => {
                          c.tap();
                          c.save({ mode });
                        }}
                      >
                        <Text style={{ fontSize: 14, color: c.ink, fontWeight: "600" }}>
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {[
                    ["sound", "Töne"],
                    ["haptic", "Vibrieren"],
                  ].map(([key, label]) => (
                    <View
                      key={key}
                      style={{ ...row, justifyContent: "space-between", minHeight: 48 }}
                    >
                      <Text style={{ ...text, color: c.ink }}>{label}</Text>
                      <Switch
                        disabled={!c.ready}
                        accessibilityLabel={label}
                        value={c[key]}
                        onValueChange={(v) => c.save({ [key]: v })}
                      />
                    </View>
                  ))}
                </View>
                {item(
                  Orbit,
                  "Alo Universum",
                  "Deine Apps und Freunde als Planeten",
                  () => c.show("Alo Universum"),
                  true,
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
