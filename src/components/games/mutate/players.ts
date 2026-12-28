import { tiles, tilesOf } from "./board";
import {
  type Action,
  EXPLORER_MOVES,
  type Explorer,
  FULL_POWER,
  type Mutant,
  type State,
  canSpawn,
  findPaths,
  inReach,
  living,
  passable,
} from "./rules";

/** Steps from a tile to everywhere, walking past other pieces. Shut doors that will open again cost extra. */
function distances(state: State, from: number[], shut = Number.POSITIVE_INFINITY) {
  const cost = new Map<number, number>(from.map((id) => [id, 0]));
  const queue = [...from];
  while (queue.length) {
    queue.sort((a, b) => (cost.get(a) ?? 0) - (cost.get(b) ?? 0));
    const id = queue.shift() as number;
    for (const next of tiles[id].next) {
      const tile = tiles[next];
      if (tile.kind === "wall") continue;
      let step = 1;
      if (!passable(state, tile)) {
        if (tile.kind === "gate" || tile.section > state.reached) continue;
        step += shut;
      }
      const total = (cost.get(id) ?? 0) + step;
      if (total < (cost.get(next) ?? Number.POSITIVE_INFINITY)) {
        cost.set(next, total);
        queue.push(next);
      }
    }
  }
  return cost;
}

const far = 999;

/** What each explorer is heading for: a console nobody has tried, loot, or the way out. */
function findGoals(state: State) {
  const team = living(state);
  const goals = new Map<number, Map<number, number>>();
  if (state.reached === 4) {
    const exit = distances(
      state,
      tilesOf("exit").map(({ id }) => id),
      4,
    );
    for (const explorer of team) goals.set(explorer.id, exit);
    return goals;
  }
  const section = state.reached;
  const consoles = tilesOf("console", section).filter(({ id }) => !state.used[id]);
  const maps = consoles.map(({ id }) => distances(state, [id], 4));
  const free = new Set(team);
  // The nearest explorer takes each console, closest pair first.
  const pairs = team
    .flatMap((explorer) =>
      maps.map((map) => ({ explorer, map, cost: map.get(explorer.at) ?? far })),
    )
    .sort((a, b) => a.cost - b.cost);
  const taken = new Set<Map<number, number>>();
  for (const { explorer, map } of pairs) {
    if (!free.has(explorer) || taken.has(map)) continue;
    free.delete(explorer);
    taken.add(map);
    goals.set(explorer.id, map);
  }
  const loot = tilesOf("loot").filter(({ id }) => !state.looted[id]);
  const lootMap = distances(
    state,
    loot.map(({ id }) => id),
    4,
  );
  const gateMap = distances(
    state,
    tilesOf("gate", section).flatMap(({ next }) =>
      next.filter(
        (id) => tiles[id].section && tiles[id].section <= section && tiles[id].kind !== "gate",
      ),
    ),
    4,
  );
  for (const explorer of free)
    goals.set(explorer.id, explorer.power < FULL_POWER && loot.length ? lootMap : gateMap);
  // Nearly out of power, with loot close by: fetch it first.
  for (const explorer of team) {
    if (explorer.power === 1 && (lootMap.get(explorer.at) ?? far) <= 4)
      goals.set(explorer.id, lootMap);
  }
  return goals;
}

/** The computer's next action for the explorers. */
export function nextForExplorers(state: State): Action {
  const goals = findGoals(state);
  const team = living(state);
  const costOf = (explorer: Explorer, id = explorer.at) => goals.get(explorer.id)?.get(id) ?? far;

  // Whoever is closest goes first, so they don't get in each other's way.
  const movers = team.filter(({ moves }) => moves > 0).sort((a, b) => costOf(a) - costOf(b));
  for (const explorer of movers) {
    const here = tiles[explorer.at];
    if (here.kind === "console" && here.section === state.reached && state.locked[here.section]) {
      return { type: "hack", explorer: explorer.id };
    }
    let best = costOf(explorer);
    let path: number[] | undefined;
    for (const [id, way] of findPaths(state, explorer.at, explorer.moves, true)) {
      const cost = costOf(explorer, id);
      if (cost < best || (cost === best && path && way.length < path.length)) {
        best = cost;
        path = way;
      }
    }
    if (path) return { type: "walk", explorer: explorer.id, path };
  }

  // A battle costs the same power whoever starts it, so only fight for a friend or to clear the way.
  for (const explorer of team) {
    if (explorer.acted || explorer.power < 2) continue;
    const target = state.mutants.find(({ at }) => inReach(explorer.at, at));
    if (!target) continue;
    const saves = team.some(
      (other) => other.power < explorer.power && inReach(other.at, target.at),
    );
    // It hasn't moved at all, so something is in the way.
    const stuck = explorer.moves === EXPLORER_MOVES;
    const here = costOf(explorer);
    const blocks = stuck && costOf(explorer, target.at) < here;
    if (saves || blocks) return { type: "shoot", explorer: explorer.id, mutant: target.id };
  }
  return { type: "end" };
}

/** The computer's next action for the Game Master. */
export function nextForMaster(state: State): Action {
  const team = living(state);
  const goal =
    state.reached === 4
      ? distances(
          state,
          tilesOf("exit").map(({ id }) => id),
        )
      : distances(
          state,
          tilesOf("console", state.reached).map(({ id }) => id),
          4,
        );
  // Weak explorers are worth catching, and so are the ones about to get somewhere.
  const worth = ({ at, power }: Explorer) =>
    (4 - power) * 3 - Math.min(20, goal.get(at) ?? 20) * 0.35;
  const targets = [...team].sort((a, b) => worth(b) - worth(a));
  const hunt = targets.map((target) => ({ target, map: distances(state, [target.at]) }));

  if (state.steps > 0) {
    // Bring in whichever mutants can get next to someone, nearest first.
    let best: { mutant: Mutant; path: number[]; score: number } | undefined;
    for (const mutant of state.mutants) {
      if (team.some(({ at }) => inReach(mutant.at, at))) continue;
      for (const [id, path] of findPaths(state, mutant.at, state.steps)) {
        for (const { target, map } of hunt) {
          const left = Math.max(0, (map.get(id) ?? far) - 1);
          const before = Math.max(0, (map.get(mutant.at) ?? far) - 1);
          if (left >= before) continue;
          const score = -left * 2 - path.length * 0.5 + worth(target) * 0.4;
          if (!best || score > best.score) best = { mutant, path, score };
        }
      }
    }
    if (best) return { type: "creep", mutant: best.mutant.id, path: best.path };
  }

  if (state.actions > 0) {
    for (const target of targets) {
      const biter = state.mutants.find(({ at }) => inReach(at, target.at));
      if (biter) return { type: "bite", mutant: biter.id, explorer: target.id };
    }
    const spots = tilesOf("spawn")
      .filter(({ id }) => canSpawn(state, id))
      .map(({ id }) => ({
        id,
        score: Math.max(
          ...hunt.map(({ target, map }) => worth(target) - (map.get(id) ?? 40) * 0.8),
        ),
      }))
      .sort((a, b) => b.score - a.score);
    if (spots.length) return { type: "spawn", tile: spots[0].id };
  }
  return { type: "end" };
}
