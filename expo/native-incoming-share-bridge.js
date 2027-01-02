import { NativeModules, Platform } from "react-native";

// Sole direct native binding. The offline review contains only a no-op stub.
export const nativeIncomingShareBridge = () =>
  Platform.OS === "android" ? NativeModules.AloIncomingShare : null;
