import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { createPromptShelf, PROMPT_COUNT, PROMPT_LIMIT } from "./native-prompt-shelf";

export const promptShelf = createPromptShelf(vault);
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const field = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  padding: 14,
  color: "#fafafa",
  fontSize: 16,
};
export function NativePromptShelf({ tone, uid, current, openMira }) {
  const [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [editor, setEditor] = useState(null),
    [title, setTitle] = useState(""),
    [draft, setDraft] = useState(""),
    [open, setOpen] = useState(true),
    [undo, setUndo] = useState(null);
  const lock = useRef(false),
    alive = useRef(null),
    lease = useRef(current);
  lease.current = current;
  useEffect(() => {
    const token = {};
    alive.current = token;
    const allowed = () => alive.current === token && lease.current();
    setRows([]);
    setReady(false);
    setError("");
    setTitle("");
    setDraft("");
    setEditor(null);
    setUndo(null);
    setOpen(true);
    promptShelf
      .read(uid, allowed)
      .then((value) => {
        if (!allowed()) return;
        setRows(value);
        setReady(true);
        setOpen(!value.length);
      })
      .catch(() => {
        if (allowed())
          setError("Gerätedaten nicht lesbar. Vorhandene Vorlagen bleiben unverändert.");
      });
    return () => {
      if (alive.current === token) alive.current = null;
    };
  }, [uid]);
  const disabled = !ready || busy || !current();
  async function change(entry, remove, done) {
    const token = alive.current;
    const allowed = () => token !== null && alive.current === token && lease.current();
    if (!ready || lock.current || !allowed()) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await promptShelf.change(uid, allowed, entry, randomUUID(), remove);
      if (!allowed()) return;
      setRows(next);
      done?.();
    } catch (e) {
      if (allowed()) setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen.");
    } finally {
      lock.current = false;
      if (allowed()) setBusy(false);
    }
  }
  function clear() {
    setEditor(null);
    setTitle("");
    setDraft("");
  }
  function save() {
    if (disabled || !title.trim()) return;
    const entry = {
      id: editor?.id ?? randomUUID(),
      version: editor?.version ?? "",
      title: title.trim(),
      text: draft,
    };
    void change(entry, false, () => {
      clear();
      setOpen(false);
    });
  }
  function select(row) {
    if (disabled || !lease.current() || !alive.current) return;
    if (title || draft || editor) {
      setError("Bitte den aktuellen Entwurf zuerst speichern oder verwerfen.");
      return;
    }
    setEditor(row);
    setTitle(row.title);
    setDraft(row.text);
    setOpen(true);
    setError("");
  }
  function remove(row) {
    if (disabled) return;
    if (editor?.id === row.id) {
      setError("Bitte den aktuellen Entwurf zuerst speichern oder verwerfen.");
      return;
    }
    void change(row, true, () => setUndo(row));
  }
  function handoff(row) {
    if (disabled || !lease.current() || !alive.current || !row.text.trim() || lock.current) return;
    if (title || draft || editor) {
      setError("Bitte den aktuellen Entwurf zuerst speichern oder verwerfen.");
      return;
    }
    const result = openMira?.(row.text);
    if (result === "ready") return;
    setError(
      result === "busy"
        ? "Mira arbeitet gerade. Bitte später erneut versuchen."
        : result === "too-long"
          ? "Der Mira-Entwurf wäre zu lang. Vorhandener Text bleibt erhalten."
          : "Mira konnte nicht geöffnet werden. Vorhandener Text bleibt erhalten.",
    );
  }
  if (!current()) return null;
  return (
    <View style={{ gap: 16 }}>
      <Text style={sub}>
        Fragen an Mira, die du öfter brauchst. Gesendet wird erst, wenn du es in Mira tust.
      </Text>
      <ToolButton
        label={editor ? "Eintrag bearbeiten" : "Neue Vorlage"}
        tone={tone}
        disabled={disabled || !!editor || (open && (!!title || !!draft))}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <View style={{ gap: 10 }}>
          <Text style={label}>Titel</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            editable={!disabled}
            maxLength={150}
            accessibilityLabel="Titel"
            style={field}
          />
          <Text style={label}>Prompt</Text>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            editable={!disabled}
            maxLength={PROMPT_LIMIT}
            accessibilityLabel="Prompt"
            placeholder="Erkläre mir … in drei Sätzen."
            placeholderTextColor="#999"
            multiline
            textAlignVertical="top"
            style={{ ...field, minHeight: 112 }}
          />
          <ToolButton
            label={editor ? "Änderungen speichern" : "Speichern"}
            main
            tone={tone}
            disabled={disabled || !title.trim() || (!editor && rows.length >= PROMPT_COUNT)}
            onPress={save}
          />
          {!!(title || draft || editor) && (
            <ToolButton
              label="Verwerfen"
              tone={tone}
              disabled={disabled}
              onPress={() => {
                clear();
                setError("");
                setOpen(false);
              }}
            />
          )}
        </View>
      )}
      {!ready && !error && <Text style={sub}>Gerätedaten werden geladen …</Text>}
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {error}
        </Text>
      )}
      {rows.map((entry) => (
        <View
          key={entry.id}
          style={{ gap: 10, padding: 14, borderRadius: 20, backgroundColor: "#232323" }}
        >
          <Text accessibilityRole="header" style={label}>
            {entry.title}
          </Text>
          {!!entry.text && (
            <Text style={sub} selectable>
              {entry.text}
            </Text>
          )}
          <ToolButton
            label="In Mira öffnen"
            accessibilityLabel={entry.title + " in Mira öffnen"}
            tone={tone}
            main
            disabled={disabled || !entry.text.trim() || typeof openMira !== "function"}
            onPress={() => handoff(entry)}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <ToolButton
              label="Bearbeiten"
              accessibilityLabel={entry.title + " bearbeiten"}
              tone={tone}
              disabled={disabled}
              onPress={() => select(entry)}
            />
            <ToolButton
              label="Löschen"
              accessibilityLabel={entry.title + " löschen"}
              tone={tone}
              disabled={disabled}
              onPress={() => remove(entry)}
            />
          </View>
        </View>
      ))}
      {!!undo && (
        <ToolButton
          label="Rückgängig"
          tone={tone}
          disabled={disabled}
          onPress={() => change({ ...undo, version: "" }, false, () => setUndo(null))}
        />
      )}
      <Text style={sub}>
        Nur auf diesem Gerät und in diesem Konto gespeichert. Noch keine Synchronisierung mit der
        Website. Bis zu 25 kurze Vorlagen, maximal {PROMPT_LIMIT} Zeichen je Prompt.
      </Text>
    </View>
  );
}
