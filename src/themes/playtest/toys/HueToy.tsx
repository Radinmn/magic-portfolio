"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { ToyFrame } from "./ToyFrame";
import styles from "./toys.module.scss";
import { type Painter, pointIn, useCanvasToy } from "./useCanvasToy";

/** The project's own logo, one note per letter. Offsets are semitones on a pentatonic scale. */
const keys = [
  { letter: "H", color: "#e9a95a", stretch: 90, note: 0 },
  { letter: "A", color: "#38b48b", stretch: 120, note: 2 },
  { letter: "R", color: "#ff3b3f", stretch: 80, note: 4 },
  { letter: "M", color: "#5b9be0", stretch: 110, note: 7 },
  { letter: "O", color: "#f2d06b", stretch: 140, note: 9 },
  { letter: "N", color: "#f07be6", stretch: 85, note: 12 },
  { letter: "I", color: "#ffffff", stretch: 100, note: 14 },
  { letter: "C", color: "#f0b04f", stretch: 125, note: 16 },
  { letter: "H", color: "#37c6a0", stretch: 95, note: 19 },
  { letter: "U", color: "#ff5a4d", stretch: 115, note: 21 },
  { letter: "E", color: "#6fa8ee", stretch: 75, note: 24 },
];

/** The logo is two words, so it never breaks in the middle of one */
const words = [keys.slice(0, 8), keys.slice(8)];

const BASE_FREQUENCY = 220;
const MAX_NOTES = 32;
const LONGEST_GAP = 900;

type Bloom = { x: number; y: number; color: string; age: number; turn: number };

function createSky() {
  let width = 0;
  let height = 0;
  let time = 0;
  let blooms: Bloom[] = [];
  let stars: { x: number; y: number; size: number; phase: number }[] = [];

  const painter: Painter = {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      stars = Array.from({ length: Math.round((width * height) / 4200) }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.6 + Math.random() * 1.5,
        phase: Math.random() * 6,
      }));
    },
    frame(ctx, dt) {
      time += dt;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#0b0a12";
      ctx.fillRect(0, 0, width, height);

      for (const [x, y, color] of [
        [0.25, 0.3, "rgba(72, 58, 150, 0.42)"],
        [0.75, 0.65, "rgba(120, 48, 120, 0.36)"],
      ] as const) {
        const reach = Math.max(width, height) * 0.6;
        const cloud = ctx.createRadialGradient(
          x * width,
          y * height,
          0,
          x * width,
          y * height,
          reach,
        );
        cloud.addColorStop(0, color);
        cloud.addColorStop(1, "rgba(11, 10, 18, 0)");
        ctx.fillStyle = cloud;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.fillStyle = "#e9e4ff";
      for (const star of stars) {
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(time * 1.4 + star.phase);
        ctx.fillRect(star.x, star.y, star.size, star.size);
      }

      ctx.globalCompositeOperation = "lighter";
      for (const bloom of blooms) {
        bloom.age += dt / 2.2;
        const open = 1 - (1 - Math.min(bloom.age, 1)) ** 3;
        const reach = Math.min(width, height) * 0.62 * open;
        ctx.save();
        ctx.translate(bloom.x, bloom.y);
        ctx.rotate(bloom.turn + open * 0.9);
        ctx.fillStyle = bloom.color;
        for (let ring = 0; ring < 3; ring++) {
          ctx.globalAlpha = Math.max(0, (1 - bloom.age) * (0.34 - ring * 0.08));
          const distance = reach * (0.35 + ring * 0.32);
          for (let i = 0; i < 12; i++) {
            ctx.rotate(Math.PI / 6);
            ctx.beginPath();
            ctx.ellipse(distance, 0, reach * 0.15, reach * 0.05, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.rotate(Math.PI / 12);
        }
        ctx.restore();
      }
      blooms = blooms.filter((bloom) => bloom.age < 1);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    },
  };

  return {
    painter,
    bloom(x: number, y: number, color: string) {
      blooms.push({ x, y, color, age: 0, turn: Math.random() * 3 });
      if (blooms.length > 12) blooms.shift();
    },
  };
}

function middleOf(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { clientX: left + width / 2, clientY: top + height / 2 };
}

export function HueToy() {
  const skyRef = useRef<ReturnType<typeof createSky> | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const timersRef = useRef<number[]>([]);
  const melodyRef = useRef<{ key: number; at: number }[]>([]);
  const [noteCount, setNoteCount] = useState(0);
  const [replaying, setReplaying] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  const { canvasRef, paused, togglePaused, wake } = useCanvasToy(() => {
    skyRef.current = createSky();
    return skyRef.current.painter;
  });

  useEffect(
    () => () => {
      for (const timer of timersRef.current) window.clearTimeout(timer);
      audioRef.current?.close().catch(() => {});
      audioRef.current = null;
    },
    [],
  );

  const sound = (index: number) => {
    audioRef.current ??= new AudioContext();
    const audio = audioRef.current;
    if (audio.state === "suspended") audio.resume().catch(() => {});

    const now = audio.currentTime;
    const frequency = BASE_FREQUENCY * 2 ** (keys[index].note / 12);
    for (const [type, multiple, volume] of [
      ["triangle", 1, 0.16],
      ["sine", 2, 0.05],
    ] as const) {
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      tone.type = type;
      tone.frequency.value = frequency * multiple;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      tone.connect(gain).connect(audio.destination);
      tone.start(now);
      tone.stop(now + 1.35);
    }
  };

  const strike = (index: number) => {
    wake();
    sound(index);
    const button = buttonsRef.current[index];
    if (button) {
      const { x, y } = pointIn(middleOf(button), button.closest("[role=group]") ?? button);
      skyRef.current?.bloom(x, y, keys[index].color);
    }
  };

  const play = (index: number) => {
    strike(index);
    if (replaying) return;
    melodyRef.current = [...melodyRef.current, { key: index, at: performance.now() }].slice(
      -MAX_NOTES,
    );
    setNoteCount(melodyRef.current.length);
  };

  const replay = () => {
    if (replaying || !melodyRef.current.length) return;
    setReplaying(true);

    let wait = 0;
    const melody = melodyRef.current;
    timersRef.current = melody.map((entry, index) => {
      if (index) wait += Math.min(entry.at - melody[index - 1].at, LONGEST_GAP);
      return window.setTimeout(() => {
        strike(entry.key);
        setLit(entry.key);
      }, wait);
    });
    timersRef.current.push(
      window.setTimeout(() => {
        setReplaying(false);
        setLit(null);
      }, wait + 400),
    );
  };

  return (
    <ToyFrame
      hint="Play the letters (with sound)"
      score={noteCount ? `${noteCount} ${noteCount === 1 ? "note" : "notes"} played` : ""}
      paused={paused}
      onTogglePaused={togglePaused}
      actions={
        <button
          type="button"
          className={styles.control}
          onClick={replay}
          disabled={!noteCount || replaying}
        >
          Play it back
        </button>
      }
    >
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: this canvas is a picture and cannot be focused */}
      <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
      {/* biome-ignore lint/a11y/useSemanticElements: these are keys to play, not form fields */}
      <div className={styles.keys} role="group" aria-label="Harmonic Hue keyboard">
        {words.map((word, wordIndex) => (
          <div key={word.length} className={styles.word}>
            {word.map((key, letterIndex) => {
              const index = wordIndex ? words[0].length + letterIndex : letterIndex;
              return (
                <button
                  key={key.note}
                  ref={(element) => {
                    buttonsRef.current[index] = element;
                  }}
                  type="button"
                  className={styles.key}
                  data-on={lit === index}
                  style={{ "--key": key.color, "--stretch": `${key.stretch}%` } as CSSProperties}
                  aria-label={`${key.letter}, note ${index + 1} of ${keys.length}`}
                  onClick={() => play(index)}
                >
                  {key.letter}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </ToyFrame>
  );
}
