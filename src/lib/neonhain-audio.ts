const terrainTone = {
  beach: [260, 0.21, 0.075],
  market: [820, 2.4, 0.04],
  airport: [125, 0.75, 0.05],
  workshop: [1450, 5.1, 0.035],
  city: [470, 0.49, 0.025],
  silent: [470, 0.49, 0],
} as const;

type Zone = keyof typeof terrainTone;
const motors = ["off", "electric", "combustion", "jet", "wind"] as const;
const effects = [
  "shot",
  "hit",
  "boom",
  "rope",
  "ring",
  "land",
  "jet",
  "pistol",
  "smg",
  "shotgun",
  "rifle",
  "reload",
  "bark",
  "crash",
] as const;
type Motor = (typeof motors)[number];
export type NeonhainEffect = (typeof effects)[number];
export type NeonhainAudio = { zone: Zone; motor: Motor; drive: number; fx?: NeonhainEffect };

export function readNeonhainAudio(
  event: Pick<MessageEvent, "source" | "origin" | "data">,
  frame: Window | null,
): NeonhainAudio | null {
  if (!frame || event.source !== frame || event.origin !== "null") return null;
  const data = event.data as Record<string, unknown> | null;
  if (!data || typeof data !== "object" || data.type !== "alo:neonhain:audio:v1") return null;
  const { zone, motor, drive, fx } = data;
  if (
    typeof zone !== "string" ||
    !Object.prototype.hasOwnProperty.call(terrainTone, zone) ||
    !motors.includes(motor as Motor) ||
    (fx !== undefined && !effects.includes(fx as NeonhainEffect)) ||
    typeof drive !== "number" ||
    !Number.isFinite(drive) ||
    drive < 0 ||
    drive > 1
  )
    return null;
  const cue = { zone: zone as Zone, motor: motor as Motor, drive };
  return fx === undefined ? cue : { ...cue, fx: fx as NeonhainEffect };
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
    jet: motor === "jet" ? 0.035 + drive * 0.11 : 0,
    wind: motor === "wind" ? 0.01 + drive * 0.12 : motor === "jet" ? drive * 0.05 : 0,
    airHz: 240 + drive * 900,
    motorHz: electric ? 120 + drive * 270 : 35 + drive * 91,
  };
}

// wave, start Hz, end Hz, seconds, tone level, noise level, noise cutoff
const effectShape: Record<
  NeonhainEffect,
  [OscillatorType, number, number, number, number, number, number]
> = {
  shot: ["sawtooth", 1250, 210, 0.14, 0.09, 0.05, 3200],
  hit: ["square", 170, 48, 0.24, 0.14, 0.22, 900],
  boom: ["sine", 95, 28, 1.1, 0.4, 0.5, 1700],
  rope: ["triangle", 380, 1450, 0.17, 0.09, 0.09, 5200],
  ring: ["sine", 660, 1320, 0.42, 0.13, 0, 0],
  land: ["sine", 82, 34, 0.28, 0.3, 0.2, 520],
  jet: ["sine", 110, 260, 0.5, 0.08, 0.24, 1500],
  pistol: ["square", 210, 46, 0.2, 0.16, 0.5, 4200],
  smg: ["square", 260, 62, 0.11, 0.12, 0.38, 4800],
  shotgun: ["sawtooth", 130, 30, 0.42, 0.24, 0.62, 2600],
  rifle: ["square", 180, 36, 0.28, 0.2, 0.6, 5200],
  reload: ["triangle", 1450, 520, 0.09, 0.07, 0.1, 6000],
  bark: ["sawtooth", 520, 190, 0.16, 0.2, 0.07, 1500],
  crash: ["square", 120, 32, 0.6, 0.18, 0.6, 3400],
};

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
  function air(type: BiquadFilterType) {
    const tone = ctx.createBiquadFilter();
    tone.type = type;
    tone.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    noise.connect(tone).connect(gain).connect(master);
    return { tone, gain };
  }
  const jet = air("lowpass");
  const wind = air("bandpass");
  const electric = engine("sine");
  const combustion = engine("triangle");

  /** Short synthesised one-shots: a pitch sweep, a noise puff, or both. */
  function play(effect: NeonhainEffect) {
    const [wave, from, to, length, tone, puff, cutoff] = effectShape[effect];
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(master);
    if (tone) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + length);
      gain.gain.setValueAtTime(tone, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + length);
    }
    if (puff) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.setValueAtTime(cutoff, t);
      low.frequency.exponentialRampToValueAtTime(60, t + length);
      const level = ctx.createGain();
      level.gain.setValueAtTime(puff, t);
      level.gain.exponentialRampToValueAtTime(0.0001, t + length);
      source.connect(low).connect(level).connect(master);
      source.start(t, Math.random());
      source.stop(t + length);
    }
  }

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
      fade(jet.tone.frequency, mix.airHz);
      fade(jet.gain.gain, mix.jet);
      fade(wind.tone.frequency, mix.airHz * 1.7);
      fade(wind.gain.gain, mix.wind);
      if (cue.fx) play(cue.fx);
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
