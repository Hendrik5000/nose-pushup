import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { Text, TextInput, View, Pressable } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { travelChecklist, toggleTravelLine } from "./native-travel-checklist";
import {
  createPromptShelf,
  copyInboxTravel,
  PROMPT_COUNT,
  PROMPT_LIMIT,
} from "./native-prompt-shelf";

export const promptShelf = createPromptShelf(vault);
export const travelShelf = createPromptShelf(vault, "travel");
export const inboxShelf = createPromptShelf(vault, "inbox");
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
export function NativePromptShelf({ tone, uid, current, openMira, travel = false, inbox = false }) {
  const shelf = inbox ? inboxShelf : travel ? travelShelf : promptShelf;
  const bodyLabel = inbox ? "Text oder Link" : travel ? "Buchungsnotizen und Checkliste" : "Prompt";
  const [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [loadedScope, setLoadedScope] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [editor, setEditor] = useState(null),
    [title, setTitle] = useState(""),
    [draft, setDraft] = useState(""),
    [tag, setTag] = useState(""),
    [notice, setNotice] = useState(""),
    [open, setOpen] = useState(true),
    [undo, setUndo] = useState(null);
  const lock = useRef(null),
    alive = useRef(null),
    lease = useRef(current),
    scope = useRef({ uid, shelf });
  lease.current = current;
  if (scope.current.uid !== uid || scope.current.shelf !== shelf) scope.current = { uid, shelf };
  const capturedScope = scope.current;
  const isCurrent = () => scope.current === capturedScope && current() && lease.current();
  useEffect(() => {
    const token = {};
    alive.current = token;
    const allowed = () => alive.current === token && isCurrent();
    setRows([]);
    setLoadedScope(capturedScope);
    setReady(false);
    setBusy(false);
    setError("");
    setTitle("");
    setDraft("");
    setTag("");
    setNotice("");
    setEditor(null);
    setUndo(null);
    setOpen(true);
    shelf
      .read(uid, allowed)
      .then((value) => {
        if (!allowed()) return;
        setRows(value);
        setReady(true);
        setOpen(!value.length);
      })
      .catch(() => {
        if (allowed())
          setError(
            inbox
              ? "Gerätedaten nicht lesbar. Gespeicherte Einträge bleiben unverändert."
              : travel
                ? "Gerätedaten nicht lesbar. Gespeicherte Reisen bleiben unverändert."
                : "Gerätedaten nicht lesbar. Vorhandene Vorlagen bleiben unverändert.",
          );
      });
    return () => {
      if (alive.current === token) alive.current = null;
    };
  }, [uid, shelf]);
  const disabled = loadedScope !== capturedScope || !ready || busy || !isCurrent();
  async function change(entry, remove, done) {
    const token = alive.current;
    const allowed = () => token !== null && alive.current === token && isCurrent();
    if (!ready || lock.current === token || !allowed()) return;
    lock.current = token;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await shelf.change(uid, allowed, entry, randomUUID(), remove);
      if (!allowed()) return;
      setRows(next);
      done?.();
    } catch (e) {
      if (allowed())
        setError(
          e instanceof Error
            ? inbox
              ? e.message.replace(/Vorlage/g, "Eintrag").replace(/Prompt/g, "Text oder Link")
              : travel
                ? e.message.replace(/Vorlage/g, "Reise").replace(/Prompt/g, "Buchungsnotizen")
                : e.message
            : "Speichern fehlgeschlagen.",
        );
    } finally {
      if (lock.current === token) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  function clear() {
    setEditor(null);
    setTitle("");
    setDraft("");
    setTag("");
  }
  function save() {
    if (disabled || !title.trim()) return;
    const entry = {
      id: editor?.id ?? randomUUID(),
      version: editor?.version ?? "",
      title: title.trim(),
      text: draft,
      ...(inbox ? { tag: tag.trim() } : {}),
    };
    void change(entry, false, () => {
      clear();
      setOpen(false);
    });
  }
  function select(row) {
    if (disabled || !isCurrent() || !alive.current) return;
    if (title || draft || tag || editor) {
      setError("Bitte den aktuellen Entwurf zuerst speichern oder verwerfen.");
      return;
    }
    setEditor(row);
    setTitle(row.title);
    setDraft(row.text);
    setTag(inbox ? row.tag : "");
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
    if (
      travel ||
      inbox ||
      disabled ||
      !isCurrent() ||
      !alive.current ||
      !row.text.trim() ||
      lock.current === alive.current
    )
      return;
    if (title || draft || tag || editor) {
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
  async function copyTrip(entry) {
    const token = alive.current;
    const allowed = () => token !== null && alive.current === token && isCurrent();
    if (
      !inbox ||
      disabled ||
      title ||
      draft ||
      tag ||
      editor ||
      lock.current === token ||
      !allowed()
    )
      return;
    lock.current = token;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await copyInboxTravel(
        inboxShelf,
        travelShelf,
        uid,
        allowed,
        entry,
        randomUUID(),
        randomUUID(),
      );
      if (allowed()) setNotice("Zur Reisemappe kopiert.");
    } catch (e) {
      if (allowed()) setError(e instanceof Error ? e.message : "Kopie fehlgeschlagen.");
    } finally {
      if (lock.current === token) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  if (!isCurrent()) return null;
  if (loadedScope !== capturedScope) return <Text style={sub}>Gerätedaten werden geladen …</Text>;
  return (
    <View style={{ gap: 16 }}>
      <Text style={sub}>
        {inbox
          ? "Text und Links an einem Ort. Einfügen oder schreiben."
          : travel
            ? "Buchungen und Packliste. Auch ohne Internet auf diesem Gerät verfügbar."
            : "Fragen an Mira, die du öfter brauchst. Gesendet wird erst, wenn du es in Mira tust."}
      </Text>
      <ToolButton
        label={
          editor
            ? "Eintrag bearbeiten"
            : inbox
              ? "Neuer Eintrag"
              : travel
                ? "Neue Reise"
                : "Neue Vorlage"
        }
        tone={tone}
        disabled={disabled || !!editor || (open && (!!title || !!draft || !!tag))}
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
          <Text style={label}>{bodyLabel}</Text>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            editable={!disabled}
            maxLength={PROMPT_LIMIT}
            accessibilityLabel={bodyLabel}
            placeholder={
              inbox
                ? "Einfügen oder schreiben"
                : travel
                  ? "Zug 8:14 Uhr, Gleis 5"
                  : "Erkläre mir … in drei Sätzen."
            }
            placeholderTextColor="#999"
            multiline
            textAlignVertical="top"
            style={{ ...field, minHeight: 112 }}
          />
          {inbox && (
            <>
              <Text style={label}>Ordner</Text>
              <TextInput
                value={tag}
                onChangeText={setTag}
                editable={!disabled}
                maxLength={60}
                accessibilityLabel="Ordner"
                placeholder="Zum Beispiel Schule"
                placeholderTextColor="#999"
                style={field}
              />
            </>
          )}
          {travel && (
            <ToolButton
              label="Zeile zum Abhaken"
              tone={tone}
              disabled={disabled || draft.length + (draft ? 5 : 4) > PROMPT_LIMIT}
              onPress={() => {
                if (!disabled && isCurrent() && alive.current)
                  setDraft((value) => {
                    const next = value + (value ? "\n" : "") + "[ ] ";
                    return next.length <= PROMPT_LIMIT ? next : value;
                  });
              }}
            />
          )}
          <ToolButton
            label={editor ? "Änderungen speichern" : "Speichern"}
            main
            tone={tone}
            disabled={disabled || !title.trim() || (!editor && rows.length >= PROMPT_COUNT)}
            onPress={save}
          />
          {!!(title || draft || tag || editor) && (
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
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {notice}
        </Text>
      )}
      {rows.map((entry) => (
        <View
          key={entry.id}
          style={{
            gap: 10,
            padding: 14,
            borderRadius: 20,
            backgroundColor: "#232323",
          }}
        >
          {inbox && !!entry.tag && <Text style={sub}>{entry.tag}</Text>}
          <Text accessibilityRole="header" style={label}>
            {entry.title}
          </Text>
          {travel ? (
            <TravelChecklist
              entry={entry}
              tone={tone}
              disabled={disabled || !!editor || !!title || !!draft}
              onToggle={(index) => {
                if (disabled || editor || title || draft || !isCurrent() || !alive.current) return;
                const next = toggleTravelLine(entry.text, index);
                if (next !== null) void change({ ...entry, text: next }, false);
              }}
            />
          ) : (
            !!entry.text && (
              <Text style={sub} selectable>
                {entry.text}
              </Text>
            )
          )}
          {inbox && (
            <ToolButton
              label="In die Reisemappe"
              accessibilityLabel={entry.title + " in die Reisemappe"}
              tone={tone}
              disabled={disabled || !!title || !!draft || !!tag || !!editor}
              onPress={() => void copyTrip(entry)}
            />
          )}
          {!travel && !inbox && (
            <ToolButton
              label="In Mira öffnen"
              accessibilityLabel={entry.title + " in Mira öffnen"}
              tone={tone}
              main
              disabled={disabled || !entry.text.trim() || typeof openMira !== "function"}
              onPress={() => handoff(entry)}
            />
          )}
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
        {inbox
          ? "Nur auf diesem Gerät und in diesem Konto gespeichert. Lokale Ordner findest du unter Sammlungen. Web-Sammlungen, Anhänge und Web-Synchronisierung sind noch nicht verfügbar."
          : travel
            ? "Nur auf diesem Gerät und in diesem Konto gespeichert. Keine Dateianhänge, separate Offline-Datei oder Web-Synchronisierung verfügbar. Bis zu 25 kurze Reisen, maximal " +
              PROMPT_LIMIT +
              " Zeichen je Reise."
            : "Nur auf diesem Gerät und in diesem Konto gespeichert. Noch keine Synchronisierung mit der Website. Bis zu 25 kurze Vorlagen, maximal " +
              PROMPT_LIMIT +
              " Zeichen je Prompt."}
      </Text>
    </View>
  );
}

function TravelChecklist({ entry, tone, disabled, onToggle }) {
  const { lines, completed, total } = travelChecklist(entry.text);
  return (
    <View style={{ gap: 8 }}>
      {total > 0 && (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Erledigt"
          accessibilityValue={{ min: 0, max: total, now: completed }}
          style={{ gap: 6 }}
        >
          <View style={{ height: 6, backgroundColor: "#ffffff24", borderRadius: 3 }}>
            <View
              style={{
                width: (100 * completed) / total + "%",
                height: 6,
                borderRadius: 3,
                backgroundColor: tone.ink ?? "#72aae9",
              }}
            />
          </View>
          <Text style={sub}>
            {completed} von {total}
          </Text>
        </View>
      )}
      {lines.map((line, index) =>
        line.check ? (
          <Pressable
            key={index}
            accessibilityRole="checkbox"
            accessibilityLabel={line.label || "Ohne Text"}
            accessibilityState={{ checked: line.done, disabled }}
            disabled={disabled}
            onPress={() => onToggle(index)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              minHeight: 44,
            }}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderWidth: 1,
                borderColor: "#999",
                borderRadius: 5,
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              {line.done && <Text style={label}>✓</Text>}
            </View>
            <Text style={{ ...sub, flex: 1 }}>{line.label || "Ohne Text"}</Text>
          </Pressable>
        ) : line.label ? (
          <Text key={index} selectable style={sub}>
            {line.label}
          </Text>
        ) : null,
      )}
    </View>
  );
}
