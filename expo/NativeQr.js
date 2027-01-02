import React, { useEffect, useRef, useState } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeQrMatrix, nativeQrPath, QR_BYTE_LIMIT, qrUtf8 } from "./native-qr";
const note = { color: "#bbb", fontSize: 13, lineHeight: 19 };

export function NativeQr({ tone, uid, current }) {
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [readyScope, setReadyScope] = useState(null);
  const scope = useRef(null),
    lease = useRef(current);
  lease.current = current;
  if (!scope.current || scope.current.uid !== uid)
    scope.current = { uid, active: false, draft: "" };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && lease.current();
  useEffect(() => {
    issued.active = true;
    issued.draft = "";
    setDraft("");
    setResult(null);
    setError("");
    // Initial empty-state resets are no-ops; explicitly schedule the first visible render.
    setReadyScope(issued);
    return () => {
      issued.active = false;
    };
  }, [issued]);
  const change = (v) => {
    if (!allowed()) return;
    issued.draft = v;
    setDraft(v);
    setResult(null);
    setError("");
  };
  let valid = false,
    len = 0;
  try {
    len = qrUtf8(draft).length;
    valid = true;
  } catch {}
  const generate = () => {
    if (!allowed() || issued.draft !== draft || !valid) return;
    try {
      const code = nativeQrPath(nativeQrMatrix(draft));
      if (allowed()) {
        setResult({ ...code, input: draft });
        setError("");
      }
    } catch {
      if (allowed()) {
        setResult(null);
        setError("QR-Code konnte nicht erstellt werden.");
      }
    }
  };
  if (readyScope !== issued || !allowed()) return null;
  const shown = result?.input === draft ? result : null;
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 16 }}>QR-Code erstellen</Text>
      <TextInput
        value={draft}
        onChangeText={change}
        accessibilityLabel="Text oder Link für den QR-Code"
        placeholder="Text oder Link …"
        placeholderTextColor="#999"
        multiline
        autoCapitalize="none"
        style={{
          minHeight: 84,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: "#ffffff24",
          padding: 14,
          color: "#fafafa",
          fontSize: 16,
          textAlignVertical: "top",
        }}
      />
      <Text style={note}>
        {valid
          ? `${len} / ${QR_BYTE_LIMIT} Bytes`
          : draft.trim()
            ? "Text muss 1 bis 1.200 UTF-8-Bytes umfassen."
            : "Maximal 1.200 UTF-8-Bytes."}
      </Text>
      <ToolButton main tone={tone} label="QR-Code erstellen" disabled={!valid} onPress={generate} />
      {!!error && (
        <Text style={note} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      {shown && (
        <View
          originalColors
          accessibilityRole="image"
          accessibilityLabel="Erstellter QR-Code"
          style={{
            width: "100%",
            maxWidth: 360,
            alignSelf: "center",
            aspectRatio: 1,
            backgroundColor: "#fff",
          }}
        >
          <Svg width="100%" height="100%" viewBox={`0 0 ${shown.size} ${shown.size}`}>
            <Rect width={shown.size} height={shown.size} fill="#ffffff" />
            <Path d={shown.path} fill="#000000" />
          </Svg>
        </View>
      )}
      {!!draft && <ToolButton tone={tone} label="Entwurf löschen" onPress={() => change("")} />}
      <Text style={note}>
        Der Code wird nur hier erstellt. Keine Übertragung, Speicherung oder automatische
        Link-Öffnung. Andere Geräte können den angezeigten Code scannen. Bildimport, Barcode-Leser
        und PNG-Export sind noch nicht verfügbar.
      </Text>
    </View>
  );
}
