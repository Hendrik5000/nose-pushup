import React, { useEffect, useState } from "react";
import { AppState, useWindowDimensions } from "react-native";
import { View, Text, Pressable, Tint, LinearGradient, useTheme } from "./Theme";
import Close from "lucide-react-native/icons/x";
import { createNativeSeasonClock } from "./native-season-clock";

// The same Berlin calendar snapshot used by native News; no provider, account
// data or separate guessed date. Dismissal follows Web's per-event phases.
export function nativeSeasonBannerData(snapshot, dismissed) {
  const active = snapshot?.active;
  if (!active) return null;
  const newYear = active.id === "new-year";
  const counting = newYear && active.description.startsWith("Countdown: ");
  const celebrating = newYear && !counting;
  const phaseKey = active.key + (celebrating ? "-celebrating" : "");
  if (dismissed === phaseKey) return null;
  return {
    phaseKey,
    title: active.title,
    emoji: active.emoji,
    subtitle: newYear
      ? celebrating
        ? "Frohes neues Jahr!"
        : "Gemeinsam ins neue Jahr"
      : active.description,
    countdown: newYear
      ? celebrating
        ? String(active.year)
        : active.description.slice("Countdown: ".length)
      : null,
    celebrating,
    footer: celebrating ? "Schön, dass du mit Alo ins neue Jahr startest! ✨" : active.range,
    closeLabel: newYear ? "Silvester-Hinweis schließen" : "Event-Hinweis schließen",
  };
}

export function NativeSeasonBannerView({ snapshot, dismissed, account, onDismiss, onOpen }) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const { light } = useTheme();
  if (!account?.current()) return null;
  const info = nativeSeasonBannerData(snapshot, dismissed);
  if (!info) return null;
  const compact = width < 360 || fontScale > 1.25;
  const foreground = light ? "#171717" : "#fafafa";
  const subtitle = light ? "#363636" : "#dfdfdf";
  return (
    <View
      testID="mira-season-banner"
      originalColors
      style={{
        alignSelf: "center",
        width: Math.min(width - 24, 384),
        maxWidth: "100%",
        marginBottom: 8,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: light ? "#c7a050" : "#836a27",
        backgroundColor: light ? "#fffaf1" : "#181818",
        overflow: "hidden",
      }}
    >
      <View
        originalColors
        style={{
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: 10,
          paddingVertical: 5,
          gap: 8,
        }}
      >
        <Text
          originalColors
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ fontSize: 24 }}
        >
          {info.emoji}
        </Text>
        <View originalColors style={{ flex: 1, minWidth: 0 }}>
          <Text originalColors style={{ color: subtitle, fontSize: 12, flexShrink: 1 }}>
            Alo · {info.title}
          </Text>
          <Text
            originalColors
            accessibilityRole="header"
            style={{ color: foreground, fontSize: 14, fontWeight: "700" }}
          >
            {info.subtitle}
          </Text>
          {!!info.countdown && compact && <Countdown info={info} color={foreground} />}
        </View>
        {!!info.countdown && !compact && <Countdown info={info} color={foreground} />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={info.closeLabel}
          onPress={() => account.current() && onDismiss(info.phaseKey)}
          style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Tint icon={Close} size={19} color="#fafafa" />
        </Pressable>
      </View>
      <LinearGradient
        originalColors
        colors={light ? ["#fff2d6", "#f7e6f4", "#eae8ff"] : ["#30291a", "#32253a", "#25283c"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{
          borderTopWidth: 1,
          borderTopColor: light ? "#e1c98b" : "#6e5831",
          flexDirection: compact ? "column" : "row",
          alignItems: compact ? "stretch" : "center",
          gap: 3,
          paddingHorizontal: 10,
          paddingVertical: 2,
        }}
      >
        <Text
          originalColors
          style={{
            color: foreground,
            fontSize: 12,
            lineHeight: 17,
            ...(compact ? {} : { flex: 1, minWidth: 0 }),
          }}
        >
          {info.footer}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Zum Event-Kalender"
          onPress={() => account.current() && onOpen()}
          style={{
            minHeight: 44,
            justifyContent: "center",
            alignSelf: compact ? "flex-end" : "center",
            paddingHorizontal: 6,
          }}
        >
          <Text
            originalColors
            style={{
              color: foreground,
              fontSize: 12,
              fontWeight: "600",
              textDecorationLine: "underline",
            }}
          >
            Zum Event-Kalender
          </Text>
        </Pressable>
      </LinearGradient>
    </View>
  );
}

function Countdown({ info, color }) {
  return (
    <Text
      originalColors
      accessibilityLabel={
        (info.celebrating ? "Jahr " : "Countdown bis Mitternacht: ") + info.countdown
      }
      style={{ color, fontSize: 19, fontWeight: "700" }}
    >
      {info.countdown}
    </Text>
  );
}

export function NativeSeasonBanner({ account, visible, onOpen }) {
  const [snapshot, setSnapshot] = useState(null);
  const [dismissed, setDismissed] = useState(null);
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
  if (!visible || !account?.current()) return null;
  return (
    <NativeSeasonBannerView
      snapshot={own(snapshot) ? snapshot.value : null}
      dismissed={own(dismissed) ? dismissed.key : null}
      account={account}
      onDismiss={(key) => account.current() && setDismissed({ owner, epoch, key })}
      onOpen={onOpen}
    />
  );
}
