import { Pressable, ScrollView, Text, View } from "./Theme";
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Alert, Linking } from "react-native";
import { parseMiraAnswer, miraCodeLanguageLabel } from "./mira-answer-markdown";
import { createMiraRevealPlan } from "./mira-reveal-plan";

const ink = { color: "#fafafa", fontSize: 16, lineHeight: 24, includeFontPadding: false };
const mono = {
  fontFamily: "monospace",
  fontSize: 14,
  color: "#e5efff",
  backgroundColor: "#19242e",
};
function inline(text) {
  const pattern =
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\x60([^\x60]+)\x60|\*([^*\n]+)\*/gi;
  const nodes = [];
  let pos = 0;
  for (const m of text.matchAll(pattern)) {
    nodes.push(text.slice(pos, m.index));
    pos = m.index + m[0].length;
    if (m[2]) {
      try {
        const url = new URL(m[2]);
        if (!url.hostname || url.username || url.password || /[\\\x00-\x1f]/.test(m[2]))
          throw Error();
        nodes.push(
          <Text
            key={pos}
            accessibilityRole="link"
            style={{ color: "#badcff", textDecorationLine: "underline" }}
            onPress={() =>
              Alert.alert(m[1], url.href, [
                { text: "Abbrechen" },
                {
                  text: "Öffnen",
                  onPress: () =>
                    Linking.openURL(url.href).catch(() => Alert.alert("Link nicht verfügbar")),
                },
              ])
            }
          >
            {m[1]}
          </Text>,
        );
      } catch {
        nodes.push(m[0]);
      }
    } else
      nodes.push(
        <Text
          key={pos}
          style={m[5] ? mono : m[6] ? { fontStyle: "italic" } : { fontWeight: "700" }}
        >
          {m[3] || m[4] || m[5] || m[6]}
        </Text>,
      );
  }
  return [...nodes, text.slice(pos)];
}
function Block({ b }) {
  const [wrap, setWrap] = useState(false);
  if (b.type === "divider") return <View style={{ height: 1, backgroundColor: "#ffffff30" }} />;
  if (b.type === "list")
    return (
      <View style={{ gap: 5 }}>
        {b.items.map((item, i) => (
          <View key={i} style={{ flexDirection: "row" }}>
            <Text style={{ ...ink, minWidth: 25 }}>
              {b.ordered ? i + (b.start ?? 1) + "." : "•"}
            </Text>
            <Text selectable style={{ ...ink, flex: 1 }}>
              {inline(item)}
            </Text>
          </View>
        ))}
      </View>
    );
  if (b.type === "table")
    return (
      <ScrollView horizontal>
        <View>
          {[b.headers, ...b.rows].map((row, i) => (
            <View
              key={i}
              style={{ flexDirection: "row", backgroundColor: i ? "transparent" : "#19242e" }}
            >
              {row.map((cell, j) => (
                <Text
                  selectable
                  key={j}
                  style={{
                    ...ink,
                    fontWeight: i ? "400" : "700",
                    width: 144,
                    padding: 9,
                    borderBottomColor: "#ffffff28",
                    borderBottomWidth: 1,
                    textAlign: b.alignments?.[j] || "left",
                  }}
                >
                  {inline(cell)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    );
  if (b.type === "code") {
    const code = (
      <Text selectable style={{ ...ink, ...mono, backgroundColor: "transparent", padding: 12 }}>
        {b.text}
      </Text>
    );
    return (
      <View style={{ backgroundColor: "#121519", borderRadius: 16, overflow: "hidden" }}>
        <Pressable
          onPress={() => setWrap(!wrap)}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            padding: 12,
            backgroundColor: "#1d2228",
          }}
        >
          <Text style={{ color: "#ddd" }}>{miraCodeLanguageLabel(b.language) || "Code"}</Text>
          <Text style={{ color: "#badcff" }}>{wrap ? "Ohne Umbruch" : "Zeilen umbrechen"}</Text>
        </Pressable>
        {wrap ? code : <ScrollView horizontal>{code}</ScrollView>}
      </View>
    );
  }
  return (
    <Text
      selectable
      style={[
        ink,
        b.type === "heading" && {
          fontSize: b.level === 1 ? 22 : 18,
          fontWeight: "700",
          lineHeight: 28,
        },
        b.type === "quote" && {
          borderLeftWidth: 3,
          borderColor: "#badcff",
          paddingLeft: 12,
          color: "#d1d7de",
        },
      ]}
    >
      {inline(b.text)}
    </Text>
  );
}
export function Question({ text }) {
  return (
    <View
      style={{
        alignSelf: "flex-end",
        maxWidth: "86%",
        paddingHorizontal: 15.2,
        paddingVertical: 9.6,
        borderRadius: 21.6,
        borderBottomRightRadius: 6.4,
        backgroundColor: "#344451",
        marginVertical: 10,
      }}
    >
      <Text selectable style={{ ...ink, lineHeight: 23.2 }}>
        {text}
      </Text>
    </View>
  );
}
export function Answer({ text, animate }) {
  const [end, setEnd] = useState(animate ? 0 : text.length);
  const [skip, finish] = useState(false);
  useEffect(() => {
    if (!animate || skip) return;
    let live = true,
      timer;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((still) => {
        if (!live) return;
        if (still) {
          finish(true);
          return;
        }
        const plan = createMiraRevealPlan(text);
        const start = Date.now();
        let i = 0;
        function tick() {
          const elapsed = Date.now() - start;
          while (i < plan.boundaries.length && plan.boundaryTimesMs[i] <= elapsed) i++;
          if (i) setEnd(plan.boundaries[i - 1]);
          if (i < plan.boundaries.length)
            timer = setTimeout(tick, Math.max(16, plan.boundaryTimesMs[i] - elapsed));
        }
        tick();
      })
      .catch(() => {
        if (live) finish(true);
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [animate, text, skip]);
  const running = animate && !skip && end < text.length;
  return (
    <View style={{ gap: 12, paddingVertical: 14 }}>
      {parseMiraAnswer(running ? text.slice(0, end) : text).map((b, i) => (
        <Block key={i} b={b} />
      ))}
      {running && (
        <Pressable onPress={() => finish(true)} style={{ paddingVertical: 12 }}>
          <Text style={{ color: "#badcff" }}>Ganze Antwort anzeigen</Text>
        </Pressable>
      )}
    </View>
  );
}
