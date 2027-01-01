/** Keep the native keyboard gate separate from route, prompt and provider state. */
type AndroidKeyboardVisibility = {
  isVisible(): boolean;
  addListener(
    event: "keyboardDidShow" | "keyboardDidHide",
    listener: () => void,
  ): { remove(): void };
};

/** Android's hidden frame may still overlap the status/navigation insets. Do not
 * apply the standard KeyboardAvoidingView padding when the keyboard is hidden.
 * iOS retains the native KeyboardAvoidingView behavior.
 */
export function composerKeyboardAvoidanceEnabled(
  hasComposer: boolean,
  platform: string,
  keyboardVisible: boolean,
): boolean {
  return hasComposer && (platform !== "android" || keyboardVisible);
}

/** Subscribe before re-sampling so an event between render and effect is not lost.
 * No inferred keyboard height, focus changes or custom inset is used.
 */
export function observeAndroidKeyboardVisibility(
  keyboard: AndroidKeyboardVisibility,
  update: (visible: boolean) => void,
): () => void {
  let active = true;
  const report = (visible: boolean) => {
    if (active) update(visible);
  };
  const show = keyboard.addListener("keyboardDidShow", () => report(true));
  const hide = keyboard.addListener("keyboardDidHide", () => report(false));
  report(keyboard.isVisible());
  return () => {
    active = false;
    show.remove();
    hide.remove();
  };
}
