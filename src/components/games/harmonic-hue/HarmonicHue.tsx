"use client";

import {
  Bungee,
  Chango,
  Lobster,
  Monoton,
  Orbitron,
  Righteous,
  Shrikhand,
  Syne,
} from "next/font/google";
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { readSaved, useStage, writeSaved } from "../useStage";
import styles from "./HarmonicHue.module.scss";
import { type EraName, type Result, eras, getResult, questions } from "./data";
import type { Particles } from "./particles";
import type { Letter, Shape, ShapeName } from "./shapes";
import type { Sounds } from "./sounds";

const righteous = Righteous({ subsets: ["latin"], weight: "400", display: "swap" });
const shrikhand = Shrikhand({ subsets: ["latin"], weight: "400", preload: false });
const chango = Chango({ subsets: ["latin"], weight: "400", preload: false });
const monoton = Monoton({ subsets: ["latin"], weight: "400", preload: false });
const bungee = Bungee({ subsets: ["latin"], weight: "400", preload: false });
const orbitron = Orbitron({ subsets: ["latin"], weight: "900", preload: false });
const lobster = Lobster({ subsets: ["latin"], weight: "400", preload: false });
const syne = Syne({ subsets: ["latin"], weight: "800", preload: false });

/** Every decade gets a typeface that could have been on its record sleeves. */
const eraFonts: Record<EraName, string> = {
  "1960s": shrikhand.style.fontFamily,
  "1970s": chango.style.fontFamily,
  "1980s": monoton.style.fontFamily,
  "1990s": bungee.style.fontFamily,
  "2000s": orbitron.style.fontFamily,
  "2010s": lobster.style.fontFamily,
  "2020s": syne.style.fontFamily,
};

const titleFonts = [shrikhand, chango, bungee, lobster, orbitron].map(
  (font) => font.style.fontFamily,
);
/** The title's letters keep the colours they had in the original. */
const titleColors = [
  "#daa053",
  "#2f9c7c",
  "#ff2d2d",
  "#5b93c4",
  "#b59148",
  "#ed62d2",
  "#ffffff",
  "#daa053",
  "#2f9c7c",
  "#ff2d2d",
  "#5b93c4",
];

function titleLetters(): Letter[][] {
  let index = 0;
  return ["HARMONIC", "HUE"].map((word) =>
    [...word].map((text) => {
      const letter = {
        text,
        font: titleFonts[(index * 3) % titleFonts.length],
        color: titleColors[index % titleColors.length],
      };
      index += 1;
      return letter;
    }),
  );
}

type Engine = {
  particles: Particles;
  getShape: (name: ShapeName) => Shape;
  getWords: (lines: Letter[][], size: number) => Shape;
  getPortrait: (rings: { color: string; value: number }[]) => Shape;
};

type Phase = "title" | "quiz" | "result";

export function HarmonicHue() {
  const [phase, setPhase] = useState<Phase>("title");
  const [problem, setProblem] = useState("");
  const [answers, setAnswers] = useState<number[]>([]);
  const [previewed, setPreviewed] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [volume, setVolume] = useState(0.8);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const soundsRef = useRef<Sounds | null>(null);
  const showRef = useRef<() => void>(() => {});
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { stageRef, fullscreen, toggleFullscreen } = useStage(() => {
    void soundsRef.current?.play(null);
    setPreviewed(null);
  });

  const question = questions[answers.length];

  // What the particles show follows from where the visitor is.
  showRef.current = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const { particles, getShape, getWords, getPortrait } = engine;
    const { clientWidth: width = 1200, clientHeight: height = 700 } = stageRef.current ?? {};
    const wide = width > 800;
    /** How far up the middle of a tall screen something goes, from 0 to 1 at the top */
    const up = (share: number) => share * 0.384 * Math.max(9.6, (12 * height) / width);

    if (phase === "title") {
      particles.show(getWords(titleLetters(), 11.4));
      particles.place(0, wide ? 0.75 : up(0.28), wide ? 0.86 : 0.76);
      particles.setHue("#5a4a9c", "#a03a6a", 0.6);
    } else if (phase === "quiz" && question) {
      const option = previewed === null ? null : question.options[previewed];
      particles.show(getShape(option?.shape ?? question.shape));
      particles.place(0, wide ? 0.06 : up(0.24), wide ? 0.78 : 0.72);
      if (option) particles.setHue(option.color, option.color, option.value === 0 ? 0.55 : 1);
      else particles.setHue("#454a6e", "#3a3050", 0.5);
    } else if (phase === "result" && result) {
      const { era } = result.matches[0];
      particles.show(getPortrait(answers.map((answer, index) => questions[index].options[answer])));
      particles.place(wide ? 2.7 : 0, wide ? 0 : up(0.5), wide ? 0.92 : 0.7);
      particles.setHue(result.hue, era.colors[1], 1.1);
    }
  };

  useEffect(() => {
    let stopped = false;
    setVolume(readSaved("harmonic-hue-volume", 0.8));
    (async () => {
      try {
        const [{ createParticles }, { getShape, getWords, getPortrait }] = await Promise.all([
          import("./particles"),
          import("./shapes"),
          ...titleFonts.map((font) => document.fonts.load(`40px ${font}`).catch(() => [])),
        ]);
        if (stopped || !canvasRef.current) return;
        engineRef.current = {
          particles: createParticles(canvasRef.current),
          getShape,
          getWords,
          getPortrait,
        };
        showRef.current();
      } catch (error) {
        console.error(error);
        if (!stopped)
          setProblem("This browser can't show 3D graphics (WebGL 2 is off or missing).");
      }
    })();
    return () => {
      stopped = true;
    };
  }, []);

  // A layout effect, so the canvas is still there when everything is put away.
  useLayoutEffect(
    () => () => {
      engineRef.current?.particles.destroy();
      engineRef.current = null;
      soundsRef.current?.destroy();
      soundsRef.current = null;
    },
    [],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: these are the reasons to change the picture
  useEffect(() => {
    showRef.current();
  }, [phase, answers.length, previewed, result]);

  useEffect(() => {
    soundsRef.current?.setVolume(volume);
  }, [volume]);

  // Get the next question's tracks ready while the visitor is still on this one.
  useEffect(() => {
    if (phase !== "quiz") return;
    for (const upcoming of [questions[answers.length], questions[answers.length + 1]]) {
      soundsRef.current?.preload(upcoming?.options.map((option) => option.sound) ?? []);
    }
  }, [phase, answers.length]);

  const start = async () => {
    if (!soundsRef.current) {
      const { createSounds } = await import("./sounds");
      const sounds = createSounds();
      sounds.setVolume(volume);
      soundsRef.current = sounds;
      engineRef.current?.particles.listen(sounds.measure);
    }
    soundsRef.current.resume();
    void soundsRef.current.play(null);
    setAnswers([]);
    setPreviewed(null);
    setResult(null);
    setPhase("quiz");
    stageRef.current?.scrollIntoView({ block: "nearest" });
  };

  const preview = useCallback(
    (index: number | null) => {
      setPreviewed(index);
      const option = index === null ? null : question?.options[index];
      void soundsRef.current?.play(option?.sound ?? null, option?.volume);
    },
    [question],
  );

  const choose = useCallback(
    (index: number) => {
      const next = [...answers, index];
      setPreviewed(null);
      setAnswers(next);
      if (next.length < questions.length) {
        void soundsRef.current?.play(null);
        return;
      }
      const found = getResult(next);
      setResult(found);
      setPhase("result");
      void soundsRef.current?.play(null);
    },
    [answers],
  );

  const back = useCallback(() => {
    preview(null);
    if (answers.length === 0) setPhase("title");
    else setAnswers(answers.slice(0, -1));
  }, [answers, preview]);

  useEffect(() => {
    if (phase !== "quiz" || !question) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement) return;
      const number = Number(event.key);
      const count = question.options.length;
      if (number >= 1 && number <= count) {
        // The first press plays an answer, the second picks it.
        if (previewed === number - 1) choose(number - 1);
        else preview(number - 1);
      } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        const step = event.key === "ArrowRight" ? 1 : -1;
        const from = previewed ?? (step > 0 ? -1 : count);
        event.preventDefault();
        preview((from + step + count) % count);
      } else if (event.key === "Enter" && previewed !== null) {
        event.preventDefault();
        choose(previewed);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        back();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, question, previewed, choose, preview, back]);

  // Screen readers and the keyboard follow along when the screen changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new question is a new screen
  useEffect(() => {
    if (phase !== "title") headingRef.current?.focus({ preventScroll: true });
  }, [phase, answers.length]);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    engineRef.current?.particles.point(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
  };

  const savePicture = async () => {
    if (!result) return;
    const { savePoster } = await import("./poster");
    const era = eraFonts[result.matches[0].era.name];
    await document.fonts.load(`40px ${era}`);
    savePoster(result, answers, { era, text: righteous.style.fontFamily });
  };

  const best = result?.matches[0].era;

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-phase={phase}
      style={{ "--hud": righteous.style.fontFamily, "--hue": result?.hue } as CSSProperties}
      onPointerMove={onPointerMove}
      onPointerLeave={() => engineRef.current?.particles.leave()}
    >
      <canvas ref={canvasRef} className={styles.canvas} aria-label="Points of light" />

      {phase === "title" && (
        <div className={styles.title}>
          <h1 className={styles.hiddenTitle}>Harmonic Hue</h1>
          <p>
            Listen to our original tracks, choose the ones you like, and find out which decade your
            taste comes from.
          </p>
          {problem ? (
            <p role="alert">{problem}</p>
          ) : (
            <button type="button" className={styles.primary} onClick={start}>
              Start listening
            </button>
          )}
          <p className={styles.note}>Nine questions. Turn your sound on.</p>
        </div>
      )}

      {phase === "quiz" && question && (
        <>
          <div className={styles.top}>
            <button type="button" className={styles.quiet} onClick={back}>
              Back
            </button>
            <ol className={styles.progress} aria-hidden="true">
              {questions.map((item, index) => (
                <li
                  key={item.name}
                  data-current={index === answers.length}
                  style={
                    index < answers.length
                      ? { background: item.options[answers[index]].color }
                      : undefined
                  }
                />
              ))}
            </ol>
          </div>
          <div className={styles.question} key={question.name}>
            <h2 ref={headingRef} tabIndex={-1}>
              <span className={styles.srOnly}>
                Question {answers.length + 1} of {questions.length}.{" "}
              </span>
              {question.text}
            </h2>
          </div>
          <div className={styles.options} data-count={question.options.length} key={question.text}>
            {question.options.map((option, index) => (
              <OptionButton
                key={option.label}
                label={option.label}
                color={option.color}
                number={index + 1}
                active={previewed === index}
                onPreview={() => preview(index)}
                onLeave={() => preview(null)}
                onChoose={() => choose(index)}
              />
            ))}
          </div>
        </>
      )}

      {phase === "result" && result && best && (
        <div className={styles.result}>
          <p className={styles.eyebrow}>Your music comes from the</p>
          <h2 ref={headingRef} tabIndex={-1} style={{ fontFamily: eraFonts[best.name] }}>
            {best.name}
          </h2>
          <p className={styles.line}>
            {result.undecided
              ? "You answered neutral to everything, so all seven decades tie. This one is a guess."
              : best.line}
          </p>
          <p className={styles.hue}>
            <span className={styles.swatch} />
            <span>
              Your hue is <strong>{result.hue.toUpperCase()}</strong>, mixed from your nine answers.
            </span>
          </p>

          <div className={styles.columns}>
            <section>
              <h3>How close you are</h3>
              <ul className={styles.matches}>
                {eras.map((era) => {
                  const percent = result.matches.find((match) => match.era === era)?.percent ?? 0;
                  return (
                    <li key={era.name} data-best={era === best}>
                      <span>{era.name}</span>
                      <span className={styles.track}>
                        <span style={{ width: `${percent}%` }} />
                      </span>
                      <span>{percent}%</span>
                    </li>
                  );
                })}
              </ul>
            </section>
            <section>
              <h3>Hits to start with</h3>
              <ul className={styles.songs}>
                {best.songs.map((song) => (
                  <li key={song.title}>
                    <strong>{song.title}</strong> {song.artist}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={savePicture}>
              Save my poster
            </button>
            <button
              type="button"
              className={styles.secondary}
              onClick={async () => (await import("./poster")).saveSongs()}
            >
              Save all the songs
            </button>
            <button type="button" className={styles.secondary} onClick={start}>
              Start again
            </button>
          </div>

          <section className={styles.replay}>
            <h3>Hear your answers again</h3>
            <div>
              {answers.map((answer, index) => {
                const option = questions[index].options[answer];
                return option.sound ? (
                  <button
                    key={questions[index].name}
                    type="button"
                    style={{ "--color": option.color } as CSSProperties}
                    aria-pressed={previewed === index}
                    onClick={() => {
                      const playing = previewed === index;
                      setPreviewed(playing ? null : index);
                      void soundsRef.current?.play(
                        playing ? null : (option.sound ?? null),
                        option.volume,
                      );
                    }}
                  >
                    {option.label}
                  </button>
                ) : null;
              })}
            </div>
          </section>
        </div>
      )}

      <div className={styles.corner}>
        <label className={styles.volume}>
          <span>Volume</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(event) => {
              setVolume(event.target.valueAsNumber);
              writeSaved("harmonic-hue-volume", event.target.valueAsNumber);
            }}
          />
        </label>
        <button type="button" className={styles.quiet} onClick={toggleFullscreen}>
          {fullscreen ? "Exit full screen" : "Full screen"}
        </button>
      </div>
    </div>
  );
}

const moved = (event: PointerEvent) => event.movementX !== 0 || event.movementY !== 0;

function OptionButton({
  label,
  color,
  number,
  active,
  onPreview,
  onLeave,
  onChoose,
}: {
  label: string;
  color: string;
  number: number;
  active: boolean;
  onPreview: () => void;
  onLeave: () => void;
  onChoose: () => void;
}) {
  const touched = useRef(false);

  return (
    <button
      type="button"
      className={styles.option}
      style={{ "--color": color } as CSSProperties}
      data-active={active}
      onPointerDown={(event) => {
        touched.current = event.pointerType !== "mouse";
      }}
      // Browsers also send these when a button appears under a mouse that isn't moving, which would
      // override someone playing with the keyboard.
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && moved(event) && !active) onPreview();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse" && moved(event)) onLeave();
      }}
      onClick={() => {
        // There's no pointing without pressing on a touch screen, so the first tap plays it.
        if (touched.current && !active) onPreview();
        else onChoose();
      }}
    >
      <span className={styles.number} aria-hidden="true">
        {number}
      </span>
      <span>{label}</span>
      <span className={styles.confirm}>{active ? "Choose this" : "Listen"}</span>
    </button>
  );
}
