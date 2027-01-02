import { AppState, NativeModules, PermissionsAndroid, Platform } from "react-native";
import { WRITE_EXERCISE } from "./native-workout-health";

export function nativeWorkoutHealthBridge() {
  const bridge = NativeModules?.AloWorkoutHealthExport;
  if (
    Platform?.OS !== "android" ||
    Platform.Version < 34 ||
    typeof bridge?.exportWorkout !== "function"
  )
    return null;
  return {
    request: async () => (await PermissionsAndroid.request(WRITE_EXERCISE)) === "granted",
    ready: async () =>
      AppState.currentState === "active" && (await PermissionsAndroid.check(WRITE_EXERCISE)),
    write: ({ id, startMs, endMs, startOffset, endOffset }) =>
      bridge.exportWorkout(id, startMs, endMs, startOffset, endOffset),
  };
}
