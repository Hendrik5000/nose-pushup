import React, { useEffect, useRef, useState } from "react";
import { NativeModules } from "react-native";
import { Pressable, Text, Tint, View } from "./Theme";
import Copy from "lucide-react-native/icons/copy";
import Check from "lucide-react-native/icons/check";
import Volume2 from "lucide-react-native/icons/volume-2";
import VolumeX from "lucide-react-native/icons/volume-x";
import ThumbsUp from "lucide-react-native/icons/thumbs-up";
import ThumbsDown from "lucide-react-native/icons/thumbs-down";
import { MAX_MIRA_READ_LENGTH } from "./mira-answer-reader";

const MAX_COPY_LENGTH = 32_000;

export function NativeMiraAnswerActions({
  message,
  account,
  owner,
  reader,
  reading,
  readDisabled,
  rating,
  rate,
  ratingDisabled,
}) {
  const [receipt, setReceipt] = useState(null);
  const mounted = useRef(true);
  const latest = useRef(message);
  latest.current = message;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const current = () =>
    mounted.current && latest.current === message && account?.current() && account.owner === owner;
  const text = message?.content;
  if (!current() || message?.role !== "assistant" || typeof text !== "string" || !text.trim())
    return null;
  const supported =
    text.length <= MAX_COPY_LENGTH &&
    !text.includes("\0") &&
    typeof NativeModules.AloTextPicker?.copyMiraAnswer === "function";
  const result = receipt?.message === message ? receipt.status : "";
  const phase = reading?.message === message ? reading.phase : null;
  const active =
    phase === "starting" || phase === "speaking" || phase === "stopping" || phase === "stop-error";
  const phaseLabel = {
    starting: "Vorlesen wird vorbereitet",
    speaking: "Mira liest vor",
    stopping: "Vorlesen wird gestoppt",
    stopped: "Vorlesen gestoppt",
    done: "Vorlesen beendet",
  }[phase];
  const canRead = text.length <= MAX_MIRA_READ_LENGTH && !text.includes("\0");
  const disabled = !canRead || phase === "stopping" || Boolean(readDisabled && !active);
  async function copy() {
    if (!current() || !supported) return;
    try {
      const confirmed = await NativeModules.AloTextPicker.copyMiraAnswer(text);
      if (current()) setReceipt({ message, status: confirmed === true ? "copied" : "failed" });
    } catch {
      if (current()) setReceipt({ message, status: "failed" });
    }
  }
  return (
    <View style={{ marginTop: 6, marginBottom: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Antwort kopieren"
          accessibilityState={{ disabled: !supported }}
          disabled={!supported}
          onPress={copy}
          style={({ pressed }) => ({
            minHeight: 44,
            minWidth: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 12,
            opacity: supported ? (pressed ? 0.6 : 1) : 0.45,
          })}
        >
          <Tint icon={result === "copied" ? Check : Copy} size={19} color="#badcff" />
        </Pressable>
        {rate &&
          [
            ["up", ThumbsUp, "Antwort gefällt mir"],
            ["down", ThumbsDown, "Antwort gefällt mir nicht"],
          ].map(([value, Icon, label]) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: rating === value, disabled: !!ratingDisabled }}
              disabled={!!ratingDisabled}
              onPress={() => {
                if (current() && !ratingDisabled) rate(message, value);
              }}
              style={({ pressed }) => ({
                minHeight: 44,
                minWidth: 44,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 12,
                backgroundColor: rating === value ? "#233b51" : "transparent",
                opacity: ratingDisabled ? 0.45 : pressed ? 0.6 : 1,
              })}
            >
              <Tint icon={Icon} size={19} color="#badcff" />
            </Pressable>
          ))}
        {reader && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={active ? "Miras Antwort stoppen" : "Miras Antwort vorlesen"}
            accessibilityState={{ disabled, selected: active }}
            disabled={disabled}
            onPress={() => {
              if (current() && !disabled) reader(message);
            }}
            style={({ pressed }) => ({
              minHeight: 44,
              minWidth: 44,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 12,
              opacity: disabled ? 0.45 : pressed ? 0.6 : 1,
            })}
          >
            <Tint icon={active ? VolumeX : Volume2} size={19} color="#badcff" />
          </Pressable>
        )}
        {result === "copied" && (
          <Text accessibilityLiveRegion="polite" style={{ color: "#badcff", fontSize: 12 }}>
            Kopiert
          </Text>
        )}
      </View>
      {rate && rating && (
        <Text accessibilityLiveRegion="polite" style={{ color: "#b9b9b9", fontSize: 12 }}>
          Bewertung nur in diesem Chat auf diesem Gerät.
        </Text>
      )}
      {reader && phaseLabel && (
        <Text accessibilityLiveRegion="polite" style={{ color: "#badcff", fontSize: 12 }}>
          {phaseLabel}
        </Text>
      )}
      {reader &&
        (!canRead || phase === "unsupported" || phase === "error" || phase === "stop-error") && (
          <Text accessibilityLiveRegion="polite" style={{ color: "#b9b9b9", fontSize: 12 }}>
            {!canRead || phase === "unsupported"
              ? "Vorlesen nur für gültige Antworten bis 32.000 Zeichen verfügbar."
              : phase === "stop-error"
                ? "Stoppen fehlgeschlagen. Tippe erneut auf Stoppen."
                : "Vorlesen nicht verfügbar. Prüfe die Sprachausgabe deines Geräts."}
          </Text>
        )}
      {(!supported || result === "failed") && (
        <Text accessibilityLiveRegion="polite" style={{ color: "#b9b9b9", fontSize: 12 }}>
          Kopieren nicht verfügbar. Du kannst den Antworttext markieren.
        </Text>
      )}
    </View>
  );
}
