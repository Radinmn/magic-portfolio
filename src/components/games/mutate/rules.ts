import { type Tile, tiles, tilesOf } from "./board";

/** Everything here is from the Mutate rule booklet, except what's marked "house rule". */
export const FULL_POWER = 3;
export const EXPLORER_MOVES = 2;
export const MAX_MUTANTS = 6;
export const MAX_THREAT = 3;
/** House rule: doors shut by an event open again by themselves after this many rounds. */
const LOCKED_ROUNDS = 2;
const TILE_ROOM = 2;
const TRAPS_IN_A_SECTION = 2;

export type Side = "explorers" | "master";
export type Explorer = { id: number; at: number; power: number; moves: number; acted: boolean };
export type Mutant = { id: number; at: number; fresh: boolean };
type Trap = "doors" | "threat";

export type State = {
  round: number;
  side: Side;
  threat: number;
  maxThreat: number;
  /** The random generator's state, so a game can be replayed */
  seed: number;
  /** For doors and gates: whether you can walk through */
  open: boolean[];
  /** Rounds until each section's doors open again. 0 is not locked. */
  locked: number[];
  /** The furthest section that's open. 4 means the exit is. */
  reached: number;
  /** The console that opens the main doors, for each section */
  keys: number[];
  used: boolean[];
  looted: boolean[];
  traps: Record<number, Trap>;
  explorers: Explorer[];
  mutants: Mutant[];
  nextMutant: number;
  /** What the Game Master has left this turn */
  steps: number;
  actions: number;
  winner: Side | null;
};

export type GameEvent =
  | { type: "step"; piece: "explorer" | "mutant"; id: number; to: number }
  | { type: "console"; tile: number; result: "gate" | "lockdown" | "refill" | "calm" | "unlock" }
  | { type: "trap"; tile: number; result: Trap }
  | { type: "doors"; tiles: number[]; open: boolean }
  | { type: "section"; section: number }
  | { type: "threat"; value: number }
  | { type: "loot"; tile: number; explorer: number }
  | { type: "refill"; tiles: number[] }
  | { type: "battle"; explorer: number; mutant: number; by: Side; power: number }
  | { type: "spawn"; mutant: number; tile: number }
  | { type: "turn"; side: Side; round: number }
  | { type: "over"; winner: Side };

export type Action =
  | { type: "walk"; explorer: number; path: number[] }
  | { type: "hack"; explorer: number }
  | { type: "shoot"; explorer: number; mutant: number }
  | { type: "creep"; mutant: number; path: number[] }
  | { type: "bite"; mutant: number; explorer: number }
  | { type: "spawn"; tile: number }
  | { type: "end" };

function random(state: State) {
  state.seed = (state.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(state: State, items: T[]) => items[Math.floor(random(state) * items.length)];

export function createGame(seed: number, threat = 1): State {
  const state: State = {
    round: 1,
    side: "explorers",
    threat,
    maxThreat: MAX_THREAT,
    seed,
    open: tiles.map((tile) => tile.kind === "door" && tile.section === 1),
    locked: [0, 0, 0, 0],
    reached: 1,
    keys: [],
    used: tiles.map(() => false),
    looted: tiles.map(() => false),
    traps: {},
    explorers: [],
    mutants: [],
    nextMutant: 0,
    steps: 0,
    actions: 0,
    winner: null,
  };
  const starts = tilesOf("start");
  state.explorers = [0, 1, 2, 3].map((id) => ({
    id,
    at: starts[id % starts.length].id,
    power: FULL_POWER,
    moves: EXPLORER_MOVES,
    acted: false,
  }));
  for (const section of [1, 2, 3]) {
    state.keys[section] = pick(state, tilesOf("console", section)).id;
    const spots = tilesOf("path", section).filter(
      (tile) => !tile.next.some((id) => tiles[id].kind === "start"),
    );
    for (let i = 0; i < TRAPS_IN_A_SECTION; i++) {
      state.traps[pick(state, spots).id] = i % 2 ? "threat" : "doors";
    }
  }
  return state;
}

export const living = (state: State) => state.explorers.filter((explorer) => explorer.power > 0);
export const crowd = (state: State, tile: number) =>
  living(state).filter((piece) => piece.at === tile).length +
  state.mutants.filter((piece) => piece.at === tile).length;
export const passable = (state: State, { id, kind }: Tile) =>
  kind !== "wall" && ((kind !== "door" && kind !== "gate") || state.open[id]);
export const inReach = (from: number, to: number) => from === to || tiles[from].next.includes(to);

/**
 * Every tile a piece can get to, and the shortest way there.
 * Explorers go round loot and consoles they'd only pass over, when that's no longer.
 */
export function findPaths(state: State, from: number, steps: number, careful = false) {
  const paths = new Map<number, number[]>([[from, []]]);
  const care = (path: number[]) =>
    path.filter(
      (id) => tiles[id].kind === "console" || (tiles[id].kind === "loot" && !state.looted[id]),
    ).length;
  let edge = [from];
  for (let step = 0; step < steps && edge.length; step++) {
    const found = new Map<number, number[]>();
    for (const id of edge) {
      const path = paths.get(id) ?? [];
      for (const next of tiles[id].next) {
        if (paths.has(next) || !passable(state, tiles[next]) || crowd(state, next) >= TILE_ROOM)
          continue;
        const known = found.get(next);
        if (!known || (careful && care(path) < care(known.slice(0, -1))))
          found.set(next, [...path, next]);
      }
    }
    for (const [id, path] of found) paths.set(id, path);
    edge = [...found.keys()];
  }
  paths.delete(from);
  return paths;
}

function setDoors(state: State, section: number, open: boolean, events: GameEvent[]) {
  const changed = tilesOf("door", section).filter(
    // A door with someone standing on it can't close.
    ({ id }) => state.open[id] !== open && (open || crowd(state, id) === 0),
  );
  for (const { id } of changed) state.open[id] = open;
  state.locked[section] = open ? 0 : LOCKED_ROUNDS;
  if (changed.length) events.push({ type: "doors", tiles: changed.map(({ id }) => id), open });
}

function setThreat(state: State, value: number, events: GameEvent[]) {
  const next = Math.max(1, Math.min(state.maxThreat, value));
  if (next === state.threat) return;
  state.threat = next;
  events.push({ type: "threat", value: next });
}

function hack(state: State, tile: Tile, events: GameEvent[]) {
  const { section, id } = tile;
  if (state.locked[section]) {
    events.push({ type: "console", tile: id, result: "unlock" });
    setDoors(state, section, true, events);
    return;
  }
  const first = !state.used[id];
  state.used[id] = true;
  if (first && state.keys[section] === id) {
    events.push({ type: "console", tile: id, result: "gate" });
    const gates = tilesOf("gate", section).map((gate) => gate.id);
    for (const gate of gates) state.open[gate] = true;
    events.push({ type: "doors", tiles: gates, open: true });
    state.reached = section + 1;
    events.push({ type: "section", section: section + 1 });
    if (section < 3) setDoors(state, section + 1, true, events);
    return;
  }
  const result = pick(state, ["lockdown", "refill", "calm"] as const);
  events.push({ type: "console", tile: id, result });
  if (result === "lockdown") {
    setDoors(state, section, false, events);
    setThreat(state, state.threat + 1, events);
  } else if (result === "refill") {
    const empty = tilesOf("loot").filter((loot) => state.looted[loot.id]);
    for (const loot of empty) state.looted[loot.id] = false;
    events.push({ type: "refill", tiles: empty.map((loot) => loot.id) });
  } else {
    setThreat(state, state.threat - 1, events);
  }
}

function finish(state: State, winner: Side, events: GameEvent[]) {
  state.winner = winner;
  events.push({ type: "over", winner });
}

function battle(state: State, explorer: Explorer, mutant: Mutant, by: Side, events: GameEvent[]) {
  // Every mutant has a power of 1. The explorer loses that much, and stays if there's any left.
  explorer.power -= 1;
  state.mutants = state.mutants.filter((other) => other !== mutant);
  events.push({
    type: "battle",
    explorer: explorer.id,
    mutant: mutant.id,
    by,
    power: explorer.power,
  });
  if (living(state).length === 0) finish(state, "master", events);
}

function endTurn(state: State, events: GameEvent[]) {
  if (state.side === "explorers") {
    state.side = "master";
    state.steps = state.threat;
    state.actions = state.threat;
  } else {
    state.side = "explorers";
    state.round += 1;
    for (const explorer of state.explorers) {
      explorer.moves = EXPLORER_MOVES;
      explorer.acted = false;
    }
    for (const section of [1, 2, 3]) {
      if (state.locked[section] && --state.locked[section] === 0)
        setDoors(state, section, true, events);
    }
  }
  for (const mutant of state.mutants) mutant.fresh = false;
  events.push({ type: "turn", side: state.side, round: state.round });
}

/** Plays one action and returns what happened, in order. The caller only offers legal ones. */
export function play(state: State, action: Action): GameEvent[] {
  const events: GameEvent[] = [];
  if (state.winner) return events;
  if (action.type === "end") {
    endTurn(state, events);
    return events;
  }
  if (action.type === "spawn") {
    const mutant = { id: state.nextMutant++, at: action.tile, fresh: true };
    state.mutants.push(mutant);
    state.actions -= 1;
    events.push({ type: "spawn", mutant: mutant.id, tile: action.tile });
    return events;
  }
  const explorer = "explorer" in action ? state.explorers[action.explorer] : undefined;
  const mutant =
    "mutant" in action ? state.mutants.find(({ id }) => id === action.mutant) : undefined;

  if (action.type === "creep" && mutant) {
    for (const to of action.path) {
      mutant.at = to;
      state.steps -= 1;
      events.push({ type: "step", piece: "mutant", id: mutant.id, to });
    }
  } else if (action.type === "walk" && explorer) {
    for (const to of action.path) {
      // Something on the way may have shut a door.
      if (explorer.moves === 0 || !passable(state, tiles[to])) break;
      explorer.at = to;
      explorer.moves -= 1;
      events.push({ type: "step", piece: "explorer", id: explorer.id, to });
      const tile = tiles[to];
      const trap = state.traps[to];
      if (trap) {
        delete state.traps[to];
        events.push({ type: "trap", tile: to, result: trap });
        if (trap === "doors") setDoors(state, tile.section, false, events);
        else setThreat(state, state.threat + 1, events);
      }
      if (tile.kind === "loot" && !state.looted[to]) {
        state.looted[to] = true;
        explorer.power = FULL_POWER;
        events.push({ type: "loot", tile: to, explorer: explorer.id });
      } else if (tile.kind === "console") {
        hack(state, tile, events);
      } else if (tile.kind === "exit") {
        finish(state, "explorers", events);
        break;
      }
    }
  } else if (action.type === "hack" && explorer) {
    explorer.moves -= 1;
    hack(state, tiles[explorer.at], events);
  } else if (action.type === "shoot" && explorer && mutant) {
    explorer.acted = true;
    explorer.moves = 0;
    battle(state, explorer, mutant, "explorers", events);
  } else if (action.type === "bite" && explorer && mutant) {
    state.actions -= 1;
    battle(state, explorer, mutant, "master", events);
  }
  return events;
}

export const canSpawn = (state: State, tile: number) =>
  state.actions > 0 &&
  state.mutants.length < MAX_MUTANTS &&
  tiles[tile].kind === "spawn" &&
  crowd(state, tile) < TILE_ROOM;
