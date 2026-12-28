import type { SoundName } from "./data";

const FOLDER = "/games/harmonic-hue-1";

/** Plays the project's own tracks, fading from one to the next, and measures them for the visuals. */
export function createSounds() {
  const context = new AudioContext();
  const master = context.createGain();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.72;
  // Measure before the volume control, so the visuals still move when the sound is turned down.
  const mix = context.createGain();
  mix.connect(analyser);
  mix.connect(master);
  master.connect(context.destination);

  const loaded = new Map<SoundName, Promise<AudioBuffer>>();
  const spectrum = new Uint8Array(analyser.frequencyBinCount);
  let playing: { name: SoundName; gain: GainNode; source: AudioBufferSourceNode } | null = null;
  let wanted: SoundName | null = null;

  const load = (name: SoundName) => {
    let buffer = loaded.get(name);
    if (!buffer) {
      buffer = fetch(`${FOLDER}/${name}.mp3`)
        .then((response) => {
          if (!response.ok) throw new Error(`The track "${name}" didn't load.`);
          return response.arrayBuffer();
        })
        .then((data) => context.decodeAudioData(data));
      // A failed download is forgotten, so the next hover tries again.
      buffer.catch(() => loaded.delete(name));
      loaded.set(name, buffer);
    }
    return buffer;
  };

  const fadeOut = (seconds: number) => {
    if (!playing) return;
    const { gain, source } = playing;
    const now = context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    source.stop(now + seconds + 0.05);
    playing = null;
  };

  return {
    preload(names: (SoundName | undefined)[]) {
      for (const name of names) if (name) load(name).catch(() => {});
    },

    async play(name: SoundName | null, volume = 0.75) {
      wanted = name;
      if (!name) {
        fadeOut(0.45);
        return;
      }
      void context.resume();
      if (playing?.name === name) {
        playing.gain.gain.setTargetAtTime(volume, context.currentTime, 0.08);
        return;
      }
      try {
        const buffer = await load(name);
        // The pointer may have moved to another answer while this one was loading.
        if (wanted !== name) return;
        fadeOut(0.35);
        const source = context.createBufferSource();
        const gain = context.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.setValueAtTime(0, context.currentTime);
        gain.gain.linearRampToValueAtTime(volume, context.currentTime + 0.3);
        source.connect(gain).connect(mix);
        source.start();
        playing = { name, gain, source };
      } catch (error) {
        console.error(error);
      }
    },

    setVolume(volume: number) {
      master.gain.setTargetAtTime(volume, context.currentTime, 0.05);
    },

    /** Fills the list with the sound right now, bass first, each from 0 to 1. */
    measure(bands: Float32Array) {
      analyser.getByteFrequencyData(spectrum);
      const top = 360;
      for (let band = 0; band < bands.length; band++) {
        // Ears hear pitch in octaves, so each band covers a wider range than the one before.
        const from = Math.floor(top ** (band / bands.length));
        const to = Math.max(from + 1, Math.floor(top ** ((band + 1) / bands.length)));
        let sum = 0;
        for (let bin = from; bin < to; bin++) sum += spectrum[bin];
        bands[band] = sum / (to - from) / 255;
      }
    },

    pause: () => void context.suspend(),
    resume: () => void context.resume(),
    destroy() {
      wanted = null;
      void context.close();
    },
  };
}

export type Sounds = ReturnType<typeof createSounds>;
