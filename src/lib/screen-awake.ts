type ScreenLock = Pick<WakeLockSentinel, "released" | "release" | "addEventListener">;
type Visibility = {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

/** One screen lock at a time; the browser can withdraw it without navigation. */
export function keepScreenAwake(
  page: Visibility,
  request: () => Promise<ScreenLock>,
  setAwake: (awake: boolean) => void,
) {
  let lock: ScreenLock | null = null;
  let pending = false;
  let over = false;
  const release = (held: ScreenLock) => void held.release().catch(() => undefined);

  const hold = async () => {
    if (over || pending || page.visibilityState !== "visible" || (lock && !lock.released)) return;
    pending = true;
    try {
      const got = await request();
      if (over || page.visibilityState !== "visible" || got.released) {
        if (!got.released) release(got);
        if (!over) setAwake(false);
        return;
      }
      lock = got;
      got.addEventListener("release", () => {
        if (lock !== got) return;
        lock = null;
        if (!over) setAwake(false);
      });
      setAwake(true);
    } catch {
      if (!over) setAwake(false);
    } finally {
      pending = false;
    }
  };

  const visibility = () => {
    if (page.visibilityState === "visible") void hold();
    else {
      const held = lock;
      lock = null;
      if (held && !held.released) release(held);
      if (!over) setAwake(false);
    }
  };
  page.addEventListener("visibilitychange", visibility);
  void hold();
  return () => {
    over = true;
    page.removeEventListener("visibilitychange", visibility);
    const held = lock;
    lock = null;
    if (held && !held.released) release(held);
    setAwake(false);
  };
}
