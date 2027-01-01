import React from "react";
import { View, Text, Pressable } from "./Theme";
import { NATIVE_MIRA_LOCAL_EXAMPLES } from "./mira-local-turn";

const label = { color: "#b9b9b9", fontSize: 12, lineHeight: 18 };

export function NativeMiraLocalBadge() {
  return (
    <Text accessibilityLabel="Lokal bearbeitet, keine KI-Anfrage" style={label}>
      Alo-Werkzeug · Lokal · Keine KI-Anfrage
    </Text>
  );
}

export function NativeMiraLocalExamples({ pick, disabled }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: "#fafafa", fontSize: 17, fontWeight: "700" }}>
        Direkt auf dem Gerät
      </Text>
      <Text style={label}>
        Rechnen, Text bearbeiten und Zeiten oder Kraftwerte auswerten, ohne KI-Anfrage.
      </Text>
      {NATIVE_MIRA_LOCAL_EXAMPLES.map((example) => (
        <Pressable
          key={example.id}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          accessibilityLabel={example.label + " in Mira einfügen"}
          disabled={disabled}
          onPress={() => pick(example.prompt)}
          style={{
            minHeight: 44,
            padding: 12,
            borderRadius: 16,
            backgroundColor: "#18181b",
            opacity: disabled ? 0.6 : 1,
          }}
        >
          <Text style={{ color: "#fafafa", fontSize: 15, fontWeight: "600" }}>{example.label}</Text>
          <Text numberOfLines={2} style={label}>
            {example.prompt}
          </Text>
          {example.id === "strength" && (
            <Text style={label}>Auch als Textbefehl: Hantelscheiben: 70 kg mit 20 kg Stange</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}
