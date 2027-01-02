import React, { useEffect, useRef, useState } from "react";
import { View as RawView, Platform, UIManager, requireNativeComponent } from "react-native";
import Svg, { Path, Circle } from "react-native-svg";
import { randomUUID } from "expo-crypto";
import * as vault from "expo-secure-store";
import { View, Text, TextInput, Pressable, Tint } from "./Theme";
import Eraser from "lucide-react-native/icons/eraser";
import Undo from "lucide-react-native/icons/undo-2";
import Trash from "lucide-react-native/icons/trash-2";
import X from "lucide-react-native/icons/x";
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

// Android locks only this drawing view synchronously on native touch down.
const NativeBoardCanvas =
  Platform?.OS === "android" && UIManager?.getViewManagerConfig?.("AloBoardCanvas")
    ? requireNativeComponent("AloBoardCanvas")
    : null;
const DrawingCanvas = NativeBoardCanvas || RawView;

export const whiteboardStore = createBoardStore(vault);
const field = {
  minHeight: 44,
  borderRadius: 14,
  padding: 10,
  backgroundColor: "#080808",
  color: "#fafafa",
  fontSize: 16,
};
const sub = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const row = { flexDirection: "row", flexWrap: "wrap", gap: 6 };
const paletteRow = {
  flexDirection: "row",
  flexWrap: "wrap",
  justifyContent: "space-between",
  rowGap: 4,
};
const paletteCell = { width: "23%", minHeight: 44, alignItems: "center", justifyContent: "center" };
const formLabel = { color: "#fafafa", fontSize: 15, fontWeight: "700" };
function BoardIconButton({ label, Icon, disabled, selected, action }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: !!selected }}
      disabled={disabled}
      onPress={action}
      style={{ ...paletteCell, opacity: disabled ? 0.4 : 1 }}
    >
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 16,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: selected ? "#424242" : "#242424",
        }}
      >
        <Tint icon={Icon} size={22} color="#fafafa" />
      </View>
    </Pressable>
  );
}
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
export function NativeWhiteboard({ tone, uid, current, onDrawing = () => {}, exitGuard }) {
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
  // A full tool close is separate from collapsing the editor. The parent
  // checks this live editor lease before leaving, including in-flight saves.
  if (exitGuard)
    exitGuard.current = () =>
      !isCurrent() || lock.current || busy || line.current || cursorDown
        ? "blocked"
        : draft || ink.current.length
          ? "draft"
          : "clean";
  function keep() {
    snapshots.current = [...snapshots.current, ink.current].slice(-12);
    setHistory(snapshots.current);
  }
  function undo() {
    if (disabled || !isCurrent() || line.current || !snapshots.current.length) return;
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
    if (!isCurrent()) return;
    line.current = null;
    release.current(false);
  }
  function move(dx, dy) {
    if (disabled || !isCurrent() || line.current) return;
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
      {!open && (
        <ToolButton
          label={draft ? "Entwurf öffnen" : "Neue Skizze"}
          {...{ tone, disabled }}
          onPress={() => {
            if (isCurrent()) setOpen(true);
          }}
        />
      )}
      {open && (
        <View
          style={{
            gap: 14,
            padding: 16,
            paddingTop: 0,
            borderRadius: 24,
            backgroundColor: "#191919",
          }}
        >
          <View style={{ gap: 0 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Skizzeneditor schließen"
              accessibilityState={{ disabled: disabled || cursorDown, expanded: true }}
              disabled={disabled || cursorDown}
              onPress={() => {
                if (isCurrent() && !line.current) setOpen(false);
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                minHeight: 56,
                opacity: disabled || cursorDown ? 0.6 : 1,
              }}
            >
              <View
                pointerEvents="none"
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: tone.soft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Tint icon={X} size={18} color={tone.ink} />
              </View>
              <Text accessibilityRole="header" style={{ ...formLabel, fontSize: 18, flex: 1 }}>
                {editing ? "Eintrag bearbeiten" : "Neue Skizze"}
              </Text>
            </Pressable>
            <View style={{ gap: 6 }}>
              <Text style={{ ...formLabel, fontSize: 14, fontWeight: "600" }}>Titel</Text>
              <TextInput
                accessibilityLabel="Titel"
                editable={!disabled}
                maxLength={150}
                value={title}
                onChangeText={(value) => {
                  if (isCurrent() && !disabled) name(value);
                }}
                style={{ ...field, paddingVertical: 7 }}
              />
            </View>
          </View>
          <DrawingCanvas
            {...(NativeBoardCanvas ? { drawEnabled: !disabled && !cursorDown } : {})}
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
              borderRadius: 18,
              backgroundColor: BOARD.paper,
              overflow: "hidden",
            }}
          >
            <SketchPicture strokes={strokes} cursor={controls ? cursorPosition : undefined} />
          </DrawingCanvas>
          <View style={paletteRow}>
            {BOARD_PENS.slice(0, 5).map(([label, color], i) => (
              <Pressable
                key={label}
                originalColors
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: pen === i, disabled: disabled || cursorDown }}
                disabled={disabled || cursorDown}
                onPress={() => {
                  if (isCurrent()) setPen(i);
                }}
                style={paletteCell}
              >
                <RawView
                  pointerEvents="none"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: "center",
                    justifyContent: "center",
                    borderWidth: pen === i ? 2 : 0,
                    borderColor: "#fafafa",
                  }}
                >
                  <RawView
                    style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: color }}
                  />
                </RawView>
              </Pressable>
            ))}
            <BoardIconButton
              label="Radierer"
              Icon={Eraser}
              selected={pen === 5}
              disabled={disabled || cursorDown}
              action={() => {
                if (isCurrent()) setPen(5);
              }}
            />
            <BoardIconButton
              label="Letzten Strich zurücknehmen"
              Icon={Undo}
              disabled={disabled || !history.length || cursorDown}
              action={undo}
            />
            <BoardIconButton
              label="Zeichnung leeren"
              Icon={Trash}
              disabled={disabled || !strokes.length || cursorDown}
              action={() => {
                if (isCurrent() && !line.current) {
                  keep();
                  replace([]);
                }
              }}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zeichnen mit Richtungstasten"
            accessibilityState={{ selected: controls, disabled: disabled || cursorDown }}
            disabled={disabled || cursorDown}
            onPress={() => {
              if (isCurrent()) setControls(!controls);
            }}
            style={{ minHeight: 44, justifyContent: "center", paddingVertical: 4 }}
          >
            <Text style={sub}>
              {controls
                ? "Richtungstasten ausblenden"
                : "Mit Richtungstasten zeichnen: Stift aufsetzen oder abheben."}
            </Text>
          </Pressable>
          {controls && (
            <View style={row}>
              <ToolButton
                label={cursorDown ? "Stift abheben" : "Stift aufsetzen"}
                tone={tone}
                disabled={disabled}
                onPress={() => {
                  if (!isCurrent() || disabled) return;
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
          <Text style={formLabel}>Text oder Link</Text>
          <TextInput
            accessibilityLabel="Text oder Link"
            editable={!disabled}
            multiline
            maxLength={2000}
            value={note}
            onChangeText={(value) => {
              if (isCurrent() && !disabled) write(value);
            }}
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
                if (!isCurrent() || disabled) return;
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
