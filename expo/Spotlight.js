import React, { useEffect, useRef, useState } from "react";
import { NativeModules } from "react-native";
import Calculator from "lucide-react-native/icons/calculator";
import Copy from "lucide-react-native/icons/copy";
import Left from "lucide-react-native/icons/chevron-left";
import Right from "lucide-react-native/icons/chevron-right";
import Ruler from "lucide-react-native/icons/ruler";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { Pressable, ScrollView, Text, TextInput, Tint, View } from "./Theme";
import { ALO_LIBRARY_QUERY_LIMIT } from "./library-data";
import { spotlightAnswer } from "./spotlight-answer";

const ink = { color: "#fafafa" };
const muted = { color: "#b9b9b9" };
const row = { flexDirection: "row", alignItems: "center", gap: 8 };

function IconAction({ label, Icon, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 22,
        backgroundColor: pressed ? "#303030" : "#242424",
      })}
    >
      <Tint icon={Icon} color="#fafafa" size={20} />
    </Pressable>
  );
}

// The original web parser produces every answer; no API, persistence or private queries.
export function SpotlightInstantAnswer({ answer, lease }) {
  const [copyStatus, setCopyStatus] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const Picture = answer.kind === "calculation" ? Calculator : Ruler;
  async function copy() {
    if (!mounted.current || !lease?.current()) return;
    try {
      if (!NativeModules.AloTextPicker?.copyResult) throw new Error("Clipboard unavailable");
      await NativeModules.AloTextPicker.copyResult(answer.text);
      if (mounted.current && lease.current()) setCopyStatus("Ergebnis kopiert.");
    } catch {
      if (mounted.current && lease.current())
        setCopyStatus("Kopieren nicht möglich. Das Ergebnis kann markiert werden.");
    }
  }
  if (!lease?.current()) return null;
  return (
    <View
      accessibilityLabel="Sofortergebnis"
      style={{
        padding: 12,
        borderWidth: 1,
        borderColor: "#303030",
        borderRadius: 18,
        backgroundColor: "#242424",
        gap: 8,
      }}
    >
      <View style={{ ...row, flexWrap: "wrap" }}>
        <Tint icon={Picture} size={16} color="#fafafa" />
        <Text style={{ ...ink, fontSize: 14, fontWeight: "600", flexShrink: 1 }}>
          {answer.kind === "calculation" ? "Rechner" : "Einheiten"}
        </Text>
        <Text style={{ ...muted, fontSize: 12, marginLeft: "auto", flexShrink: 1 }}>
          Auf diesem Gerät
        </Text>
      </View>
      <Text style={{ ...muted, fontSize: 14 }}>{answer.input}</Text>
      <View style={{ ...row, flexWrap: "wrap", justifyContent: "space-between" }}>
        <Text
          accessibilityLiveRegion="polite"
          selectable
          style={{
            ...ink,
            fontSize: 24,
            fontWeight: "700",
            fontVariant: ["tabular-nums"],
            minWidth: 0,
            flexShrink: 1,
          }}
        >
          {answer.approximate ? "≈ " : "= "}
          {answer.text}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ergebnis kopieren"
          onPress={copy}
          style={({ pressed }) => ({
            ...row,
            minHeight: 44,
            paddingHorizontal: 10,
            borderRadius: 12,
            backgroundColor: pressed ? "#383838" : "#303030",
          })}
        >
          <Tint icon={Copy} color="#fafafa" size={16} />
          <Text style={{ ...ink, fontSize: 14 }}>Kopieren</Text>
        </Pressable>
      </View>
      {!!copyStatus && (
        <Text accessibilityLiveRegion="polite" style={{ ...muted, fontSize: 13 }}>
          {copyStatus}
        </Text>
      )}
    </View>
  );
}

export function SpotlightPanel({ query, onQuery, onClose, onOpen, results, renderPicture, lease }) {
  if (!lease?.current()) return null;
  const change = (value) => {
    if (lease.current()) onQuery(value);
  };
  const answer = spotlightAnswer(query);
  const hits = results.slice(0, 6);
  return (
    <View
      style={{
        flex: 1,
        alignSelf: "stretch",
        backgroundColor: "#000",
        paddingHorizontal: 16,
        paddingTop: 12,
      }}
    >
      <View style={{ ...row, justifyContent: "space-between" }}>
        <IconAction label="Spotlight schließen" Icon={Left} onPress={onClose} />
        <Text accessibilityRole="header" style={{ ...ink, fontSize: 20, fontWeight: "600" }}>
          Überall suchen
        </Text>
        <View style={{ width: 44 }} />
      </View>
      <View
        style={{
          ...row,
          marginTop: 16,
          minHeight: 50,
          paddingLeft: 12,
          paddingRight: 4,
          borderRadius: 26,
          backgroundColor: "#303030",
        }}
      >
        <Tint icon={Search} color="#eee" size={18} />
        <TextInput
          accessibilityLabel="Überall suchen"
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          placeholder="2+2, Training, Mira, Nexus …"
          placeholderTextColor="#b9b9b9"
          maxLength={Math.max(ALO_LIBRARY_QUERY_LIMIT, 120)}
          value={query}
          onChangeText={change}
          style={{ ...ink, flex: 1, minWidth: 0, minHeight: 46, fontSize: 16 }}
        />
        {!!query && <IconAction label="Suche zurücksetzen" Icon={X} onPress={() => change("")} />}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 14, paddingBottom: 24, gap: 12 }}
      >
        {!!answer && <SpotlightInstantAnswer key={answer.input} answer={answer} lease={lease} />}
        {!query.trim() && (
          <View style={{ gap: 8 }}>
            <Text style={{ ...muted, fontSize: 13 }}>Ausprobieren</Text>
            <View style={{ ...row, flexWrap: "wrap" }}>
              {["2+2", "10 km in m", "Training", "Mira"].map((example) => (
                <Pressable
                  key={example}
                  accessibilityRole="button"
                  accessibilityLabel={"Nach " + example + " suchen"}
                  onPress={() => change(example)}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 12,
                    borderRadius: 14,
                    backgroundColor: pressed ? "#303030" : "#242424",
                  })}
                >
                  <Text style={{ ...ink, fontSize: 14 }}>{example}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {!!hits.length && (
          <View style={{ gap: 4 }}>
            <Text style={{ ...muted, fontSize: 13 }}>Apps</Text>
            {hits.map((app) => (
              <Pressable
                key={app.id}
                accessibilityRole="button"
                accessibilityLabel={app.label + " öffnen"}
                onPress={() => {
                  if (lease.current()) onOpen(app.id);
                }}
                style={({ pressed }) => ({
                  ...row,
                  minHeight: 48,
                  paddingVertical: 6,
                  borderRadius: 14,
                  backgroundColor: pressed ? "#242424" : "transparent",
                })}
              >
                {renderPicture(app.id)}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ ...ink, fontSize: 15, fontWeight: "600" }}>{app.label}</Text>
                  <Text numberOfLines={1} style={{ ...muted, fontSize: 12 }}>
                    {app.section}
                  </Text>
                </View>
                <Tint icon={Right} color="#b9b9b9" size={18} />
              </Pressable>
            ))}
          </View>
        )}
        {!!query.trim() && !answer && !hits.length && (
          <Text style={{ ...muted, textAlign: "center" }}>Noch kein passender Treffer.</Text>
        )}
        <Text style={{ ...muted, fontSize: 12 }}>
          Apps, Rechnen und Einheiten · auf diesem Gerät
        </Text>
      </ScrollView>
    </View>
  );
}
