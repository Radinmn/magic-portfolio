"use client";

import { Overpass } from "next/font/google";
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
import styles from "./TragicTraffic.module.scss";
import type { Engine, Hud, Summary, View } from "./engine";
import type { Sound } from "./sound";

/** The open version of the lettering on North American road signs. */
const overpass = Overpass({
  subsets: ["latin"],
  weight: ["600", "800", "900"],
  style: ["normal", "italic"],
  display: "swap",
});

const viewNames: Record<View, string> = {
  chase: "Behind the car",
  bonnet: "From the bonnet",
  classic: "From above, like the original",
};

type Phase = "loading" | "menu" | "playing" | "paused" | "crashed" | "over";
type News = { id: number; text: string; small?: string };
type Pass = { id: number; points: number; combo: number };

const actions: Record<string, "left" | "right" | "boost" | "brake"> = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "boost",
  KeyW: "boost",
  ShiftLeft: "boost",
  ShiftRight: "boost",
  ArrowDown: "brake",
  KeyS: "brake",
};

export function TragicTraffic() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [problem, setProblem] = useState("");
  const [news, setNews] = useState<News | null>(null);
  const [pass, setPass] = useState<Pass | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [best, setBest] = useState(0);
  const [volume, setVolume] = useState(0.7);
  const [view, setView] = useState<View>("chase");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const soundRef = useRef<Sound | null>(null);
  const phaseRef = useRef<Phase>("loading");
  phaseRef.current = phase;

  // These change on every frame, so they're written straight to the page.
  const scoreRef = useRef<HTMLSpanElement>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const levelRef = useRef<HTMLSpanElement>(null);
  const boostRef = useRef<HTMLDivElement>(null);
  const comboRef = useRef<HTMLDivElement>(null);

  const pause = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    engineRef.current?.pause(true);
    setPhase("paused");
  }, []);

  const { stageRef, fullscreen, toggleFullscreen } = useStage(pause);

  useEffect(() => {
    let stopped = false;
    const savedBest = readSaved("tragic-traffic-best", 0);
    setBest(savedBest);
    setVolume(readSaved("tragic-traffic-volume", 0.7));
    const savedView = readSaved<View>("tragic-traffic-view", "chase");

    const onHud = (hud: Hud) => {
      if (scoreRef.current) scoreRef.current.textContent = hud.score.toLocaleString("en");
      if (speedRef.current) speedRef.current.textContent = String(hud.speed);
      if (levelRef.current) levelRef.current.textContent = String(hud.level);
      if (boostRef.current) {
        boostRef.current.style.setProperty("--fill", hud.boost.toFixed(3));
        boostRef.current.dataset.on = String(hud.boosting);
      }
      if (comboRef.current) {
        comboRef.current.hidden = hud.combo < 2;
        comboRef.current.style.setProperty("--fill", hud.comboLeft.toFixed(3));
        const label = comboRef.current.firstElementChild;
        if (label) label.textContent = `×${hud.combo}`;
      }
    };

    (async () => {
      try {
        const { createEngine } = await import("./engine");
        if (stopped || !canvasRef.current) return;
        let id = 0;
        const engine = createEngine(
          canvasRef.current,
          {
            onHud,
            onNews: (text, small) => setNews({ id: ++id, text, small }),
            onPass: (points, combo) => setPass({ id: ++id, points, combo }),
            onCrash: () => setPhase("crashed"),
            onOver: (result) => {
              setSummary(result);
              setBest(result.best);
              writeSaved("tragic-traffic-best", result.best);
              setPhase("over");
            },
          },
          {
            savedBest,
            calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          },
        );
        if (savedView in viewNames) {
          engine.setView(savedView);
          setView(savedView);
        }
        engineRef.current = engine;
        if (process.env.NODE_ENV !== "production") Object.assign(window, { traffic: engine });
        setPhase("menu");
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
      engineRef.current?.destroy();
      engineRef.current = null;
      soundRef.current?.destroy();
      soundRef.current = null;
    },
    [],
  );

  useEffect(() => {
    soundRef.current?.setVolume(volume);
  }, [volume]);

  const start = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!soundRef.current) {
      const { createSound } = await import("./sound");
      const sound = createSound();
      sound.setVolume(readSaved("tragic-traffic-volume", 0.7));
      soundRef.current = sound;
      engine.setSound(sound);
    }
    soundRef.current.resume();
    setSummary(null);
    setPass(null);
    setPhase("playing");
    engine.start();
    stageRef.current?.scrollIntoView({ block: "nearest" });
    canvasRef.current?.focus({ preventScroll: true });
  }, [stageRef]);

  const resume = useCallback(() => {
    engineRef.current?.pause(false);
    setPhase("playing");
    canvasRef.current?.focus({ preventScroll: true });
  }, []);

  const changeView = useCallback((next: View) => {
    engineRef.current?.setView(next);
    setView(next);
    writeSaved("tragic-traffic-view", next);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || event.ctrlKey || event.metaKey || event.altKey) return;
      const down = event.type === "keydown";
      const { current: now } = phaseRef;
      const action = actions[event.code];
      if (action) {
        // The arrow keys still move the sliders and the page while a menu is open.
        if (now !== "playing" && down) return;
        if (now === "playing") event.preventDefault();
        if (action === "boost" && down && !event.repeat) engine.noBoost();
        engine.keys[action] = down;
        return;
      }
      if (!down || event.repeat) return;
      if (event.code === "Space") {
        const onControl =
          event.target instanceof HTMLElement && event.target.closest("button, input, a, select");
        if (now === "playing" || now === "crashed") event.preventDefault();
        else if (!onControl && (now === "menu" || now === "over")) {
          event.preventDefault();
          void start();
        }
      } else if (event.code === "KeyP" || event.code === "Escape") {
        if (now === "playing") pause();
        else if (now === "paused") resume();
      } else if (event.code === "KeyC" && now === "playing") {
        const order = Object.keys(viewNames) as View[];
        const saved = readSaved<View>("tragic-traffic-view", "chase");
        changeView(order[(order.indexOf(saved) + 1) % order.length]);
      }
    };
    const letGo = () => {
      const keys = engineRef.current?.keys;
      if (keys) Object.assign(keys, { left: false, right: false, boost: false, brake: false });
      pause();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    window.addEventListener("blur", letGo);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", letGo);
    };
  }, [start, pause, resume, changeView]);

  /** On a touch screen, holding a side of the picture steers that way. */
  const hold = (action: "left" | "right" | "boost") => {
    const set = (down: boolean) => (event: PointerEvent) => {
      event.preventDefault();
      if (engineRef.current) engineRef.current.keys[action] = down;
    };
    return {
      onPointerDown: set(true),
      onPointerUp: set(false),
      onPointerCancel: set(false),
      onPointerLeave: set(false),
    };
  };

  const settings = (
    <div className={styles.settings}>
      <label>
        <span>Volume</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(event) => {
            setVolume(event.target.valueAsNumber);
            writeSaved("tragic-traffic-volume", event.target.valueAsNumber);
          }}
        />
      </label>
      <label>
        <span>Camera</span>
        <select value={view} onChange={(event) => changeView(event.target.value as View)}>
          {Object.entries(viewNames).map(([name, label]) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-phase={phase}
      style={{ "--sign": overpass.style.fontFamily } as CSSProperties}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        tabIndex={-1}
        aria-label="A red sports car on a coast road"
      />

      <div className={styles.hud} aria-hidden={phase !== "playing"}>
        <div className={styles.score}>
          <span ref={scoreRef}>0</span>
          <small>Best {best.toLocaleString("en")}</small>
        </div>
        <div className={styles.combo} ref={comboRef} hidden>
          <strong>×2</strong>
          <span>close passes</span>
          <i />
        </div>
        <div className={styles.dash}>
          <div className={styles.speed}>
            <span ref={speedRef}>0</span>
            <small>km/h</small>
          </div>
          <div className={styles.boost} ref={boostRef}>
            <span>Boost</span>
            <i />
          </div>
        </div>
        <div className={styles.level}>
          <small>Speed level</small>
          <span ref={levelRef}>1</span>
        </div>
      </div>

      {phase === "playing" && pass && (
        <p className={styles.pass} key={pass.id} data-big={pass.combo > 3}>
          {pass.combo > 5 ? "Way too close" : pass.combo > 2 ? "So close" : "Close"}{" "}
          <strong>+{pass.points}</strong>
        </p>
      )}
      {phase === "playing" && news && (
        <output
          className={styles.news}
          key={`news-${news.id}`}
          data-works={news.text === "Road works"}
        >
          <strong>{news.text}</strong>
          {news.small && <span>{news.small}</span>}
        </output>
      )}

      {phase === "playing" && (
        <>
          <div className={styles.touch}>
            <button type="button" aria-label="Steer left" {...hold("left")} />
            <button type="button" aria-label="Steer right" {...hold("right")} />
            <button type="button" className={styles.touchBoost} {...hold("boost")}>
              Boost
            </button>
          </div>
          <button type="button" className={styles.corner} onClick={pause}>
            Pause
          </button>
        </>
      )}

      {phase === "crashed" && <p className={styles.crashed}>You crashed!!</p>}

      {(phase === "loading" || phase === "menu") && (
        <div className={styles.menu}>
          <h1>
            Tragic
            <br />
            Traffic
          </h1>
          <p className={styles.lead}>
            Weave through the traffic and the road works. The closer you pass, the more boost you
            get.
          </p>
          {problem ? (
            <p role="alert">{problem}</p>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={start}
              disabled={phase === "loading"}
            >
              {phase === "loading" ? "Loading" : "Drive"}
            </button>
          )}
          {best > 0 && (
            <p className={styles.best}>Your best score is {best.toLocaleString("en")}</p>
          )}
          {settings}
        </div>
      )}

      {phase === "paused" && (
        <div className={styles.dim}>
          <div className={styles.sign}>
            <h2>Paused</h2>
            <div className={styles.row}>
              <button type="button" className={styles.primary} onClick={resume}>
                Keep driving
              </button>
              <button type="button" className={styles.secondary} onClick={start}>
                Start again
              </button>
            </div>
            {settings}
          </div>
        </div>
      )}

      {phase === "over" && summary && (
        <div className={styles.dim}>
          <div className={styles.sign}>
            <h2>{summary.newBest ? "New best score" : "You crashed!!"}</h2>
            <p className={styles.total}>{summary.score.toLocaleString("en")}</p>
            {!summary.newBest && <p>Your best is {summary.best.toLocaleString("en")}</p>}
            <dl>
              <div>
                <dt>Distance</dt>
                <dd>{(summary.metres / 1000).toFixed(1)} km</dd>
              </div>
              <div>
                <dt>Top speed</dt>
                <dd>{summary.topSpeed} km/h</dd>
              </div>
              <div>
                <dt>Close passes</dt>
                <dd>{summary.passes}</dd>
              </div>
              <div>
                <dt>Speed level</dt>
                <dd>{summary.level}</dd>
              </div>
            </dl>
            <div className={styles.row}>
              <button type="button" className={styles.primary} onClick={start}>
                Drive again
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  engineRef.current?.demo();
                  setPhase("menu");
                }}
              >
                Menu
              </button>
            </div>
            <p className={styles.hint}>Or press Space</p>
          </div>
        </div>
      )}

      {phase !== "playing" && phase !== "crashed" && (
        <button type="button" className={styles.corner} onClick={toggleFullscreen}>
          {fullscreen ? "Exit full screen" : "Full screen"}
        </button>
      )}
    </div>
  );
}
