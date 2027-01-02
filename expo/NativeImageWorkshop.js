import React, { useEffect, useRef, useState } from "react";
import { Image } from "react-native";
import { randomUUID } from "expo-crypto";
import { Text, TextInput, View, Pressable, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeImageWorkshopBridge } from "./native-image-workshop-bridge";
import { createImageWorkshop, imageTarget, parseLongest } from "./native-image-workshop";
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
  const [longest, setLongest] = useState(""),
    [format, setFormat] = useState("jpeg");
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
    setLongest("");
    setFormat("jpeg");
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
  const image = state.image,
    max = image ? Math.max(image.width, image.height) : 0,
    target = parseLongest(longest, max);
  const size = image && target !== null ? imageTarget(image.width, image.height, target) : null;
  const disabled = !state.ready || state.busy;
  async function select() {
    if (!valid() || disabled || issued.busy) return;
    issued.busy = true;
    setState((old) => ({ ...old, busy: true, error: "", notice: "" }));
    try {
      const result = await issued.work.select();
      if (!valid()) return;
      if (result.status === "ready") {
        setLongest(String(Math.max(result.image.width, result.image.height)));
        setState((old) => ({ ...old, image: result.image, notice: "Foto lokal geöffnet." }));
      } else if (result.status === "failed") {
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
      const result = await issued.work.exportFile(target, format);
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
      <ToolButton main tone={tone} label="Foto auswählen" disabled={disabled} onPress={select} />
      {image && (
        <>
          <View style={{ backgroundColor: "#242424", borderRadius: 22, overflow: "hidden" }}>
            <Image
              accessibilityRole="image"
              accessibilityLabel="Lokal ausgewähltes Foto"
              source={{ uri: "data:image/jpeg;base64," + image.preview }}
              style={{ width: "100%", aspectRatio: image.width / image.height, maxHeight: 320 }}
              resizeMode="contain"
            />
          </View>
          <Text style={note}>
            Arbeitsgröße: {image.width} × {image.height} px · Vorschau verkleinert, weiß hinterlegt
          </Text>
          <View style={{ gap: 6 }}>
            <Text style={label}>Längste Seite (px)</Text>
            <TextInput
              value={longest}
              accessibilityLabel="Längste Seite in Pixel"
              keyboardType="number-pad"
              maxLength={4}
              editable={!disabled}
              onChangeText={(value) => {
                if (valid() && !disabled && !issued.busy) setLongest(value);
              }}
              style={field}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {[256, 512, 1024, 2048]
                .filter((n) => n < max)
                .concat(max)
                .map((n) => (
                  <Pressable
                    key={n}
                    accessibilityRole="button"
                    accessibilityLabel={n + " Pixel"}
                    accessibilityState={{ selected: target === n, disabled }}
                    disabled={disabled}
                    originalColors={target === n}
                    onPress={() => {
                      if (valid() && !issued.busy) setLongest(String(n));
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
                ))}
            </View>
            <Text style={note}>
              {size
                ? size.width + " × " + size.height + " px"
                : "Bitte zwischen 1 und " + max + " px eingeben."}
            </Text>
          </View>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Dateiformat"
            style={{ flexDirection: "row", gap: 8 }}
          >
            {["jpeg", "png"].map((kind) => (
              <View key={kind} style={{ flex: 1, minWidth: 0 }}>
                <ToolButton
                  tone={tone}
                  label={kind === "jpeg" ? "JPEG" : "PNG"}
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
        Hochskalieren und ohne Metadaten; JPEG mit weißem Hintergrund, PNG mit Transparenz. Original
        bleibt unverändert. Kein Upload. Zuschneiden fehlt noch.
      </Text>
    </View>
  );
}
