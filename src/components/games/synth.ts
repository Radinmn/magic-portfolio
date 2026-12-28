/** The small set of sound tools the games share. Everything is made live, so there are no files to load. */
export function createSynth() {
  const context = new AudioContext();
  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 8;
  master.connect(limiter).connect(context.destination);
  const effects = context.createGain();
  const music = context.createGain();
  effects.connect(master);
  music.connect(master);
  music.gain.value = 0.5;

  const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  const noise = (loop = false) => {
    const source = context.createBufferSource();
    source.buffer = hiss;
    source.loop = loop;
    return source;
  };

  const burst = (
    {
      type = "bandpass" as BiquadFilterType,
      from = 800,
      to = 200,
      seconds = 0.5,
      volume = 0.5,
      q = 0.8,
      pan = 0,
      attack = 0.01,
    },
    at = context.currentTime,
    output: AudioNode = effects,
  ) => {
    const source = noise();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const side = context.createStereoPanner();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    side.pan.value = pan;
    source.connect(filter).connect(gain).connect(side).connect(output);
    source.start(at, Math.random());
    source.stop(at + seconds + 0.02);
  };

  const tone = (
    {
      type = "triangle",
      from,
      to = from,
      seconds = 0.3,
      volume = 0.3,
      attack = 0.005,
      cutoff = 0,
    }: {
      type?: OscillatorType;
      from: number;
      to?: number;
      seconds?: number;
      volume?: number;
      attack?: number;
      /** Where a low-pass filter starts closing from. 0 is no filter. */
      cutoff?: number;
    },
    at = context.currentTime,
    output: AudioNode = effects,
  ) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    if (cutoff) {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoff, at);
      filter.frequency.exponentialRampToValueAtTime(cutoff * 0.3, at + seconds);
      oscillator.connect(filter).connect(gain);
    } else {
      oscillator.connect(gain);
    }
    gain.connect(output);
    oscillator.start(at);
    oscillator.stop(at + seconds + 0.02);
  };

  const ramp = (param: AudioParam, value: number, seconds = 0.08) =>
    param.setTargetAtTime(value, context.currentTime, seconds);

  return { context, master, effects, music, noise, burst, tone, ramp };
}

/** The frequency of a piano key, by its MIDI number. */
export const note = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
