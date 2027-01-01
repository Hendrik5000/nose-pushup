import React, { useEffect, useRef, useState } from "react";
import { NativeModules } from "react-native";
import { Pressable, Text, Tint, View } from "./Theme";
import Copy from "lucide-react-native/icons/copy";
import Check from "lucide-react-native/icons/check";

const MAX_COPY_LENGTH = 32_000;

export function NativeMiraAnswerActions({ message, account, owner }) {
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
    typeof NativeModules?.AloTextPicker?.copyMiraAnswer === "function";
  const result = receipt?.message === message ? receipt.status : "";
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
        {result === "copied" && (
          <Text accessibilityLiveRegion="polite" style={{ color: "#badcff", fontSize: 12 }}>
            Kopiert
          </Text>
        )}
      </View>
      {(!supported || result === "failed") && (
        <Text accessibilityLiveRegion="polite" style={{ color: "#b9b9b9", fontSize: 12 }}>
          Kopieren nicht verfügbar. Du kannst den Antworttext markieren.
        </Text>
      )}
    </View>
  );
}
