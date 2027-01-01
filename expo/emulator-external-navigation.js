// Imported only by the disposable emulator overlay. No native outbound modules are loaded.
const unavailable = async () => {
  throw new Error(
    "Offline-UI-Test: Externe Aktionen deaktiviert. ALO_EMULATOR_EXTERNAL_NAVIGATION_BLOCKED",
  );
};
const canceled = async () => ({ type: "cancel" });

export const Linking = Object.freeze({
  openURL: unavailable,
  sendIntent: unavailable,
  openSettings: unavailable,
  canOpenURL: async () => false,
  getInitialURL: async () => null,
});
export const WebBrowser = Object.freeze({
  openAuthSessionAsync: canceled,
  openBrowserAsync: canceled,
});
export const Share = Object.freeze({
  dismissedAction: "dismissedAction",
  sharedAction: "sharedAction",
  share: async () => ({ action: "dismissedAction" }),
});
