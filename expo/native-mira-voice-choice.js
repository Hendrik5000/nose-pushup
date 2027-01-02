export const NATIVE_MIRA_TEMPOS = [
  { value: "calm", label: "Ruhig", rate: 0.85 },
  { value: "normal", label: "Normal", rate: 0.96 },
  { value: "brisk", label: "Zügig", rate: 1.15 },
];
export const DEFAULT_NATIVE_MIRA_VOICE = { voice: "", tempo: "normal" };
const text = (value, max) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= max &&
  [...value].every((c) => c.codePointAt(0) >= 32 && c.codePointAt(0) !== 127);
export function validNativeMiraVoiceChoice(value) {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 2 &&
    (value.voice === "" || text(value.voice, 256)) &&
    NATIVE_MIRA_TEMPOS.some((item) => item.value === value.tempo)
  );
}
/** Use only installed voice IDs, never guess or accept arbitrary TTS parameters. */
export function nativeMiraVoiceCatalog(value) {
  if (!Array.isArray(value) || value.length > 2000) return [];
  const seen = new Map(),
    duplicates = new Set();
  for (const voice of value) {
    if (
      !voice ||
      !text(voice.identifier, 256) ||
      !text(voice.name, 256) ||
      !text(voice.language, 35) ||
      !/^[a-z]{2,3}(?:[-_][a-z0-9]{2,8})*$/i.test(voice.language)
    )
      continue;
    if (seen.has(voice.identifier)) {
      duplicates.add(voice.identifier);
      continue;
    }
    seen.set(voice.identifier, {
      identifier: voice.identifier,
      name: voice.name,
      language: voice.language.replaceAll("_", "-"),
      quality: voice.quality === "Enhanced" ? "Enhanced" : "Default",
    });
  }
  return [...seen.values()].filter((voice) => !duplicates.has(voice.identifier));
}
export function nativeMiraSpeechOptions(choice, catalog, language = "de-DE") {
  if (!validNativeMiraVoiceChoice(choice)) choice = DEFAULT_NATIVE_MIRA_VOICE;
  const requested =
    typeof language === "string" && /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(language)
      ? language
      : "de-DE";
  const tongue = requested.split("-")[0].toLowerCase();
  const selected = (Array.isArray(catalog) ? catalog : []).find(
    (voice) =>
      voice.identifier === choice.voice && voice.language.split("-")[0].toLowerCase() === tongue,
  );
  return {
    language: selected?.language ?? requested,
    rate: NATIVE_MIRA_TEMPOS.find((item) => item.value === choice.tempo).rate,
    ...(selected ? { voice: selected.identifier } : {}),
  };
}
export function createNativeMiraVoiceStorage(vault, account) {
  const owner = account.owner;
  const epoch = account.epoch;
  const live = () =>
    /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(owner) &&
    account.owner === owner &&
    account.epoch === epoch &&
    account.current();
  const key = "alo.mira.voice." + owner;
  let busy = false;
  return {
    async read() {
      if (!live()) return { status: "stale" };
      try {
        const raw = await vault.getItemAsync(key);
        if (!live()) return { status: "stale" };
        if (raw === null) return { status: "ready", value: { ...DEFAULT_NATIVE_MIRA_VOICE } };
        const value = JSON.parse(raw);
        return validNativeMiraVoiceChoice(value)
          ? { status: "ready", value }
          : { status: "unavailable" };
      } catch {
        return { status: live() ? "unavailable" : "stale" };
      }
    },
    /** Restore only an already confirmed account tempo; the device voice stays unchanged. */
    async applyTempo(tempo, current = live) {
      const allowed = () => live() && current();
      if (!allowed()) return { status: "stale" };
      if (busy) return { status: "busy" };
      if (!NATIVE_MIRA_TEMPOS.some((item) => item.value === tempo)) return { status: "invalid" };
      busy = true;
      try {
        const raw = await vault.getItemAsync(key);
        if (!allowed()) return { status: "stale" };
        const before = raw === null ? { ...DEFAULT_NATIVE_MIRA_VOICE } : JSON.parse(raw);
        if (!validNativeMiraVoiceChoice(before)) return { status: "unavailable" };
        const next = { ...before, tempo };
        if (before.tempo !== tempo) await vault.setItemAsync(key, JSON.stringify(next));
        if (!allowed()) return { status: "stale" };
        const stored = JSON.parse(
          (await vault.getItemAsync(key)) ?? JSON.stringify(DEFAULT_NATIVE_MIRA_VOICE),
        );
        if (!allowed()) return { status: "stale" };
        if (
          !validNativeMiraVoiceChoice(stored) ||
          stored.voice !== next.voice ||
          stored.tempo !== tempo
        )
          return { status: "unconfirmed" };
        return { status: "saved", value: stored };
      } catch {
        return { status: allowed() ? "unavailable" : "stale" };
      } finally {
        busy = false;
      }
    },
    async save(value, available) {
      if (!live()) return { status: "stale" };
      if (busy) return { status: "busy" };
      if (
        !validNativeMiraVoiceChoice(value) ||
        (value.voice &&
          !nativeMiraVoiceCatalog(available).some((voice) => voice.identifier === value.voice))
      )
        return { status: "invalid" };
      busy = true;
      try {
        // Check the existing value before writing; never replace a corrupted record silently.
        const previous = await vault.getItemAsync(key);
        if (!live()) return { status: "stale" };
        if (previous !== null && !validNativeMiraVoiceChoice(JSON.parse(previous)))
          return { status: "unavailable" };
        if (!live()) return { status: "stale" };
        await vault.setItemAsync(key, JSON.stringify(value));
        if (!live()) return { status: "stale" };
        const stored = JSON.parse(await vault.getItemAsync(key));
        if (!live()) return { status: "stale" };
        if (
          !validNativeMiraVoiceChoice(stored) ||
          stored.voice !== value.voice ||
          stored.tempo !== value.tempo
        )
          return { status: "unconfirmed" };
        return { status: "saved", value: stored };
      } catch {
        return { status: live() ? "unavailable" : "stale" };
      } finally {
        busy = false;
      }
    },
  };
}
