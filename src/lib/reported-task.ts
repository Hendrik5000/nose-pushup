/** Contain failed background/recovery promises while retaining the existing error reporter. */
export async function runReportedTask(
  task: () => unknown | Promise<unknown>,
  report: (error: unknown) => void,
): Promise<boolean> {
  try {
    await task();
    return true;
  } catch (error) {
    try {
      report(error);
    } catch {
      // A diagnostic failure must not create another unhandled rejection.
    }
    return false;
  }
}
