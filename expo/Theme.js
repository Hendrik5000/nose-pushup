import React, { createContext, forwardRef, useContext } from "react";
import * as Native from "react-native";
import { LinearGradient as Gradient } from "expo-linear-gradient";
import { SafeAreaView as Safe } from "react-native-safe-area-context";
import { foreground, surface, lightStyle } from "./palette";
import { pressWithNativeTap } from "./native-haptic-feedback";

export const Theme = createContext({ light: false, haptic: true, sound: true });
export const useTheme = () => useContext(Theme);

// Keep component identities stable across mode changes, including focused inputs
// and nested scroll views. Images, SVG art and native modal backdrops stay intact.
function primitive(Base, name) {
  const Item = forwardRef(function Surface({ style, originalColors, ...props }, ref) {
    const { light, sound, tap } = useTheme();
    const day = light && !originalColors;
    if (Base === Native.Pressable) {
      if (!sound) props.android_disableSound = true;
      if (typeof props.onPress === "function" && typeof tap === "function")
        props.onPress = pressWithNativeTap(props.onPress, tap, props.disabled);
    }
    if (day) {
      if (props.placeholderTextColor)
        props.placeholderTextColor = foreground(props.placeholderTextColor);
      if (props.contentContainerStyle)
        props.contentContainerStyle = lightStyle(props.contentContainerStyle);
      if (Base === Gradient) props.colors = props.colors.map(surface);
    }
    const resolved = day
      ? typeof style === "function"
        ? (state) => lightStyle(style(state))
        : lightStyle(style)
      : style;
    return <Base {...props} style={resolved} ref={ref} />;
  });
  Item.displayName = "Alo" + name;
  return Item;
}
export const Text = primitive(Native.Text, "Text"),
  View = primitive(Native.View, "View"),
  Pressable = primitive(Native.Pressable, "Pressable"),
  ScrollView = primitive(Native.ScrollView, "ScrollView"),
  TextInput = primitive(Native.TextInput, "TextInput"),
  LinearGradient = primitive(Gradient, "Gradient"),
  SafeAreaView = primitive(Safe, "SafeArea");
export function Tint({ icon: Icon, color, ...props }) {
  const { light } = useTheme();
  return <Icon {...props} color={light ? foreground(color) : color} />;
}
