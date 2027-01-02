import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { View, Text, Pressable } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { createNativePdfWorkshop } from "./native-pdf";
import { nativePdfBridge } from "./native-pdf-bridge";

export function NativePdf({ tone, uid, current, bridge = nativePdfBridge() }) {
  const active = useRef(null);
  const scope = useRef({ uid, current });
  scope.current = { uid, current };
  const [rows, setRows] = useState([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const owner = uid;
    const lease = {};
    let disposed = false;
    const allowed = () =>
      !disposed &&
      active.current?.lease === lease &&
      !!owner &&
      scope.current.uid === owner &&
      scope.current.current();
    const workshop = createNativePdfWorkshop(bridge, randomUUID(), allowed, randomUUID);
    active.current = { lease, workshop, allowed };
    setRows([]);
    setReady(false);
    setBusy(false);
    setNotice("");
    void workshop
      .arm()
      .then((ok) => {
        if (allowed()) {
          setReady(ok);
          if (!ok) setNotice("Android-Dateiauswahl ist nicht verfügbar.");
        }
      })
      .catch(() => {
        if (allowed()) setNotice("Android-Dateiauswahl ist nicht verfügbar.");
      });
    return () => {
      disposed = true;
      if (active.current?.lease === lease) active.current = null;
      void workshop.close();
    };
  }, [uid, bridge]);
  async function act(kind) {
    const session = active.current;
    if (!session?.allowed() || !session.workshop.ready) return;
    setBusy(true);
    setNotice("");
    try {
      const result = await session.workshop[kind]();
      if (!session.allowed()) return;
      if (kind === "pick" && result) setRows(result);
      if (kind === "exportFile" && result === true) setNotice("PDF gespeichert.");
      else if (result === null) setNotice("Keine Datei ausgewählt oder gespeichert.");
    } catch (e) {
      if (session.allowed())
        setNotice(e instanceof Error ? e.message : "PDF konnte nicht verarbeitet werden.");
    } finally {
      if (session.allowed()) setBusy(false);
    }
  }
  function change(kind, index, direction) {
    const session = active.current;
    if (!session?.allowed() || !session.workshop.ready) return;
    setRows(session.workshop[kind](index, direction));
    setNotice("");
  }
  const own = active.current?.allowed() === true;
  const visibleRows = own ? rows : [];
  const enabled = ready && !busy && own;
  const button = (label, glyph, disabled, onPress) => (
    <Pressable
      key={glyph}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minWidth: 44,
        minHeight: 44,
        borderRadius: 12,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: "#242424",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ color: "#fafafa", fontSize: 20 }}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 12 }}>
      <Text style={{ color: "#bbb", fontSize: 13, lineHeight: 19 }}>
        PDF-Seiten zusammenführen, umsortieren, drehen und entfernen. Dateien werden nur zur
        ausdrücklichen Bearbeitung geöffnet. Kein Upload durch Alo. Beim Schließen wird der
        ungespeicherte Entwurf verworfen.
      </Text>
      <ToolButton
        label="PDF auswählen"
        {...{ tone }}
        disabled={!enabled}
        onPress={() => void act("pick")}
      />
      <Text style={{ color: "#bbb", fontSize: 13 }}>
        {visibleRows.length} / 60 Seiten · 4 MB pro Datei · 8 MB zusammen
      </Text>
      {visibleRows.map((row, i) => (
        <View
          key={row.key}
          style={{ backgroundColor: "#191919", borderRadius: 16, padding: 12, gap: 8 }}
        >
          <Text style={{ color: "#fafafa", fontWeight: "700" }} numberOfLines={2}>
            {i + 1}. {row.name}
          </Text>
          <Text style={{ color: "#bbb", fontSize: 13 }}>
            Originalseite {row.page + 1} · zusätzlich {row.turns * 90}°
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {button("Seite " + (i + 1) + " nach oben", "↑", !enabled || i === 0, () =>
              change("move", i, -1),
            )}
            {button(
              "Seite " + (i + 1) + " nach unten",
              "↓",
              !enabled || i === visibleRows.length - 1,
              () => change("move", i, 1),
            )}
            {button("Seite " + (i + 1) + " drehen", "↻", !enabled, () => change("rotate", i))}
            {button("Seite " + (i + 1) + " entfernen", "×", !enabled, () => change("remove", i))}
          </View>
        </View>
      ))}
      <ToolButton
        label="PDF speichern"
        {...{ tone }}
        disabled={!enabled || !visibleRows.length}
        onPress={() => void act("exportFile")}
      />
      {own && notice ? (
        <Text accessibilityLiveRegion="polite" style={{ color: "#bbb" }}>
          {notice}
        </Text>
      ) : null}
    </View>
  );
}
