import React, { useEffect, useRef, useState } from "react";
import { View as RawView } from "react-native";
import Svg, { Path, Circle } from "react-native-svg";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { View, Text, TextInput, Pressable } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import {
  BOARD,
  BOARD_PENS,
  addBoardPoint,
  boardPath,
  cursorPoint,
  normalizedPoint,
  createBoardStore,
} from "./native-whiteboard";

export const whiteboardStore = createBoardStore(vault);
const field = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  padding: 12,
  color: "#fafafa",
  fontSize: 16,
};
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const row = { flexDirection: "row", flexWrap: "wrap", gap: 6 };
function SketchPicture({ strokes, cursor }) {
  return (
    <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 900 600">
      {strokes.map((s, i) => (
        <Path
          key={i}
          d={boardPath(s)}
          fill="none"
          stroke={BOARD_PENS[s.pen][1]}
          strokeWidth={s.pen === 5 ? 44 : 6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {cursor && (
        <Circle cx={cursor[0]} cy={cursor[1]} r={8} fill="none" stroke="#fff" strokeWidth={2} />
      )}
    </Svg>
  );
}
export function NativeWhiteboard({ tone, uid, current, onDrawing = () => {} }) {
  const [rows, setRows] = useState([]),
    [loaded, setLoaded] = useState(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [open, setOpen] = useState(true),
    [editing, select] = useState(null),
    [title, name] = useState(""),
    [note, write] = useState(""),
    [strokes, setStrokes] = useState([]),
    [pen, setPen] = useState(0),
    [history, setHistory] = useState([]),
    [deleted, setDeleted] = useState(null),
    [controls, setControls] = useState(false),
    [cursorDown, setCursorDown] = useState(false),
    [cursorPosition, setCursorPosition] = useState([450, 300]);
  const scope = useRef({ uid }),
    lease = useRef(current),
    alive = useRef(null),
    lock = useRef(null),
    layout = useRef({ width: 0, height: 0 }),
    line = useRef(null),
    ink = useRef([]),
    snapshots = useRef([]),
    cursor = useRef([450, 300]),
    release = useRef(onDrawing);
  lease.current = current;
  release.current = onDrawing;
  if (scope.current.uid !== uid) scope.current = { uid };
  const captured = scope.current;
  const isCurrent = () => scope.current === captured && current() && lease.current();
  function replace(next) {
    ink.current = next;
    setStrokes(next);
  }
  function resetDrawing() {
    line.current = null;
    replace([]);
    snapshots.current = [];
    setHistory([]);
    setPen(0);
    cursor.current = [450, 300];
    setCursorPosition(cursor.current);
    setCursorDown(false);
    setControls(false);
    release.current(false);
  }
  function resetEditor() {
    select(null);
    name("");
    write("");
    resetDrawing();
  }
  useEffect(() => {
    const token = {};
    alive.current = token;
    const allowed = () => alive.current === token && isCurrent();
    setRows([]);
    setLoaded(captured);
    setReady(false);
    setBusy(false);
    setError("");
    setNotice("");
    setDeleted(null);
    resetEditor();
    setOpen(true);
    whiteboardStore
      .read(uid, allowed)
      .then((v) => {
        if (allowed()) {
          setRows(v);
          setReady(true);
          setOpen(!v.length);
        }
      })
      .catch(() => {
        if (allowed()) setError("Gerätedaten nicht lesbar. Skizzen bleiben unverändert.");
      });
    return () => {
      if (alive.current === token) {
        alive.current = null;
        line.current = null;
        release.current(false);
      }
    };
  }, [uid]);
  const disabled = loaded !== captured || !ready || busy || !isCurrent();
  const draft = !!(editing || title || note || strokes.length);
  function keep() {
    snapshots.current = [...snapshots.current, ink.current].slice(-12);
    setHistory(snapshots.current);
  }
  function undo() {
    if (disabled || line.current || !snapshots.current.length) return;
    replace(snapshots.current.at(-1));
    snapshots.current = snapshots.current.slice(0, -1);
    setHistory(snapshots.current);
    setError("");
  }
  function draw(point, continued, chosen = pen) {
    if (disabled || !point || !isCurrent()) return false;
    const before = ink.current,
      next = addBoardPoint(before, chosen, point, continued);
    if (before === next) {
      if (!continued || before.at(-1)?.points.slice(-4) !== point)
        setError("Zeichenlimit erreicht. Speichere oder verwirf einen Teil der Skizze.");
      return false;
    }
    if (!continued) {
      keep();
      setError("");
    }
    replace(next);
    return true;
  }
  function touch(e, start) {
    if (disabled || cursorDown || !isCurrent()) return;
    if (e.nativeEvent.touches?.length > 1) return;
    const { locationX, locationY } = e.nativeEvent,
      p = normalizedPoint(locationX, locationY, layout.current.width, layout.current.height);
    if (start) {
      if (line.current || !draw(p, false)) return;
      line.current = { pen };
      release.current(true);
    } else if (line.current) draw(p, true, line.current.pen);
  }
  function end() {
    line.current = null;
    release.current(false);
  }
  function move(dx, dy) {
    if (disabled || line.current) return;
    const [x, y] = cursor.current;
    cursor.current = [Math.max(0, Math.min(900, x + dx)), Math.max(0, Math.min(600, y + dy))];
    setCursorPosition(cursor.current);
    if (cursorDown) draw(cursorPoint(...cursor.current), true);
  }
  async function change(entry, remove, done) {
    const token = alive.current,
      allowed = () => token !== null && alive.current === token && isCurrent();
    if (disabled || lock.current === token || line.current || !allowed()) return;
    lock.current = token;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const next = await whiteboardStore.change(uid, allowed, entry, randomUUID(), remove);
      if (allowed()) {
        setRows(next);
        done?.();
      }
    } catch (e) {
      if (allowed()) setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen.");
    } finally {
      if (lock.current === token) lock.current = null;
      if (allowed()) setBusy(false);
    }
  }
  function save() {
    if (!title.trim()) return;
    void change(
      {
        id: editing?.id ?? randomUUID(),
        version: editing?.version ?? "",
        title: title.trim(),
        text: note,
        strokes: ink.current,
      },
      false,
      () => {
        resetEditor();
        setOpen(false);
        setNotice("Auf diesem Gerät gespeichert.");
      },
    );
  }
  function load(r) {
    if (disabled || !isCurrent()) return;
    if (draft) {
      setError("Bitte den aktuellen Entwurf zuerst speichern oder verwerfen.");
      return;
    }
    resetDrawing();
    select(r);
    name(r.title);
    write(r.text);
    replace(r.strokes);
    setOpen(true);
    setError("");
  }
  if (loaded !== captured || !isCurrent()) return <Text style={sub}>Skizzen werden geladen.</Text>;
  return (
    <View style={{ gap: 14 }}>
      <Text style={sub}>Zeichnen und dazu notieren.</Text>
      <ToolButton
        label={editing ? "Eintrag bearbeiten" : "Neue Skizze"}
        {...{ tone, disabled }}
        onPress={() => setOpen(!open)}
      />
      {open && (
        <View style={{ gap: 10 }}>
          <Text>Titel</Text>
          <TextInput
            accessibilityLabel="Titel"
            editable={!disabled}
            maxLength={150}
            value={title}
            onChangeText={name}
            style={field}
          />
          <RawView
            accessible
            accessibilityLabel="Skizze"
            onLayout={(e) => {
              layout.current = e.nativeEvent.layout;
            }}
            onStartShouldSetResponder={() => !disabled && !cursorDown}
            onMoveShouldSetResponder={() => false}
            onResponderGrant={(e) => touch(e, true)}
            onResponderMove={(e) => touch(e, false)}
            onResponderRelease={end}
            onResponderTerminate={end}
            onResponderTerminationRequest={() => false}
            style={{
              width: "100%",
              aspectRatio: 1.5,
              borderRadius: 12,
              backgroundColor: BOARD.paper,
              overflow: "hidden",
            }}
          >
            <SketchPicture strokes={strokes} cursor={controls ? cursorPosition : undefined} />
          </RawView>
          <View style={row}>
            {BOARD_PENS.slice(0, 5).map(([label, color], i) => (
              <Pressable
                key={label}
                originalColors
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: pen === i, disabled: disabled || cursorDown }}
                disabled={disabled || cursorDown}
                onPress={() => setPen(i)}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <RawView
                  pointerEvents="none"
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: color,
                    borderWidth: pen === i ? 3 : 1,
                    borderColor: pen === i ? tone.ink : "#777",
                  }}
                />
              </Pressable>
            ))}
          </View>
          <View style={row}>
            <ToolButton
              label="Radierer"
              tone={tone}
              selected={pen === 5}
              disabled={disabled || cursorDown}
              onPress={() => setPen(5)}
            />
            <ToolButton
              label="Letzten Strich zurücknehmen"
              tone={tone}
              disabled={disabled || !history.length || cursorDown}
              onPress={undo}
            />
            <ToolButton
              label="Zeichnung leeren"
              tone={tone}
              disabled={disabled || !strokes.length || cursorDown}
              onPress={() => {
                if (!line.current) {
                  keep();
                  replace([]);
                }
              }}
            />
          </View>
          <ToolButton
            label="Zeichnen mit Richtungstasten"
            tone={tone}
            selected={controls}
            disabled={disabled || cursorDown}
            onPress={() => setControls(!controls)}
          />
          {controls && (
            <View style={row}>
              <ToolButton
                label={cursorDown ? "Stift abheben" : "Stift aufsetzen"}
                tone={tone}
                disabled={disabled}
                onPress={() => {
                  if (cursorDown) {
                    setCursorDown(false);
                  } else if (draw(cursorPoint(...cursor.current), false)) setCursorDown(true);
                }}
              />
              {[
                ["Links", -10, 0],
                ["Rechts", 10, 0],
                ["Oben", 0, -10],
                ["Unten", 0, 10],
              ].map(([label, dx, dy]) => (
                <ToolButton
                  key={label}
                  {...{ tone, label, disabled }}
                  onPress={() => move(dx, dy)}
                />
              ))}
            </View>
          )}
          <Text>Text oder Link</Text>
          <TextInput
            accessibilityLabel="Text oder Link"
            editable={!disabled}
            multiline
            maxLength={2000}
            value={note}
            onChangeText={write}
            placeholder="Was gehört dazu?"
            style={{ ...field, minHeight: 80, textAlignVertical: "top" }}
          />
          <View style={row}>
            <ToolButton
              label="Speichern"
              tone={tone}
              main
              disabled={disabled || !title.trim() || cursorDown}
              onPress={save}
            />
            <ToolButton
              label="Entwurf verwerfen"
              tone={tone}
              disabled={disabled || !draft}
              onPress={() => {
                end();
                resetEditor();
                setError("");
              }}
            />
          </View>
        </View>
      )}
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
      {loaded === captured &&
        ready &&
        rows.map((r) => (
          <View
            key={r.id}
            style={{ gap: 6, borderTopWidth: 1, borderColor: "#ffffff24", paddingTop: 10 }}
          >
            <Text style={{ fontWeight: "600", fontSize: 16 }}>{r.title}</Text>
            {!!r.text && <Text style={sub}>{r.text}</Text>}
            <RawView
              style={{
                width: 150,
                aspectRatio: 1.5,
                backgroundColor: BOARD.paper,
                borderRadius: 6,
                overflow: "hidden",
              }}
            >
              <SketchPicture strokes={r.strokes} />
            </RawView>
            <View style={row}>
              <ToolButton
                label="Bearbeiten"
                accessibilityLabel={r.title + " bearbeiten"}
                disabled={disabled}
                onPress={() => load(r)}
                tone={tone}
              />
              <ToolButton
                label="Löschen"
                accessibilityLabel={r.title + " löschen"}
                disabled={disabled || editing?.id === r.id}
                tone={tone}
                onPress={() => void change(r, true, () => setDeleted(r))}
              />
            </View>
          </View>
        ))}
      {deleted && (
        <ToolButton
          label="Löschen rückgängig machen"
          tone={tone}
          disabled={disabled}
          onPress={() => void change({ ...deleted, version: "" }, false, () => setDeleted(null))}
        />
      )}
      <Text style={sub}>
        Private Geräteskizzen: keine Cloud-Synchronisierung oder Bilddatei-Ausgabe. Begrenzter
        lokaler Speicher.
      </Text>
    </View>
  );
}
