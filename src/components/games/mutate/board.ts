/**
 * The real Mutate board, column by column, read from a photo of it.
 * W path, K wall, R door, B console, Y mutant spawn, C start and exit, G loot
 */
const LAYOUT = [
  "BWWKKKWWWWC",
  "WWWKWWWWWWWC",
  "WWKWWWWKKKK",
  "YWRWWKRKWYKB",
  "KKWWKWWWWKW",
  "YWKWWKWWBKWW",
  "WWKWWKKKKWW",
  "WWRWWWRWWKWW",
  "WWKWKKKWWRW",
  "BWWKWWWRWWKY",
  "WWWKWWWKWWK",
  "KKKKGWWGKWWK",
  "CCCKWWWKWWW",
  "KRRKRWWRWWWW",
  "WWKWKKKWWWB",
  "KWWKWKWRWWWW",
  "KWWKWWWKWWW",
  "YKWWWWWKRKKK",
  "WRWWWKKWWWW",
  "WWKKRKYKWWWY",
  "WKWWWWWKWWW",
  "WWKWWWWKWWWW",
  "BWKWWWBKWWB",
];

export type TileKind =
  | "path"
  | "wall"
  | "door"
  | "gate"
  | "console"
  | "spawn"
  | "start"
  | "exit"
  | "loot";

export type Tile = {
  id: number;
  col: number;
  row: number;
  kind: TileKind;
  /** 1 to 3, or 4 for the exit. Walls are 0. A gate belongs to the section it opens from. */
  section: number;
  /** Rooms behind the same door share a number, so a whole room can light up together. */
  room: number;
  /** Centre on the table, in tile radiuses, with the middle of the board at 0, 0 */
  x: number;
  z: number;
  next: number[];
};

/** The main doors. Opening section 1's gate lets you into section 2, and so on. */
const GATES: Record<number, string[]> = {
  1: ["7,6", "9,7", "13,7"],
  2: ["15,7", "13,4"],
  3: ["13,1", "13,2"],
};
/** Which section each room belongs to, by one tile inside it. */
const ROOMS: [tile: string, section: number][] = [
  ["0,0", 1],
  ["0,10", 1],
  ["5,8", 1],
  ["5,0", 1],
  ["14,10", 2],
  ["3,11", 2],
  ["22,10", 2],
  ["15,2", 3],
  ["22,0", 3],
  ["22,6", 3],
  ["12,0", 4],
];

const ROOT3 = Math.sqrt(3);
const kinds: Record<string, TileKind> = {
  W: "path",
  K: "wall",
  R: "door",
  B: "console",
  Y: "spawn",
  G: "loot",
};

function createTiles() {
  const byPlace = new Map<string, Tile>();
  const tiles: Tile[] = [];
  LAYOUT.forEach((column, col) => {
    [...column].forEach((letter, row) => {
      const place = `${col},${row}`;
      const gate = Object.entries(GATES).find(([, places]) => places.includes(place));
      const tile: Tile = {
        id: tiles.length,
        col,
        row,
        kind: gate ? "gate" : letter === "C" ? (col < 3 ? "start" : "exit") : kinds[letter],
        section: gate ? Number(gate[0]) : 0,
        room: -1,
        x: (col - (LAYOUT.length - 1) / 2) * 1.5,
        // The shorter, even columns sit half a tile lower.
        z: (row - 5.5 + (col % 2 === 0 ? 0.5 : 0)) * ROOT3,
        next: [],
      };
      tiles.push(tile);
      byPlace.set(place, tile);
    });
  });

  for (const tile of tiles) {
    const { col, row } = tile;
    const upper = col % 2 === 0 ? row : row - 1;
    for (const place of [
      [col, row - 1],
      [col + 1, upper],
      [col + 1, upper + 1],
      [col, row + 1],
      [col - 1, upper + 1],
      [col - 1, upper],
    ]) {
      const next = byPlace.get(place.join(","));
      if (next) tile.next.push(next.id);
    }
  }

  // Flood each room, stopping at walls and doors.
  ROOMS.forEach(([place, section], room) => {
    const first = byPlace.get(place);
    const queue = first ? [first] : [];
    while (queue.length) {
      const tile = queue.pop();
      if (!tile || tile.room >= 0 || ["wall", "door", "gate"].includes(tile.kind)) continue;
      tile.room = room;
      tile.section = section;
      queue.push(...tile.next.map((id) => tiles[id]));
    }
  });
  for (const tile of tiles) {
    if (tile.kind !== "door") continue;
    // A room door belongs to the section on both sides of it.
    tile.section = tiles[tile.next.find((id) => tiles[id].section) ?? 0].section;
  }
  return tiles;
}

export const tiles = createTiles();
export const tilesOf = (kind: TileKind, section?: number) =>
  tiles.filter((tile) => tile.kind === kind && (!section || tile.section === section));
