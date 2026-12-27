export type AudioPacketFlow = "moving" | "quiet" | "unknown";
export type AudioPacketCheck = { inbound: AudioPacketFlow; outbound: AudioPacketFlow };
export type AudioStatsReport = { forEach(callback: (value: unknown) => void): void };

type AudioCounters = { inbound: Map<string, number>; outbound: Map<string, number> };
const unknown = (): AudioPacketCheck => ({ inbound: "unknown", outbound: "unknown" });

/** Keep only temporary RTP audio counters. Never return addresses, IDs, SDP or audio. */
function counters(report: AudioStatsReport): AudioCounters {
  const result: AudioCounters = { inbound: new Map(), outbound: new Map() };
  report.forEach((value) => {
    if (!value || typeof value !== "object") return;
    const r = value as Record<string, unknown>;
    if ((r.kind ?? r.mediaType) !== "audio" || typeof r.id !== "string") return;
    const direction =
      r.type === "inbound-rtp" ? "inbound" : r.type === "outbound-rtp" ? "outbound" : null;
    if (!direction) return;
    const count = direction === "inbound" ? r.packetsReceived : r.packetsSent;
    if (typeof count === "number" && Number.isSafeInteger(count) && count >= 0)
      result[direction].set(r.id, count);
  });
  return result;
}

function compare(before: Map<string, number>, after: Map<string, number>): AudioPacketFlow {
  let comparable = 0;
  let changed = before.size !== after.size;
  for (const [id, value] of after) {
    const prior = before.get(id);
    if (prior === undefined || value < prior) {
      changed = true;
      continue;
    }
    comparable++;
    if (value > prior) return "moving";
  }
  return !changed && comparable > 0 ? "quiet" : "unknown";
}

/** One explicit two-snapshot check. A packet counter does not prove audible speech. */
export async function sampleAudioPacketFlow(
  read: () => Promise<AudioStatsReport>,
  current: () => boolean,
  wait: () => Promise<void> = () => new Promise((resolve) => setTimeout(resolve, 900)),
  timeoutMs = 2500,
): Promise<AudioPacketCheck> {
  const boundedRead = async () => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const expiration = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Stats timeout")), timeoutMs);
      });
      return counters(await Promise.race([read(), expiration]));
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  };
  if (!current()) return unknown();
  try {
    const before = await boundedRead();
    if (!current()) return unknown();
    await wait();
    if (!current()) return unknown();
    const after = await boundedRead();
    if (!current()) return unknown();
    return {
      inbound: compare(before.inbound, after.inbound),
      outbound: compare(before.outbound, after.outbound),
    };
  } catch {
    return unknown();
  }
}
