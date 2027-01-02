import { NativeModules, Platform } from "react-native";
export function nativeImageWorkshopBridge() {
  return Platform.OS === "android" && Platform.Version >= 28
    ? NativeModules.AloImageWorkshop
    : null;
}
