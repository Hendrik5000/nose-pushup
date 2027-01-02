import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { createPromptShelf, PROMPT_COUNT } from "./native-prompt-shelf";
import {
  SHORTCUT_TARGETS,
  shortcutPayload,
  copyShortcutPayload,
  filterShortcuts,
  executeNativeShortcut,
} from "./native-shortcut-definition";
export const shortcutShelf = createPromptShelf(vault, "shortcuts");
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
const empty = () => ({ title: "", tag: "capture", text: "", source: null, token: {} });
const same = (a, b) =>
  a &&
  b &&
  a.id === b.id &&
  a.version === b.version &&
  a.title === b.title &&
  a.tag === b.tag &&
  a.text === b.text;
export function NativeShortcuts({ tone, uid, current, openMira, openTool, store = shortcutShelf }) {
  const [rows, setRows] = useState([]),
    [loaded, setLoaded] = useState(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [form, setForm] = useState(null),
    [status, setStatus] = useState(""),
    [query, setQuery] = useState(""),
    [target, setTarget] = useState("all"),
    [undo, setUndo] = useState(null);
  const scope = useRef(null),
    lease = useRef(current),
    lock = useRef(null),
    draft = useRef(null),
    undoRef = useRef(null);
  lease.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.store !== store)
    scope.current = { uid, store, active: false };
  const issued = scope.current;
  const allowed = () => scope.current === issued && issued.active && current() && lease.current();
  function updateForm(next) {
    draft.current = next;
    setForm(next);
  }
  async function run(task) {
    if (!allowed() || lock.current === issued) return;
    lock.current = issued;
    setBusy(true);
    setStatus("");
    try {
      await task();
    } catch (e) {
      if (allowed())
        setStatus("Nicht bestätigt. Bitte neu laden; vorhandene Einträge bleiben erhalten.");
    } finally {
      if (lock.current === issued) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  async function reload() {
    if (!allowed() || draft.current || lock.current === issued) return;
    setReady(false);
    await run(async () => {
      const value = await store.read(uid, allowed);
      if (allowed()) {
        setRows(value);
        setReady(true);
      }
    });
  }
  useEffect(() => {
    issued.active = true;
    setLoaded(issued);
    setRows([]);
    setQuery("");
    setTarget("all");
    undoRef.current = null;
    setUndo(null);
    setBusy(false);
    setStatus("");
    updateForm(null);
    void reload();
    return () => {
      issued.active = false;
    };
  }, [issued]);
  if (!allowed()) return null;
  if (loaded !== issued || !ready)
    return (
      <View style={{ gap: 10 }}>
        <Text style={sub}>{status || "Schnellaktionen werden geladen …"}</Text>
        {!!status && <ToolButton tone={tone} label="Neu laden" disabled={busy} onPress={reload} />}
      </View>
    );
  const visible = filterShortcuts(rows, query, target);
  const body = form ? shortcutPayload(form.title, form.tag, form.text) : null;
  function openForm(row) {
    if (!allowed() || lock.current === issued || draft.current) return;
    updateForm(
      row ? { title: row.title, tag: row.tag, text: row.text, source: row, token: {} } : empty(),
    );
    setStatus("");
  }
  function modify(patch) {
    if (
      !allowed() ||
      lock.current === issued ||
      !draft.current ||
      draft.current.token !== form?.token
    )
      return;
    updateForm({ ...draft.current, ...patch });
    setStatus("");
  }
  function cancel() {
    if (allowed() && lock.current !== issued && draft.current?.token === form?.token) {
      updateForm(null);
      setStatus("");
    }
  }
  async function save() {
    if (
      !allowed() ||
      draft.current !== form ||
      !body ||
      lock.current === issued ||
      (!form.source && rows.length >= PROMPT_COUNT)
    )
      return;
    await run(async () => {
      const entry = {
        ...body,
        id: form.source?.id ?? randomUUID(),
        version: form.source?.version ?? "",
      };
      const next = await store.change(uid, allowed, entry, randomUUID());
      if (allowed()) {
        setRows(next);
        updateForm(null);
        setStatus(form.source ? "Änderung gespeichert." : "Schnellaktion gespeichert.");
      }
    });
  }
  async function copy(row) {
    if (!allowed() || draft.current || lock.current === issued) return;
    await run(async () => {
      const latest = (await store.read(uid, allowed)).find((v) => v.id === row.id);
      if (!allowed()) return;
      if (!same(row, latest)) {
        setStatus("Schnellaktion geändert. Bitte neu laden.");
        return;
      }
      const next = copyShortcutPayload(latest);
      if (!next) return;
      updateForm({ ...next, source: null, token: {} });
      setStatus("Kopie als Entwurf geöffnet. Noch nicht gespeichert.");
    });
  }
  async function execute(row) {
    if (!allowed() || draft.current || lock.current === issued) return;
    await run(async () => {
      const result = await executeNativeShortcut({
        store,
        owner: uid,
        current: allowed,
        row,
        openTool,
        openMira,
      });
      if (!allowed()) return;
      if (result !== "opened")
        setStatus(
          result === "stale"
            ? "Schnellaktion geändert. Bitte neu laden."
            : "Aktion nicht verfügbar. Es wurde nichts gesendet.",
        );
    });
  }
  async function remove(row) {
    if (!allowed() || draft.current || lock.current === issued) return;
    await run(async () => {
      const next = await store.change(uid, allowed, row, randomUUID(), true);
      if (allowed()) {
        setRows(next);
        undoRef.current = row;
        setUndo(row);
        setStatus("Schnellaktion entfernt.");
      }
    });
  }
  async function restore() {
    if (!allowed() || draft.current || lock.current === issued || !undo || undoRef.current !== undo)
      return;
    await run(async () => {
      const next = await store.change(uid, allowed, { ...undo, version: "" }, randomUUID());
      if (allowed()) {
        setRows(next);
        undoRef.current = null;
        setUndo(null);
        setStatus("Schnellaktion wiederhergestellt.");
      }
    });
  }
  return (
    <View style={{ gap: 14 }}>
      <Text style={sub}>
        Deine häufigen Abläufe mit einem Tipp. Mira-Fragen werden nur als Entwurf geöffnet, nie
        automatisch gesendet.
      </Text>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <Text style={{ ...sub, flex: 1 }}>
          {query.trim() || target !== "all" ? visible.length + " von " + rows.length : rows.length}{" "}
          Schnellaktionen
        </Text>
        <ToolButton
          tone={tone}
          label="Neue Aktion"
          disabled={busy || !!form || rows.length >= PROMPT_COUNT}
          onPress={() => openForm(null)}
        />
      </View>
      {form && (
        <View style={{ padding: 14, borderRadius: 18, backgroundColor: "#232323", gap: 10 }}>
          <Text style={{ ...label, fontSize: 18 }}>
            {form.source ? "Schnellaktion bearbeiten" : "Neue Schnellaktion"}
          </Text>
          <Text style={label}>
            {form.title.trim() || "Dein Kurzbefehl"} →{" "}
            {SHORTCUT_TARGETS.find((v) => v.id === form.tag)?.label}
          </Text>
          <Text style={sub}>Name</Text>
          <TextInput
            value={form.title}
            maxLength={100}
            editable={!busy}
            accessibilityLabel="Schnellaktion Name"
            style={field}
            onChangeText={(value) => modify({ title: value })}
          />
          <Text style={sub}>Ablauf</Text>
          {SHORTCUT_TARGETS.map((v) => (
            <ToolButton
              key={v.id}
              tone={tone}
              label={v.label}
              accessibilityLabel={"Ablauf " + v.label}
              selected={form.tag === v.id}
              disabled={busy}
              onPress={() => {
                if (draft.current?.tag !== v.id) modify({ tag: v.id, text: "" });
              }}
            />
          ))}
          {form.tag === "mira" && (
            <TextInput
              value={form.text}
              maxLength={2000}
              editable={!busy}
              multiline
              accessibilityLabel="Schnellaktion Mira-Frage"
              style={{ ...field, minHeight: 84, textAlignVertical: "top" }}
              onChangeText={(value) => modify({ text: value })}
            />
          )}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <ToolButton
              main
              tone={tone}
              label={form.source ? "Änderung speichern" : "Schnellaktion anlegen"}
              disabled={busy || !body || (!form.source && rows.length >= PROMPT_COUNT)}
              onPress={save}
            />
            <ToolButton tone={tone} label="Abbrechen" disabled={busy} onPress={cancel} />
          </View>
        </View>
      )}
      {rows.length > 0 && (
        <>
          <TextInput
            value={query}
            maxLength={100}
            editable={!busy && !form}
            accessibilityLabel="Schnellaktionen durchsuchen"
            placeholder="Schnellaktion finden"
            placeholderTextColor="#999"
            style={field}
            onChangeText={(v) => {
              if (allowed() && !draft.current && lock.current !== issued) setQuery(v);
            }}
          />
          <View style={{ gap: 8, flexDirection: "row", flexWrap: "wrap" }}>
            {[{ id: "all", label: "Alle" }, ...SHORTCUT_TARGETS].map((v) => (
              <ToolButton
                key={v.id}
                tone={tone}
                label={v.label}
                accessibilityLabel={"Filter " + v.label}
                selected={target === v.id}
                disabled={busy || !!form}
                onPress={() => {
                  if (allowed() && !draft.current && lock.current !== issued) setTarget(v.id);
                }}
              />
            ))}
          </View>
        </>
      )}
      {!visible.length && (
        <Text style={sub}>{rows.length ? "Keine Treffer." : "Noch keine Schnellaktionen."}</Text>
      )}
      {visible.map((row) => (
        <View
          key={row.id}
          style={{ padding: 14, borderRadius: 18, backgroundColor: "#232323", gap: 8 }}
        >
          <Text style={label}>{row.title}</Text>
          <Text style={sub}>{SHORTCUT_TARGETS.find((v) => v.id === row.tag)?.label}</Text>
          {row.tag === "mira" && (
            <Text style={sub} selectable>
              {row.text}
            </Text>
          )}
          <ToolButton
            tone={tone}
            main
            label="Ausführen"
            accessibilityLabel={row.title + " ausführen"}
            disabled={
              busy ||
              !!form ||
              (row.tag === "mira" ? typeof openMira !== "function" : typeof openTool !== "function")
            }
            onPress={() => execute(row)}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <ToolButton
              tone={tone}
              label="Bearbeiten"
              accessibilityLabel={row.title + " bearbeiten"}
              disabled={busy || !!form}
              onPress={() => openForm(row)}
            />
            <ToolButton
              tone={tone}
              label="Duplizieren"
              accessibilityLabel={row.title + " duplizieren"}
              disabled={busy || !!form || rows.length >= PROMPT_COUNT}
              onPress={() => copy(row)}
            />
            <ToolButton
              tone={tone}
              label="Löschen"
              accessibilityLabel={row.title + " löschen"}
              disabled={busy || !!form}
              onPress={() => remove(row)}
            />
          </View>
        </View>
      ))}
      {!!undo && (
        <ToolButton tone={tone} label="Rückgängig" disabled={busy || !!form} onPress={restore} />
      )}
      {!!status && (
        <Text style={sub} accessibilityLiveRegion="polite">
          {status}
        </Text>
      )}
      <ToolButton tone={tone} label="Neu laden" disabled={busy || !!form} onPress={reload} />
      <Text style={sub}>
        Nur dieses Gerät, bis zu 25 kurze Aktionen. Tagesübersicht, Trainingsplan und
        Web-Synchronisierung fehlen in dieser nativen Ansicht noch.
      </Text>
    </View>
  );
}
