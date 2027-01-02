import React from "react";
import Svg, { Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import { View, Text, Pressable, Tint, LinearGradient, useTheme } from "./Theme";
import Left from "lucide-react-native/icons/chevron-left";

export function LibraryGlow({ training = false } = {}) {
  const { light } = useTheme();
  if (light) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 0, left: 0, right: 0, height: 260 }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 390 260" preserveAspectRatio="none">
        <Defs>
          {(training ? ["#aa5900", "#556500"] : ["#007aba", "#735ac5"]).map((c, i) => (
            <RadialGradient key={i} id={"glow" + i} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor={c} stopOpacity={0.38} />
              <Stop offset="1" stopColor={c} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        <Rect x={-190} y={0} width={510} height={230} fill="url(#glow0)" />
        <Rect x={52} y={4} width={570} height={252} fill="url(#glow1)" />
      </Svg>
    </View>
  );
}

/** Full-page tool chrome: the existing Web route's back/title/icon pattern. */
export function NativeToolPageHeader({ label, colors, Icon, close }) {
  const center = { alignItems: "center", justifyContent: "center" };
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        minHeight: 60,
        paddingHorizontal: 16,
        gap: 8,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Werkzeug schließen"
        onPress={close}
        style={{ ...center, width: 44, minHeight: 44, borderRadius: 22 }}
      >
        <Tint icon={Left} size={24} color="#fafafa" />
      </Pressable>
      <Text
        accessibilityRole="header"
        style={{ color: "#fafafa", fontSize: 21, fontWeight: "700", flex: 1, textAlign: "center" }}
      >
        {label}
      </Text>
      <View
        style={{ ...center, width: 44, height: 44 }}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <LinearGradient
          originalColors
          colors={colors}
          start={{ x: 0.24, y: 0 }}
          end={{ x: 0.76, y: 1 }}
          style={{
            ...center,
            width: 40,
            height: 40,
            borderRadius: 12,
            borderTopWidth: 1,
            borderTopColor: "#ffffff47",
          }}
        >
          <Icon color="#fff" size={22} strokeWidth={1.9} />
        </LinearGradient>
      </View>
    </View>
  );
}
