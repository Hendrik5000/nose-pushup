/** Short clicks for the metronome, placed exactly on the audio clock. */
let context: AudioContext | null = null;
export function aloAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Audio =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Audio) return null;
  context ??= new Audio();
  return context;
}
export function playClick(audio: AudioContext, at: number, accent: boolean) {
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = accent ? 1560 : 1040;
  volume.gain.setValueAtTime(accent ? 0.5 : 0.32, at);
  volume.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
  tone.connect(volume).connect(audio.destination);
  tone.start(at);
  tone.stop(at + 0.06);
}
