export const NEXUS_VOICE_MAX_BYTES = 1024 * 1024;
export const NEXUS_VOICE_MAX_MS = 45_000;
const audioTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

/** Pick a supported container; never request video or silently upload a recording. */
export function chooseNexusVoiceMime(supported: (type: string) => boolean): string | null {
  return audioTypes.find(supported) ?? null;
}

export function nexusVoiceFileName(type: string, size: number): string | null {
  if (!Number.isSafeInteger(size) || size <= 0 || size > NEXUS_VOICE_MAX_BYTES) return null;
  const match = /^(audio\/(webm|ogg|mp4))(;codecs=[a-zA-Z0-9, .-]+)?$/.exec(type);
  if (!match) return null;
  return `Sprachnachricht.${match[2] === "mp4" ? "m4a" : match[2]}`;
}

export function stopNexusVoiceTracks(stream: Pick<MediaStream, "getTracks"> | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
