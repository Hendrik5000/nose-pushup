const statuses = Object.freeze({
  network: ["validated", "unvalidated", "offline", "unknown"],
  microphone: ["permission", "denied", "absent", "unknown"],
  volume: ["configured", "muted", "unknown"],
});
const outputKinds = ["bluetooth", "device", "other", "usb", "wired"];
export function decodeDeviceStatus(value) {
  if (
    !value ||
    typeof value !== "object" ||
    Object.keys(value).length !== 4 ||
    !Object.keys(statuses).every((key) => statuses[key].includes(value[key])) ||
    !(
      value.outputs === null ||
      (Array.isArray(value.outputs) &&
        value.outputs.length <= 5 &&
        value.outputs.every((kind) => outputKinds.includes(kind)) &&
        new Set(value.outputs).size === value.outputs.length)
    )
  )
    return null;
  return {
    network: value.network,
    microphone: value.microphone,
    volume: value.volume,
    outputs: value.outputs === null ? null : [...value.outputs].sort(),
  };
}
export async function readDeviceStatus(bridge, current) {
  if (!current()) return { status: "stale", value: null };
  try {
    if (typeof bridge?.getDeviceStatus !== "function")
      return { status: "unsupported", value: null };
    const value = decodeDeviceStatus(await bridge.getDeviceStatus());
    if (!current()) return { status: "stale", value: null };
    return value ? { status: "ready", value } : { status: "unavailable", value: null };
  } catch {
    return { status: current() ? "unavailable" : "stale", value: null };
  }
}
