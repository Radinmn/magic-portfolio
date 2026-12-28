"use client";

import { Saira, Saira_Stencil } from "next/font/google";
import {
  type CSSProperties,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { readSaved, useStage, writeSaved } from "../useStage";
import styles from "./Mutate.module.scss";
import { tiles } from "./board";
import {
  type Action,
  FULL_POWER,
  type GameEvent,
  MAX_THREAT,
  type Side,
  type State,
  canSpawn,
  createGame,
  findPaths,
  inReach,
  living,
  play,
} from "./rules";
import type { Sound } from "./sound";
import type { Pick, View } from "./view";

const stencil = Saira_Stencil({ subsets: ["latin"], display: "swap", adjustFontFallback: false });
const saira = Saira({ subsets: ["latin"], display: "swap" });

type Mode = "explorers" | "master" | "two";
type Level = "easy" | "normal" | "hard";
type Phase = "loading" | "menu" | "playing" | "over";
type Toast = { id: number; title: string; text?: string; tone: "good" | "bad" | "plain" };
type Players = typeof import("./players");

const team = [
  { name: "Gentleman", color: "#d98a55" },
  { name: "Soldier", color: "#5d9bf0" },
  { name: "Heavy", color: "#e9edf2" },
  { name: "Creature", color: "#63c46a" },
];

const modes: { mode: Mode; title: string; text: string }[] = [
  {
    mode: "explorers",
    title: "Explorers",
    text: "Lead four explorers out. The computer sends the mutants.",
  },
  {
    mode: "master",
    title: "Game Master",
    text: "Command the mutants. Stop the explorers before one gets out.",
  },
  { mode: "two", title: "Two players", text: "Take turns at the same computer." },
];

const levels: Record<Exclude<Mode, "two">, Record<Level, string>> = {
  explorers: {
    easy: "The mutants often hesitate",
    normal: "The booklet's rules",
    hard: "The threat starts at 2",
  },
  master: {
    easy: "The threat starts at 2",
    normal: "The booklet's rules",
    hard: "The threat never goes above 2",
  },
};

const goals: Record<number, string> = {
  1: "Try the blue consoles. One of them opens the main doors.",
  2: "Section 2 is open. Find its console and open the next main doors.",
  3: "Last section. One console here unlocks the exit.",
  4: "The exit is open. Get one explorer out.",
};

function describe(event: GameEvent, state: State): Omit<Toast, "id"> | null {
  switch (event.type) {
    case "console":
      return {
        gate: {
          title: event.tile === state.keys[3] ? "Exit unlocked" : "Main doors open",
          text: "That was the right console.",
          tone: "good" as const,
        },
        lockdown: {
          title: "Lockdown",
          text: "This section's room doors shut for two rounds.",
          tone: "bad" as const,
        },
        refill: { title: "Loot refilled", text: "Green tiles work again.", tone: "good" as const },
        calm: { title: "Systems calm down", text: "The threat goes down.", tone: "good" as const },
        unlock: { title: "Lockdown over", text: "The room doors are open.", tone: "good" as const },
      }[event.result];
    case "trap":
      return event.result === "doors"
        ? { title: "A trap", text: "The room doors slam shut.", tone: "bad" }
        : { title: "A trap", text: "The threat goes up.", tone: "bad" };
    case "loot":
      return {
        title: "Loot",
        text: `${team[event.explorer].name} is back to ${FULL_POWER} firepower.`,
        tone: "good",
      };
    case "battle":
      return event.power > 0
        ? {
            title: "Mutant destroyed",
            text: `${team[event.explorer].name} has ${event.power} firepower left.`,
            tone: "plain",
          }
        : {
            title: `${team[event.explorer].name} is down`,
            text: "The mutant fell too.",
            tone: "bad",
          };
    default:
      return null;
  }
}

/** The six keys around S on a keyboard point the same ways as a tile's six sides. */
const directions: Record<string, [x: number, z: number]> = {
  KeyW: [0, -1],
  KeyE: [1, -0.5],
  KeyD: [1, 0.5],
  KeyS: [0, 1],
  KeyA: [-1, 0.5],
  KeyQ: [-1, -0.5],
};

export function Mutate() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [problem, setProblem] = useState("");
  const [mode, setMode] = useState<Mode>("explorers");
  const [level, setLevel] = useState<Level>("normal");
  const [snapshot, setSnapshot] = useState<State | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<Pick | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [warning, setWarning] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [volume, setVolume] = useState(0.7);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View | null>(null);
  const soundRef = useRef<Sound | null>(null);
  const playersRef = useRef<Players | null>(null);
  const gameRef = useRef<State | null>(null);
  /** Goes up when a game is started or left, so the last one's turns stop. */
  const gameId = useRef(0);
  const toastId = useRef(0);
  const { stageRef, fullscreen, toggleFullscreen } = useStage(() => soundRef.current?.pause());

  const side = snapshot?.side ?? "explorers";
  const yours = mode === "two" || side === mode;
  const canAct = phase === "playing" && yours && !busy && !snapshot?.winner && !showRules;

  /* Setting up */
  useEffect(() => {
    let stopped = false;
    setVolume(readSaved("mutate-volume", 0.7));
    setLevel(readSaved<Level>("mutate-level", "normal"));
    (async () => {
      try {
        const [{ createView }, players] = await Promise.all([
          import("./view"),
          import("./players"),
        ]);
        if (stopped || !canvasRef.current) return;
        playersRef.current = players;
        const view = createView(canvasRef.current, {
          onHover: (pick) =>
            setHovered((old) =>
              old?.tile === pick?.tile &&
              old?.mutant === pick?.mutant &&
              old?.explorer === pick?.explorer
                ? old
                : pick,
            ),
          onPick: (pick) => pickRef.current(pick),
        });
        viewRef.current = view;
        const demo = createGame(7);
        demo.reached = 4;
        demo.explorers.forEach((explorer, index) => {
          explorer.at = place([5, 6, 8, 10][index], [4, 1, 1, 5][index]);
        });
        demo.mutants = [
          { id: 90, at: place(8, 3), fresh: false },
          { id: 91, at: place(10, 1), fresh: false },
        ];
        view.reset(demo);
        view.drift(true);
        if (process.env.NODE_ENV !== "production") {
          Object.assign(window, { mutate: { view, players, game: () => gameRef.current } });
        }
        setPhase("menu");
      } catch (error) {
        console.error(error);
        if (!stopped)
          setProblem("This browser can't show 3D graphics (WebGL 2 is off or missing).");
      }
    })();
    return () => {
      stopped = true;
      gameId.current += 1;
    };
  }, []);

  // A layout effect, so the canvas is still there when everything is put away.
  useLayoutEffect(
    () => () => {
      viewRef.current?.destroy();
      viewRef.current = null;
      soundRef.current?.destroy();
      soundRef.current = null;
    },
    [],
  );

  useEffect(() => {
    soundRef.current?.setVolume(volume);
  }, [volume]);

  /* Playing */
  const showToast = useCallback((next: Omit<Toast, "id">) => {
    toastId.current += 1;
    setToast({ ...next, id: toastId.current });
  }, []);

  const lookAtTeam = useCallback((state: State) => {
    viewRef.current?.look([
      ...living(state).map(({ at }) => at),
      ...state.mutants.map(({ at }) => at),
    ]);
  }, []);

  /** Plays one action, shows it, and says whether the same game is still on. */
  const perform = useCallback(
    async (action: Action) => {
      const { current: state } = gameRef;
      const { current: view } = viewRef;
      const id = gameId.current;
      if (!state || !view) return false;
      setBusy(true);
      setWarning("");
      const events = play(state, action);
      for (const event of events) {
        await view.show([event], state);
        if (id !== gameId.current) return false;
        const news = describe(event, state);
        if (news) showToast(news);
        setSnapshot(structuredClone(state));
      }
      setSnapshot(structuredClone(state));
      setBusy(false);
      if (state.winner) {
        writeSaved(`mutate-wins-${state.winner}`, readSaved(`mutate-wins-${state.winner}`, 0) + 1);
        setSelected(null);
        setPhase("over");
        view.look([], { force: true });
      }
      return !state.winner;
    },
    [showToast],
  );

  /** Lets the computer play until it's a person's turn again. */
  const playComputer = useCallback(
    async (chosen: Mode, difficulty: Level) => {
      const { current: state } = gameRef;
      const { current: players } = playersRef;
      const { current: view } = viewRef;
      const id = gameId.current;
      if (!state || !players || !view || chosen === "two") return;
      while (id === gameId.current && !state.winner && state.side !== chosen) {
        const master = state.side === "master";
        const action = master ? players.nextForMaster(state) : players.nextForExplorers(state);
        if (
          difficulty === "easy" &&
          chosen === "explorers" &&
          (action.type === "bite" || action.type === "spawn") &&
          Math.random() < 0.4
        ) {
          state.actions -= 1;
          continue;
        }
        if (action.type === "creep")
          view.look([
            state.mutants.find(({ id: m }) => m === action.mutant)?.at ?? 0,
            ...action.path,
          ]);
        else if (action.type === "walk")
          view.look([state.explorers[action.explorer].at, ...action.path]);
        else if (action.type === "spawn") view.look([action.tile]);
        else if ("explorer" in action) view.look([state.explorers[action.explorer].at]);
        if (!(await perform(action))) return;
      }
      if (id === gameId.current && !state.winner) lookAtTeam(state);
    },
    [perform, lookAtTeam],
  );

  const act = useCallback(
    async (action: Action) => {
      if (await perform(action)) await playComputer(mode, level);
    },
    [perform, playComputer, mode, level],
  );

  const start = useCallback(
    async (chosen: Mode) => {
      const { current: view } = viewRef;
      if (!view) return;
      gameId.current += 1;
      if (!soundRef.current) {
        const { createSound } = await import("./sound");
        const sound = createSound();
        sound.setVolume(readSaved("mutate-volume", 0.7));
        soundRef.current = sound;
        view.setSound(sound);
      }
      soundRef.current.resume();
      soundRef.current.ambience(true);
      const helped =
        chosen === "explorers" ? level === "hard" : chosen === "master" && level === "easy";
      const state = createGame(Math.floor(Math.random() * 2 ** 31), helped ? 2 : 1);
      if (chosen === "master" && level === "hard") state.maxThreat = 2;
      gameRef.current = state;
      setMode(chosen);
      setSnapshot(structuredClone(state));
      setSelected(chosen === "master" ? null : 0);
      setToast(null);
      setWarning("");
      setBusy(false);
      setShowRules(false);
      setPhase("playing");
      view.drift(false);
      view.setPace(chosen === "two" ? 1 : 1.15);
      view.reset(state);
      view.look([], { force: true });
      stageRef.current?.scrollIntoView({ block: "nearest" });
      canvasRef.current?.focus({ preventScroll: true });
      const id = gameId.current;
      await new Promise((done) => setTimeout(done, 1700));
      if (id !== gameId.current) return;
      lookAtTeam(state);
      void playComputer(chosen, level);
    },
    [level, lookAtTeam, playComputer, stageRef],
  );

  const quit = () => {
    gameId.current += 1;
    soundRef.current?.ambience(false);
    viewRef.current?.mark({});
    viewRef.current?.drift(true);
    setSnapshot(null);
    setShowRules(false);
    setPhase("menu");
  };

  /* What the selected piece can do */
  const piece = useMemo(() => {
    if (!snapshot || selected === null) return null;
    if (snapshot.side === "explorers") {
      const explorer = snapshot.explorers[selected];
      return explorer?.power > 0 ? { at: explorer.at, steps: explorer.moves, explorer } : null;
    }
    const mutant = snapshot.mutants.find(({ id }) => id === selected);
    return mutant ? { at: mutant.at, steps: snapshot.steps, mutant } : null;
  }, [snapshot, selected]);

  const options = useMemo(() => {
    if (!snapshot || !canAct) return null;
    const near = piece
      ? findPaths(snapshot, piece.at, piece.steps, side === "explorers")
      : new Map<number, number[]>();
    const foes =
      side === "explorers"
        ? piece?.explorer && !piece.explorer.acted
          ? snapshot.mutants.filter(({ at }) => inReach(piece.at, at))
          : []
        : snapshot.actions > 0
          ? living(snapshot).filter(({ at }) =>
              piece
                ? inReach(piece.at, at)
                : snapshot.mutants.some((mutant) => inReach(mutant.at, at)),
            )
          : [];
    const spawns =
      side === "master" ? tiles.filter(({ id }) => canSpawn(snapshot, id)).map(({ id }) => id) : [];
    return { near, foes, spawns };
  }, [snapshot, canAct, piece, side]);

  /** The way to a tile, or as much of it as there are steps for. */
  const wayTo = useCallback(
    (tile: number) => {
      if (!snapshot || !piece || piece.steps === 0) return null;
      const near = options?.near.get(tile);
      if (near) return near;
      return (
        findPaths(snapshot, piece.at, 60, side === "explorers")
          .get(tile)
          ?.slice(0, piece.steps) ?? null
      );
    },
    [snapshot, piece, options, side],
  );

  const refuse = useCallback((text: string) => {
    soundRef.current?.refuse();
    setWarning(text);
  }, []);

  const fight = useCallback(
    (foe: number) => {
      if (!snapshot) return;
      if (side === "explorers") {
        const explorer = piece?.explorer;
        if (!explorer) return;
        const text = `${team[explorer.id].name} has 1 firepower, and would fall too. Choose the mutant again to attack anyway.`;
        if (explorer.power === 1 && warning !== text) {
          refuse(text);
          return;
        }
        void act({ type: "shoot", explorer: explorer.id, mutant: foe });
      } else {
        const target = snapshot.explorers[foe];
        const biter =
          piece?.mutant && inReach(piece.at, target.at)
            ? piece.mutant
            : snapshot.mutants.find(({ at }) => inReach(at, target.at));
        if (!biter) return;
        setSelected(null);
        void act({ type: "bite", mutant: biter.id, explorer: foe });
      }
    },
    [snapshot, side, piece, warning, refuse, act],
  );

  const walkTo = useCallback(
    (path: number[] | null) => {
      if (!piece || !path?.length) return;
      if (piece.explorer) void act({ type: "walk", explorer: piece.explorer.id, path });
      else if (piece.mutant) void act({ type: "creep", mutant: piece.mutant.id, path });
    },
    [piece, act],
  );

  const choose = useCallback((id: number) => {
    soundRef.current?.select();
    setSelected(id);
    setWarning("");
  }, []);

  const onPick = (pick: Pick) => {
    if (!snapshot || !options) return;
    const { tile } = pick;
    const onPiece = pick.mutant !== undefined || pick.explorer !== undefined;
    const foe = options.foes.find((other) => {
      if (!onPiece) return other.at === tile;
      return other.id === (side === "explorers" ? pick.mutant : pick.explorer);
    });
    if (foe) {
      fight(foe.id);
      return;
    }
    const own = side === "explorers" ? pick.explorer : pick.mutant;
    if (own !== undefined && own !== selected) {
      choose(own);
      return;
    }
    const near = options.near.get(tile);
    if (!near && options.spawns.includes(tile)) {
      setSelected(null);
      void act({ type: "spawn", tile });
      return;
    }
    if (own !== undefined) return;
    if (!piece) {
      if (side === "master") refuse("Choose a mutant to move, or an orange tile to spawn one.");
      return;
    }
    const path = wayTo(tile);
    if (path) walkTo(path);
    else if (piece.steps === 0)
      refuse(
        side === "explorers"
          ? `${team[selected ?? 0].name} has no steps left.`
          : "No steps left this turn.",
      );
    else if (tiles[tile].kind !== "wall") refuse("There's no way through to that tile yet.");
  };
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  const canHack =
    canAct &&
    side === "explorers" &&
    piece?.explorer !== undefined &&
    piece.steps > 0 &&
    tiles[piece.at].kind === "console";
  const hack = () => {
    if (canHack && piece?.explorer) void act({ type: "hack", explorer: piece.explorer.id });
  };
  const endTurn = () => {
    if (!canAct) return;
    setSelected(null);
    void act({ type: "end" });
  };

  // When it's your turn again, start with someone who can still do something.
  useEffect(() => {
    if (!snapshot || !canAct || side !== "explorers") return;
    const current = selected === null ? undefined : snapshot.explorers[selected];
    const ready = (id: number) => {
      const { power, moves } = snapshot.explorers[id];
      return power > 0 && moves > 0;
    };
    if (current && current.power > 0 && (ready(current.id) || options?.foes.length)) return;
    const next = snapshot.explorers.find(({ id }) => ready(id));
    if (next) setSelected(next.id);
    else if (current && current.power <= 0) setSelected(null);
  }, [snapshot, canAct, side, selected, options]);

  // Light up what can be done.
  useEffect(() => {
    const { current: view } = viewRef;
    if (!view || phase !== "playing") return;
    if (!options || !snapshot) {
      view.mark({});
      return;
    }
    const overFoe = options.foes.some(({ at }) => at === hovered?.tile);
    const path = hovered && !overFoe ? wayTo(hovered.tile) : null;
    view.mark({
      selected:
        selected === null
          ? undefined
          : { kind: side === "explorers" ? "explorer" : "mutant", id: selected },
      reach: options.near.keys(),
      path: path ?? undefined,
      targets: options.foes.map(({ at }) => at),
      spawns: options.spawns,
    });
    if (canvasRef.current) {
      const useful =
        overFoe ||
        path ||
        (hovered && options.spawns.includes(hovered.tile)) ||
        (side === "explorers" ? hovered?.explorer : hovered?.mutant) !== undefined;
      canvasRef.current.style.cursor = useful ? "pointer" : "grab";
    }
  }, [phase, options, snapshot, hovered, selected, side, wayTo]);

  /* Keyboard */
  const keyRef = useRef<(event: KeyboardEvent) => void>(() => {});
  keyRef.current = (event) => {
    if (phase !== "playing" || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape" && showRules) {
      setShowRules(false);
      return;
    }
    if (!canAct || !snapshot || event.target instanceof HTMLInputElement) return;
    const own = side === "explorers" ? living(snapshot) : snapshot.mutants;
    const number = Number(event.key);
    const direction = directions[event.code];
    const onButton = event.target instanceof HTMLElement && event.target.closest("button, a");
    if (number >= 1 && number <= 6) {
      const target =
        side === "explorers" ? own.find(({ id }) => id === number - 1) : own[number - 1];
      if (target) choose(target.id);
    } else if (direction && piece) {
      event.preventDefault();
      const here = tiles[piece.at];
      const next = here.next.find((id) => {
        const [x, z] = [tiles[id].x - here.x, tiles[id].z - here.z];
        return (
          Math.sign(Math.round(x)) === direction[0] && Math.sign(z) === Math.sign(direction[1])
        );
      });
      const path = next === undefined ? undefined : options?.near.get(next);
      if (path?.length === 1) walkTo(path);
      else refuse(piece.steps === 0 ? "No steps left." : "Something's in the way.");
    } else if (event.code === "KeyF") {
      const foe = options?.foes[0];
      if (foe) fight(foe.id);
      else if (canHack) hack();
      else refuse("There's nothing here to attack or use.");
    } else if (event.code === "KeyR" && side === "master" && options?.spawns.length) {
      const goal = living(snapshot)[0];
      const near = [...options.spawns].sort(
        (a, b) =>
          Math.hypot(tiles[a].x - tiles[goal.at].x, tiles[a].z - tiles[goal.at].z) -
          Math.hypot(tiles[b].x - tiles[goal.at].x, tiles[b].z - tiles[goal.at].z),
      );
      void act({ type: "spawn", tile: near[0] });
    } else if (event.key === "Enter" && !onButton) {
      event.preventDefault();
      endTurn();
    }
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => keyRef.current(event);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Words */
  const about = (() => {
    if (!hovered || !snapshot) return "";
    if (hovered.explorer !== undefined) {
      const { power, moves } = snapshot.explorers[hovered.explorer];
      return `${team[hovered.explorer].name}: ${power} firepower${side === "explorers" ? `, ${moves} ${moves === 1 ? "step" : "steps"} left` : ""}`;
    }
    if (hovered.mutant !== undefined)
      return "Mutant: a fight with it costs 1 firepower, whoever starts it";
    const { kind, id } = tiles[hovered.tile];
    if (kind === "console")
      return snapshot.used[id]
        ? "Used console: using it again sets off a random event, or ends a lockdown"
        : "Console: it may open the main doors, or set something else off";
    if (kind === "loot")
      return snapshot.looted[id] ? "Used loot" : `Loot: puts firepower back to ${FULL_POWER}`;
    if (kind === "spawn") return "Mutants come out here";
    if (kind === "door") return snapshot.open[id] ? "Room door, open" : "Room door, shut";
    if (kind === "gate")
      return snapshot.open[id] ? "Main door, open" : "Main door: the right console opens it";
    if (kind === "exit") return snapshot.reached === 4 ? "The way out" : "The exit, still locked";
    return "";
  })();

  const waiting = snapshot && !yours;
  const spent =
    canAct &&
    snapshot &&
    (side === "explorers"
      ? living(snapshot).every(({ moves }) => moves === 0) && !options?.foes.length
      : snapshot.actions === 0 && (snapshot.steps === 0 || snapshot.mutants.length === 0));

  const volumeControl = (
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
          writeSaved("mutate-volume", event.target.valueAsNumber);
        }}
      />
    </label>
  );

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-phase={phase}
      data-side={side}
      style={
        {
          "--title": stencil.style.fontFamily,
          "--hud": saira.style.fontFamily,
        } as CSSProperties
      }
      onPointerDown={() => soundRef.current?.resume()}
    >
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        tabIndex={-1}
        aria-label="The Mutate board, with explorers and mutants on it"
      />

      {(phase === "loading" || phase === "menu") && (
        <div className={styles.menu}>
          <h1>Mutate</h1>
          <p className={styles.lead}>
            Four explorers went into a dead reactor for radiation serum. Turning the power back on
            woke something up. Find a way out.
          </p>
          {problem && <p role="alert">{problem}</p>}
          {!problem && (
            <>
              <div className={styles.modes}>
                {modes.map((item) => (
                  <button
                    key={item.mode}
                    type="button"
                    disabled={phase === "loading"}
                    onClick={() => start(item.mode)}
                  >
                    <strong>{phase === "loading" ? "Loading" : item.title}</strong>
                    <span>{item.text}</span>
                  </button>
                ))}
              </div>
              <fieldset className={styles.levels}>
                <legend>Against the computer</legend>
                {(["easy", "normal", "hard"] as const).map((name) => (
                  <label key={name}>
                    <input
                      type="radio"
                      name="mutate-level"
                      checked={level === name}
                      onChange={() => {
                        setLevel(name);
                        writeSaved("mutate-level", name);
                      }}
                    />
                    <span>{name}</span>
                  </label>
                ))}
              </fieldset>
              <p className={styles.levelText}>
                As explorers: {levels.explorers[level].toLowerCase()}. As Game Master:{" "}
                {levels.master[level].toLowerCase()}.
              </p>
              <div className={styles.row}>
                <button type="button" className={styles.quiet} onClick={() => setShowRules(true)}>
                  How to play
                </button>
                {volumeControl}
              </div>
            </>
          )}
        </div>
      )}

      {phase === "playing" && snapshot && (
        <>
          <div className={styles.shade} />
          <div className={styles.status}>
            <p className={styles.turn} aria-live="polite">
              {waiting
                ? side === "master"
                  ? "The mutants move"
                  : "The explorers move"
                : side === "explorers"
                  ? mode === "two"
                    ? "Explorers' turn"
                    : "Your turn"
                  : mode === "two"
                    ? "Game Master's turn"
                    : "Your turn"}
            </p>
            <p className={styles.goal}>
              {side === "master" && yours
                ? "Move mutants next to explorers, attack, and spawn more on orange tiles."
                : goals[snapshot.reached]}
            </p>
          </div>

          <div className={styles.threat}>
            <span>Threat {snapshot.threat}</span>
            <span aria-hidden="true">
              {Array.from({ length: MAX_THREAT }, (_, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the lamps never move
                <i key={index} data-on={index < snapshot.threat} />
              ))}
            </span>
          </div>

          <div className={styles.cards}>
            {snapshot.explorers.map(({ id, power, moves }) => (
              <button
                key={id}
                type="button"
                className={styles.card}
                style={{ "--color": team[id].color } as CSSProperties}
                disabled={power <= 0 || !canAct || side !== "explorers"}
                aria-pressed={side === "explorers" && selected === id}
                data-down={power <= 0}
                onClick={() => {
                  choose(id);
                  canvasRef.current?.focus({ preventScroll: true });
                }}
              >
                <strong>{team[id].name}</strong>
                <span className={styles.power} aria-label={`${power} firepower`} role="img">
                  {Array.from({ length: FULL_POWER }, (_, index) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: the lights never move
                    <i key={index} data-on={index < power} />
                  ))}
                </span>
                <span>
                  {power <= 0
                    ? "Down"
                    : side === "explorers"
                      ? `${moves} ${moves === 1 ? "step" : "steps"}`
                      : `${power} firepower`}
                </span>
              </button>
            ))}
          </div>

          <div className={styles.controls}>
            {side === "master" && (
              <p>
                <strong>{snapshot.steps}</strong> {snapshot.steps === 1 ? "step" : "steps"},{" "}
                <strong>{snapshot.actions}</strong> {snapshot.actions === 1 ? "action" : "actions"}{" "}
                left
              </p>
            )}
            {canHack && (
              <button type="button" className={styles.secondary} onClick={hack}>
                Use console
              </button>
            )}
            <button
              type="button"
              className={styles.primary}
              data-ready={Boolean(spent)}
              disabled={!canAct}
              onClick={endTurn}
            >
              End turn
            </button>
          </div>

          <p className={styles.hint} data-warning={Boolean(warning)}>
            {warning || about}
          </p>

          <div className={styles.corner}>
            <button type="button" className={styles.quiet} onClick={() => setShowRules(true)}>
              Rules
            </button>
            <button type="button" className={styles.quiet} onClick={toggleFullscreen}>
              {fullscreen ? "Exit full screen" : "Full screen"}
            </button>
          </div>
        </>
      )}

      {phase === "playing" && toast && (
        <output key={toast.id} className={styles.toast} data-tone={toast.tone}>
          <strong>{toast.title}</strong>
          {toast.text && <span>{toast.text}</span>}
        </output>
      )}

      {phase === "over" && snapshot && (
        <Ending
          winner={snapshot.winner ?? "explorers"}
          mode={mode}
          rounds={snapshot.round}
          left={living(snapshot).length}
          onAgain={() => start(mode)}
          onMenu={quit}
        />
      )}

      {showRules && (
        <div className={styles.dim}>
          <div className={styles.rules}>
            <h2>How to play</h2>
            <ul>
              <li>
                <b data-tile="explorer" /> Explorers win if <strong>one</strong> of them reaches the
                exit. Each can take 2 steps, then attack.
              </li>
              <li>
                <b data-tile="console" /> In every section, one console opens the main doors. The
                others set off a random event.
              </li>
              <li>
                <b data-tile="loot" /> Loot puts firepower back to 3, once.
              </li>
              <li>
                <b data-tile="spawn" /> Mutants come out of orange tiles. A fight always costs the
                explorer 1 firepower and destroys the mutant. At 0, the explorer is out.
              </li>
              <li>
                <b data-tile="threat" /> The threat is how many steps and actions the Game Master
                gets each turn.
              </li>
              <li>
                <b data-tile="path" /> Some plain tiles hide traps that shut doors or raise the
                threat. Two pieces fit on a tile.
              </li>
            </ul>
            <p>
              Drag to turn the board and scroll to zoom. With the keyboard, 1 to 4 choose a piece, Q
              W E A S D step, F attacks or uses a console, and Enter ends the turn.
            </p>
            <div className={styles.row}>
              <button type="button" className={styles.primary} onClick={() => setShowRules(false)}>
                {phase === "playing" ? "Back to the game" : "Got it"}
              </button>
              {phase === "playing" && (
                <button type="button" className={styles.secondary} onClick={quit}>
                  Leave this game
                </button>
              )}
              {phase === "playing" && volumeControl}
            </div>
          </div>
        </div>
      )}

      {(phase === "menu" || phase === "over") && !showRules && (
        <div className={styles.corner}>
          <button type="button" className={styles.quiet} onClick={toggleFullscreen}>
            {fullscreen ? "Exit full screen" : "Full screen"}
          </button>
        </div>
      )}
    </div>
  );
}

const place = (col: number, row: number) =>
  tiles.findIndex((tile) => tile.col === col && tile.row === row);

function Ending({
  winner,
  mode,
  rounds,
  left,
  onAgain,
  onMenu,
}: {
  winner: Side;
  mode: Mode;
  rounds: number;
  left: number;
  onAgain: () => void;
  onMenu: () => void;
}) {
  const escaped = winner === "explorers";
  const title =
    mode === "two"
      ? escaped
        ? "The explorers got out"
        : "The Game Master wins"
      : winner === mode
        ? escaped
          ? "You got out"
          : "Nobody got out"
        : escaped
          ? "They got away"
          : "Everyone is lost";
  return (
    <div className={styles.dim}>
      <div className={styles.ending} data-won={mode === "two" || winner === mode}>
        <h2>{title}</h2>
        <p>
          {escaped
            ? `The serum left the reactor in round ${rounds}, with ${left} of 4 explorers still standing.`
            : `The last explorer fell in round ${rounds}. The reactor keeps its serum.`}
        </p>
        <div className={styles.row}>
          <button type="button" className={styles.primary} onClick={onAgain}>
            Play again
          </button>
          <button type="button" className={styles.secondary} onClick={onMenu}>
            Menu
          </button>
        </div>
      </div>
    </div>
  );
}
