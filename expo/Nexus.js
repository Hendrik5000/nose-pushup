import { View, Text, Pressable, TextInput, Tint } from "./Theme";
import React, { useState } from "react";
import { Image, Alert, Modal } from "react-native";
import { db } from "./client";
import { validImage, writable } from "./nexus-data";
import { CHAT_IMAGE_BUCKET } from "./nexus-images";
import Smile from "lucide-react-native/icons/smile-plus";
import Reply from "lucide-react-native/icons/reply";
const muted = { color: "#bac0ca", fontSize: 12 };
const line = { flexDirection: "row", alignItems: "center", gap: 8 };
const accent = "#b8daff";
export function Bubble({ m, peer, uid, reply, reload, first = true, last = true }) {
  const mine = m.user_id === uid;
  const [actions, show] = useState(false),
    [busy, B] = useState(false),
    [uri, U] = useState(null),
    [zoom, Z] = useState(false);
  const removed = !m.content && !m.attachment_url;
  const reactions = [...new Set(m.reactions.map((r) => r.emoji))];
  async function picture() {
    B(true);
    try {
      if (!validImage(peer, m)) throw Error();
      const { data, error } = await db.storage
        .from(CHAT_IMAGE_BUCKET)
        .createSignedUrl(m.attachment_url, 300);
      if (error || !data?.signedUrl) throw Error();
      U(data.signedUrl);
    } catch {
      Alert.alert("Bild konnte nicht geladen werden.");
    } finally {
      B(false);
    }
  }
  async function react(emoji) {
    if (busy || removed) return;
    B(true);
    try {
      const own = m.reactions.find((r) => r.emoji === emoji && r.user_id === uid);
      const table = db.from("message_reactions");
      const { error } = await (own
        ? table.delete().eq("id", own.id).eq("user_id", uid).eq("message_id", m.id)
        : table.insert({ message_id: m.id, user_id: uid, emoji }));
      if (error) throw error;
      show(false);
      reload();
    } catch {
      Alert.alert("Reaktion konnte nicht gespeichert werden.");
    } finally {
      B(false);
    }
  }
  return (
    <View
      style={{
        maxWidth: "88%",
        alignSelf: mine ? "flex-end" : "flex-start",
        marginTop: first ? 6 : 1,
        marginBottom: last ? 4 : 1,
        gap: 5,
      }}
    >
      <View
        style={{
          backgroundColor: mine ? "#223d58" : "#202023",
          padding: 12,
          borderRadius: 20,
          borderBottomRightRadius: mine && last ? 5 : 20,
          borderBottomLeftRadius: !mine && last ? 5 : 20,
          gap: 6,
        }}
      >
        {first && !mine && peer.kind !== "dm" && (
          <Text style={{ color: accent, fontWeight: "600" }}>{m.name}</Text>
        )}
        {!!m.reply_to_id && (
          <Text
            numberOfLines={2}
            style={{ ...muted, borderLeftWidth: 2, borderColor: accent, paddingLeft: 8 }}
          >
            {m.quote || "Ursprüngliche Nachricht nicht verfügbar"}
          </Text>
        )}
        {!!m.attachment_url &&
          (uri ? (
            <Pressable onPress={() => Z(true)}>
              <Image
                source={{ uri }}
                style={{ width: 205, height: 185, borderRadius: 12 }}
                onError={() => U(null)}
              />
            </Pressable>
          ) : validImage(peer, m) ? (
            <Pressable disabled={busy} onPress={picture}>
              <Text style={{ color: accent, paddingVertical: 10 }}>
                {busy ? "Lädt …" : "Bild anzeigen"}
              </Text>
            </Pressable>
          ) : (
            <Text style={muted}>{m.attachment_name || "Anhang"}</Text>
          ))}
        {!!m.content && (
          <Text selectable style={{ color: "white", fontSize: 16, lineHeight: 22 }}>
            {m.content}
          </Text>
        )}
        {removed && <Text style={muted}>Nachricht zurückgezogen</Text>}
        <View style={{ ...line, justifyContent: "flex-end" }}>
          <Text style={muted}>
            {m.edited_at ? "Bearbeitet · " : ""}
            {new Date(m.created_at).toLocaleTimeString("de-DE", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
          {!removed && writable(peer) && (
            <>
              <Pressable
                hitSlop={5}
                accessibilityLabel="Reagieren"
                onPress={() => show(!actions)}
                style={{ padding: 4 }}
              >
                <Tint icon={Smile} color={accent} size={17} />
              </Pressable>
              <Pressable
                accessibilityLabel="Antworten"
                hitSlop={5}
                style={{ padding: 4 }}
                onPress={() => reply(m)}
              >
                <Tint icon={Reply} color={accent} size={17} />
              </Pressable>
            </>
          )}
        </View>
      </View>
      {!removed && (actions || reactions.length > 0) && (
        <View style={{ ...line, flexWrap: "wrap" }}>
          {[
            ...new Set([...reactions, ...(actions ? ["👍", "❤️", "😂", "🔥", "👏", "😮"] : [])]),
          ].map((e) => {
            const list = m.reactions.filter((x) => x.emoji === e);
            return (
              <Pressable
                disabled={busy || !writable(peer)}
                key={e}
                onPress={() => react(e)}
                style={{
                  padding: 7,
                  borderRadius: 18,
                  backgroundColor: list.some((x) => x.user_id === uid) ? "#315678" : "#252525",
                }}
              >
                <Text style={{ color: "white" }}>
                  {e}
                  {list.length ? " " + list.length : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {zoom && (
        <Modal onRequestClose={() => Z(false)}>
          <Pressable
            style={{ flex: 1, backgroundColor: "black" }}
            onPress={() => Z(false)}
            accessibilityLabel="Bild schließen"
          >
            <Image source={{ uri }} resizeMode="contain" style={{ flex: 1 }} />
          </Pressable>
        </Modal>
      )}
    </View>
  );
}

import { friends, startConversation } from "./nexus-data";
export function NewChat({ uid, open }) {
  const [mode, M] = useState(null),
    [contacts, C] = useState([]),
    [selected, S] = useState([]),
    [name, N] = useState(""),
    [busy, B] = useState(false),
    [search, Q] = useState("");
  const live = React.useRef(true),
    lock = React.useRef(false);
  React.useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  async function choose(next) {
    if (busy) return;
    S([]);
    N("");
    Q("");
    M(next);
    C([]);
    B(true);
    try {
      C(await friends(db, uid));
    } catch {
      Alert.alert("Freunde konnten nicht geladen werden.");
      M(null);
    } finally {
      B(false);
    }
  }
  async function start(ids) {
    if (lock.current || !live.current) return;
    lock.current = true;
    B(true);
    try {
      const peer = await startConversation(db, uid, contacts, ids, mode === "group" ? name : null);
      if (live.current) open(peer);
    } catch {
      if (live.current)
        Alert.alert(
          "Chat nicht bestätigt",
          "Bitte prüfe zuerst die Chatliste, bevor du es erneut versuchst.",
        );
      M(null);
    } finally {
      B(false);
      lock.current = false;
    }
  }
  function button(title, act, disabled = false) {
    return (
      <Pressable
        disabled={disabled || busy}
        style={{
          opacity: disabled || busy ? 0.5 : 1,
          backgroundColor: "#20354a",
          padding: 13,
          borderRadius: 24,
        }}
        onPress={act}
      >
        <Text style={{ color: accent, fontWeight: "600", textAlign: "center" }}>{title}</Text>
      </Pressable>
    );
  }
  const field = {
    color: "white",
    backgroundColor: "#202023",
    borderRadius: 18,
    padding: 13,
    fontSize: 16,
  };
  return (
    <View style={{ gap: 10, marginBottom: 14 }}>
      {!mode ? (
        <View style={{ ...line, flexWrap: "wrap" }}>
          {button("Neuer Chat", () => choose("dm"))}
          {button("Neue Gruppe", () => choose("group"))}
        </View>
      ) : (
        <>
          <View style={{ ...line, justifyContent: "space-between" }}>
            <Text style={{ color: "white", fontSize: 18, fontWeight: "600" }}>
              {mode === "group" ? "Neue Gruppe" : "Neuer Chat"}
            </Text>
            {button("Abbrechen", () => M(null))}
          </View>
          {mode === "group" && (
            <TextInput
              style={field}
              value={name}
              onChangeText={N}
              placeholder="Gruppenname"
              placeholderTextColor="#aaa"
              editable={!busy}
              maxLength={70}
            />
          )}
          <TextInput
            style={field}
            value={search}
            onChangeText={Q}
            placeholder="Freunde suchen"
            placeholderTextColor="#aaa"
          />
          {busy && <Text style={muted}>Lädt …</Text>}
          {!busy && !contacts.length && (
            <Text style={muted}>Keine bestätigten Freunde gefunden.</Text>
          )}
          {contacts
            .filter((x) => (x.display_name || "").toLowerCase().includes(search.toLowerCase()))
            .map((x) => (
              <Pressable
                disabled={busy}
                key={x.id}
                onPress={() => {
                  if (mode === "dm") return start([x.id]);
                  if (selected.includes(x.id)) S(selected.filter((i) => i !== x.id));
                  else if (selected.length < 30) S([...selected, x.id]);
                  else Alert.alert("Maximal 30 Freunde");
                }}
                style={{ ...line, paddingVertical: 13 }}
              >
                <Text style={{ color: accent }}>
                  {mode === "dm" ? "›" : selected.includes(x.id) ? "✓" : "○"}
                </Text>
                <Text style={{ color: "white", fontSize: 16 }}>{x.display_name || "Freund"}</Text>
              </Pressable>
            ))}
          {mode === "group" &&
            button(
              "Gruppe erstellen · " + selected.length,
              () =>
                Alert.alert(
                  name.trim(),
                  "Diese Freunde werden zur Gruppe hinzugefügt: " +
                    contacts
                      .filter((x) => selected.includes(x.id))
                      .map((x) => x.display_name)
                      .join(", "),
                  [{ text: "Abbrechen" }, { text: "Erstellen", onPress: () => start(selected) }],
                ),
              !selected.length || !name.trim(),
            )}
        </>
      )}
    </View>
  );
}
