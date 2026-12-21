const terrainTone = {
  beach: [260, 0.21, 0.075],
  market: [820, 2.4, 0.04],
  airport: [125, 0.75, 0.05],
  workshop: [1450, 5.1, 0.035],
  city: [470, 0.49, 0.025],
  silent: [470, 0.49, 0],
} as const;

type Zone = keyof typeof terrainTone;
type Motor = "off" | "electric" | "combustion";
export type NeonhainAudio = { zone: Zone; motor: Motor; drive: number };

export function readNeonhainAudio(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
): NeonhainAudio | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object" || data.type !== "alo:neonhain:audio:v1") return null;
  const { zone, motor, drive } = data;
  if (
    typeof zone !== "string" ||
    !Object.prototype.hasOwnProperty.call(terrainTone, zone) ||
    !["off", "electric", "combustion"].includes(motor as string) ||
    typeof drive !== "number" ||
    !Number.isFinite(drive) ||
    drive < 0 ||
    drive > 1
  )
    return null;
  return { zone: zone as Zone, motor: motor as Motor, drive };
}

export function neonhainSoundMix({ zone, motor, drive }: NeonhainAudio) {
  const [cutoff, pulse, ambient] = terrainTone[zone];
  const electric = motor === "electric";
  return {
    cutoff,
    pulse,
    ambient,
    electric: electric ? 0.012 + drive * 0.042 : 0,
    combustion: motor === "combustion" ? 0.019 + drive * 0.054 : 0,
    motorHz: electric ? 120 + drive * 270 : 35 + drive * 91,
  };
}

export function createNeonhainAudio(ctx: AudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.6;
  const ambient = ctx.createGain();
  ambient.gain.value = 0;
  noise.connect(filter).connect(ambient).connect(master);
  const lfo = ctx.createOscillator();
  const depth = ctx.createGain();
  depth.gain.value = 0;
  lfo.connect(depth).connect(ambient.gain);
  noise.start();
  lfo.start();

  function engine(type: OscillatorType) {
    const tone = ctx.createOscillator();
    tone.type = type;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    tone.connect(gain).connect(master);
    tone.start();
    return { tone, gain };
  }
  const electric = engine("sine");
  const combustion = engine("triangle");

  return {
    context: ctx,
    mute() {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(0, t, 0.045);
    },
    update(cue: NeonhainAudio, volume: number) {
      const t = ctx.currentTime;
      const mix = neonhainSoundMix(cue);
      const fade = (target: AudioParam, value: number) => {
        target.cancelScheduledValues(t);
        target.setTargetAtTime(value, t, 0.075);
      };
      fade(filter.frequency, mix.cutoff);
      fade(lfo.frequency, mix.pulse);
      fade(ambient.gain, mix.ambient);
      fade(depth.gain, mix.ambient * 0.55);
      fade(electric.gain.gain, mix.electric);
      fade(combustion.gain.gain, mix.combustion);
      fade(electric.tone.frequency, mix.motorHz);
      fade(combustion.tone.frequency, mix.motorHz);
      master.gain.cancelScheduledValues(t);
      fade(master.gain, Math.max(0, Math.min(1, volume)) * 0.68);
      // Without a fresh valid cue, including a stalled or removed frame, fade out.
      master.gain.setTargetAtTime(0, t + 0.65, 0.07);
    },
  };
}
