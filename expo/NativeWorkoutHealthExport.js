import React, { useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { Text, View, Pressable } from "./Theme";
import { useTheme } from "./Theme";
import { db } from "./client";
import { nativeWorkoutHealthBridge } from "./native-workout-health-bridge";
import { workoutHealthPayload, exportWorkoutHealth } from "./native-workout-health";

const hint = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const equal = (a, b) =>
  a &&
  b &&
  ["id", "startMs", "endMs", "startOffset", "endOffset"].every((key) => a[key] === b[key]);

export function NativeWorkoutHealthExport({ uid, session, disabled = false }) {
  const { light } = useTheme();
  const [status, report] = useState("");
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true),
    lock = useRef(false),
    prompt = useRef(null);
  const payload = workoutHealthPayload(session);
  const latest = useRef({ uid, payload, disabled });
  latest.current = { uid, payload, disabled };
  const bridge = nativeWorkoutHealthBridge();
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      prompt.current = null;
    };
  }, []);
  const current = () =>
    mounted.current &&
    latest.current.uid === uid &&
    !latest.current.disabled &&
    equal(latest.current.payload, payload);
  async function save(snapshot) {
    if (!current() || lock.current || !equal(snapshot, payload) || !bridge) return;
    lock.current = true;
    setBusy(true);
    report("");
    try {
      const result = await exportWorkoutHealth({
        payload: snapshot,
        owner: uid,
        current,
        identity: async () => {
          const { data, error } = await db.auth.getSession();
          return error || data?.session?.user?.is_anonymous ? null : data?.session?.user?.id;
        },
        ...bridge,
      });
      if (!current()) return;
      report(
        result === "saved"
          ? "Export in Health Connect bestätigt."
          : result === "denied"
            ? "Schreibrecht fehlt oder Alo ist nicht im Vordergrund. Erneut versuchen."
            : result === "stale"
              ? "Konto oder Trainingsentwurf geändert. Export nicht bestätigt."
              : "Export nicht bestätigt. Du kannst dieselbe Trainingseinheit erneut versuchen.",
      );
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  function confirm() {
    if (!current() || lock.current || prompt.current || !bridge) return;
    const token = {};
    prompt.current = token;
    const dismiss = () => {
      if (prompt.current === token) prompt.current = null;
    };
    Alert.alert(
      "Training an Health Connect übergeben?",
      "Nur das angezeigte echte Zeitfenster inklusive Pausen wird als Training gespeichert. Keine Wiederholungen, Notizen, Konto-ID oder XP. Andere Apps können es nach deinen Health-Connect-Freigaben lesen. Das Speichern in Alo bleibt separat.",
      [
        { text: "Abbrechen", style: "cancel", onPress: dismiss },
        {
          text: "Exportieren",
          onPress: () => {
            if (prompt.current !== token) return;
            dismiss();
            if (current()) void save(payload);
          },
        },
      ],
      { cancelable: true, onDismiss: dismiss },
    );
  }
  if (!bridge || !payload || !mounted.current) return null;
  const done = status === "Export in Health Connect bestätigt.";
  const unavailable = disabled || busy || done;
  const label = busy
    ? "Export wird geprüft …"
    : done
      ? "Health Connect · exportiert"
      : "In Health Connect exportieren";
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: unavailable }}
        disabled={unavailable}
        onPress={confirm}
        originalColors
        style={({ pressed }) => ({
          minHeight: 48,
          borderRadius: 28,
          paddingHorizontal: 17,
          paddingVertical: 8,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: light ? "#eaeaea" : "#242529",
          opacity: unavailable ? 0.4 : pressed ? 0.7 : 1,
        })}
      >
        <Text
          originalColors
          style={{
            fontWeight: "600",
            fontSize: 15,
            textAlign: "center",
            color: light ? "#151515" : "white",
          }}
        >
          {label}
        </Text>
      </Pressable>
      <Text style={hint}>Freiwilliger Geräteexport. Alo-Speicherung ist unabhängig davon.</Text>
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={hint}>
          {status}
        </Text>
      )}
    </View>
  );
}
