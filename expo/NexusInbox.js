import React, { useState, useRef, useEffect } from "react";
import { Avatar } from "./Preferences";
import { Alert } from "react-native";
import {
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  Tint,
  useTheme,
  LinearGradient,
} from "./Theme";
import Panel from "lucide-react-native/icons/panel-left";
import Plus from "lucide-react-native/icons/message-circle-plus";
import Bell from "lucide-react-native/icons/bell";
import Search from "lucide-react-native/icons/search";
import BellOff from "lucide-react-native/icons/bell-off";
import { inboxAlert } from "./nexus-inbox-alert";
import Star from "lucide-react-native/icons/star";
import { NewChat } from "./Nexus";
import { MiraMark } from "./Art";
import { useLocal } from "./MarketBlocks";
import { nexusHue } from "./nexus-hue";
import { nexusDayName } from "./nexus-date";
const row = { flexDirection: "row", alignItems: "center", gap: 6 };
const title = {
  fontSize: 16,
  letterSpacing: -0.192,
  fontWeight: "600",
  color: "#fafafa",
};
const soft = { color: "#bbb", fontSize: 14 };
function when(date) {
  const day = nexusDayName(date, { short: true });
  return day === "Heute"
    ? new Date(date).toLocaleTimeString("de-DE", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : day;
}
export function NexusInbox({ uid, items, go, select, state, refresh, inboxEvent, current }) {
  const [query, search] = useState(""),
    [filter, pick] = useState("all"),
    [adding, show] = useState(false),
    [focused, focus] = useState(false);
  const [stars, save, ready] = useLocal(
    "nexus.stars." + uid,
    [],
    (x) => Array.isArray(x) && x.every((id) => typeof id === "string"),
  );
  const [muted, saveMuted, muteReady] = useLocal(
    "nexus.muted." + uid,
    [],
    (x) => Array.isArray(x) && x.every((id) => typeof id === "string"),
  );
  const [notice, flash] = useState(null);
  const muteRef = useRef(muted);
  muteRef.current = muted;
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    if (!inboxEvent) return;
    inboxEvent.current = (event) => {
      if (!current()) return;
      const body = inboxAlert(event, uid, items, muteReady ? muteRef.current : null);
      if (body) flash({ body });
    };
    return () => {
      inboxEvent.current = null;
    };
  }, [inboxEvent, items, current, uid, muteReady]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => flash(null), 2200);
    return () => clearTimeout(timer);
  }, [notice]);
  const { light } = useTheme();
  const term = query.trim().toLowerCase();
  const key = (x) => x.kind + ":" + (x.room_id || x.conversation_id);
  const list = items
    .filter(
      (x) =>
        (filter === "all" || (filter === "favorites" ? stars.includes(key(x)) : x.kind === "dm")) &&
        [x.other_name, x.preview, x.description].some((v) => v?.toLowerCase().includes(term)),
    )
    .sort(
      (a, b) =>
        Number(stars.includes(key(b))) - Number(stars.includes(key(a))) ||
        String(b.last_message_at || "").localeCompare(String(a.last_message_at || "")),
    );
  const accent = light ? "#24556d" : "#a4dfff";
  const raised = light ? "#ebebeb" : "#1e1e1e";
  function icon(I, label, press, strong = false) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={press}
        style={{
          width: 44,
          height: 44,
          borderRadius: I === Panel ? 16 : 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: I === Panel ? "#1e1e1e" : "transparent",
        }}
      >
        {strong ? (
          <I color={accent} strokeWidth={1.8} size={21} />
        ) : (
          <Tint icon={I} color="white" size={21} strokeWidth={1.8} />
        )}
      </Pressable>
    );
  }
  function chat(x) {
    const id = key(x),
      name = x.other_name || "Chat",
      fav = stars.includes(id),
      quiet = x.kind === "room" && muted.includes(x.room_id),
      unread = Number.isSafeInteger(x.unread) && x.unread > 0 ? x.unread : null,
      h = nexusHue(x.room_id || x.conversation_id);
    const avatar = x.other_avatar_url;
    return (
      <Pressable
        key={id}
        onPress={() => select(x)}
        onLongPress={() => {
          const allowed = () => live.current && current();
          if (!allowed()) return;
          const options = [];
          if (ready)
            options.push({
              text: fav ? "Kein Favorit mehr" : "Als Favorit merken",
              onPress: () => {
                if (allowed()) save(fav ? stars.filter((k) => k !== id) : [...stars, id]);
              },
            });
          if (x.kind === "room" && muteReady)
            options.push({
              text: quiet ? "Ton einschalten" : "Stummschalten",
              onPress: () => {
                if (!allowed()) return;
                const ids = muteRef.current;
                muteRef.current = ids.includes(x.room_id)
                  ? ids.filter((k) => k !== x.room_id)
                  : [...ids, x.room_id];
                saveMuted(muteRef.current);
                flash(null);
              },
            });
          if (options.length)
            Alert.alert(name, undefined, [...options, { text: "Abbrechen", style: "cancel" }]);
        }}
        originalColors
        style={({ pressed }) => ({
          ...row,
          gap: 13,
          minHeight: 72,
          paddingHorizontal: 10,
          paddingVertical: 8,
          borderRadius: 16,
          transform: [{ scale: pressed ? 0.985 : 1 }],
          backgroundColor: pressed ? raised : "transparent",
        })}
      >
        {avatar ? (
          <Avatar name={name} url={avatar} />
        ) : (
          <LinearGradient
            originalColors
            colors={
              light
                ? [`hsl(${h},80%,90%)`, `hsl(${(h + 34) % 360},70%,82%)`]
                : [`hsl(${h},42%,32%)`, `hsl(${(h + 34) % 360},46%,19%)`]
            }
            start={{ x: 0.1585, y: -0.0915 }}
            end={{ x: 0.8415, y: 1.0915 }}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text
              originalColors
              style={{
                fontWeight: "700",
                fontSize: 15.2,
                letterSpacing: -0.152,
                color: "hsl(" + h + "," + (light ? 55 : 85) + "%," + (light ? 26 : 86) + "%)",
              }}
            >
              {name
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0])
                .join("")
                .toUpperCase()}
            </Text>
          </LinearGradient>
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={row}>
            <Text numberOfLines={1} style={{ ...title, flexShrink: 1, lineHeight: 24 }}>
              {name}
            </Text>
            {fav && <Tint icon={Star} size={13} color={light ? "#666" : "#bbb"} />}
            {quiet && (
              <View accessible accessibilityLabel="Stumm">
                <Tint icon={BellOff} size={13} color={light ? "#666" : "#bbb"} />
              </View>
            )}
            {!!x.last_message_at && (
              <Text
                originalColors={!!unread}
                style={{
                  ...soft,
                  fontSize: 12,
                  marginLeft: "auto",
                  paddingLeft: 8,
                  fontVariant: ["tabular-nums"],
                  ...(unread ? { color: accent, fontWeight: "600" } : {}),
                }}
              >
                {when(x.last_message_at)}
              </Text>
            )}
          </View>
          <View style={row}>
            <Text style={{ ...soft, flex: 1, fontSize: 14.4, lineHeight: 21.6 }} numberOfLines={1}>
              {x.previewFailed
                ? "Vorschau nicht verfügbar"
                : x.preview ||
                  x.description ||
                  (x.kind === "group" ? "Gruppe" : "Noch keine Nachrichten")}
            </Text>
            {unread ? (
              <View
                originalColors
                style={{
                  backgroundColor: quiet ? (light ? "#606060" : "#bbb") : accent,
                  borderRadius: 11,
                  minWidth: 21,
                  minHeight: 21,
                  justifyContent: "center",
                  paddingHorizontal: 6,
                  alignItems: "center",
                }}
              >
                <Text
                  originalColors
                  accessibilityLabel={
                    unread >= 100
                      ? "Mehr als 99 ungelesene Nachrichten"
                      : unread === 1
                        ? "1 ungelesene Nachricht"
                        : unread + " ungelesene Nachrichten"
                  }
                  style={{
                    color: light ? "#fff" : "#101820",
                    fontSize: 11.52,
                    fontWeight: "700",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {unread >= 100 ? "99+" : unread}
                </Text>
              </View>
            ) : !Number.isSafeInteger(x.unread) || x.unread < 0 ? (
              <View
                accessible
                accessibilityRole="image"
                accessibilityLabel="Ungelesen-Status nicht verfügbar"
                originalColors
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  borderWidth: 1.5,
                  borderColor: light ? "#666" : "#bbb",
                  opacity: 0.6,
                }}
              />
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          ...row,
          paddingTop: 14,
          paddingLeft: 14,
          paddingRight: 10,
          paddingBottom: 4,
        }}
      >
        {icon(Panel, "Apps", () => go("Apps"))}
        <View style={{ flex: 1 }}>
          <Text
            style={{
              ...title,
              fontWeight: "700",
              fontSize: 29.6,
              lineHeight: 32.56,
              letterSpacing: -1.036,
            }}
          >
            Chats
          </Text>
          <Text style={{ ...soft, fontSize: 12, marginTop: 2 }}>Nexus · Cloud-Chats</Text>
        </View>
        {icon(Bell, "Postfach", () => go("Postfach"))}
        {icon(Plus, "Neuen Chat starten", () => show(!adding), true)}
      </View>

      <View
        originalColors
        style={{
          ...row,
          marginTop: 8,
          marginHorizontal: 14,
          height: 44,
          paddingHorizontal: 14,
          gap: 10,
          borderRadius: 22,
          backgroundColor: raised,
          borderWidth: 2,
          borderColor: focused ? accent : "transparent",
        }}
      >
        <Tint icon={Search} color="#bbb" size={18} />
        <TextInput
          value={query}
          onChangeText={search}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          accessibilityLabel="Nexus Chats durchsuchen"
          placeholder="Chats durchsuchen"
          placeholderTextColor="#aaa"
          style={{ flex: 1, color: "white", fontSize: 16 }}
        />
      </View>
      <View
        style={{
          ...row,
          gap: 8,
          marginTop: 4,
          marginBottom: 10,
          marginHorizontal: 14,
        }}
      >
        {Object.entries({
          all: "Alle",
          favorites: "Favoriten",
          dm: "Direkt",
        }).map(([id, label]) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === id }}
            onPress={() => pick(id)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <View
              originalColors
              style={{
                borderRadius: 16,
                backgroundColor: filter === id ? (light ? "#dbe9ef" : "#233038") : raised,
                paddingHorizontal: 14,
                minHeight: 32,
                justifyContent: "center",
              }}
            >
              <Text
                originalColors
                style={{
                  fontSize: 13.6,
                  fontWeight: "600",
                  color: filter === id ? accent : light ? "#555" : "#aaa",
                }}
              >
                {label}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
      <ScrollView
        key={filter + ":" + String(adding)}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 6, paddingBottom: 16 }}
      >
        {adding && <NewChat uid={uid} open={select} />}
        {filter === "all" && !term && (
          <Pressable
            onPress={() => go("Mira")}
            style={{ ...row, minHeight: 72, gap: 13, paddingHorizontal: 10 }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: "#000",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MiraMark size={30} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={title}>Mira</Text>
              <Text style={soft}>Assistentin, direkt hier fragen</Text>
            </View>
          </Pressable>
        )}
        {Object.entries({
          room: "Räume",
          group: "Gruppen",
          dm: "Direktnachrichten",
        }).map(([kind, label]) => {
          const peers = list.filter((x) => x.kind === kind);
          return peers.length ? (
            <View key={kind}>
              <Text
                style={{
                  ...soft,
                  fontSize: 13.12,
                  paddingHorizontal: 12,
                  paddingTop: 14,
                  paddingBottom: 4,
                  fontWeight: "600",
                }}
              >
                {label}
              </Text>
              {peers.map(chat)}
            </View>
          ) : kind === "dm" &&
            filter === "all" &&
            !term &&
            ((!state && items.length > 0) || state === "Keine Einträge") ? (
            <View key={kind} style={{ gap: 8, paddingHorizontal: 12, paddingTop: 10 }}>
              <Text style={{ ...soft, fontSize: 13, fontWeight: "700" }}>Direktnachrichten</Text>
              <Text style={soft}>Noch keine Direktnachrichten.</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gespräch starten"
                onPress={() => show(true)}
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text originalColors style={{ color: accent, fontSize: 15, fontWeight: "700" }}>
                  Gespräch starten
                </Text>
              </Pressable>
            </View>
          ) : null;
        })}
        {!list.length && !(filter === "all" && !term && state === "Keine Einträge") && (
          <Text style={{ ...soft, padding: 10 }}>
            {term
              ? "Keine passenden Chats"
              : filter === "favorites"
                ? "Halte einen Chat gedrückt, um ihn als Favorit zu merken."
                : filter === "dm" && !state
                  ? "Noch keine Direktnachrichten"
                  : state === "Keine Einträge"
                    ? "Noch keine Nachrichten"
                    : state || "Chats werden geladen …"}
          </Text>
        )}
        {!!list.length && !!state && <Text style={soft}>{state}</Text>}
        <Pressable
          onPress={() => {
            if (filter !== "all" || term) {
              pick("all");
              search("");
            } else refresh();
          }}
          style={{
            minHeight: 44,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#badcff" }}>
            {filter !== "all" || term ? "Alle Chats anzeigen" : "Aktualisieren"}
          </Text>
        </Pressable>
      </ScrollView>
      {notice && (
        <View
          originalColors
          pointerEvents="none"
          style={{
            position: "absolute",
            bottom: 80,
            alignSelf: "center",
            maxWidth: "92%",
            backgroundColor: light ? "#101010" : "#fafafa",
            paddingVertical: 10,
            paddingHorizontal: 18,
            borderRadius: 21,
          }}
        >
          <Text
            originalColors
            accessibilityLiveRegion="polite"
            style={{ color: light ? "#fff" : "#101010", fontSize: 13.76, textAlign: "center" }}
          >
            {notice.body}
          </Text>
        </View>
      )}
    </View>
  );
}
