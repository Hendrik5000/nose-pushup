import { trainingAction } from "./native-training-action";
import React, { useState } from "react";
import { View, Text, Pressable } from "./Theme";
import { useWindowDimensions } from "react-native";
import {
  NATIVE_MIRA_LOCAL_EXAMPLES,
  NATIVE_MIRA_DAILY_EXAMPLES,
  nativeMiraLocalMetricForPair,
  nativeMiraLocalRecipeListForPair,
} from "./mira-local-turn";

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
        Rechnen, Text bearbeiten, Zeiten auswerten, Kraftwerte, Portionen sowie lokale
        Einkaufslisten und Countdowns – ohne KI-Anfrage.
      </Text>
      <Text style={label}>
        Weitere lokale Befehle: „Noten anzeigen“, „Note eintragen: Mathe | 2+ | doppelt“,
        „Lernkarten speichern: Stapelname“ mit Begriff: Erklärung je Folgezeile, „Lernkarten
        anzeigen“ und „Laufzeiten anzeigen“.
      </Text>
      {[...NATIVE_MIRA_LOCAL_EXAMPLES, ...NATIVE_MIRA_DAILY_EXAMPLES].map((example) => (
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

/** Same two-column metric card as Web, from an exact local result only. */
export function NativeMiraLocalMetricCard({ previous, message, account, owner }) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const visual = nativeMiraLocalMetricForPair(previous, message, account, owner);
  if (!visual) return null;
  const columns = width < 300 || fontScale > 1.25 ? 1 : 2;
  const rows = [];
  for (let index = 0; index < visual.items.length; index += columns)
    rows.push(visual.items.slice(index, index + columns));
  const cell = {
    flex: 1,
    minWidth: 0,
    padding: 12,
    backgroundColor: "#000",
    borderRadius: 16,
    gap: 4,
  };
  return (
    <View
      testID="mira-local-metric-card"
      style={{
        alignSelf: "stretch",
        minWidth: 0,
        padding: 16,
        marginTop: 10,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: "#383838",
        backgroundColor: "#181818",
        gap: 12,
      }}
    >
      <Text
        accessibilityRole="header"
        accessibilityLabel={"Visualisierte Antwort: " + visual.title}
        style={{ color: "#fafafa", fontSize: 14, fontWeight: "600" }}
      >
        {visual.title}
      </Text>
      {rows.map((items, row) => (
        <View key={row} style={{ flexDirection: "row", minWidth: 0, gap: 8 }}>
          {items.map((item, index) => (
            <View key={index} style={cell}>
              <Text selectable style={{ color: "#b9b9b9", fontSize: 11, flexShrink: 1 }}>
                {item.label}
              </Text>
              <Text
                selectable
                style={{ color: "#fafafa", fontSize: 16, fontWeight: "600", flexShrink: 1 }}
              >
                {item.value}
              </Text>
              {!!item.detail && (
                <Text selectable style={{ color: "#b9b9b9", fontSize: 10, flexShrink: 1 }}>
                  {item.detail}
                </Text>
              )}
            </View>
          ))}
          {items.length < columns && (
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={{ flex: 1, minWidth: 0 }}
            />
          )}
        </View>
      ))}
      <Text style={{ color: "#b9b9b9", fontSize: 10, lineHeight: 15 }}>
        Nur eine Darstellung der Antwort – keine Live-Abfrage.
      </Text>
    </View>
  );
}

/** Same list layout and four-item expansion as Web, from an exact local recipe result. */
export function NativeMiraLocalRecipeCard({ previous, message, account, owner }) {
  const visual = nativeMiraLocalRecipeListForPair(previous, message, account, owner);
  if (!visual) return null;
  return (
    <RecipeList
      key={JSON.stringify([owner, account.epoch, previous.content, message.content])}
      visual={visual}
      account={account}
      owner={owner}
      epoch={account.epoch}
    />
  );
}

function RecipeList({ visual, account, owner, epoch }) {
  const [expanded, setExpanded] = useState(false);
  const current = () => account.current() && account.owner === owner && account.epoch === epoch;
  if (!current()) return null;
  const first = visual.items.slice(0, 4);
  const rest = visual.items.slice(4);
  const cell = {
    minWidth: 0,
    padding: 12,
    backgroundColor: "#000",
    borderRadius: 16,
    gap: 4,
  };
  const itemView = (item, index) => (
    <View key={index} testID="mira-local-recipe-item" style={cell}>
      <Text selectable style={{ color: "#fafafa", fontSize: 14, fontWeight: "500", flexShrink: 1 }}>
        {item.label}
      </Text>
      {!!item.detail && (
        <Text selectable style={{ color: "#b9b9b9", fontSize: 12, flexShrink: 1 }}>
          {item.detail}
        </Text>
      )}
    </View>
  );
  return (
    <View
      testID="mira-local-recipe-card"
      style={{
        alignSelf: "stretch",
        minWidth: 0,
        padding: 16,
        marginTop: 10,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: "#383838",
        backgroundColor: "#181818",
        gap: 12,
      }}
    >
      <Text
        accessibilityRole="header"
        accessibilityLabel={"Visualisierte Antwort: " + visual.title}
        style={{ color: "#fafafa", fontSize: 14, fontWeight: "600" }}
      >
        {visual.title}
      </Text>
      <View style={{ minWidth: 0, gap: 8 }}>
        {first.map(itemView)}
        {rest.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => {
              if (current()) setExpanded((value) => (current() ? !value : value));
            }}
            style={{ ...cell, minHeight: 44, justifyContent: "center" }}
          >
            <Text style={{ color: "#fafafa", fontSize: 14, fontWeight: "500" }}>
              {expanded ? "Weniger anzeigen" : `Weitere ${rest.length} anzeigen`}
            </Text>
          </Pressable>
        )}
        {expanded && rest.map((item, index) => itemView(item, index + 4))}
      </View>
      <Text style={{ color: "#b9b9b9", fontSize: 10, lineHeight: 15 }}>
        Nur eine Darstellung der Antwort – keine Live-Abfrage.
      </Text>
    </View>
  );
}

export function NativeMiraTrainingCard({ previous, message, account, owner, open }) {
  const action = trainingAction(previous?.content);
  if (
    !action ||
    !account.current() ||
    owner !== account.owner ||
    previous?.role !== "user" ||
    previous.localTool !== true ||
    message?.role !== "assistant" ||
    message.localTool !== true ||
    message.content !== action.reply
  )
    return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action.label}
      onPress={() => {
        if (account.current() && owner === account.owner) open(action.id);
      }}
      style={{
        minHeight: 48,
        paddingHorizontal: 16,
        borderRadius: 16,
        backgroundColor: "#ffffff18",
        justifyContent: "center",
        alignSelf: "flex-start",
      }}
    >
      <Text style={{ color: "#fafafa", fontSize: 15, fontWeight: "600" }}>{action.label}</Text>
    </Pressable>
  );
}
