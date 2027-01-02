import { AppState, NativeModules, Platform } from "react-native";

export function nativeSystemAlarmBridge() {
  const native = NativeModules?.AloSystemAlarm;
  if (
    Platform?.OS !== "android" ||
    Platform.Version < 26 ||
    typeof native?.openAlarmDraft !== "function" ||
    typeof native?.openAlarmList !== "function"
  )
    return null;
  return {
    foreground: () => AppState.currentState === "active",
    openDraft: ({ hour, minute, days }) => native.openAlarmDraft(hour, minute, days),
    openList: () => native.openAlarmList(),
  };
}
