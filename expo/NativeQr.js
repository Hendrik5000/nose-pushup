import React, { useEffect, useRef, useState } from "react";
import Svg, { Path, Rect } from "react-native-svg";
import { NativeModules } from "react-native";
import { randomUUID } from "expo-crypto";
import { nativeImageWorkshopBridge } from "./native-image-workshop-bridge";
import { qrExportMask, exportQrDocument } from "./native-qr-export";
import { Text, TextInput, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeQrMatrix, nativeQrPath, QR_BYTE_LIMIT, qrUtf8 } from "./native-qr";
import { readNativeCodeImage } from "./native-qr-scan";
const note = { color: "#bbb", fontSize: 13, lineHeight: 19 };

export function NativeQr({ tone, uid, current, bridge = nativeImageWorkshopBridge() }) {
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [readyScope, setReadyScope] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(null);
  const [scanStatus, setScanStatus] = useState("");
  const [copying, setCopying] = useState(false);
  const scope = useRef(null),
    lease = useRef(current);
  lease.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.bridge !== bridge)
    scope.current = {
      uid,
      bridge,
      active: false,
      draft: "",
      result: null,
      request: null,
      scanned: null,
      copy: false,
    };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && lease.current();
  useEffect(() => {
    issued.active = true;
    issued.draft = "";
    issued.result = null;
    setDraft("");
    setResult(null);
    setError("");
    // Initial empty-state resets are no-ops; explicitly schedule the first visible render.
    setReadyScope(issued);
    setExporting(false);
    setExportStatus("");
    issued.scanned = null;
    issued.copy = false;
    setScanned(null);
    setScanStatus("");
    setScanning(false);
    setCopying(false);
    return () => {
      issued.active = false;
      try {
        if (issued.request)
          void Promise.resolve(bridge?.disarmImage?.(issued.request)).catch(() => {});
      } catch {}
    };
  }, [issued]);
  const change = (v) => {
    if (!allowed() || issued.request || issued.copy) return;
    issued.draft = v;
    issued.result = null;
    setExportStatus("");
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
    if (!allowed() || issued.request || issued.copy || issued.draft !== draft || !valid) return;
    try {
      const matrix = nativeQrMatrix(draft);
      const code = { ...nativeQrPath(matrix), ...qrExportMask(matrix), input: draft };
      if (allowed()) {
        issued.result = code;
        setResult(code);
        setError("");
        setExportStatus("");
      }
    } catch {
      if (allowed()) {
        issued.result = null;
        setResult(null);
        setError("QR-Code konnte nicht erstellt werden.");
      }
    }
  };
  if (readyScope !== issued || !allowed()) return null;
  const shown = result?.input === draft ? result : null;
  const canExport =
    typeof bridge?.exportQrImage === "function" &&
    typeof bridge?.armImage === "function" &&
    typeof bridge?.disarmImage === "function";
  const busy = scanning || copying || exporting;
  const canScan =
    typeof bridge?.pickCodeImage === "function" &&
    typeof bridge?.armImage === "function" &&
    typeof bridge?.disarmImage === "function";
  const canCopy = typeof NativeModules.AloTextPicker?.copyMiraAnswer === "function";
  async function exportImage() {
    if (
      !canExport ||
      !allowed() ||
      !shown ||
      issued.result !== shown ||
      issued.request ||
      issued.copy
    )
      return;
    const token = randomUUID();
    issued.request = token;
    setExporting(true);
    setExportStatus("");
    const active = () => allowed() && issued.request === token && issued.result === shown;
    try {
      const status = await exportQrDocument({ bridge, token, result: shown, current: active });
      if (!active()) return;
      setExportStatus(
        status === "saved"
          ? "QR-Code als PNG gespeichert."
          : status === "cancelled"
            ? "Kein Export erfolgt."
            : "PNG-Export nicht bestätigt.",
      );
    } finally {
      if (issued.request === token) issued.request = null;
      if (allowed()) setExporting(false);
    }
  }
  async function scanImage() {
    if (!canScan || !allowed() || issued.request || issued.copy) return;
    const token = randomUUID();
    issued.request = token;
    issued.scanned = null;
    setScanned(null);
    setScanStatus("");
    setScanning(true);
    const active = () => allowed() && issued.request === token;
    try {
      const receipt = await readNativeCodeImage({ bridge, token, current: active });
      if (!active()) return;
      if (receipt.status === "decoded") {
        issued.scanned = receipt.result;
        setScanned(receipt.result);
      } else {
        const messages = {
          cancelled: "Keine Bildauswahl erfolgt.",
          "not-found": "Kein lesbarer QR-Code oder Barcode gefunden.",
          failed: "Bild konnte nicht gelesen werden. Wähle ein scharfes Foto bis 8 MB.",
          unavailable: "Bildimport auf diesem Gerät nicht verfügbar.",
        };
        setScanStatus(messages[receipt.status] || "Code konnte nicht gelesen werden.");
      }
    } finally {
      if (issued.request === token) issued.request = null;
      if (allowed()) setScanning(false);
    }
  }
  async function copyScanned() {
    if (
      !allowed() ||
      !canCopy ||
      !scanned ||
      issued.scanned !== scanned ||
      issued.request ||
      issued.copy
    )
      return;
    issued.copy = true;
    setCopying(true);
    setScanStatus("");
    try {
      const copied = await NativeModules.AloTextPicker.copyMiraAnswer(scanned.text);
      if (allowed() && issued.scanned === scanned)
        setScanStatus(copied === true ? "Kopiert." : "Kopieren fehlgeschlagen.");
    } catch {
      if (allowed() && issued.scanned === scanned) setScanStatus("Kopieren fehlgeschlagen.");
    } finally {
      issued.copy = false;
      if (allowed()) setCopying(false);
    }
  }
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 16 }}>QR-Code erstellen</Text>
      <TextInput
        value={draft}
        editable={!busy}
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
      <ToolButton
        main
        tone={tone}
        label="QR-Code erstellen"
        disabled={!valid || busy}
        onPress={generate}
      />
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
      {shown && (
        <ToolButton
          tone={tone}
          label={exporting ? "PNG wird exportiert …" : "Als PNG speichern"}
          disabled={busy || !canExport}
          onPress={exportImage}
        />
      )}
      {!!exportStatus && (
        <Text style={note} accessibilityLiveRegion="polite">
          {exportStatus}
        </Text>
      )}
      {!!draft && (
        <ToolButton
          tone={tone}
          label="Entwurf löschen"
          disabled={busy}
          onPress={() => change("")}
        />
      )}
      <View style={{ gap: 8 }}>
        <ToolButton
          tone={tone}
          label={scanning ? "Bild wird gelesen …" : "Code aus einem Bild lesen"}
          disabled={busy || !canScan}
          onPress={scanImage}
        />
        <Text style={note}>QR-Code oder Barcode · Bild bis 8 MB</Text>
        {!canScan && <Text style={note}>Bildimport auf diesem Gerät nicht verfügbar.</Text>}
      </View>
      {scanned && (
        <View style={{ gap: 10, padding: 14, borderRadius: 16, backgroundColor: "#ffffff12" }}>
          <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 16 }}>
            Das steht im Code
          </Text>
          <Text style={note}>{scanned.format}</Text>
          <Text selectable style={{ color: "#fafafa", fontSize: 16, lineHeight: 23 }}>
            {scanned.text}
          </Text>
          <ToolButton
            tone={tone}
            label="Kopieren"
            disabled={busy || !canCopy}
            onPress={copyScanned}
          />
          <ToolButton
            tone={tone}
            label="Ergebnis verwerfen"
            disabled={busy}
            onPress={() => {
              if (allowed() && issued.scanned === scanned && !issued.request && !issued.copy) {
                issued.scanned = null;
                setScanned(null);
                setScanStatus("");
              }
            }}
          />
        </View>
      )}
      {!!scanStatus && (
        <Text style={note} accessibilityLiveRegion="polite">
          {scanStatus}
        </Text>
      )}
      <Text style={note}>
        Der Code wird lokal erstellt oder gelesen. Keine automatische Übertragung, Speicherung oder
        Link-Öffnung. Beim PNG-Export wählst du den Speicherort selbst. Das Leseergebnis wird beim
        Schließen verworfen.
      </Text>
    </View>
  );
}
