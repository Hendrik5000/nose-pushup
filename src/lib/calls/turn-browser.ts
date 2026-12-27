export type RelayDescriptor = { urls: string[]; username: string; credential: string };
export function validatedRelay(value: unknown): RelayDescriptor[] {
  if (!Array.isArray(value) || value.length !== 1) return [];
  const row = value[0] as Partial<RelayDescriptor> | null;
  if (
    !row ||
    !Array.isArray(row.urls) ||
    row.urls.length < 1 ||
    row.urls.length > 6 ||
    !row.urls.every(
      (x) =>
        typeof x === "string" &&
        x.length <= 300 &&
        /^turns?:[a-zA-Z0-9\[\]:.-]+(?::\d+)?(?:\?transport=(?:udp|tcp))?$/.test(x),
    ) ||
    typeof row.username !== "string" ||
    row.username.length < 1 ||
    row.username.length > 126 ||
    Array.from(row.username).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127) ||
    typeof row.credential !== "string" ||
    row.credential.length < 1 ||
    row.credential.length > 256 ||
    Array.from(row.credential).some((c) => c.charCodeAt(0) <= 32 || c.charCodeAt(0) === 127)
  )
    return [];
  return [{ urls: [...row.urls], username: row.username, credential: row.credential }];
}
/** Preserve direct ICE and any existing explicit configured relay if short-lived credentials are unavailable. */
export async function withRelay(
  base: RTCIceServer[],
  request: () => Promise<unknown>,
): Promise<RTCIceServer[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      request(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 5000);
      }),
    ]);
    return [...base, ...validatedRelay(result)];
  } catch {
    return base;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
