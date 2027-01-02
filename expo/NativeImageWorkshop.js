import React, { useEffect, useRef, useState } from "react";
import { Image, useWindowDimensions } from "react-native";
import { randomUUID } from "expo-crypto";
import { Text, TextInput, View, Pressable, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeImageWorkshopBridge } from "./native-image-workshop-bridge";
import { createImageWorkshop, parseLongest } from "./native-image-workshop";
import {
  IMAGE_SHAPES,
  centerCrop,
  cropOutput,
  cropPreviewStyle,
  parseCropField,
  validCrop,
} from "./native-image-crop";
const note = { color: "#bbb", fontSize: 13, lineHeight: 19.5 };
const label = { color: "#fafafa", fontSize: 15, fontWeight: "600" };
const field = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  color: "#fafafa",
  fontSize: 16,
};
export function NativeImageWorkshop({ uid, current, tone, bridge = nativeImageWorkshopBridge() }) {
  const { light } = useTheme();
  const { width } = useWindowDimensions();
  const session = useRef(null),
    lease = useRef({ uid, current });
  lease.current = { uid, current };
  const [state, setState] = useState({
    ready: false,
    owner: null,
    busy: false,
    image: null,
    error: "",
    notice: "",
  });
  const [outputWidth, setOutputWidth] = useState(""),
    [cropDraft, setCropDraft] = useState([]),
    [editingCrop, setEditingCrop] = useState(false),
    [format, setFormat] = useState("png");
  const issued = session.current;
  const valid = () =>
    issued !== null &&
    session.current === issued &&
    issued.uid === uid &&
    issued.bridge === bridge &&
    lease.current.uid === uid &&
    current() &&
    lease.current.current();
  useEffect(() => {
    const next = { uid, bridge, busy: false };
    const guard = () =>
      session.current === next && lease.current.uid === uid && current() && lease.current.current();
    next.work = createImageWorkshop(bridge, randomUUID(), guard);
    session.current = next;
    setState({ ready: false, owner: uid, busy: false, image: null, error: "", notice: "" });
    setOutputWidth("");
    setCropDraft([]);
    setEditingCrop(false);
    setFormat("png");
    next.work.arm().then((ready) => {
      if (guard())
        setState((old) => ({
          ...old,
          ready,
          error: ready ? "" : "Android-Bildauswahl steht auf diesem Gerät nicht zur Verfügung.",
        }));
    });
    return () => {
      if (session.current === next) session.current = null;
      void next.work.close();
    };
  }, [uid, bridge]);
  if (!valid() || state.owner !== uid) return null;
  const image = state.image;
  const crop = cropDraft.map((value, i) => parseCropField(value, i < 2 ? 0 : 1));
  const usableCrop = validCrop(image, crop) ? crop : null;
  const max = usableCrop ? usableCrop[2] : 0;
  const target = parseLongest(outputWidth, max);
  const size = usableCrop && target !== null ? cropOutput(image, usableCrop, target) : null;
  const previewStyle = usableCrop ? cropPreviewStyle(image, usableCrop) : null;
  const disabled = !state.ready || state.busy;
  const chooseCrop = (ratio) => {
    if (!valid() || disabled || issued.busy || !image) return;
    const rect = centerCrop(image, ratio);
    if (!rect) return;
    setCropDraft(rect.map(String));
    setOutputWidth(String(rect[2]));
    setState((old) => ({ ...old, notice: "", error: "" }));
  };
  const changeCropField = (index, value) => {
    if (!valid() || disabled || issued.busy) return;
    setCropDraft((old) => old.map((v, i) => (i === index ? value : v)));
    if (index === 2) {
      const limit = parseCropField(value, 1);
      const oldWidth = parseCropField(outputWidth, 1);
      if (limit !== null && oldWidth !== null && oldWidth > limit) setOutputWidth(String(limit));
    }
  };
  async function select() {
    if (!valid() || disabled || issued.busy) return;
    issued.busy = true;
    setState((old) => ({ ...old, busy: true, error: "", notice: "" }));
    try {
      const result = await issued.work.select();
      if (!valid()) return;
      if (result.status === "ready") {
        const original = centerCrop(result.image, 0);
        setCropDraft(original.map(String));
        setOutputWidth(String(original[2]));
        setEditingCrop(false);
        setState((old) => ({ ...old, image: result.image, notice: "Foto lokal geöffnet." }));
      } else if (result.status === "failed" || result.status === "unavailable") {
        setState((old) => ({
          ...old,
          image: result.reset ? null : old.image,
          error: "Bitte ein lesbares Foto bis 8 MB wählen.",
        }));
      }
    } finally {
      issued.busy = false;
      if (valid()) setState((old) => ({ ...old, busy: false }));
    }
  }
  async function save() {
    if (!valid() || disabled || issued.busy || !size) return;
    issued.busy = true;
    setState((old) => ({ ...old, busy: true, error: "", notice: "" }));
    try {
      const result = await issued.work.exportFile(target, format, usableCrop);
      if (!valid()) return;
      if (result.status === "ready")
        setState((old) => ({
          ...old,
          notice: "Bild exportiert: " + result.size.width + " × " + result.size.height + " px.",
        }));
      else if (result.status === "failed")
        setState((old) => ({
          ...old,
          error: "Export nicht bestätigt. Die Zieldatei ist möglicherweise unvollständig.",
        }));
    } finally {
      issued.busy = false;
      if (valid()) setState((old) => ({ ...old, busy: false }));
    }
  }
  return (
    <View style={{ gap: 18 }}>
      <ToolButton
        main
        tone={tone}
        label={image ? "Anderes Bild" : "Bild auswählen"}
        disabled={disabled}
        onPress={select}
      />
      {image && (
        <>
          {previewStyle && (
            <View
              style={{
                alignSelf: "center",
                width: "100%",
                maxWidth: Math.min(Math.max(1, width - 40), 480 * previewStyle.aspectRatio),
                aspectRatio: previewStyle.aspectRatio,
                backgroundColor: "#242424",
                borderRadius: 22,
                overflow: "hidden",
              }}
            >
              <Image
                accessibilityRole="image"
                accessibilityLabel="Vorschau des Ausschnitts"
                source={{ uri: "data:image/jpeg;base64," + image.preview }}
                style={{
                  position: "absolute",
                  width: previewStyle.width,
                  height: previewStyle.height,
                  left: previewStyle.left,
                  top: previewStyle.top,
                }}
                resizeMode="stretch"
              />
            </View>
          )}
          {!usableCrop && (
            <Text accessibilityLiveRegion="polite" style={note}>
              Ausschnitt innerhalb des Arbeitsbildes wählen.
            </Text>
          )}
          <Text style={note}>
            Arbeitsgröße: {image.width} × {image.height} px · Vorschau verkleinert, weiß hinterlegt
          </Text>
          <View style={{ gap: 6 }}>
            <Text style={label}>Zuschneiden</Text>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Zuschneiden"
              style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
            >
              {IMAGE_SHAPES.map(([name, ratio]) => {
                const preset = centerCrop(image, ratio);
                const chosen = Boolean(usableCrop && preset?.every((n, i) => n === usableCrop[i]));
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="radio"
                    accessibilityLabel={name}
                    accessibilityState={{ checked: chosen, disabled }}
                    disabled={disabled}
                    originalColors={chosen}
                    onPress={() => chooseCrop(ratio)}
                    style={{
                      minHeight: 44,
                      minWidth: 44,
                      paddingHorizontal: 14,
                      justifyContent: "center",
                      alignItems: "center",
                      borderRadius: 14,
                      backgroundColor: chosen ? tone.ink : "#242424",
                    }}
                  >
                    <Text
                      originalColors={chosen}
                      style={{
                        ...label,
                        textAlign: "center",
                        color: chosen ? (light ? "#fff" : "#101010") : "#fafafa",
                      }}
                    >
                      {name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={{ gap: 6 }}>
            <Text style={label}>Ausgabebreite (px)</Text>
            <TextInput
              value={outputWidth}
              accessibilityLabel="Ausgabebreite in Pixel"
              keyboardType="number-pad"
              maxLength={4}
              editable={!disabled}
              onChangeText={(value) => {
                if (valid() && !disabled && !issued.busy) setOutputWidth(value);
              }}
              style={field}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(max > 0 ? [256, 512, 1024, 2048].filter((n) => n < max).concat(max) : []).map(
                (n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={n + " Pixel"}
                    accessibilityState={{ selected: target === n, disabled }}
                    disabled={disabled}
                    originalColors={target === n}
                    onPress={() => {
                      if (valid() && !issued.busy) setOutputWidth(String(n));
                    }}
                    style={{
                      minHeight: 44,
                      minWidth: 44,
                      paddingHorizontal: 14,
                      justifyContent: "center",
                      alignItems: "center",
                      borderRadius: 14,
                      backgroundColor: target === n ? tone.ink : "#242424",
                    }}
                  >
                    <Text
                      originalColors={target === n}
                      style={{
                        ...label,
                        color: target === n ? (light ? "#fff" : "#101010") : "#fafafa",
                      }}
                    >
                      {n}
                    </Text>
                  </Pressable>
                ),
              )}
            </View>
            <Text style={note}>
              {size
                ? size.width + " × " + size.height + " px"
                : "Bitte gültigen Ausschnitt und Ausgabebreite wählen."}
            </Text>
          </View>
          <ToolButton
            tone={tone}
            label="Ausschnitt genau einstellen"
            selected={editingCrop}
            disabled={disabled}
            onPress={() => {
              if (valid() && !issued.busy) setEditingCrop((old) => !old);
            }}
          />
          {editingCrop && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {["Links", "Oben", "Breite", "Höhe"].map((name, index) => (
                <View key={name} style={{ flexGrow: 1, flexBasis: "45%", minWidth: 100, gap: 6 }}>
                  <Text style={label}>{name} (px)</Text>
                  <TextInput
                    accessibilityLabel={name + " in Pixel"}
                    value={cropDraft[index] ?? ""}
                    maxLength={4}
                    keyboardType="number-pad"
                    editable={!disabled}
                    onChangeText={(value) => changeCropField(index, value)}
                    style={field}
                  />
                </View>
              ))}
            </View>
          )}
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Dateiformat"
            style={{ flexDirection: "row", gap: 8 }}
          >
            {["png", "jpeg", "webp"].map((kind) => (
              <View key={kind} style={{ flex: 1, minWidth: 0 }}>
                <ToolButton
                  tone={tone}
                  label={kind === "jpeg" ? "JPEG" : kind === "png" ? "PNG" : "WebP"}
                  selected={format === kind}
                  disabled={disabled}
                  onPress={() => {
                    if (valid() && !issued.busy) setFormat(kind);
                  }}
                />
              </View>
            ))}
          </View>
          <ToolButton
            main
            tone={tone}
            label="Bild exportieren"
            disabled={disabled || !size}
            onPress={save}
          />
        </>
      )}
      {!!state.error && (
        <Text style={note} accessibilityLiveRegion="polite">
          {state.error}
        </Text>
      )}
      {!!state.notice && (
        <Text style={note} accessibilityLiveRegion="polite">
          {state.notice}
        </Text>
      )}
      <Text style={note}>
        Android-Fotoauswahl, maximal 8 MB und 2048 px Arbeitsgröße. Export verkleinert ohne
        Hochskalieren und ohne Metadaten; JPEG mit weißem Hintergrund, PNG und WebP mit Transparenz.
        Original bleibt unverändert. Kein Upload. Licht-/Farbregler fehlen noch.
      </Text>
    </View>
  );
}
