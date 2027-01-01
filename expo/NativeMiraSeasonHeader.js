import React, { useEffect, useId, useState } from "react";
import { Animated, AppState, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { View, Text, Pressable, Tint, useTheme } from "./Theme";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import Sparkles from "lucide-react-native/icons/sparkles";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import { MiraMark } from "./Art";
import { createNativeSeasonClock } from "./native-season-clock";

// The same recurring Europe/Berlin calendar as Native News. No separate
// notification, dismissal, guessed date, reward or provider request.
const newYearPalette = {
  dark: {
    stops: ["#ffe09a", "#facf65", "#c4b5fd"],
    ink: "#ffe29b",
    glows: ["#facf65", "#c4b5fd"],
    glowOpacity: 0.09,
  },
  light: {
    stops: ["#8a5700", "#95580b", "#6842b1"],
    ink: "#754d08",
    glows: ["#facf65", "#c4b5fd"],
    glowOpacity: 0.08,
  },
};

export function nativeMiraSeasonAccent(snapshot, light) {
  const active = snapshot?.active;
  if (!active) return null;
  const newYear = active.id === "new-year";
  const counting = newYear && active.description.startsWith("Countdown: ");
  return {
    key: active.key,
    title: active.title,
    year: active.year,
    newYear,
    counting,
    shortLabel: newYear
      ? counting
        ? active.description.slice("Countdown: ".length)
        : String(active.year)
      : "",
    palette: newYear ? newYearPalette[light ? "light" : "dark"] : null,
    accessibilityLabel:
      "Zum Event: Alo " + active.title + (newYear && !counting ? " · Frohes neues Jahr!" : ""),
  };
}

function HeaderGlow({ palette }) {
  const id = "seasonGlow" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: "absolute",
        top: 0,
        bottom: 0,
        width: "100%",
        maxWidth: 260,
        alignSelf: "center",
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 180 48" preserveAspectRatio="none">
        <Defs>
          {palette.glows.map((color, i) => (
            <RadialGradient
              key={i}
              id={id + i}
              cx={i === 0 ? "35%" : "70%"}
              cy="50%"
              rx="35%"
              ry="56%"
            >
              <Stop offset="0" stopColor={color} stopOpacity={palette.glowOpacity} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {palette.glows.map((_, i) => (
          <Rect key={i} x="0" y="0" width="180" height="48" fill={"url(#" + id + i + ")"} />
        ))}
      </Svg>
    </View>
  );
}

export function NativeMiraSeasonHeaderView({
  snapshot,
  account,
  visible = true,
  onMenu,
  onOpen,
  translateY,
}) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const { light } = useTheme();
  const accent = visible && account?.current() ? nativeMiraSeasonAccent(snapshot, light) : null;
  const palette = accent?.palette;
  const compact = width < 360;
  const wideLabel =
    accent?.newYear &&
    ((width >= 480 && fontScale <= 1.2) ||
      (width >= 390 && fontScale <= 1.1 && accent.shortLabel.length <= 5));
  const shortLabel = accent?.newYear && width >= 390 && fontScale <= 1.2;
  // Exactly the existing 48dp header row; independent Calendar and Mira
  // controls, never nested pressables or additional vertical content.
  const layout = {
    position: "absolute",
    top: 15,
    height: 48,
    left: accent ? (compact ? 52 : 64) : compact ? 94 : 110,
    right: accent ? (compact ? 98 : 112) : compact ? 94 : 110,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: accent ? 2 : 0,
  };
  return (
    <View testID="mira-season-header" style={layout}>
      {!!palette && <HeaderGlow palette={palette} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Mira-Menü öffnen"
        onPress={onMenu}
        style={{
          minHeight: 44,
          minWidth: 44,
          flexShrink: 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: accent ? 4 : 5,
        }}
      >
        <Animated.View
          style={{
            marginRight: accent ? 2 : 12,
            ...(accent || translateY == null ? {} : { transform: [{ translateY }] }),
          }}
        >
          <MiraMark size={26.4} seasonalStops={palette?.stops} />
        </Animated.View>
        <Text
          originalColors={!!palette}
          numberOfLines={1}
          style={{
            color: palette?.ink ?? "#fafafa",
            fontSize: 15.2,
            fontWeight: "700",
            flexShrink: 1,
          }}
        >
          Mira
        </Text>
        {palette ? (
          <ChevronDown color={palette.ink} size={16} />
        ) : (
          <Tint icon={ChevronDown} color="#bbb" size={16} />
        )}
      </Pressable>
      {accent && (
        <Pressable
          testID="mira-season-calendar-link"
          accessibilityRole="button"
          accessibilityLabel={accent.accessibilityLabel}
          onPress={() => account.current() && onOpen?.()}
          style={({ pressed }) => ({
            minHeight: 44,
            minWidth: 44,
            paddingHorizontal: shortLabel ? 4 : 0,
            flexShrink: 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 3,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          {accent.newYear ? (
            <Sparkles color={palette.ink} size={16} />
          ) : (
            <Tint icon={CalendarDays} color="#c8c8c8" size={16} />
          )}
          {shortLabel && (
            <Text
              originalColors
              numberOfLines={1}
              style={{ color: palette.ink, fontSize: 11, fontWeight: "600" }}
            >
              {wideLabel ? "Silvester · " : ""}
              {accent.shortLabel}
            </Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

export function NativeMiraSeasonHeader({ account, visible, onMenu, onOpen, translateY }) {
  const [snapshot, setSnapshot] = useState(null);
  const owner = account?.owner;
  const epoch = account?.epoch;
  const own = (value) => value?.owner === owner && value?.epoch === epoch;
  useEffect(() => {
    if (!visible || !account?.current()) {
      setSnapshot(null);
      return;
    }
    let live = true;
    const clock = createNativeSeasonClock(
      { now: Date.now, schedule: setTimeout, cancel: clearTimeout },
      (value) => {
        if (live && account.current()) setSnapshot({ owner, epoch, value });
      },
    );
    function update(state) {
      if (state === "active" && account.current()) clock.resume();
      else clock.pause();
    }
    const sub = AppState.addEventListener("change", update);
    update(AppState.currentState);
    return () => {
      live = false;
      clock.pause();
      sub.remove();
    };
  }, [visible, owner, epoch]);
  return (
    <NativeMiraSeasonHeaderView
      snapshot={own(snapshot) ? snapshot.value : null}
      account={account}
      visible={visible}
      onMenu={onMenu}
      onOpen={onOpen}
      translateY={translateY}
    />
  );
}
