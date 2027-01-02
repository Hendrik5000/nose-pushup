import { View, Text, Pressable, TextInput, ScrollView, Tint, useTheme } from "./Theme";
import React, { useEffect, useState, useRef } from "react";
import { Alert, Share } from "react-native";
import * as vault from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import { SUPER_TOOLS } from "./Tools";
import Search from "lucide-react-native/icons/search";
import More from "lucide-react-native/icons/ellipsis";
import { createMiraAnswerRatings } from "./mira-answer-rating";
// Serialize device writes per account even across a rapid sign-out / sign-in.
const historyWrites = new Map();
const white = { color: "#fafafa", fontSize: 16 };
const muted = { color: "#acacac", fontSize: 13 };
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const chip = { padding: 12, borderRadius: 24, backgroundColor: "#242424" };
export function useChats(uid) {
  const key = "alo.mira." + uid;
  const [sessions, set] = useState([]),
    [ready, readySet] = useState(false);
  const [current, choose] = useState(null);
  const [ratings] = useState(createMiraAnswerRatings);
  const latest = useRef({ sessions: [], current: null, ready: false });
  useEffect(() => {
    let alive = true;
    (historyWrites.get(key) || Promise.resolve())
      .then(() => vault.getItemAsync(key))
      .then((raw) => {
        const list = JSON.parse(raw || "[]");
        if (!Array.isArray(list)) throw Error();
        if (alive) {
          latest.current.sessions = list;
          latest.current.ready = true;
          set(list);
          readySet(true);
        }
      })
      .catch(() => {
        if (alive)
          Alert.alert("Verlauf nicht lesbar", "Gespeicherte Gespräche bleiben unverändert.");
      });
    return () => {
      alive = false;
    };
  }, [key]);
  function save(list) {
    latest.current.sessions = list;
    set(list);
    if (!latest.current.ready) return;
    const snapshot = ratings.serialize(list);
    const write = (historyWrites.get(key) || Promise.resolve())
      .then(() => vault.setItemAsync(key, snapshot))
      .catch(() => Alert.alert("Mira-Verlauf nicht gespeichert. Gerätespeicher prüfen."));
    historyWrites.set(key, write);
    void write.then(() => {
      if (historyWrites.get(key) === write) historyWrites.delete(key);
    });
  }
  function select(id) {
    latest.current.current = id;
    choose(id);
  }
  function record(messages) {
    const { current, sessions } = latest.current;
    if (current === "temp") return;
    const id = current || randomUUID();
    const item = {
      ...sessions.find((s) => s.id === id),
      id,
      at: Date.now(),
      title: messages[0].content.trim().replace(/\s+/g, " ").slice(0, 64),
      messages,
    };
    select(id);
    save([item, ...sessions.filter((s) => s.id !== id)]);
  }
  return {
    sessions,
    current,
    ready,
    record,
    choose: select,
    ratings,
    canRate(message) {
      const { current, sessions, ready } = latest.current;
      return (
        current === "temp" ||
        (ready && !!sessions.find((s) => s.id === current)?.messages.includes(message))
      );
    },
    rate(args) {
      const { current, sessions, ready } = latest.current;
      const session = sessions.find((s) => s.id === current);
      return ratings.toggle({
        ...args,
        temporary: current === "temp",
        persist:
          ready && session?.messages.includes(args.message) ? () => save([...sessions]) : undefined,
      });
    },
    label(id, patch) {
      const { sessions, ready } = latest.current;
      if (!ready || !sessions.some((s) => s.id === id)) return;
      save(
        sessions.map((s) =>
          s.id !== id
            ? s
            : {
                ...s,
                folder: (patch.folder ?? s.folder ?? "").trim().slice(0, 40),
                pinned: patch.pinned ?? s.pinned ?? false,
              },
        ),
      );
    },
    remove: (id) => save(latest.current.sessions.filter((s) => s.id !== id)),
  };
}
import { organize } from "./conversation-layout";
import { miraHistoryHit, miraHistoryPreview, searchMiraHistory } from "./mira-history-search";
import { createMiraChatTitle } from "./mira-chat-title";
import { summarizeMiraSessionActivity } from "./mira-session-activity";
import { formatAloCalendarDayLabel } from "./alo-calendar-day";
import Chevron from "lucide-react-native/icons/chevron-down";
const surface = {
  backgroundColor: "#181818",
  borderRadius: 12,
  minHeight: 44,
  paddingHorizontal: 8,
};
const button = { minHeight: 44, justifyContent: "center", paddingHorizontal: 13, borderRadius: 24 };
function Activity({ sessions }) {
  const [expanded, toggle] = useState(false);
  const days = summarizeMiraSessionActivity(
    sessions.map((s) => ({ updatedAt: s.at })),
    new Date(),
  );
  const total = days.reduce((a, d) => a + d.count, 0);
  if (!total) return null;
  const max = Math.max(...days.map((d) => d.count));
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={{ ...row, ...surface, gap: 6 }}
        onPress={() => toggle(!expanded)}
      >
        <Text style={{ color: "white", fontWeight: "600", flex: 1 }}>
          Gesprächsaktivität · 7 Tage
        </Text>
        <Text
          style={{
            color: "white",
            fontWeight: "600",
            fontSize: 11,
            borderWidth: 1,
            borderColor: "#393939",
            borderRadius: 20,
            paddingHorizontal: 10,
            paddingVertical: 4,
          }}
        >
          {total} {total === 1 ? "Chat" : "Chats"}
        </Text>
        <Tint
          icon={Chevron}
          size={16}
          color="#aaa"
          style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {expanded && (
        <View style={{ ...row, gap: 4, padding: 6, marginTop: 4 }}>
          {days.map(({ date, count }) => {
            const { dayOfMonth, weekday } = formatAloCalendarDayLabel(date);
            return (
              <View
                key={date.getTime()}
                accessible
                accessibilityLabel={date.toLocaleDateString("de-DE") + ", " + count + " Chats"}
                style={{ flex: 1, alignItems: "center", gap: 4 }}
              >
                <Text style={{ color: "white", fontSize: 10, fontWeight: "600" }}>
                  {count || "–"}
                </Text>
                <View style={{ height: 28, justifyContent: "flex-end" }}>
                  <View
                    style={{
                      width: 12,
                      borderRadius: 6,
                      height: count ? Math.max(5, Math.round((count / max) * 28)) : 2,
                      backgroundColor: count ? "white" : "#383838",
                    }}
                  />
                </View>
                <Text style={{ color: "#ccc", fontSize: 9, fontWeight: "600" }}>{dayOfMonth}</Text>
                <Text style={{ ...muted, fontSize: 9 }}>{weekday}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
function FolderControls({ item, store, busy, actions }) {
  const [name, edit] = useState(item.folder || "");
  function save() {
    store.label(item.id, { folder: name.trim() });
    edit(name.trim());
  }
  return (
    <View style={{ ...row, flexWrap: "wrap", gap: 4 }}>
      <Pressable
        style={{ ...button, paddingHorizontal: 4 }}
        disabled={busy}
        accessibilityRole="button"
        accessibilityState={{ selected: !!item.pinned }}
        onPress={() => store.label(item.id, { pinned: !item.pinned })}
      >
        <Text style={{ color: item.pinned ? "#bedfff" : "white", fontSize: 13 }}>
          {item.pinned ? "Angeheftet" : "Anheften"}
        </Text>
      </Pressable>
      <TextInput
        style={{ ...surface, flex: 1, minWidth: 92, color: "white", fontSize: 13, borderRadius: 8 }}
        editable={!busy}
        maxLength={40}
        accessibilityLabel={"Ordner · " + item.title}
        placeholder="Ohne Ordner"
        placeholderTextColor="#aaa"
        value={name}
        onChangeText={edit}
        onSubmitEditing={save}
      />
      <Pressable style={{ ...button, paddingHorizontal: 4 }} disabled={busy} onPress={save}>
        <Text style={{ color: "white", fontSize: 13 }}>Speichern</Text>
      </Pressable>
      <Pressable
        disabled={busy}
        accessibilityLabel="Chatoptionen"
        style={{ padding: 10 }}
        onPress={() => actions(item)}
      >
        <Tint icon={More} size={19} color="#ccc" />
      </Pressable>
    </View>
  );
}
export function ChatHistory({ store, open, busy }) {
  const { light } = useTheme();
  const [query, Q] = useState(""),
    [filter, select] = useState("all"),
    [folder, choose] = useState(""),
    [picker, expand] = useState(false);
  const { sessions, current } = store;
  const folders = [...new Set(sessions.map((s) => s.folder).filter(Boolean))].sort();
  const active = folders.includes(folder) ? folder : "";
  const filtered = organize(searchMiraHistory(sessions, query, filter), sessions, active);
  const plans = searchMiraHistory(sessions, "", "plans").length;
  function actions(s) {
    Alert.alert(s.title, "Auf diesem Gerät gespeichert.", [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Teilen",
        onPress: () =>
          Share.share({
            message: s.messages
              .map((m) => (m.role === "user" ? "Du" : "Mira") + ": " + m.content)
              .join("\n\n"),
          }),
      },
      {
        text: "Löschen",
        style: "destructive",
        onPress: () => {
          store.remove(s.id);
          if (s.id === current) open(null);
        },
      },
    ]);
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={{ ...row, flexWrap: "wrap", justifyContent: "space-between" }}>
        <View>
          <Text style={{ ...white, fontSize: 18.4, lineHeight: 22, fontWeight: "700" }}>
            Deine Chats
          </Text>
          <Text style={{ ...muted, fontSize: 12, marginTop: 3 }}>
            Auf diesem Gerät gespeichert.
          </Text>
        </View>
        {[
          [null, "Neuer Chat"],
          ["temp", "Temporärer Chat"],
        ].map(([id, label]) => (
          <Pressable
            disabled={busy}
            key={label}
            style={{ ...button, backgroundColor: light ? "#151515" : "#fafafa" }}
            onPress={() => open(id)}
          >
            <Text
              originalColors
              style={{ color: light ? "white" : "black", fontSize: 13, fontWeight: "600" }}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Activity sessions={sessions} />
      <View style={{ ...row, ...surface, borderRadius: 24, paddingHorizontal: 12 }}>
        <Tint icon={Search} size={18} color="#aaa" />
        <TextInput
          style={{ ...white, minHeight: 44, padding: 0, flex: 1 }}
          placeholder="Chats durchsuchen"
          accessibilityLabel="Gespeicherte Chats durchsuchen"
          placeholderTextColor="#aaa"
          value={query}
          onChangeText={Q}
          maxLength={120}
        />
      </View>
      <View style={{ ...row, flexWrap: "wrap", gap: 4, paddingVertical: 4 }}>
        {[
          ["all", "Alle · " + sessions.length],
          ["plans", "Mit Trainingsplan · " + plans],
        ].map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: key === filter }}
            style={{ ...button, backgroundColor: key === filter ? "#242424" : "transparent" }}
            onPress={() => select(key)}
          >
            <Text style={{ ...muted, color: key === filter ? "white" : "#aaa" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {!!query.trim() && (
        <Text accessibilityLiveRegion="polite" style={muted}>
          {filtered.length} Treffer in gespeicherten Chats
        </Text>
      )}
      <View style={{ ...row, flexWrap: "wrap" }}>
        <Text style={{ color: "white" }}>Ordner auf diesem Gerät</Text>
        <Pressable
          style={{ ...surface, ...row, maxWidth: "100%" }}
          accessibilityState={{ expanded: picker }}
          onPress={() => expand(!picker)}
        >
          <Text numberOfLines={1} style={{ color: "white", flexShrink: 1 }}>
            {active || "Alle Gespräche"}
          </Text>
          <Tint icon={Chevron} color="#aaa" size={16} />
        </Pressable>
      </View>
      {picker && (
        <View style={surface}>
          {["", ...folders].map((f) => (
            <Pressable
              key={f}
              style={button}
              onPress={() => {
                choose(f);
                expand(false);
              }}
            >
              <Text style={{ color: f === active ? "#bedfff" : "white" }}>
                {f || "Alle Gespräche"}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {store.ready && !sessions.length && (
        <Pressable disabled={busy} onPress={() => open(null)} style={button}>
          <Text style={muted}>
            Noch keine Gespräche gespeichert.{" "}
            <Text style={{ color: "#badfff" }}>Erstes Gespräch beginnen →</Text>
          </Text>
        </Pressable>
      )}
      {!!sessions.length && !filtered.length && (
        <Text style={muted}>Keine Chats für diese Suche gefunden.</Text>
      )}
      <View style={{ gap: 2 }}>
        {filtered.map((s) => {
          const title = createMiraChatTitle(s.title || "Chat");
          return (
            <View key={s.id}>
              <Pressable
                disabled={busy}
                accessibilityState={{ selected: current === s.id }}
                style={{
                  ...row,
                  minHeight: 58,
                  borderRadius: 14,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  backgroundColor: s.id === current ? "#181818" : "transparent",
                }}
                onPress={() => open(s.id, s.messages, miraHistoryHit(s, query))}
              >
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: "#242424",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={white}>{Array.from(title)[0]}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ ...white, fontWeight: "600" }} numberOfLines={1}>
                    {title}
                  </Text>
                  <Text style={muted} numberOfLines={1}>
                    {miraHistoryPreview(s, query)}
                  </Text>
                </View>
                <Text style={muted}>
                  {new Date(s.at).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}
                </Text>
              </Pressable>
              <FolderControls store={store} busy={busy} item={s} actions={actions} />
            </View>
          );
        })}
      </View>
    </View>
  );
}
export function QuickTools({ pick }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
        rowGap: 10,
      }}
    >
      {SUPER_TOOLS.map((t) => (
        <Pressable
          key={t.id}
          onPress={() => pick(t.prompt)}
          style={{
            width: "48.5%",
            padding: 14,
            backgroundColor: "#18181b",
            borderRadius: 22,
            gap: 6,
          }}
        >
          <Text style={{ ...white, fontSize: 22 }}>{t.icon}</Text>
          <Text style={{ ...white, fontWeight: "600" }}>{t.label}</Text>
          <Text style={muted}>{t.description}</Text>
        </Pressable>
      ))}
    </View>
  );
}
import { db } from "./client";
import { Modal } from "react-native";
import Plus from "lucide-react-native/icons/plus";
import Temporary from "lucide-react-native/icons/message-circle-dashed";
import Chat from "lucide-react-native/icons/message-circle";
import History from "lucide-react-native/icons/activity";
import Examples from "lucide-react-native/icons/message-square-plus";
import Settings from "lucide-react-native/icons/settings-2";
import Close from "lucide-react-native/icons/x";
import { MiraMark } from "./Art";
import AgentIcon from "lucide-react-native/icons/bot";
import CodeIcon from "lucide-react-native/icons/code";
export function Sidebar({ visible, close, go, open, busy, work }) {
  const choices = [
    [Plus, "Neuer Chat", () => open(null)],
    [Temporary, "Temporärer Chat", () => open("temp")],
    [Chat, "Mira-Chat", close],
    [AgentIcon, "Mira Agent", () => work("agent")],
    [CodeIcon, "Mira Code", () => work("code")],
    [History, "Gesprächsverlauf", () => go("Verlauf")],
    [Examples, "Aufgaben & Beispiele", () => go("Aufgaben")],
    [Settings, "Mira-Einstellungen", () => go("Mira-Einstellungen")],
  ];
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={close}>
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: "#0009" }}>
        <View
          style={{
            width: "84%",
            maxWidth: 360,
            paddingHorizontal: 14,
            paddingTop: 32,
            backgroundColor: "#111214",
          }}
        >
          <View style={{ ...row, padding: 10 }}>
            <MiraMark size={38} />
            <View style={{ flex: 1 }}>
              <Text style={{ ...white, fontSize: 21, fontWeight: "700" }}>Mira</Text>
              <Text style={muted}>Alo · KI für Alltag und Ideen</Text>
            </View>
            <Pressable accessibilityLabel="Schließen" hitSlop={14} onPress={close}>
              <Tint icon={Close} size={22} color="white" />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
            {choices.map(([Icon, label, action], i) => (
              <View key={label}>
                {i === 2 && (
                  <Text style={{ ...muted, padding: 14, marginTop: 16 }}>Mira-Bereiche</Text>
                )}
                <Pressable
                  disabled={busy && i !== 2 && i < 5}
                  onPress={() => {
                    close();
                    action();
                  }}
                  style={({ pressed }) => ({
                    ...row,
                    backgroundColor: pressed
                      ? "#333"
                      : i === 2
                        ? "#203448"
                        : i < 2
                          ? "#202124"
                          : "transparent",
                    borderRadius: 15,
                    padding: 15,
                    marginTop: 4,
                    gap: 12,
                  })}
                >
                  <Tint icon={Icon} size={20} color={i === 2 ? "#bedfff" : "white"} />
                  <Text style={white}>{label}</Text>
                </Pressable>
              </View>
            ))}
          </ScrollView>
        </View>
        <Pressable accessibilityLabel="Zurück" onPress={close} style={{ flex: 1 }} />
      </View>
    </Modal>
  );
}
export function CloudHistory({ uid, open, busy }) {
  const [rows, set] = useState([]),
    [status, message] = useState("");
  async function fetchCloud() {
    message("Lädt…");
    try {
      const result = [];
      for (let start = 0; ; start += 50) {
        const { data, error } = await db
          .from("alo_records")
          .select("user_id,id,body,updated_at")
          .eq("user_id", uid)
          .eq("kind", "mira")
          .eq("deleted", false)
          .order("updated_at", { ascending: false })
          .order("id")
          .range(start, start + 49);
        if (error) throw error;
        for (const x of data) {
          if (x.user_id !== uid || !Array.isArray(x.body?.messages)) continue;
          const messages = x.body.messages
            .filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string")
            .map(({ role, content }) => ({ role, content }));
          if (messages.length)
            result.push({ id: x.id, title: String(x.body.title || messages[0].content), messages });
        }
        if (data.length < 50) break;
      }
      set(result);
      message(result.length ? "Cloud · " + result.length : "Keine synchronisierten Chats");
    } catch {
      message("Cloud nicht erreichbar");
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Pressable disabled={status === "Lädt…"} onPress={fetchCloud} style={chip}>
        <Text style={white}>Cloud-Chats anzeigen</Text>
      </Pressable>
      <Text style={muted}>{status}</Text>
      {rows.map((s) => (
        <Pressable
          key={s.id}
          disabled={busy}
          style={{ padding: 12 }}
          onPress={() =>
            Alert.alert(
              "Chat öffnen",
              "Beim Antworten entsteht eine lokale Kopie. Nur Text wird übernommen.",
              [{ text: "Abbrechen" }, { text: "Öffnen", onPress: () => open(null, s.messages) }],
            )
          }
        >
          <Text style={white} numberOfLines={1}>
            {s.title}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
