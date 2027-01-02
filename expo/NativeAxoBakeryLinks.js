import React, { useState } from "react";
import { Linking, useWindowDimensions } from "react-native";
import { Text, View, Pressable, useTheme } from "./Theme";
import Gamepad2 from "lucide-react-native/icons/gamepad-2";
import Svg, { Path, Rect, Circle } from "react-native-svg";
import { AXO_BAKERY_LINKS } from "./axo-bakery-links";

// These small outline icons use the existing SVG renderer; native Lucide's
// pinned build has no youtube module. Match the Web row's familiar shapes.
function Music2({ size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="8" cy="18" r="4" fill="none" stroke={color} strokeWidth="2" />
      <Path
        d="M12 18V2l7 4"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
function Youtube({ size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="2" y="5" width="20" height="14" rx="4" fill="none" stroke={color} strokeWidth="2" />
      <Path
        d="m10 9 5 3-5 3V9Z"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
function ArrowUpRight({ size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M7 17 17 7M7 7h10v10"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
const icons = { roblox: Gamepad2, tiktok: Music2, youtube: Youtube };
export function NativeAxoBakeryLinks({ current }) {
  const { light } = useTheme();
  const { width } = useWindowDimensions();
  const [error, setError] = useState("");
  const foreground = light ? "#171717" : "#fafafa";
  const muted = light ? "#555" : "#b9b9b9";
  const wide = width >= 1000;
  async function open(link) {
    if (!current?.()) return;
    setError("");
    try {
      await Linking.openURL(link.href);
    } catch {
      if (current?.()) setError("Der externe Link konnte nicht geöffnet werden.");
    }
  }
  return (
    <View style={{ gap: 8 }} accessibilityLabel="Axo Bakery">
      <Text
        accessibilityRole="header"
        style={{ fontSize: 18, fontWeight: "700", color: foreground }}
      >
        Axo Bakery
      </Text>
      <View style={{ flexDirection: wide ? "row" : "column", gap: 7 }}>
        {AXO_BAKERY_LINKS.map((link) => {
          const Icon = icons[link.key];
          return (
            <Pressable
              key={link.key}
              accessibilityRole="link"
              accessibilityLabel={link.title + " – " + link.subtitle + " (öffnet extern)"}
              onPress={() => void open(link)}
              style={{
                flex: wide ? 1 : undefined,
                minHeight: 55,
                minWidth: 0,
                borderRadius: 13,
                backgroundColor: light ? "#f5f5f5" : "#151515",
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: 12,
                paddingVertical: 8,
                gap: 12,
              }}
            >
              <Icon size={20} color={foreground} />
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text style={{ color: foreground, fontSize: 14, fontWeight: "600" }}>
                  {link.title}
                </Text>
                <Text style={{ color: muted, fontSize: 12 }}>{link.subtitle}</Text>
              </View>
              <ArrowUpRight size={17} color={muted} />
            </Pressable>
          );
        })}
      </View>
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={{ color: muted }}>
          {error}
        </Text>
      )}
    </View>
  );
}
