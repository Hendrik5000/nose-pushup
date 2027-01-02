import { NativeModules, Platform } from "react-native";

// Sole local Android calendar bridge. No external activity or permission request.
export const nativeCapsuleDateBridge = () =>
  Platform.OS === "android" ? NativeModules.AloCapsuleDate : null;
