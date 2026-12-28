import { createSynth, note } from "../synth";

/** The engine, the wind, the crashes and the music are all made here, live. There are no sound files. */
export function createSound() {
  const { context, master, effects, music, noise, burst, tone, ramp } = createSynth();

  /* Engine: three detuned oscillators through a filter that opens with the revs */
  const motor = context.createGain();
  motor.gain.value = 0;
  const muffler = context.createBiquadFilter();
  muffler.type = "lowpass";
  muffler.Q.value = 2.5;
  const oscillators = [
    { type: "sawtooth" as const, ratio: 1, level: 0.34 },
    { type: "square" as const, ratio: 0.5, level: 0.4 },
    { type: "sawtooth" as const, ratio: 1.507, level: 0.16 },
  ].map(({ type, ratio, level }) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    gain.gain.value = level;
    oscillator.connect(gain).connect(muffler);
    oscillator.start();
    return { oscillator, ratio };
  });
  muffler.connect(motor).connect(effects);

  const wind = noise(true);
  const windFilter = context.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.Q.value = 0.5;
  const windGain = context.createGain();
  windGain.gain.value = 0;
  wind.connect(windFilter).connect(windGain).connect(effects);
  wind.start();

  const rain = noise(true);
  const rainFilter = context.createBiquadFilter();
  rainFilter.type = "highpass";
  rainFilter.frequency.value = 2600;
  const rainGain = context.createGain();
  rainGain.gain.value = 0;
  rain.connect(rainFilter).connect(rainGain).connect(effects);
  rain.start();

  /* Music: a drum machine, a bass and a lead over four chords, with more parts at higher levels */
  const chords = [
    [45, 57, 60, 64],
    [41, 53, 57, 60],
    [48, 55, 60, 64],
    [43, 55, 59, 62],
  ];
  const lead = [
    76, 0, 72, 0, 74, 76, 0, 79, 0, 76, 0, 72, 71, 0, 69, 0, 72, 0, 69, 0, 67, 69, 0, 72, 0, 74, 0,
    71, 67, 0, 71, 0,
  ];
  let step = 0;
  let nextStep = 0;
  let level = 1;
  let musicOn = false;
  const schedule = () => {
    if (!musicOn || context.state !== "running") return;
    const length = 60 / (104 + level * 6) / 4;
    if (nextStep < context.currentTime) nextStep = context.currentTime + 0.05;
    while (nextStep < context.currentTime + 0.15) {
      const beat = step % 16;
      const chord = chords[Math.floor(step / 16) % 4];
      if (beat % 4 === 0)
        tone({ type: "sine", from: 150, to: 42, seconds: 0.24, volume: 0.9 }, nextStep, music);
      if (beat === 4 || beat === 12) {
        burst(
          { type: "highpass", from: 1600, to: 1200, seconds: 0.2, volume: 0.36 },
          nextStep,
          music,
        );
        tone({ from: 210, to: 130, seconds: 0.12, volume: 0.28 }, nextStep, music);
      }
      if (level > 1 ? beat % 2 === 0 : beat % 4 === 2) {
        burst(
          {
            type: "highpass",
            from: 8000,
            to: 7000,
            seconds: 0.05,
            volume: beat % 4 === 2 ? 0.2 : 0.09,
          },
          nextStep,
          music,
        );
      }
      const bass = chord[0] - (beat % 4 === 3 ? 0 : 12);
      if (beat % 2 === 0 || level > 2) {
        tone(
          {
            type: "sawtooth",
            from: note(bass),
            seconds: length * 1.7,
            volume: 0.3,
            cutoff: 500 + level * 130,
          },
          nextStep,
          music,
        );
      }
      if (beat === 0) {
        for (const pitch of chord.slice(1)) {
          tone(
            {
              type: "sawtooth",
              from: note(pitch),
              seconds: length * 15,
              volume: 0.055,
              attack: 0.25,
              cutoff: 1300,
            },
            nextStep,
            music,
          );
        }
      }
      if (level > 1 && step % 128 >= 32) {
        const pitch = lead[step % 32];
        if (pitch)
          tone(
            {
              type: "square",
              from: note(pitch),
              seconds: length * 2.6,
              volume: 0.055,
              cutoff: 2600,
            },
            nextStep,
            music,
          );
      }
      if (level > 3) {
        tone(
          { from: note(chord[1 + (step % 3)] + 24), seconds: length * 0.9, volume: 0.05 },
          nextStep,
          music,
        );
      }
      step += 1;
      nextStep += length;
    }
  };
  const timer = setInterval(schedule, 40);

  return {
    /** @param speed metres a second */
    drive(speed: number, boosting: boolean, wet: number, running: boolean) {
      // Six gears: the revs climb, then drop back at every change.
      const gears = [0, 9, 18, 28, 39, 52, 90];
      const gear = Math.max(0, gears.findIndex((top) => speed < top) - 1);
      const climb = (speed - gears[gear]) / (gears[gear + 1] - gears[gear]);
      const pitch = (58 + climb * 62 + gear * 7) * (boosting ? 1.16 : 1);
      for (const { oscillator, ratio } of oscillators)
        ramp(oscillator.frequency, pitch * ratio, 0.05);
      ramp(muffler.frequency, 240 + climb * 700 + (boosting ? 900 : 0));
      ramp(motor.gain, running ? 0.15 + (boosting ? 0.06 : 0) : 0, 0.12);
      ramp(windFilter.frequency, 300 + speed * 14);
      ramp(windGain.gain, running ? Math.min(0.24, (speed / 70) ** 2 * 0.24) : 0, 0.15);
      ramp(rainGain.gain, wet * 0.06, 0.6);
    },
    pass(side: number, close: boolean) {
      burst({
        from: 500,
        to: 1900,
        seconds: 0.34,
        volume: close ? 0.55 : 0.3,
        pan: side * 0.8,
        attack: 0.1,
      });
      if (close) tone({ from: 880, to: 1320, seconds: 0.18, volume: 0.13 });
    },
    horn(side: number) {
      const at = context.currentTime;
      for (const pitch of [392, 494])
        tone(
          {
            type: "square",
            from: pitch,
            to: pitch * 0.86,
            seconds: 0.7,
            volume: 0.05,
            cutoff: 1500,
            attack: 0.03,
          },
          at,
        );
      burst({ from: 700, to: 300, seconds: 0.3, volume: 0.05, pan: side });
    },
    boost() {
      burst({ from: 300, to: 3200, seconds: 0.7, volume: 0.42, attack: 0.18 });
    },
    empty() {
      tone({ type: "square", from: 170, to: 120, seconds: 0.13, volume: 0.09 });
    },
    level() {
      const at = context.currentTime;
      [69, 72, 76, 81].forEach((pitch, index) =>
        tone(
          { type: "square", from: note(pitch), seconds: 0.24, volume: 0.1, cutoff: 3000 },
          at + index * 0.085,
        ),
      );
    },
    cone() {
      burst({ type: "lowpass", from: 900, to: 160, seconds: 0.16, volume: 0.7 });
      tone({ from: 240, to: 90, seconds: 0.14, volume: 0.35 });
    },
    scrape() {
      burst({ type: "highpass", from: 2400, to: 1700, seconds: 0.2, volume: 0.16 });
    },
    crash() {
      burst({ type: "lowpass", from: 2600, to: 60, seconds: 1.5, volume: 1 });
      burst({ type: "highpass", from: 5200, to: 2600, seconds: 0.8, volume: 0.36 });
      tone({ type: "sine", from: 110, to: 28, seconds: 1.1, volume: 0.9 });
      const at = context.currentTime;
      for (let i = 0; i < 9; i++) {
        tone(
          { from: 1800 + Math.random() * 3600, seconds: 0.12, volume: 0.05 },
          at + 0.15 + Math.random() * 0.9,
        );
      }
    },
    thunder() {
      const at = context.currentTime + 0.25 + Math.random() * 0.8;
      burst({ type: "lowpass", from: 420, to: 45, seconds: 2.6, volume: 0.5, attack: 0.08 }, at);
    },
    setMusic(on: boolean, newLevel = level) {
      musicOn = on;
      level = newLevel;
    },
    restartMusic() {
      step = 0;
      nextStep = 0;
    },
    /** Everything sounds far away for a moment after a crash. */
    duck(on: boolean) {
      ramp(music.gain, on ? 0.12 : 0.5, 0.3);
    },
    setVolume(volume: number) {
      ramp(master.gain, volume, 0.05);
    },
    pause: () => void context.suspend(),
    resume: () => void context.resume(),
    destroy() {
      clearInterval(timer);
      void context.close();
    },
  };
}

export type Sound = ReturnType<typeof createSound>;
