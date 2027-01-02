import { NativeModules, Platform } from "react-native";
export function nativePdfBridge() {
  return Platform.OS === "android" ? NativeModules.AloPdfWorkshop : null;
}
