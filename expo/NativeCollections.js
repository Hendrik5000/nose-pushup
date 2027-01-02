import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { inboxShelf } from "./NativePromptShelf";
import {
  collectionFolders,
  collectionNotes,
  moveCollectionNote,
  validFolder,
} from "./native-collections";

const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const field = {
  ...label,
  fontWeight: "400",
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  paddingVertical: 10,
};
export function NativeCollections({ tone, uid, current, openTool, store = inboxShelf }) {
  const [rows, setRows] = useState([]),
    [ready, setReady] = useState(false),
    [loaded, setLoaded] = useState(null),
    [folder, setFolder] = useState(null),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("recent"),
    [editor, setEditor] = useState(null),
    [destination, setDestination] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const scope = useRef(null),
    lease = useRef(current),
    lock = useRef(null),
    draft = useRef(null);
  lease.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.store !== store)
    scope.current = { uid, store, active: false };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && lease.current();
  async function reload() {
    if (!allowed() || lock.current === issued || draft.current) return;
    lock.current = issued;
    setReady(false);
    setBusy(true);
    setStatus("");
    try {
      const value = await store.read(uid, allowed);
      if (allowed()) {
        collectionFolders(value);
        setRows(value);
        setReady(true);
      }
    } catch {
      if (allowed())
        setStatus("Gerätedaten nicht lesbar. Gespeicherte Einträge bleiben unverändert.");
    } finally {
      if (lock.current === issued) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  useEffect(() => {
    issued.active = true;
    draft.current = null;
    setLoaded(issued);
    setRows([]);
    setFolder(null);
    setQuery("");
    setSort("recent");
    setEditor(null);
    setDestination("");
    setBusy(false);
    setStatus("");
    void reload();
    return () => {
      issued.active = false;
    };
  }, [issued]);
  if (!allowed()) return null;
  if (loaded !== issued || !ready)
    return (
      <View style={{ gap: 10 }}>
        <Text style={sub}>{status || "Gerätedaten werden geladen …"}</Text>
        {!!status && <ToolButton tone={tone} label="Neu laden" disabled={busy} onPress={reload} />}
      </View>
    );
  const folders = collectionFolders(rows);
  const items = collectionNotes(rows, folder, query, sort);
  const total = collectionNotes(rows, folder, "", sort).length;
  function chooseFolder(next) {
    if (!allowed() || lock.current === issued || draft.current) return;
    setFolder(next);
    setQuery("");
    setStatus("");
  }
  function edit(row) {
    if (!allowed() || lock.current === issued || draft.current) return;
    draft.current = { row, value: row.tag };
    setEditor(row);
    setDestination(row.tag);
    setStatus("");
  }
  function cancel() {
    if (!allowed() || lock.current === issued) return;
    draft.current = null;
    setEditor(null);
    setDestination("");
  }
  async function move() {
    if (
      !allowed() ||
      lock.current === issued ||
      !editor ||
      draft.current?.row !== editor ||
      draft.current.value !== destination ||
      !validFolder(destination.trim()) ||
      destination.trim() === editor.tag
    )
      return;
    lock.current = issued;
    setBusy(true);
    setStatus("");
    try {
      const next = await moveCollectionNote(
        store,
        uid,
        allowed,
        editor,
        destination.trim(),
        randomUUID(),
      );
      if (allowed()) {
        setRows(next);
        draft.current = null;
        setEditor(null);
        setDestination("");
        setStatus("Notiz verschoben.");
      }
    } catch {
      if (allowed())
        setStatus(
          "Nicht verschoben. Der Eintrag wurde möglicherweise geändert; bitte abbrechen und neu laden.",
        );
    } finally {
      if (lock.current === issued) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text accessibilityRole="header" style={{ ...label, fontSize: 23 }}>
          {folder === null ? "Alle Notizen" : folder || "Ohne Ordner"}
        </Text>
        <Text style={sub}>
          {total} {total === 1 ? "Notiz" : "Notizen"}
        </Text>
      </View>
      <Text style={label}>Sammlung</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <ToolButton
          tone={tone}
          label={"Alle Notizen (" + rows.length + ")"}
          selected={folder === null}
          disabled={busy || !!editor}
          onPress={() => chooseFolder(null)}
        />
        {folders.map(([name, count]) => (
          <ToolButton
            key={"folder:" + name}
            tone={tone}
            label={(name || "Ohne Ordner") + " (" + count + ")"}
            accessibilityLabel={"Ordner " + (name || "Ohne Ordner")}
            selected={folder === name}
            disabled={busy || !!editor}
            onPress={() => chooseFolder(name)}
          />
        ))}
      </View>
      <Text style={label}>Sortieren nach</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[
          ["recent", "Zuletzt bearbeitet"],
          ["title", "Titel A–Z"],
        ].map(([value, name]) => (
          <ToolButton
            key={value}
            tone={tone}
            label={name}
            selected={sort === value}
            disabled={busy || !!editor}
            onPress={() => {
              if (allowed() && !draft.current && lock.current !== issued) setSort(value);
            }}
          />
        ))}
      </View>
      <TextInput
        value={query}
        onChangeText={(value) => {
          if (allowed() && !draft.current && lock.current !== issued) setQuery(value);
        }}
        maxLength={200}
        editable={!busy && !editor}
        style={field}
        accessibilityLabel="Notizen filtern"
        placeholder="In diesen Notizen suchen …"
        placeholderTextColor="#999"
      />
      {!!query && (
        <Text style={sub}>
          {items.length} von {total} Einträgen
        </Text>
      )}
      {!items.length && (
        <Text style={sub}>
          {rows.length ? "Keine Treffer." : "Noch keine Inhalte. Nutze Schnell speichern."}
        </Text>
      )}
      {items.map((row) => (
        <View
          key={row.id}
          style={{ padding: 14, borderRadius: 18, backgroundColor: "#232323", gap: 8 }}
        >
          <Text style={sub}>{row.tag || "Ohne Ordner"}</Text>
          <Text style={label}>{row.title}</Text>
          {!!row.text && (
            <Text style={sub} selectable>
              {row.text}
            </Text>
          )}
          <ToolButton
            tone={tone}
            label="Verschieben"
            accessibilityLabel={row.title + " verschieben"}
            disabled={busy || !!editor}
            onPress={() => edit(row)}
          />
          {editor?.id === row.id && (
            <View style={{ gap: 8 }}>
              <Text style={label}>Zielordner</Text>
              <TextInput
                value={destination}
                maxLength={60}
                editable={!busy}
                accessibilityLabel="Zielordner"
                placeholder="Leer lassen für ohne Ordner"
                placeholderTextColor="#999"
                style={field}
                onChangeText={(value) => {
                  if (allowed() && lock.current !== issued && draft.current?.row === editor) {
                    draft.current = { row: editor, value };
                    setDestination(value);
                  }
                }}
              />
              <ToolButton
                tone={tone}
                main
                label="Notiz verschieben"
                disabled={
                  busy || !validFolder(destination.trim()) || destination.trim() === row.tag
                }
                onPress={move}
              />
              <ToolButton tone={tone} label="Abbrechen" disabled={busy} onPress={cancel} />
            </View>
          )}
        </View>
      ))}
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {status}
        </Text>
      )}
      <ToolButton tone={tone} label="Neu laden" disabled={busy || !!editor} onPress={reload} />
      <ToolButton
        tone={tone}
        label="Schnell speichern"
        disabled={busy || !!editor || typeof openTool !== "function"}
        onPress={() => {
          if (allowed() && !draft.current && lock.current !== issued) openTool?.("capture");
        }}
      />
      <Text style={sub}>
        Lokale Sharebox-Ordner auf diesem Gerät. Leere Sammlungen, Web-Sammlungs-IDs, Anhänge,
        Favoriten und Kontosynchronisierung sind noch nicht verfügbar. Keine automatische Freigabe.
      </Text>
    </View>
  );
}
