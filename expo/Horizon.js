import { morning, night } from "./palette";
import React, { useEffect, useRef, useState } from "react";
import {
  UIManager,
  requireNativeComponent,
  useWindowDimensions,
  Animated,
  View,
  AccessibilityInfo,
  Easing,
  StyleSheet,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MoonLand } from "./Art";

export const LiveFog = UIManager.getViewManagerConfig("AloLiveFog")
  ? requireNativeComponent("AloLiveFog")
  : null;

export function Horizon({ bottom, light }) {
  const palette = light ? morning : night;
  const { width } = useWindowDimensions();
  const [height, measure] = useState(0);
  const rise = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    const enter = Animated.timing(rise, {
      toValue: 1,
      duration: 1700,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    });
    const fog = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(drift, { toValue, duration: 6000, useNativeDriver: true }),
        ),
      ),
    );
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!alive) return;
      if (reduced) rise.setValue(1);
      else {
        enter.start();
        if (!LiveFog) fog.start();
      }
    });
    return () => {
      alive = false;
      enter.stop();
      fog.stop();
    };
  }, []);
  return (
    <View
      pointerEvents="none"
      style={[styles.scene, { bottom }]}
      onLayout={(e) => measure(e.nativeEvent.layout.height)}
    >
      <LinearGradient
        style={StyleSheet.absoluteFill}
        colors={palette.sky}
        locations={[0.08, 0.42, 0.68]}
      />
      <Animated.View
        style={[
          styles.land,
          {
            transform: [
              {
                translateY: rise.interpolate({
                  inputRange: [0, 1],
                  outputRange: [height * 0.56 * 0.26, 0],
                }),
              },
            ],
          },
        ]}
      >
        <MoonLand palette={palette} wide={width >= 760} />
      </Animated.View>
      {LiveFog ? (
        <LiveFog daylight={light} style={StyleSheet.absoluteFill} />
      ) : (
        [require("./mist0.png"), require("./mist1.png")].map((source, i) => (
          <Animated.Image
            key={i}
            source={source}
            resizeMode="stretch"
            tintColor={light ? "#edf6ff" : undefined}
            style={[styles.mist, { opacity: i ? drift : Animated.subtract(1, drift) }]}
          />
        ))
      )}
      <LinearGradient style={StyleSheet.absoluteFill} colors={palette.fade} locations={[0.78, 1]} />
    </View>
  );
}
const styles = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFillObject, left: -40, right: -40, overflow: "hidden" },
  land: { position: "absolute", left: 0, right: 0, height: "56%", bottom: 0 },
  mist: { position: "absolute", left: 0, width: "100%", height: "100%", bottom: 0 },
});
