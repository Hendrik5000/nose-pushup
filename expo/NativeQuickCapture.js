import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { inboxShelf } from "./NativePromptShelf";
import { captureDraft } from "./native-quick-capture";

const empty = { title: "", text: "", url: "", tag: "" };
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const muted = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const field = {
  color: "#fafafa",
  fontSize: 16,
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  paddingVertical: 10,
};

export function NativeQuickCapture({ tone, uid, current, openTool, store = inboxShelf }) {
  const [form, setForm] = useState(empty);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const lease = useRef(current),
    scope = useRef(null),
    lock = useRef(null),
    liveDraft = useRef(form);
  lease.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.store !== store)
    scope.current = { uid, store, mounted: false };
  const issued = scope.current;
  const allowed = () => scope.current === issued && issued.mounted && current() && lease.current();
  useEffect(() => {
    issued.mounted = true;
    liveDraft.current = { ...empty };
    setForm(liveDraft.current);
    setStatus("");
    setBusy(false);
    return () => {
      issued.mounted = false;
    };
  }, [issued]);
  const valid = captureDraft(form);
  const dirty = Object.values(form).some(Boolean);
  const edit = (name, value) => {
    if (!allowed() || lock.current === issued) return;
    liveDraft.current = { ...liveDraft.current, [name]: value };
    setForm(liveDraft.current);
    setStatus("");
  };
  async function save() {
    if (!allowed() || !valid.valid || liveDraft.current !== form || lock.current === issued) return;
    lock.current = issued;
    setBusy(true);
    setStatus("");
    try {
      await store.change(
        uid,
        allowed,
        { ...valid.entry, id: randomUUID(), version: "" },
        randomUUID(),
      );
      if (allowed()) {
        liveDraft.current = { ...empty };
        setForm(liveDraft.current);
        setStatus("In deiner Sharebox auf diesem Gerät gespeichert.");
      }
    } catch {
      if (allowed())
        setStatus(
          "Nicht gespeichert. Gerätespeicher voll oder gesperrt; dein Entwurf bleibt erhalten.",
        );
    } finally {
      if (lock.current === issued) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  if (!allowed()) return null;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 8, padding: 16, borderRadius: 18, backgroundColor: "#242424" }}>
        <Text style={{ ...label, fontSize: 13 }}>Neue Notiz</Text>
        <TextInput
          accessibilityLabel="Ablage Titel"
          value={form.title}
          onChangeText={(value) => edit("title", value)}
          editable={!busy}
          placeholder="Unbenannt"
          placeholderTextColor="#999"
          style={{
            ...field,
            paddingHorizontal: 0,
            borderWidth: 0,
            fontSize: 22,
            fontWeight: "700",
          }}
        />
        <TextInput
          accessibilityLabel="Ablage Text"
          value={form.text}
          onChangeText={(value) => edit("text", value)}
          editable={!busy}
          placeholder="Notiz schreiben …"
          placeholderTextColor="#999"
          multiline
          style={{
            ...field,
            paddingHorizontal: 0,
            borderWidth: 0,
            minHeight: 112,
            textAlignVertical: "top",
          }}
        />
        <Text style={muted}>
          Privat in deiner Sharebox. Keine automatische Übergabe an Mira oder Nexus.
        </Text>
      </View>
      <Text style={label}>Link (optional)</Text>
      <TextInput
        accessibilityLabel="Ablage Link"
        value={form.url}
        editable={!busy}
        onChangeText={(value) => edit("url", value)}
        placeholder="https://…"
        placeholderTextColor="#999"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={field}
      />
      <Text style={label}>Ordner (optional)</Text>
      <TextInput
        accessibilityLabel="Ablage Ordner"
        value={form.tag}
        editable={!busy}
        onChangeText={(value) => edit("tag", value)}
        placeholder="Ohne Ordner"
        placeholderTextColor="#999"
        style={field}
      />
      <Text style={muted}>
        Titel bis 150 Zeichen, Text und Link zusammen bis 2.000. Nur auf diesem Gerät; keine
        Web-Synchronisierung, Anhänge oder Sprachaufnahme.
      </Text>
      {!!valid.error && (
        <Text style={muted} accessibilityLiveRegion="polite">
          {valid.error}
        </Text>
      )}
      <ToolButton
        main
        tone={tone}
        label="In Schnellablage speichern"
        disabled={busy || !valid.valid}
        onPress={save}
      />
      {!!status && (
        <Text style={muted} accessibilityLiveRegion="polite">
          {status}
        </Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[
          ["collections", "Sammlungen öffnen"],
          ["inbox", "Sharebox öffnen"],
        ].map(([id, label]) => (
          <ToolButton
            key={id}
            tone={tone}
            label={label}
            disabled={busy || dirty || typeof openTool !== "function"}
            onPress={() => {
              if (
                allowed() &&
                lock.current !== issued &&
                !Object.values(liveDraft.current).some(Boolean)
              )
                openTool?.(id);
            }}
          />
        ))}
      </View>
    </View>
  );
}
