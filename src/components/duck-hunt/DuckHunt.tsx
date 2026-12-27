"use client";

import { Teko } from "next/font/google";
import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import styles from "./DuckHunt.module.scss";
import gameBuild from "./build.json";
import { type Controls, createControls } from "./controls";
import { type GameBuild, type UnityGame, loadGame, quitGame } from "./loadGame";

/** The typeface of the game's own score display. */
const teko = Teko({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--hud",
  display: "swap",
});

const build: GameBuild = gameBuild;
const downloadSize = `${Math.round(build.bytes / 1024 / 1024)} MB`;

/** In the same order as the presets on the WeatherController in Unity. */
const weathers = ["Sunset", "Day", "Night", "Storm"];

type Phase = "poster" | "loading" | "failed" | "menu" | "playing" | "paused" | "over";
type Weapon = "shotgun" | "bow";

type Result = {
  score: number;
  best: number;
  newBest: boolean;
  ducks: number;
  shots: number;
  escaped: number;
  streak: number;
  weapon: Weapon;
};

type GameEvent =
  | { type: "ready"; best: number; weather: number }
  | ({ type: "over" } & Result)
  | { type: "weather"; index: number }
  | { type: "speed"; fps: number; step: number }
  | { type: "paused" | "resumed" | "menu" };

type Settings = { mouseSpeed: number; volume: number; aimHelp: boolean; weather: number };

const defaultSettings: Settings = { mouseSpeed: 1, volume: 0.8, aimHelp: true, weather: 0 };
const SETTINGS_KEY = "duck-hunt-settings";

function readSettings(): Settings {
  try {
    return { ...defaultSettings, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}") };
  } catch {
    return defaultSettings;
  }
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export function DuckHunt() {
  const [phase, setPhase] = useState<Phase>("poster");
  const [progress, setProgress] = useState(0);
  const [problem, setProblem] = useState("");
  const [settings, setSettings] = useState(defaultSettings);
  const [best, setBest] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  /** Buttons wait a moment after a round, so a last shot can't press one. */
  const [settled, setSettled] = useState(true);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<UnityGame | null>(null);
  const controlsRef = useRef<Controls | null>(null);
  const loadingRef = useRef<AbortController | null>(null);
  const weaponRef = useRef<Weapon>("shotgun");

  const tell = useCallback((method: string, value?: string | number) => {
    gameRef.current?.SendMessage("PcPlayer", method, value);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else stageRef.current?.requestFullscreen().catch(() => {});
  }, []);

  // Stop everything when the visitor leaves the page (a layout effect, so the canvas is still there).
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      loadingRef.current?.abort();
      controlsRef.current?.destroy();
      if (gameRef.current && canvas) quitGame(gameRef.current, canvas);
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    setSettings(readSettings());
    const onFullscreenChange = () => setFullscreen(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onFullscreenChange);

    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const onGameEvent = (event: Event) => {
      const detail = (event as CustomEvent<GameEvent>).detail;
      if (detail.type === "over") {
        controlsRef.current?.stop();
        setResult(detail);
        setBest(detail.best);
        setPhase("over");
      } else if (detail.type === "menu") {
        setPhase("menu");
      } else if (detail.type === "weather") {
        setSettings((current) => ({ ...current, weather: detail.index }));
      } else if (detail.type === "speed" && stageRef.current) {
        stageRef.current.dataset.fps = String(detail.fps);
      }
    };
    window.addEventListener("duckhunt", onGameEvent);
    return () => window.removeEventListener("duckhunt", onGameEvent);
  }, []);

  // Settings go to the game as soon as they change, and are remembered in this browser.
  useEffect(() => {
    if (phase === "poster" || phase === "loading" || phase === "failed") return;
    tell("SetSensitivity", settings.mouseSpeed);
    tell("SetVolume", settings.volume);
    tell("SetAimHelp", settings.aimHelp ? 1 : 0);
    tell("SetWeather", settings.weather);
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Private windows can refuse to store things. The settings still work until the page closes.
    }
  }, [settings, phase, tell]);

  useEffect(() => {
    if (phase !== "paused" && phase !== "over") return;
    panelRef.current?.focus({ preventScroll: true });
    setSettled(false);
    const timer = setTimeout(() => setSettled(true), phase === "over" ? 800 : 250);
    return () => clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (!showHint) return;
    const timer = setTimeout(() => setShowHint(false), 9000);
    return () => clearTimeout(timer);
  }, [showHint]);

  const load = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setPhase("loading");
    setProgress(0);
    const loading = new AbortController();
    loadingRef.current = loading;

    try {
      if (!document.createElement("canvas").getContext("webgl2")) {
        throw new Error("This browser can't show 3D graphics (WebGL 2 is off or missing).");
      }
      const ready = new Promise<Extract<GameEvent, { type: "ready" }>>((resolve) => {
        const onReady = (event: Event) => {
          const detail = (event as CustomEvent<GameEvent>).detail;
          if (detail.type === "ready") resolve(detail);
        };
        window.addEventListener("duckhunt", onReady, { signal: loading.signal });
      });
      const game = await loadGame(canvas, build, loading.signal, setProgress);
      if (loading.signal.aborted) {
        quitGame(game, canvas);
        return;
      }
      gameRef.current = game;
      controlsRef.current = createControls({
        canvas,
        onPause: () => {
          gameRef.current?.SendMessage("PcPlayer", "PauseRound");
          setPhase((current) => (current === "playing" ? "paused" : current));
        },
        onFullscreen: toggleFullscreen,
      });
      const { best: savedBest } = await ready;
      setBest(savedBest);
      setPhase("menu");
    } catch (error) {
      if (loading.signal.aborted) return;
      console.error(error);
      setProblem(error instanceof Error ? error.message : "Something went wrong.");
      setPhase("failed");
    }
  };

  const play = (weapon: Weapon) => {
    weaponRef.current = weapon;
    stageRef.current?.scrollIntoView({ block: "nearest" });
    setShowHint(true);
    setPhase("playing");
    controlsRef.current?.start();
    tell("StartRound", weapon);
  };

  const resume = () => {
    setPhase("playing");
    controlsRef.current?.start();
    tell("ResumeRound");
  };

  const change = (changes: Partial<Settings>) =>
    setSettings((current) => ({ ...current, ...changes }));

  const optionsPanel = (
    <Options settings={settings} onChange={change} withWeather={phase === "menu"} />
  );
  const running = phase !== "poster" && phase !== "loading" && phase !== "failed";

  return (
    <div ref={stageRef} className={`${styles.stage} ${teko.variable}`} data-phase={phase}>
      <canvas ref={canvasRef} className={styles.canvas} tabIndex={-1} aria-label="Duck Hunt" />
      {!running && (
        <Image
          src="/images/projects/duck-hunt/cover.jpg"
          alt=""
          fill
          priority
          sizes="(max-width: 1400px) 100vw, 1400px"
          className={styles.poster}
        />
      )}

      {phase !== "playing" && (
        <div className={styles.overlay}>
          <div className={styles.panel} ref={panelRef} tabIndex={-1}>
            {phase === "poster" && (
              <>
                <h1 className={styles.title}>Duck Hunt</h1>
                <p className={styles.lead}>
                  My VR game, made playable with a mouse. Point at a duck and click.
                </p>
                <div className={styles.onComputer}>
                  <button type="button" className={styles.primary} onClick={load}>
                    Play
                  </button>
                  <p className={styles.note}>{downloadSize} download. Sound on is best.</p>
                </div>
                <p className={styles.onPhone}>
                  You need a mouse for this one. Open this page on a computer to play.
                </p>
              </>
            )}

            {phase === "loading" && (
              <>
                <h1 className={styles.title}>Duck Hunt</h1>
                <p className={styles.lead} id="loading-label">
                  {progress < 0.85 ? "Downloading the meadow" : "Waking up the ducks"}
                </p>
                <progress
                  className={styles.progress}
                  value={progress}
                  max={1}
                  aria-labelledby="loading-label"
                />
              </>
            )}

            {phase === "failed" && (
              <>
                <h1 className={styles.title}>It didn't load</h1>
                <p className={styles.lead}>{problem}</p>
                <button type="button" className={styles.primary} onClick={load}>
                  Try again
                </button>
              </>
            )}

            {phase === "menu" && (
              <>
                <h1 className={styles.title}>Duck Hunt</h1>
                {best > 0 && <p className={styles.lead}>Your best: {best}</p>}
                <div className={styles.weapons}>
                  <WeaponButton
                    name="Shotgun"
                    hint="Click to shoot"
                    onClick={() => play("shotgun")}
                  />
                  <WeaponButton
                    name="Bow"
                    hint="Hold to draw, let go to shoot"
                    onClick={() => play("bow")}
                  />
                </div>
                {optionsPanel}
              </>
            )}

            {phase === "paused" && (
              <>
                <h2 className={styles.title}>Paused</h2>
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={resume}
                    disabled={!settled}
                  >
                    Keep playing
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => tell("QuitRound")}
                    disabled={!settled}
                  >
                    End round
                  </button>
                </div>
                {optionsPanel}
              </>
            )}

            {phase === "over" && result && (
              <>
                <h2 className={styles.title}>{plural(result.score, "point")}</h2>
                <p className={styles.lead}>
                  {result.newBest ? "That's your new best." : `Your best is ${result.best}.`}
                </p>
                <ul className={styles.stats}>
                  <li>{plural(result.ducks, "duck")}</li>
                  <li>{plural(result.shots, "shot")}</li>
                  <li>{result.escaped} got away</li>
                  {result.streak > 1 && <li>{result.streak} in a row</li>}
                </ul>
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => play(weaponRef.current)}
                    disabled={!settled}
                  >
                    Play again
                  </button>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => setPhase("menu")}
                    disabled={!settled}
                  >
                    Change weapon
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {phase === "playing" && showHint && (
        <p className={styles.hint}>
          <kbd>Right click</kbd> zoom <kbd>W A S D</kbd> walk <kbd>E</kbd> weather <kbd>Esc</kbd>{" "}
          pause
        </p>
      )}

      {running && phase !== "playing" && (
        <button type="button" className={styles.corner} onClick={toggleFullscreen}>
          {fullscreen ? "Exit full screen" : "Full screen"}
        </button>
      )}
    </div>
  );
}

function WeaponButton({
  name,
  hint,
  onClick,
}: { name: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.weapon} onClick={onClick}>
      <span className={styles.weaponName}>{name}</span>
      <span className={styles.weaponHint}>{hint}</span>
    </button>
  );
}

function Options({
  settings,
  onChange,
  withWeather,
}: {
  settings: Settings;
  onChange: (changes: Partial<Settings>) => void;
  withWeather: boolean;
}) {
  const sliders: { label: string; key: "mouseSpeed" | "volume"; min: number; max: number }[] = [
    { label: "Mouse speed", key: "mouseSpeed", min: 0.2, max: 3 },
    { label: "Volume", key: "volume", min: 0, max: 1 },
  ];

  return (
    <div className={styles.options}>
      {withWeather && (
        <fieldset className={styles.weather}>
          <legend>Weather</legend>
          {weathers.map((name, index) => (
            <label key={name}>
              <input
                type="radio"
                name="weather"
                checked={settings.weather === index}
                onChange={() => onChange({ weather: index })}
              />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {sliders.map(({ label, key, min, max }) => (
        <label key={key} className={styles.slider}>
          <span>{label}</span>
          <input
            type="range"
            min={min}
            max={max}
            step={0.05}
            value={settings[key]}
            onChange={(event) => onChange({ [key]: event.target.valueAsNumber })}
          />
        </label>
      ))}
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={settings.aimHelp}
          onChange={(event) => onChange({ aimHelp: event.target.checked })}
        />
        <span>Aim help</span>
      </label>
    </div>
  );
}
