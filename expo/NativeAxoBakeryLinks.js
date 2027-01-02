import React, { useState } from "react";
import { Linking, useWindowDimensions } from "react-native";
import { Text, View, Pressable, useTheme } from "./Theme";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import Gamepad2 from "lucide-react-native/icons/gamepad-2";
import Music2 from "lucide-react-native/icons/music-2";
import Youtube from "lucide-react-native/icons/youtube";
import { AXO_BAKERY_LINKS } from "./axo-bakery-links";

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
