/** Calls are tied to the account/session that opened the device settings. */
export function createAccountDeviceLease(
  owner: string,
  current: () => boolean,
  rpc: <T>(name: string, args: Record<string, unknown>) => Promise<T>,
) {
  function verify() {
    if (!owner || !current())
      throw new Error("Konto gewechselt. Bitte öffne die Geräteübersicht erneut.");
  }
  async function run<T>(name: string, args: Record<string, unknown>): Promise<T> {
    verify();
    const result = await rpc<T>(name, { ...args, p_expected_user: owner });
    verify();
    return result;
  }
  return {
    read: <T>() => run<T>("account_devices_read_for_owner", {}),
    end: (sessionId: string) =>
      run<boolean>("account_device_end_for_owner", { p_session: sessionId }),
  };
}
