import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import TreePalm from "lucide-react-native/icons/tree-palm";
import Goal from "lucide-react-native/icons/goal";
import Medal from "lucide-react-native/icons/medal";
import Shield from "lucide-react-native/icons/shield";
import Swords from "lucide-react-native/icons/swords";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import BicepsFlexed from "lucide-react-native/icons/biceps-flexed";
import Footprints from "lucide-react-native/icons/footprints";
import {
  View,
  Text,
  Pressable,
  TextInput,
  LinearGradient,
  ScrollView,
  Tint,
  useTheme,
} from "./Theme";
import { nativeAppIconStops, nativeDockStops } from "./app-icon-colors";
import Sliders from "lucide-react-native/icons/sliders-horizontal";
import Mail from "lucide-react-native/icons/mail";
import Newspaper from "lucide-react-native/icons/newspaper";
import Home from "lucide-react-native/icons/layout-dashboard";
import Clubs from "lucide-react-native/icons/users";
import Rank from "lucide-react-native/icons/chart-no-axes-column";
import Programs from "lucide-react-native/icons/calendar-days";
import Exercises from "lucide-react-native/icons/person-standing";
import React, { useState } from "react";
import { useWindowDimensions } from "react-native";

import { MiraMark } from "./Art";
import Nexus from "lucide-react-native/icons/message-circle";
import Training from "lucide-react-native/icons/dumbbell";
import Health from "lucide-react-native/icons/heart-pulse";
import Games from "lucide-react-native/icons/gamepad-2";
import Store from "lucide-react-native/icons/store";
import Wrench from "lucide-react-native/icons/wrench";
import { ALO_DOCK_DEFAULTS, aloDockLibraryAfterIndex, placeInAloDock } from "./dock";
import * as vault from "expo-secure-store";
import { Alert } from "react-native";
import Settings from "lucide-react-native/icons/settings-2";
import Search from "lucide-react-native/icons/search";
import { spotlightAnswer } from "./spotlight-answer";
import { SpotlightInstantAnswer, SpotlightPanel } from "./Spotlight";

const sections = [
  [
    "KI & Kommunikation",
    [
      ["Mira", MiraMark],
      ["Nexus", Nexus],
      ["Alo News", Newspaper],
      ["Postfach", Mail],
    ],
  ],
  [
    "Training & Gesundheit",
    [
      ["Training", Training],
      ["Health", Health],
      ["Übungen", Exercises],
      ["Programme", Programs],
      ["Laufen", Footprints],
      ["Calisthenics", BicepsFlexed],
      ["Coach", GraduationCap],
    ],
  ],
  [
    "Wettkampf & Sport",
    [
      ["Wettkampf", Swords],
      ["Battle-Liga", Shield],
      ["Rangliste", Rank],
      ["Saison", Medal],
      ["Clubs", Clubs],
      ["Alo Sports", Goal],
    ],
  ],
  [
    "Spiele",
    [
      ["Spiele", Games],
      ["GTA VI Hub", TreePalm],
    ],
  ],
  [
    "Alltag & Einstellungen",
    [
      ["Dashboard", Home],
      ["Werkzeuge", Wrench],
      ["Marketplace", Store],
      ["Einstellungen", Settings],
    ],
  ],
];
export const dockIcons = Object.fromEntries(sections.flatMap((section) => section[1]));
const allowed = new Set(Object.keys(dockIcons));
import { Modal, Keyboard, Animated, AccessibilityInfo, BackHandler } from "react-native";
import { randomUUID } from "expo-crypto";
import Left from "lucide-react-native/icons/chevron-left";
import Right from "lucide-react-native/icons/chevron-right";
import Check from "lucide-react-native/icons/check";
import Plus from "lucide-react-native/icons/plus";
import X from "lucide-react-native/icons/x";
import Grip from "lucide-react-native/icons/grip-vertical";
import Grid from "lucide-react-native/icons/grid-2x2";
import { replaceAloDockPin } from "./dock";
import {
  dockDropIndex,
  filterLibraryAppsByQuery,
  ALO_LIBRARY_QUERY_LIMIT,
  dayModes,
  dayView,
  recentApps,
  sanitizeAloDockLayout,
  normalizeDockProfiles,
  resolveDockLayout,
  updateDockLayout,
  setDockSeparation,
  addDockProfile,
} from "./library-data";

const names = [...allowed];
const catalog = sections.flatMap(([section, items]) =>
  items.map(([id, Icon]) => ({
    id,
    label: id === "Health" ? "Gesundheit" : id,
    Icon,
    section,
    description: {
      Dashboard: "Widgets, Tageswerte und Aufgaben",
      Werkzeuge: "Training, Rechner, Alltag, Lernen und Dateien",
      "Alo News": "Alo-Updates, Nachrichten, Mitteilungen und Quellen",
      Health: "Health Gesundheit und Wohlbefinden",
      Programme: "Trainingsprogramme und Pläne",
      Rangliste: "Punkte und Bestenlisten",
      Clubs: "Gemeinsam trainieren",
    }[id],
  })),
);
const lookup = new Map(catalog.map((app) => [app.id, app]));
const shortcuts = {
  postfach: "Postfach",
  news: "Alo News",
  dashboard: "Dashboard",
  training: "Training",
  exercises: "Übungen",
  programs: "Programme",
  health: "Health",
};
const ink = { color: "#f8f8f8", fontWeight: "600" },
  muted = { color: "#b9b9b9", fontSize: 13 };
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const center = { alignItems: "center", justifyContent: "center" };
const panel = { borderRadius: 26, backgroundColor: "#ffffff12", padding: 14, gap: 8 };
const field = {
  minHeight: 46,
  color: "white",
  fontSize: 16,
  paddingHorizontal: 12,
  borderRadius: 14,
  backgroundColor: "#303030",
};
function Action({ label, press, Icon, disabled, selected, round = false, secondary }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      onPress={press}
      onLongPress={secondary}
      accessibilityHint={secondary ? "Zum Kontrollzentrum gedrückt halten" : undefined}
      accessibilityActions={
        secondary ? [{ name: "controlCenter", label: "Kontrollzentrum öffnen" }] : undefined
      }
      onAccessibilityAction={
        secondary
          ? (event) => {
              if (event.nativeEvent.actionName === "controlCenter") secondary();
            }
          : undefined
      }
      style={({ pressed }) => ({
        ...center,
        minWidth: 44,
        minHeight: 44,
        paddingHorizontal: Icon ? 0 : 10,
        borderRadius: 24,
        backgroundColor: selected ? "#264260" : round ? "#191919" : "transparent",
        opacity: disabled ? 0.28 : pressed ? 0.55 : 1,
      })}
    >
      {Icon ? (
        <Tint icon={Icon} color="white" size={20} />
      ) : (
        <Text
          style={{
            ...ink,
            fontSize: label === "Bearbeiten" ? 14 : 13,
            fontWeight: label === "Bearbeiten" || label === "Leeren" ? "400" : "600",
            color: label === "Bearbeiten" ? "white" : label === "Leeren" ? "#b9b9b9" : "#badcff",
          }}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}
const initial = { pins: [...ALO_DOCK_DEFAULTS], folders: [] };
export function useDock(uid, page) {
  const viewport = useWindowDimensions().width >= 768 ? "wide" : "phone";
  const [state, set] = useState(null),
    [query, filter] = useState(""),
    [editing, edit] = useState(false),
    [opened, open] = useState(null);
  const key = "dock." + uid;
  const writes = React.useRef(Promise.resolve());
  React.useEffect(() => {
    let live = true;
    vault
      .getItemAsync(key)
      .then((raw) => {
        const value = raw ? JSON.parse(raw) : initial;
        const saved = Array.isArray(value) ? { pins: value } : value;
        if (!Array.isArray(saved?.pins)) throw Error();
        const base = sanitizeAloDockLayout(saved, allowed);
        if (live)
          set({
            base,
            profiles: normalizeDockProfiles(saved.profiles, base, allowed),
            recent: recentApps(JSON.stringify(saved.recent)).filter((id) => allowed.has(id)),
            mode: Object.prototype.hasOwnProperty.call(dayModes, saved.mode) ? saved.mode : "auto",
          });
      })
      .catch(() => {
        if (live)
          Alert.alert(
            "Dock konnte nicht geladen werden.",
            "Die gespeicherten Plätze bleiben unverändert.",
          );
      });
    return () => {
      live = false;
    };
  }, [key]);
  const ready = !!state;
  const { base, profiles, recent, mode } = state || {
    base: initial,
    profiles: normalizeDockProfiles(null, initial, allowed),
    recent: [],
    mode: "auto",
  };
  const { pins, folders } = resolveDockLayout(base, profiles, viewport, allowed);
  const ids = new Set([...allowed, ...folders.map((f) => f.id)]);
  function label(id) {
    return folders.find((f) => f.id === id)?.label || lookup.get(id)?.label || id;
  }
  function persist(patch) {
    if (!state) return;
    const next = { ...state, ...patch };
    set(next);
    const payload = JSON.stringify({
      ...next.base,
      profiles: next.profiles,
      recent: next.recent,
      mode: next.mode,
    });
    writes.current = writes.current
      .then(() => vault.setItemAsync(key, payload))
      .catch(() => Alert.alert("Dock konnte nicht gespeichert werden."));
  }
  function save(next, list = folders) {
    persist(updateDockLayout(base, profiles, viewport, { pins: next, folders: list }, allowed));
  }
  React.useEffect(() => {
    if (page !== "Apps") edit(false);
    open(null);
    if (ready && allowed.has(page) && recent[0] !== page)
      persist({ recent: recentApps(JSON.stringify(recent), page) });
  }, [page, ready]);
  const tabs = [...pins];
  tabs.splice(pins.length ? aloDockLibraryAfterIndex(pins) + 1 : 0, 0, "Apps");
  return {
    pins,
    folders,
    ids,
    save,
    tabs,
    label,
    ready,
    editing,
    edit,
    query,
    filter,
    recent,
    mode,
    persist,
    profiles,
    base,
    opened,
    open,
  };
}

export function Picture({ id, size = 60 }) {
  const { light } = useTheme();
  const app = lookup.get(id);
  const colors = nativeAppIconStops(id, light);
  if (!app || !colors) return null;
  const { Icon } = app;
  const mira = id === "Mira";
  return (
    <LinearGradient
      originalColors
      colors={colors}
      start={{ x: 0.24, y: 0 }}
      end={{ x: 0.76, y: 1 }}
      style={{
        ...center,
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderTopWidth: 1,
        borderTopColor: "#ffffff47",
      }}
    >
      <Icon size={size * (mira ? 0.66 : 0.5)} color="white" strokeWidth={1.9} />
    </LinearGradient>
  );
}
function Folder({ folder }) {
  return (
    <View style={{ width: 28, height: 28, gap: 2, flexDirection: "row", flexWrap: "wrap" }}>
      {folder.apps.slice(0, 4).map((id) => {
        const I = dockIcons[id];
        return <Tint icon={I} key={id} size={13} color="#eee" />;
      })}
    </View>
  );
}
function Tiles({ title, items, width, go, dock, place, clear }) {
  const cols = Math.max(
    3,
    Math.floor((width - 4) / (useWindowDimensions().width >= 1024 ? 96 : 86.4)),
  );
  return (
    <View style={{ ...panel, paddingHorizontal: 2, paddingBottom: 8 }}>
      <Text style={{ ...ink, fontSize: 15, fontWeight: "700", paddingHorizontal: 14 }}>
        {title}
      </Text>
      {clear && (
        <View style={{ position: "absolute", right: 6, top: 2 }}>
          <Action label="Leeren" press={clear} />
        </View>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4 }}>
        {items.map((id) => {
          const pinned = dock.pins.includes(id),
            Badge = pinned ? Check : Plus;
          return (
            <View key={id} style={{ width: 100 / cols + "%" }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={dock.label(id) + " öffnen"}
                onPress={() => go(id)}
                style={({ pressed }) => ({
                  paddingVertical: 6,
                  alignItems: "center",
                  gap: 7,
                  minHeight: 96,
                  opacity: pressed ? 0.6 : 1,
                })}
              >
                <Picture id={id} />
                <Text
                  style={{
                    ...ink,
                    fontWeight: "600",
                    fontSize: 12,
                    lineHeight: 15,
                    letterSpacing: -0.24,
                    textAlign: "center",
                  }}
                >
                  {dock.label(id)}
                </Text>
              </Pressable>
              {place && (
                <Pressable
                  accessibilityLabel={pinned ? id + " ist bereits im Dock" : id + " ins Dock"}
                  style={{
                    ...center,
                    position: "absolute",
                    top: -8,
                    right: 0,
                    width: 44,
                    height: 44,
                  }}
                  onPress={() => place(id)}
                >
                  <View
                    style={{
                      ...center,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: pinned ? "#21955a" : "#fafafa",
                    }}
                  >
                    <Badge size={18} color={pinned ? "white" : "#080808"} strokeWidth={2.6} />
                  </View>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
function More({ dock, place }) {
  const { pins, folders, save, profiles, persist, base } = dock;
  const [form, setForm] = useState(null),
    [name, type] = useState("");
  const start = (label = "", apps = []) => setForm({ id: "folder:" + randomUUID(), label, apps });
  function submit() {
    if (!form.label.trim() || !form.apps.length)
      return Alert.alert("Gib einen Namen ein und wähle mindestens eine App.");
    const found = folders.some((f) => f.id === form.id);
    if (!found && folders.length >= 12) return Alert.alert("Bis zu zwölf Ordner sind möglich.");
    save(pins, found ? folders.map((f) => (f.id === form.id ? form : f)) : [...folders, form]);
    setForm(null);
  }
  function add() {
    const next = addDockProfile(profiles, name, pins, "p:" + randomUUID());
    if (!next) return Alert.alert("Wähle einen freien Namen. Bis zu sechs Profile sind möglich.");
    persist({ profiles: next });
    type("");
  }
  return (
    <View style={{ gap: 8 }}>
      {folders.map((f) => (
        <View key={f.id} style={row}>
          <Folder folder={f} />
          <Pressable
            style={{ flex: 1, minHeight: 44, justifyContent: "center" }}
            accessibilityLabel={f.label + " bearbeiten"}
            onPress={() => setForm(f)}
          >
            <Text style={ink}>{f.label}</Text>
          </Pressable>
          <Action
            label={f.label + " ins Dock"}
            Icon={pins.includes(f.id) ? Check : Plus}
            press={() => place(f.id)}
          />
          <Action
            label={f.label + " löschen"}
            Icon={X}
            press={() =>
              Alert.alert(
                "Ordner löschen?",
                f.label + " wird aus allen Dock-Profilen entfernt. Deine Apps bleiben erhalten.",
                [
                  { text: "Abbrechen" },
                  {
                    text: "Löschen",
                    onPress: () =>
                      save(
                        pins.filter((id) => id !== f.id),
                        folders.filter((item) => item.id !== f.id),
                      ),
                  },
                ],
              )
            }
          />
        </View>
      ))}
      {!form ? (
        <>
          <Action label="Neuer Ordner" press={() => start()} />
          <View style={{ ...row, flexWrap: "wrap" }}>
            {sections
              .slice(1, 4)
              .filter(([title]) => !folders.some((f) => f.label === title))
              .map(([title, items]) => (
                <Action
                  key={title}
                  label={"+ " + title}
                  round
                  press={() =>
                    start(
                      title,
                      items.map(([id]) => id),
                    )
                  }
                />
              ))}
          </View>
        </>
      ) : (
        <>
          <TextInput
            style={field}
            placeholderTextColor="#bbb"
            placeholder="Ordnername"
            value={form.label}
            maxLength={28}
            onChangeText={(label) => setForm({ ...form, label })}
          />
          <View style={{ ...row, flexWrap: "wrap" }}>
            {names.map((id) => {
              const on = form.apps.includes(id);
              return (
                <Action
                  key={id}
                  label={dock.label(id)}
                  selected={on}
                  round
                  press={() =>
                    setForm({
                      ...form,
                      apps: on ? form.apps.filter((x) => x !== id) : [...form.apps, id],
                    })
                  }
                />
              );
            })}
          </View>
          <View style={row}>
            <Action label="Abbrechen" press={() => setForm(null)} />
            <Action label="Ordner speichern" press={submit} />
          </View>
        </>
      )}
      <Text style={ink}>Dock-Profile</Text>
      <Action
        round
        selected={profiles.separate}
        label={(profiles.separate ? "✓ " : "") + "Handy und Tablet getrennt"}
        press={() => persist({ profiles: setDockSeparation(profiles, base, !profiles.separate) })}
      />
      {profiles.named.map((p) => (
        <View key={p.id} style={row}>
          <Text style={{ ...ink, flex: 1 }}>{p.name}</Text>
          <Action label="Anwenden" press={() => save(p.pins)} />
          <Action
            Icon={X}
            label={p.name + " löschen"}
            press={() =>
              persist({
                profiles: { ...profiles, named: profiles.named.filter((x) => x.id !== p.id) },
              })
            }
          />
        </View>
      ))}
      <TextInput
        style={field}
        value={name}
        placeholder="Profilname"
        placeholderTextColor="#bbb"
        maxLength={28}
        onChangeText={type}
      />
      <Action label="Aktuelles Dock speichern" press={add} />
      <Action label="Standard-Dock wiederherstellen" press={() => save([...ALO_DOCK_DEFAULTS])} />
    </View>
  );
}
function Editor({ dock, swap, cancel, place }) {
  const { pins, save, label, ids, folders } = dock;
  const [more, expand] = useState(false);
  const { height } = useWindowDimensions();
  return (
    <View
      style={{
        ...panel,
        backgroundColor: "#181818",
        maxHeight: height < 540 ? "47%" : "43%",
        padding: 10,
        borderRadius: 22,
      }}
    >
      <View style={row}>
        <View style={{ flex: 1 }}>
          <Text style={{ ...ink, fontSize: 17 }}>
            {swap ? label(swap.incoming) + " ins Dock" : "Dein Dock"}
          </Text>
          <Text style={muted}>
            {swap
              ? "Alle Plätze sind belegt. Welcher Eintrag macht Platz?"
              : pins.length + " von 4 Plätzen belegt"}
          </Text>
        </View>
        <Action label={swap ? "Abbrechen" : "Fertig"} press={cancel} />
      </View>
      <ScrollView
        key={swap ? "swap" : "list"}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        {!pins.length && (
          <Text style={muted}>Das Dock ist leer. Wähle eine App aus der Bibliothek.</Text>
        )}
        {pins.map((id, i) => {
          const f = folders.find((f) => f.id === id);
          const move = (at) => save(placeInAloDock(pins, id, at, ids));
          return (
            <View key={id} style={{ ...row, minHeight: 50, gap: 4 }}>
              {f ? <Folder folder={f} /> : <Picture id={id} size={34} />}
              <Text style={{ ...ink, flex: 1 }} numberOfLines={2}>
                {label(id)}
              </Text>
              {swap ? (
                <Action
                  label="Ersetzen"
                  press={() => {
                    const next = replaceAloDockPin(pins, swap.pins, swap.incoming, id, ids);
                    if (next) save(next);
                    else Alert.alert("Das Dock hat sich geändert. Bitte erneut auswählen.");
                    cancel();
                  }}
                />
              ) : (
                <>
                  <Action
                    Icon={Left}
                    label={label(id) + " nach links"}
                    disabled={!i}
                    press={() => move(i - 1)}
                  />
                  <Action
                    Icon={Right}
                    label={label(id) + " nach rechts"}
                    disabled={i === pins.length - 1}
                    press={() => move(i + 1)}
                  />
                  <Action
                    Icon={X}
                    label={label(id) + " entfernen"}
                    press={() => save(pins.filter((x) => x !== id))}
                  />
                </>
              )}
            </View>
          );
        })}
        {!swap && (
          <>
            <Action
              label="Ordner, Profile und Standard"
              selected={more}
              press={() => expand(!more)}
            />
            {more && <More dock={dock} place={place} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}
function Day({ dock, go }) {
  const [expanded, toggle] = useState(false);
  const view = dayView(dock.mode, new Date().getHours());
  return (
    <View style={{ ...panel, paddingVertical: 0 }}>
      <Pressable
        style={{ ...row, minHeight: 52 }}
        accessibilityState={{ expanded }}
        onPress={() => toggle(!expanded)}
      >
        <Tint
          icon={Right}
          color="#eee"
          size={16}
          style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }] }}
        />
        <Text style={ink}>{view.greeting || "Tagesansicht"}</Text>
      </Pressable>
      {expanded && (
        <>
          <Text style={ink}>Tagesansicht</Text>
          <View style={{ ...row, flexWrap: "wrap" }}>
            {Object.entries(dayModes).map(([id, m]) => (
              <Action
                key={id}
                round
                selected={dock.mode === id}
                label={m.label}
                press={() => dock.persist({ mode: id })}
              />
            ))}
          </View>
          <View style={{ ...row, flexWrap: "wrap", paddingBottom: 10 }}>
            {view.ids
              .filter((id) => shortcuts[id])
              .map((id) => (
                <Action
                  key={id}
                  round
                  label={dock.label(shortcuts[id])}
                  press={() => go(shortcuts[id])}
                />
              ))}
          </View>
        </>
      )}
    </View>
  );
}
export function Library({ dock, go, controls, spotlightAccount, onAskMira }) {
  const { pins, save, ids, query, filter, editing, edit, recent } = dock;
  const { width } = useWindowDimensions();
  const wide = width >= 1024;
  const available = Math.min(width, wide ? 1024 : 736) - 32;
  const [swap, setSwap] = useState(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const handoffCommitted = React.useRef(false);
  const spotlightGeneration = React.useRef(0);
  const issuedModal = spotlightGeneration.current;
  const search = React.useRef(),
    list = React.useRef();
  const filtered = filterLibraryAppsByQuery(catalog, query, (app) => app.section);
  const spotlightCurrent = () => spotlightAccount?.current() === true;
  const modalCurrent = () =>
    spotlightCurrent() && spotlightOpen && !editing && issuedModal === spotlightGeneration.current;
  const answer = !editing && !spotlightOpen && spotlightCurrent() ? spotlightAnswer(query) : null;
  function openSpotlight() {
    if (editing || spotlightOpen || !spotlightCurrent()) return;
    Keyboard.dismiss();
    spotlightGeneration.current++;
    handoffCommitted.current = false;
    setSpotlightOpen(true);
  }
  function closeSpotlight() {
    if (!modalCurrent()) return;
    spotlightGeneration.current++;
    handoffCommitted.current = true;
    setSpotlightOpen(false);
  }
  function openHit(id, tool) {
    if (!modalCurrent() || handoffCommitted.current || !allowed.has(id)) return;
    Keyboard.dismiss();
    closeSpotlight();
    go(id, tool);
  }
  function askMira(text) {
    if (!spotlightCurrent()) return "stale";
    if (!modalCurrent() || handoffCommitted.current || typeof onAskMira !== "function")
      return "busy";
    handoffCommitted.current = true;
    let status = "invalid";
    try {
      status = onAskMira(text, spotlightAccount);
      if (status === "ready" && spotlightCurrent()) {
        Keyboard.dismiss();
        closeSpotlight();
      }
      return status;
    } finally {
      if (status !== "ready") handoffCommitted.current = false;
    }
  }
  function cancel() {
    if (swap) setSwap(null);
    else edit(false);
  }
  React.useEffect(() => {
    if (!editing) return;
    const h = BackHandler.addEventListener("hardwareBackPress", () => {
      cancel();
      return true;
    });
    return () => h.remove();
  }, [editing, swap]);
  function place(id) {
    if (pins.includes(id)) return Alert.alert(dock.label(id) + " ist bereits im Dock.");
    Keyboard.dismiss();
    if (pins.length >= 4) setSwap({ incoming: id, pins: [...pins] });
    else save(placeInAloDock(pins, id, pins.length, ids));
  }
  function change(value) {
    filter(value);
    list.current?.scrollTo({ y: 0, animated: false });
  }
  return (
    <View
      style={{
        flex: 1,
        width: "100%",
        maxWidth: wide ? 1024 : 736,
        alignSelf: "center",
        paddingHorizontal: 16,
        paddingTop: 12,
        gap: 10,
      }}
    >
      <LibraryGlow />
      <ScrollView
        ref={list}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 12, paddingBottom: 12 }}
      >
        <View style={{ ...row, justifyContent: "space-between", marginBottom: 4 }}>
          <Action label="Zurück zu Mira" Icon={Left} round press={() => go("Mira")} />
          <Text style={{ ...ink, fontSize: 20, fontWeight: "700" }}>Alo-Apps</Text>
          <View style={{ ...row, gap: 6 }}>
            {editing && controls && (
              <Action label="Kontrollzentrum" Icon={Sliders} round press={controls} />
            )}
            <Action
              label="Einstellungen"
              Icon={Settings}
              round
              press={() => go("Einstellungen")}
              secondary={controls}
            />
          </View>
        </View>
        {!editing && spotlightCurrent() && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Überall suchen"
            onPress={openSpotlight}
            style={({ pressed }) => ({
              ...row,
              minHeight: 44,
              borderRadius: 12,
              paddingHorizontal: 12,
              backgroundColor: pressed ? "#242424" : "transparent",
            })}
          >
            <Tint icon={Search} color="#b9b9b9" size={18} />
            <Text style={{ ...muted, fontSize: 14 }}>Überall suchen</Text>
          </Pressable>
        )}
        {!!answer && (
          <SpotlightInstantAnswer key={answer.input} answer={answer} lease={spotlightAccount} />
        )}
        {!query && !editing && recent.length > 0 && (
          <Tiles
            dock={dock}
            title="Zuletzt geöffnet"
            items={recent.slice(0, 4)}
            go={go}
            width={available}
            clear={() => dock.persist({ recent: [] })}
          />
        )}
        <View
          style={{
            gap: 12,
            flexDirection: wide ? "row" : "column",
            flexWrap: wide ? "wrap" : "nowrap",
          }}
        >
          {sections.map(([title]) => {
            const items = filtered.filter((app) => app.section === title).map((app) => app.id);
            const w = wide ? (available - 12) / 2 : available;
            return items.length ? (
              <View key={title} style={{ width: w }}>
                <Tiles
                  width={w}
                  dock={dock}
                  go={go}
                  items={items}
                  title={title}
                  place={editing ? place : null}
                />
              </View>
            ) : null;
          })}
        </View>
        {!filtered.length && !answer && (
          <View style={{ alignItems: "center", gap: 8 }}>
            <Text style={{ ...muted, textAlign: "center" }}>Keine Apps gefunden</Text>
            {!editing && spotlightCurrent() && (
              <Action label="In Spotlight suchen" press={openSpotlight} />
            )}
          </View>
        )}
        {!query && !editing && <Day dock={dock} go={go} />}
      </ScrollView>
      <View
        style={{
          ...row,
          backgroundColor: "#191919",
          borderRadius: 26,
          minHeight: 50,
          paddingLeft: 14,
          paddingRight: 6,
          borderWidth: 0,
          gap: width < 360 ? 2 : 6,
        }}
      >
        <Tint icon={Search} color="#eee" size={20} />
        <TextInput
          ref={search}
          style={{ flex: 1, height: 46, color: "white", fontSize: 16 }}
          accessibilityLabel="Apps suchen"
          placeholderTextColor="#b9b9b9"
          placeholder="Apps suchen"
          maxLength={Math.max(ALO_LIBRARY_QUERY_LIMIT, 120)}
          returnKeyType="search"
          value={query}
          onChangeText={change}
          onSubmitEditing={openSpotlight}
        />
        {!!query && (
          <Action
            Icon={X}
            label="App-Suche zurücksetzen"
            press={() => {
              change("");
              search.current?.focus();
            }}
          />
        )}
        <Action
          label="Bearbeiten"
          disabled={!dock.ready}
          press={() => {
            Keyboard.dismiss();
            setSwap(null);
            edit(!editing);
          }}
        />
      </View>
      {editing && <Editor dock={dock} swap={swap} cancel={cancel} place={place} />}
      {spotlightOpen && !editing && spotlightCurrent() && (
        <Modal onRequestClose={closeSpotlight} animationType="none">
          <SpotlightPanel
            query={query}
            lease={{
              ...spotlightAccount,
              current: () => modalCurrent() && !handoffCommitted.current,
            }}
            onQuery={(value) => {
              if (modalCurrent() && !handoffCommitted.current) change(value);
            }}
            onClose={closeSpotlight}
            onOpen={openHit}
            onAskMira={typeof onAskMira === "function" ? askMira : undefined}
            results={filtered}
            availableRoutes={names}
            renderPicture={(id, size = 36) => <Picture id={id} size={size} />}
          />
        </Modal>
      )}
    </View>
  );
}
function DragPin({ dock, id, stride, children }) {
  const start = React.useRef(null);
  const [offset, setOffset] = useState(0);
  function reset() {
    start.current = null;
    setOffset(0);
  }
  return (
    <View style={{ flex: 1, zIndex: offset ? 2 : 1, transform: [{ translateX: offset }] }}>
      {children}
      <View
        accessible
        accessibilityLabel={dock.label(id) + " im Dock ziehen"}
        style={{
          ...center,
          position: "absolute",
          inset: 0,
          backgroundColor: offset ? "#264260cc" : "transparent",
          borderRadius: 18,
        }}
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        }}
        onResponderMove={(e) => {
          if (start.current) setOffset(e.nativeEvent.pageX - start.current.x);
        }}
        onResponderTerminate={reset}
        onResponderRelease={(e) => {
          if (!start.current) return;
          const at = dockDropIndex(
            dock.tabs,
            dock.pins,
            id,
            e.nativeEvent.pageX - start.current.x,
            e.nativeEvent.pageY - start.current.y,
            stride,
          );
          reset();
          if (at >= 0 && at !== dock.pins.indexOf(id))
            dock.save(placeInAloDock(dock.pins, id, at, dock.ids));
        }}
      >
        <Tint
          icon={Grip}
          color="#eee"
          size={15}
          style={{ position: "absolute", right: 1, top: 2 }}
        />
      </View>
    </View>
  );
}
export function Dock({ dock, active, go, page = active }) {
  const { light } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const narrow = screenWidth < 360;
  const padding = narrow ? 6 : 10,
    gap = narrow ? 0 : 4;
  const { tabs, folders, label, open, opened } = dock;
  const folder = folders.find((f) => f.id === opened);
  const [width, measure] = useState(0);
  const index = tabs.includes(active)
    ? tabs.indexOf(active)
    : tabs.findIndex((id) => folders.find((f) => f.id === id)?.apps.includes(active));
  const selected = index < 0 ? tabs.indexOf("Apps") : index;
  const slot = (width - 2 * padding - gap * (tabs.length - 1)) / tabs.length;
  const x = React.useRef(new Animated.Value(0)).current;
  const previous = React.useRef(0);
  const [still, reduce] = useState(true);
  React.useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (live) reduce(v);
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", reduce);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  React.useEffect(() => {
    if (!width) return;
    const toValue = selected * (slot + gap);
    if (still || previous.current !== slot) x.setValue(toValue);
    else
      Animated.spring(x, {
        toValue,
        damping: 25,
        stiffness: 300,
        mass: 1,
        useNativeDriver: true,
      }).start();
    previous.current = slot;
    return () => x.stopAnimation();
  }, [slot, selected, still, width, gap]);
  return (
    <View
      style={{ ...row, paddingHorizontal: padding, paddingTop: 4, paddingBottom: 8, gap }}
      onLayout={(e) => measure(e.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: padding,
            top: 4,
            height: 46,
            width: slot,
            transform: [{ translateX: x }],
          }}
        >
          <LinearGradient
            originalColors
            colors={nativeDockStops(page, light)}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ flex: 1, borderRadius: 16 }}
          />
        </Animated.View>
      )}
      {tabs.map((id, i) => {
        const f = folders.find((item) => item.id === id),
          I = id === "Apps" ? Grid : dockIcons[id];
        const button = (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{ selected: i === selected }}
            accessibilityLabel={id === "Apps" ? "App-Bibliothek" : label(id)}
            style={({ pressed }) => ({
              ...center,
              height: 46,
              flex: 1,
              transform: [{ scale: pressed ? 0.94 : 1 }],
            })}
            onPress={() => (f ? open(id) : go(id))}
            onLongPress={
              id === "Apps"
                ? () => {
                    go("Apps");
                    dock.edit(true);
                  }
                : undefined
            }
          >
            {f ? (
              <Folder folder={f} />
            ) : (
              <Tint
                icon={I}
                color={selected === i ? "#f8f8f8" : "#b9b9b9"}
                strokeWidth={1.8}
                size={26}
              />
            )}
          </Pressable>
        );
        return dock.editing && id !== "Apps" ? (
          <DragPin key={id} id={id} dock={dock} stride={slot + gap}>
            {button}
          </DragPin>
        ) : (
          button
        );
      })}
      {!!folder && (
        <Modal
          transparent
          animationType={still ? "none" : "fade"}
          onRequestClose={() => open(null)}
        >
          <View style={{ flex: 1, justifyContent: "flex-end", padding: 16, paddingBottom: 80 }}>
            <Pressable
              style={{ position: "absolute", inset: 0, backgroundColor: "#0009" }}
              accessibilityLabel="Schließen"
              onPress={() => open(null)}
            />
            <ScrollView
              style={{
                maxHeight: "70%",
                flexGrow: 0,
                borderRadius: 26,
                backgroundColor: "#181818",
              }}
            >
              <Tiles
                title={folder.label}
                items={folder.apps}
                width={width - 32}
                dock={dock}
                go={(id) => {
                  open(null);
                  go(id);
                }}
              />
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}

export function LibraryGlow({ training = false } = {}) {
  const { light } = useTheme();
  if (light) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 0, left: 0, right: 0, height: 260 }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 390 260" preserveAspectRatio="none">
        <Defs>
          {(training ? ["#aa5900", "#556500"] : ["#007aba", "#735ac5"]).map((c, i) => (
            <RadialGradient key={i} id={"glow" + i} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={c} stopOpacity={0.38} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <Rect x={-190} y={0} width={510} height={230} fill="url(#glow0)" />
        <Rect x={52} y={4} width={570} height={252} fill="url(#glow1)" />
      </Svg>
    </View>
  );
}
