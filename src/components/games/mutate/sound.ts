import { createSynth, note } from "../synth";

/** The board's motors, lights and alarms. */
export function createSound() {
  const { context, master, effects, music, noise, burst, tone, ramp } = createSynth();
  music.gain.value = 0;

  // The hum of the facility: two low notes drifting against each other, and air in the vents.
  const hum = [36, 43, 48.07].map((pitch, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = index ? "triangle" : "sawtooth";
    oscillator.frequency.value = note(pitch);
    gain.gain.value = [0.07, 0.07, 0.035][index];
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 190;
    const sway = context.createOscillator();
    const depth = context.createGain();
    sway.frequency.value = 0.06 + index * 0.05;
    depth.gain.value = 70;
    sway.connect(depth).connect(filter.frequency);
    sway.start();
    oscillator.connect(filter).connect(gain).connect(music);
    oscillator.start();
    return oscillator;
  });
  const air = noise(true);
  const vent = context.createBiquadFilter();
  vent.type = "bandpass";
  vent.frequency.value = 320;
  vent.Q.value = 0.7;
  const airGain = context.createGain();
  airGain.gain.value = 0.05;
  air.connect(vent).connect(airGain).connect(music);
  air.start();

  const servo = (up: boolean, volume = 0.1, delay = 0) => {
    const at = context.currentTime + delay;
    const [low, high] = [150 + Math.random() * 30, 290 + Math.random() * 40];
    tone(
      {
        type: "sawtooth",
        from: up ? low : high,
        to: up ? high : low,
        seconds: 0.34,
        volume,
        attack: 0.03,
        cutoff: 1500,
      },
      at,
    );
    burst({ from: 2400, to: 1900, seconds: 0.3, volume: volume * 0.8, q: 3 }, at);
    burst({ type: "lowpass", from: 500, to: 120, seconds: 0.09, volume: volume * 3 }, at + 0.32);
  };
  const chord = (
    pitches: number[],
    gap: number,
    seconds: number,
    volume: number,
    cutoff = 2600,
  ) => {
    const at = context.currentTime;
    pitches.forEach((pitch, index) =>
      tone({ type: "sawtooth", from: note(pitch), seconds, volume, cutoff }, at + index * gap),
    );
  };

  return {
    step(mutant: boolean) {
      burst({ type: "lowpass", from: 1500, to: 260, seconds: 0.07, volume: 0.55 });
      tone({ from: mutant ? 95 : 190 + Math.random() * 25, to: 70, seconds: 0.08, volume: 0.35 });
    },
    select: () => tone({ type: "sine", from: 660, seconds: 0.09, volume: 0.13 }),
    refuse: () => tone({ type: "square", from: 130, to: 105, seconds: 0.14, volume: 0.07 }),
    doors(open: boolean, count: number) {
      for (let i = 0; i < Math.min(count, 4); i++) servo(!open, 0.1, i * 0.09);
    },
    gate() {
      burst({ type: "lowpass", from: 260, to: 50, seconds: 1.6, volume: 0.8, attack: 0.2 });
      chord([48, 55, 60, 64, 67], 0.09, 1.3, 0.1);
      servo(false, 0.12, 0.1);
      servo(false, 0.12, 0.24);
    },
    console: () => chord([76, 83], 0.07, 0.24, 0.1, 5000),
    refill: () => chord([72, 76, 79, 84], 0.06, 0.4, 0.08, 4000),
    loot: () => chord([67, 71, 74, 79], 0.05, 0.3, 0.09, 4000),
    calm: () => chord([72, 67, 60], 0.11, 0.6, 0.08, 1800),
    alarm() {
      const at = context.currentTime;
      for (let i = 0; i < 3; i++) {
        tone(
          { type: "square", from: 466, to: 311, seconds: 0.3, volume: 0.1, cutoff: 1800 },
          at + i * 0.34,
        );
      }
    },
    trap() {
      chord([51, 57, 63], 0.02, 0.8, 0.11, 1500);
      burst({ type: "highpass", from: 3000, to: 5200, seconds: 0.22, volume: 0.16 });
    },
    spawn() {
      tone({
        type: "sawtooth",
        from: 55,
        to: 98,
        seconds: 0.75,
        volume: 0.32,
        attack: 0.18,
        cutoff: 700,
      });
      tone({
        type: "sawtooth",
        from: 58,
        to: 91,
        seconds: 0.75,
        volume: 0.28,
        attack: 0.18,
        cutoff: 600,
      });
      servo(true, 0.07, 0.1);
    },
    battle() {
      burst({ from: 3400, to: 700, seconds: 0.12, volume: 0.5 });
      burst(
        { type: "lowpass", from: 1600, to: 70, seconds: 0.55, volume: 0.85 },
        context.currentTime + 0.05,
      );
      tone({ type: "sawtooth", from: 240, to: 50, seconds: 0.45, volume: 0.3, cutoff: 1100 });
    },
    down: () => chord([55, 51, 46], 0.16, 0.9, 0.12, 900),
    turn: (master: boolean) =>
      chord(master ? [45, 46] : [60, 67], 0.1, 0.5, 0.09, master ? 800 : 2400),
    win: () => chord([60, 64, 67, 72, 76, 79, 84], 0.1, 1.6, 0.1, 3600),
    lose: () => chord([57, 53, 48, 41, 36], 0.22, 2, 0.13, 800),
    ambience: (on: boolean) => ramp(music.gain, on ? 0.6 : 0, 1.2),
    setVolume: (volume: number) => ramp(master.gain, volume, 0.05),
    pause: () => void context.suspend(),
    resume: () => void context.resume(),
    destroy() {
      for (const oscillator of hum) oscillator.stop();
      effects.disconnect();
      void context.close();
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
