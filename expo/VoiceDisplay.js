import React, { useRef } from "react";
import { Pressable, Text, View, ScrollView } from "react-native";
import AudioLines from "lucide-react-native/icons/audio-lines";
import X from "lucide-react-native/icons/x";
import { splitSpokenText } from "./mira-voice-transcript";
export const labels = {
  connecting: "Mikrofon wird verbunden",
  preparing: "Mira spricht gleich",
  listening: "Mikrofon ist an",
  thinking: "Mira denkt nach",
  speaking: "Mira spricht",
  error: "Gespräch angehalten",
  idle: "Mikrofon ist aus",
};
const center = { alignItems: "center", justifyContent: "center" };
const pill = {
  ...center,
  borderWidth: 1,
  borderColor: "#ffffff2e",
  borderRadius: 99,
  minHeight: 38,
};
export function VoiceIsland({ phase, restore, end, controls }) {
  return (
    <View
      style={{
        ...center,
        flexDirection: "row",
        minHeight: 48,
        gap: 8,
        paddingHorizontal: 12,
        backgroundColor: "black",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labels[phase] + ", Gespräch mit Mira öffnen"}
        hitSlop={{ top: 5, bottom: 5 }}
        delayLongPress={480}
        onLongPress={controls}
        onPress={restore}
        style={({ pressed }) => ({
          ...pill,
          flexShrink: 1,
          flexDirection: "row",
          paddingHorizontal: 16,
          paddingVertical: 4,
          gap: 9,
          transform: [{ scale: pressed ? 1.05 : 1 }],
        })}
      >
        <AudioLines size={18} color="#7cc7ff" />
        <Text
          style={{ color: "white", fontSize: 14, lineHeight: 17, fontWeight: "600", flexShrink: 1 }}
        >
          {labels[phase]}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Gespräch mit Mira beenden"
        onPress={end}
        hitSlop={5}
        style={{ ...pill, width: 38, backgroundColor: "#b3261e" }}
      >
        <X size={18} color="white" />
      </Pressable>
    </View>
  );
}
const soft = "#b0b0b2";
export function Transcript({ lines, heard, said, thinking }) {
  const scroll = useRef(),
    follow = useRef(true),
    top = useRef(0),
    viewport = useRef(0),
    previous = useRef(-1);
  const shown = heard ? [...lines, { who: "Du", value: heard }] : lines;
  const last = shown.length - 1;
  function align() {
    if (previous.current !== last) {
      previous.current = last;
      follow.current = true;
    }
    if (!follow.current) return;
    if (shown[last]?.who !== "Mira" || thinking) scroll.current?.scrollToEnd({ animated: false });
    else scroll.current?.scrollTo({ y: Math.max(0, top.current - 32), animated: false });
  }
  return (
    <ScrollView
      accessibilityLabel="Transkript"
      showsVerticalScrollIndicator={false}
      onScrollBeginDrag={() => {
        follow.current = false;
      }}
      onLayout={(e) => {
        viewport.current = e.nativeEvent.layout.height;
        align();
      }}
      ref={scroll}
      onContentSizeChange={align}
      style={{ flex: 1 }}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: "center",
        gap: 18,
        paddingTop: 24,
        paddingBottom: 32,
        width: "100%",
        maxWidth: 672,
        alignSelf: "center",
      }}
    >
      {shown.map(({ who, value }, i) => {
        const user = who === "Du",
          now = i === last && !thinking;
        const [before, word, later] = splitSpokenText(value, now && !user ? said : null);
        return (
          <View
            key={i}
            style={{ maxWidth: "92%", alignSelf: user ? "flex-end" : "flex-start" }}
            onLayout={(e) => {
              if (i === last) {
                top.current = e.nativeEvent.layout.y;
                align();
              }
            }}
          >
            <Text
              style={{
                fontWeight: "700",
                fontSize: 13,
                color: "#b9d1ff",
                marginBottom: 2,
                textAlign: user ? "right" : "left",
              }}
            >
              {who}
            </Text>
            <Text
              selectable
              style={{
                textAlign: user ? "right" : "left",
                fontSize: now ? 22 : 17,
                lineHeight: now ? 30 : 25,
                fontWeight: now ? "600" : "500",
                letterSpacing: now ? -0.33 : 0,
                color: now ? "white" : soft,
              }}
              onTextLayout={(e) => {
                if (!now || user || !follow.current || said == null) return;
                let offset = 0;
                for (const line of e.nativeEvent.lines) {
                  offset += line.text.length;
                  if (offset > said) {
                    scroll.current?.scrollTo({
                      y: Math.max(0, top.current + line.y + 18 - viewport.current / 2),
                      animated: false,
                    });
                    break;
                  }
                }
              }}
            >
              {before}
              {!!word && <Text style={{ backgroundColor: "#89adff60" }}>{word}</Text>}
              {!!later && <Text style={{ color: soft }}>{later}</Text>}
            </Text>
          </View>
        );
      })}
      {thinking && (
        <View accessible accessibilityLabel="Mira denkt nach">
          <Text style={{ fontSize: 13, color: "#b9d1ff", fontWeight: "700" }}>Mira</Text>
          <View style={{ flexDirection: "row", gap: 6, paddingVertical: 8 }}>
            {[0, 1, 2].map((n) => (
              <View
                key={n}
                style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#8baff9" }}
              />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}
