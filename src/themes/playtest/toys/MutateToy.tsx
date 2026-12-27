"use client";

import { type KeyboardEvent, type MouseEvent, type PointerEvent, useRef, useState } from "react";
import { ToyFrame } from "./ToyFrame";
import styles from "./toys.module.scss";
import { type Painter, pointIn, useCanvasToy } from "./useCanvasToy";

/**
 * The real Mutate board, column by column, read from the layout in mt8.jpg.
 * W path, K wall, R red, B blue, Y orange, C ice, G green
 */
const BOARD = [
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

const palette: Record<string, [top: string, left: string, right: string]> = {
  W: ["#f3eee6", "#b9ab9b", "#988a7b"],
  K: ["#35302f", "#1c1919", "#100e0e"],
  R: ["#e8492a", "#a52f18", "#7f2210"],
  B: ["#3450c8", "#22378f", "#18286b"],
  Y: ["#f2952b", "#b2661a", "#8a4d11"],
  C: ["#a9e2de", "#6fa9a5", "#54847f"],
  G: ["#86d83a", "#579424", "#417017"],
};

const TILT = 0.78;
const ROOT3 = Math.sqrt(3);
const CORNERS = Array.from({ length: 6 }, (_, index) => {
  const angle = (index * Math.PI) / 3;
  return [Math.cos(angle), Math.sin(angle) * TILT] as const;
});

type Tile = {
  col: number;
  row: number;
  kind: string;
  /** Centre on the flat board, in tile widths */
  x: number;
  y: number;
  height: number;
  speed: number;
  glow: number;
};
type Pulse = { x: number; y: number; age: number };

function createBoard() {
  let width = 0;
  let height = 0;
  let radius = 20;
  let hovered: Tile | null = null;
  let pulses: Pulse[] = [];
  let nextPulse = 1.2;

  const makeTiles = () =>
    BOARD.flatMap((column, col) =>
      [...column].map((kind, row): Tile => {
        const x = col * 1.5;
        const y = (row + (col % 2 ? 0 : 0.5)) * ROOT3;
        return { col, row, kind, x, y, height: kind === "K" ? 0.95 : 0.14, speed: 0, glow: 0 };
      }),
    ).sort((a, b) => a.y - b.y);

  let tiles = makeTiles();
  const middle = { x: 11 * 1.5, y: 6 * ROOT3 };

  const place = (tile: Tile) => ({
    x: width / 2 + (tile.x - middle.x) * radius,
    y: height / 2 + (tile.y - middle.y) * radius * TILT + radius * 0.4,
  });

  const update = (dt: number) => {
    nextPulse -= dt;
    if (nextPulse <= 0) {
      const lamps = tiles.filter((tile) => tile.kind !== "W" && tile.kind !== "K");
      const lamp = lamps[Math.floor(Math.random() * lamps.length)];
      pulses.push({ x: lamp.x, y: lamp.y, age: 0 });
      nextPulse = 4.5;
    }

    for (const pulse of pulses) {
      const before = pulse.age * 11;
      pulse.age += dt;
      const now = pulse.age * 11;
      for (const tile of tiles) {
        const distance = Math.hypot(tile.x - pulse.x, tile.y - pulse.y);
        if (distance >= before && distance < now) {
          tile.speed += 5 / (1 + distance * 0.12);
          if (tile.kind !== "W" && tile.kind !== "K") tile.glow = 1;
        }
      }
    }
    pulses = pulses.filter((pulse) => pulse.age < 3.6);

    for (const tile of tiles) {
      let target = tile.kind === "K" ? 0.95 : 0.14;
      if (hovered) {
        const distance = Math.hypot(tile.x - hovered.x, tile.y - hovered.y);
        target += 0.5 * Math.exp(-(distance * distance) / 3);
      }
      tile.speed += ((target - tile.height) * 130 - tile.speed * 13) * dt;
      tile.height = Math.max(0.02, tile.height + tile.speed * dt);
      tile.glow = Math.max(0, tile.glow - dt * 1.1);
    }
  };

  const drawTile = (ctx: CanvasRenderingContext2D, tile: Tile, selected: boolean) => {
    const { x, y } = place(tile);
    const size = radius * 0.95;
    if (x < -radius || x > width + radius || y < -radius * 2 || y > height + radius * 3) return;

    const lift = tile.height * radius;
    const corner = (index: number, up: number): [number, number] => [
      x + CORNERS[index][0] * size,
      y + CORNERS[index][1] * size - up,
    ];
    const face = (points: [number, number][]) => {
      ctx.beginPath();
      points.forEach(([px, py], index) => (index ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fill();
    };

    const [top, left, right] = palette[tile.kind];
    ctx.fillStyle = right;
    face([corner(0, lift), corner(1, lift), corner(1, 0), corner(0, 0)]);
    ctx.fillStyle = left;
    face([corner(1, lift), corner(2, lift), corner(2, 0), corner(1, 0)]);
    ctx.fillStyle = right;
    face([corner(2, lift), corner(3, lift), corner(3, 0), corner(2, 0)]);

    const outline = [0, 1, 2, 3, 4, 5].map((index) => corner(index, lift));
    ctx.fillStyle = top;
    face(outline);
    if (tile.glow > 0) {
      ctx.fillStyle = `rgba(255, 250, 225, ${tile.glow * 0.75})`;
      face(outline);
    }
    if (selected) {
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  };

  let keyboardTile: Tile | null = null;

  const painter: Painter = {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      radius = Math.max(width / 33, height / (11 * ROOT3 * TILT));
    },
    frame(ctx, dt) {
      if (dt) update(dt);
      ctx.fillStyle = "#2c1a13";
      ctx.fillRect(0, 0, width, height);
      for (const tile of tiles) drawTile(ctx, tile, tile === keyboardTile);
    },
  };

  /** The tile under a point, checking the ones in front first because walls overlap those behind. */
  const tileAt = (x: number, y: number) => {
    for (let index = tiles.length - 1; index >= 0; index--) {
      const tile = tiles[index];
      const centre = place(tile);
      const dx = Math.abs(x - centre.x) / radius;
      const dy = Math.abs(y - (centre.y - tile.height * radius)) / (radius * TILT);
      if (dy <= ROOT3 / 2 && dx <= 1 - dy / ROOT3) return tile;
    }
    return null;
  };

  const press = (tile: Tile | null) => {
    if (!tile) return false;
    pulses.push({ x: tile.x, y: tile.y, age: 0 });
    nextPulse = 7;
    if (tile.kind !== "W" && tile.kind !== "K") return false;
    tile.kind = tile.kind === "W" ? "K" : "W";
    return true;
  };

  return {
    painter,
    hover(x: number, y: number) {
      hovered = tileAt(x, y);
    },
    leave() {
      hovered = null;
    },
    pressAt: (x: number, y: number) => press(tileAt(x, y)),
    pressKeyboardTile: () => press(keyboardTile),
    focus() {
      keyboardTile ??= tiles.find((tile) => tile.col === 11 && tile.row === 5) ?? null;
      hovered = keyboardTile;
    },
    blur() {
      keyboardTile = null;
      hovered = null;
    },
    move(dx: number, dy: number) {
      const from = keyboardTile;
      if (!from) return;
      // The closest tile in that direction that is still on screen
      const options = tiles
        .filter((tile) => {
          const { x, y } = place(tile);
          const ahead = (tile.x - from.x) * dx + (tile.y - from.y) * dy;
          return ahead > 0.5 && x > radius && x < width - radius && y > radius && y < height;
        })
        .map((tile) => {
          const aside = Math.abs((tile.x - from.x) * dy) + Math.abs((tile.y - from.y) * dx);
          return { tile, cost: Math.hypot(tile.x - from.x, tile.y - from.y) + aside };
        })
        .sort((a, b) => a.cost - b.cost);
      if (options[0]) keyboardTile = options[0].tile;
      hovered = keyboardTile;
    },
    reset() {
      tiles = makeTiles();
      pulses = [{ ...middle, age: 0 }];
      hovered = null;
      keyboardTile = null;
    },
  };
}

const arrows: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function MutateToy() {
  const boardRef = useRef<ReturnType<typeof createBoard> | null>(null);
  const [changed, setChanged] = useState(0);
  const { canvasRef, paused, togglePaused, wake } = useCanvasToy(() => {
    boardRef.current = createBoard();
    return boardRef.current.painter;
  });

  const count = (didChange?: boolean) => {
    wake();
    if (didChange) setChanged((value) => value + 1);
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = pointIn(event, event.currentTarget);
    boardRef.current?.hover(x, y);
  };

  const onClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = pointIn(event, event.currentTarget);
    count(boardRef.current?.pressAt(x, y));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const arrow = arrows[event.key];
    if (arrow) {
      event.preventDefault();
      boardRef.current?.focus();
      boardRef.current?.move(...arrow);
      wake();
    } else if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) count(boardRef.current?.pressKeyboardTile());
    }
  };

  return (
    <ToyFrame
      hint="Click a tile to raise or drop it"
      score={changed ? `${changed} ${changed === 1 ? "tile" : "tiles"} changed` : ""}
      paused={paused}
      onTogglePaused={togglePaused}
      actions={
        <button
          type="button"
          className={styles.control}
          disabled={!changed}
          onClick={() => {
            boardRef.current?.reset();
            setChanged(0);
            wake();
          }}
        >
          Reset
        </button>
      }
    >
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas is played with the keyboard */}
      <canvas
        ref={canvasRef}
        className={`${styles.canvas} ${styles.press}`}
        tabIndex={0}
        role="application"
        aria-label="Mutate board toy. Use the arrow keys to pick a tile, and space to raise or drop it."
        onPointerMove={onPointerMove}
        onPointerLeave={() => boardRef.current?.leave()}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onBlur={() => boardRef.current?.blur()}
      />
    </ToyFrame>
  );
}
