import { NativeModules, Platform } from "react-native";

export function nativeHapticBridge() {
  return Platform?.OS === "android" ? NativeModules?.AloDeviceHaptics : null;
}
