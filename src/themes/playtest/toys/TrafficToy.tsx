"use client";

import { type KeyboardEvent, type MouseEvent, type PointerEvent, useRef, useState } from "react";
import { ToyFrame } from "./ToyFrame";
import styles from "./toys.module.scss";
import { type Painter, pointIn, useCanvasToy } from "./useCanvasToy";

type Kind = "truck" | "van" | "cone";
type Thing = { x: number; lane: number; kind: Kind; passed: boolean };

const LANES = 3;
/** How long each thing is, in lane widths */
const lengths: Record<Kind, number> = { truck: 2.3, van: 1.35, cone: 0.4 };
const CAR = 1.45;

/** The original sketch turned on its side: a road seen from above, driving to the right. */
function createGame(onChange: (passed: number, best: number) => void) {
  let width = 0;
  let height = 0;
  let things: Thing[] = [];
  let travelled = 0;
  let untilNext = 0;
  let open = 1;
  let lane = 1;
  /** The car's place across the road, which follows `lane` */
  let across = 1;
  let passed = 0;
  let best = 0;
  let crashed = 0;
  /** Seconds the car keeps driving itself. It does until somebody plays. */
  let hands = 0;

  const top = () => height * 0.3;
  const size = () => (height * 0.56) / LANES;
  const carX = () => Math.max(size() * 1.1, width * 0.2);
  const laneY = (index: number) => top() + (index + 0.5) * size();

  const addRow = () => {
    // One lane always stays free, and it's never more than one lane from the last free one.
    open = Math.max(0, Math.min(LANES - 1, open + Math.floor(Math.random() * 3) - 1));
    const cones = Math.random() < 0.25;
    for (let index = 0; index < LANES; index++) {
      if (index === open || (!cones && Math.random() < 0.3)) continue;
      const kind = cones ? "cone" : Math.random() < 0.6 ? "truck" : "van";
      things.push({
        x: width + size() * (1.5 + (cones ? 0 : Math.random() * 0.8)),
        lane: index,
        kind,
        passed: false,
      });
    }
  };

  const restart = () => {
    things = [];
    untilNext = 0;
    passed = 0;
    lane = 1;
    open = 1;
  };

  const driveItself = () => {
    const ahead = things
      .filter(({ x }) => x > carX() - size() * 1.7)
      .sort((a, b) => a.x - b.x)
      .filter(({ x }, _, [first]) => x < first.x + size() * 2);
    const near = ahead.filter(({ x }) => x < carX() + size() * 5.5);
    if (!near.some((thing) => thing.lane === lane)) return;
    const free = [0, 1, 2].filter((index) => !ahead.some((thing) => thing.lane === index));
    const next = free.sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane))[0];
    if (next !== undefined) lane += Math.sign(next - lane);
  };

  const update = (dt: number) => {
    if (crashed > 0) {
      crashed -= dt;
      if (crashed <= 0) {
        restart();
        onChange(passed, best);
      }
      return;
    }
    hands = Math.max(0, hands - dt);
    if (!hands) driveItself();

    const speed = size() * (4.6 + Math.min(4, passed * 0.05));
    travelled += speed * dt;
    untilNext -= speed * dt;
    if (untilNext <= 0) {
      addRow();
      untilNext = size() * (5.4 + Math.random() * 1.6);
    }
    across += (lane - across) * (1 - Math.exp(-11 * dt));

    let changed = false;
    for (const thing of things) {
      thing.x -= speed * dt;
      const gap = Math.abs(thing.x - carX());
      const touching =
        gap < ((lengths[thing.kind] + CAR) / 2) * size() * 0.92 &&
        Math.abs(thing.lane - across) < 0.62;
      if (touching) {
        crashed = 1.5;
        return;
      }
      if (!thing.passed && thing.x < carX() - size() * 1.6) {
        thing.passed = true;
        passed += 1;
        best = Math.max(best, passed);
        changed = true;
      }
    }
    things = things.filter(({ x }) => x > -size() * 2);
    if (changed) onChange(passed, best);
  };

  const box = (
    ctx: CanvasRenderingContext2D,
    color: string,
    x: number,
    y: number,
    w: number,
    h: number,
    r = 0,
  ) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };

  /** Repeats something along the road, moving with it. */
  const along = (every: number, draw: (x: number, index: number) => void) => {
    const shift = travelled % every;
    const first = Math.floor(travelled / every);
    for (let i = -1; i * every - shift < width + every; i++) draw(i * every - shift, first + i);
  };

  const scenery = (ctx: CanvasRenderingContext2D) => {
    const u = size();
    box(ctx, "#1f8fa6", 0, 0, width, height);
    // Waves, then wet and dry sand
    along(u * 1.7, (x, index) => {
      box(ctx, "#3fb0bf", x, height * (0.035 + 0.05 * (index % 3)), u * 0.9, u * 0.05, 9);
    });
    const beach = (color: string, y: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width + 12; x += 12) {
        ctx.lineTo(x, y + Math.sin((x + travelled) / (u * 0.7)) * u * 0.06);
      }
      ctx.lineTo(width, height);
      ctx.fill();
    };
    beach("#d9b77f", height * 0.17);
    beach("#f0d7a2", height * 0.195);
    box(ctx, "#4c9a4f", 0, top() + u * LANES, width, height);

    const roadTop = top() - u * 0.12;
    box(ctx, "#8d8b8a", 0, roadTop - u * 0.12, width, u * (LANES + 0.48));
    box(ctx, "#3d4046", 0, roadTop, width, u * (LANES + 0.24));
    box(ctx, "#f2f2ee", 0, top() - u * 0.02, width, u * 0.04);
    box(ctx, "#f2f2ee", 0, top() + u * LANES - u * 0.02, width, u * 0.04);
    along(u * 1.5, (x) => {
      for (let line = 1; line < LANES; line++) {
        box(ctx, "#ffc629", x, top() + line * u - u * 0.025, u * 0.75, u * 0.05);
      }
    });
    along(u * 3.1, (x, index) => {
      const y = index % 2 ? height * 0.235 : top() + u * (LANES + 0.55);
      const tall = u * (0.42 + 0.1 * (index % 3));
      ctx.save();
      ctx.translate(x, y);
      for (const [color, dx, dy] of [
        ["rgb(0 0 0 / 22%)", u * 0.12, u * 0.12],
        ["#2f7d3a", 0, 0],
      ] as const) {
        ctx.fillStyle = color;
        for (let leaf = 0; leaf < 7; leaf++) {
          ctx.save();
          ctx.translate(dx, dy);
          ctx.rotate((leaf / 7) * Math.PI * 2 + index);
          ctx.beginPath();
          ctx.ellipse(tall * 0.5, 0, tall * 0.52, tall * 0.13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
      box(ctx, "#8b5a33", x - u * 0.05, y - u * 0.05, u * 0.1, u * 0.1, u * 0.05);
    });
  };

  const vehicle = (ctx: CanvasRenderingContext2D, { x, lane: index, kind }: Thing) => {
    const u = size();
    const y = laneY(index);
    const long = lengths[kind] * u;
    ctx.save();
    ctx.translate(x, y);
    if (kind === "cone") {
      box(ctx, "rgb(0 0 0 / 25%)", -u * 0.14, -u * 0.12, u * 0.4, u * 0.4, 4);
      box(ctx, "#d9541e", -u * 0.2, -u * 0.2, u * 0.4, u * 0.4, 4);
      for (const [color, radius] of [
        ["#ff7a33", 0.16],
        ["#ffffff", 0.115],
        ["#ff7a33", 0.07],
      ] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, u * radius, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const [paint, roof] = kind === "truck" ? ["#1f4fd1", "#3b6cf0"] : ["#e8e4da", "#ffffff"];
      const half = u * (kind === "truck" ? 0.37 : 0.31);
      box(ctx, "rgb(0 0 0 / 25%)", -long / 2 + 6, -half + 7, long, half * 2, u * 0.08);
      box(ctx, paint, -long / 2, -half, long, half * 2, u * 0.08);
      const cab = u * 0.62;
      box(ctx, roof, -long / 2 + 3, -half + 4, long - cab - 6, half * 2 - 8, u * 0.05);
      box(ctx, "#14202c", long / 2 - cab * 0.55, -half + u * 0.08, u * 0.2, half * 2 - u * 0.16, 4);
      for (const side of [-1, 1]) {
        box(ctx, "#ff3b2a", -long / 2 - 2, side * (half - u * 0.09) - u * 0.05, 5, u * 0.1, 2);
      }
    }
    ctx.restore();
  };

  const sportsCar = (ctx: CanvasRenderingContext2D) => {
    const u = size();
    const long = CAR * u;
    const half = u * 0.29;
    const spin = crashed > 0 ? (1.5 - crashed) * 5 * Math.exp(-(1.5 - crashed) * 1.4) : 0;
    ctx.save();
    ctx.translate(carX(), laneY(across));
    ctx.rotate((lane - across) * 0.22 + spin);
    box(ctx, "rgb(0 0 0 / 28%)", -long / 2 + 5, -half + 6, long, half * 2, u * 0.16);
    for (const [x, side] of [
      [-0.3, -1],
      [-0.3, 1],
      [0.3, -1],
      [0.3, 1],
    ]) {
      box(ctx, "#111", x * long - u * 0.13, side * half - u * 0.05, u * 0.26, u * 0.1, 3);
    }
    box(ctx, "#d3141c", -long / 2, -half, long, half * 2, u * 0.17);
    box(ctx, "#ee2a2f", -long * 0.44, -half * 0.8, long * 0.9, half * 1.6, u * 0.14);
    box(ctx, "#1a2530", -long * 0.27, -half * 0.74, long * 0.46, half * 1.48, u * 0.12);
    box(ctx, "#ee2a2f", -long * 0.19, -half * 0.62, long * 0.24, half * 1.24, u * 0.08);
    box(ctx, "#a80d14", -long * 0.49, -half * 0.94, u * 0.13, half * 1.88, 4);
    for (const side of [-1, 1]) {
      box(ctx, "#fff6cf", long * 0.42, side * half * 0.66 - u * 0.05, u * 0.09, u * 0.1, 3);
    }
    ctx.restore();

    if (crashed > 0) {
      ctx.fillStyle = "#171200";
      ctx.strokeStyle = "#ffc629";
      const text = "Crashed!";
      ctx.font = `800 ${Math.round(u * 0.62)}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const wide = ctx.measureText(text).width + u * 0.7;
      box(ctx, "#ffc629", width / 2 - wide / 2, height * 0.52 - u * 0.5, wide, u, u * 0.14);
      ctx.fillStyle = "#171200";
      ctx.fillText(text, width / 2, height * 0.525);
    }
  };

  const painter: Painter = {
    resize(nextWidth, nextHeight) {
      const ratio = height ? nextHeight / height : 1;
      for (const thing of things) thing.x *= ratio;
      width = nextWidth;
      height = nextHeight;
    },
    frame(ctx, dt) {
      if (dt) update(dt);
      scenery(ctx);
      for (const thing of things) vehicle(ctx, thing);
      sportsCar(ctx);
    },
  };

  const steer = (next: number) => {
    hands = 9;
    if (crashed <= 0) lane = Math.max(0, Math.min(LANES - 1, next));
  };

  return {
    painter,
    steerBy: (step: number) => steer(lane + step),
    steerTo: (y: number) => steer(Math.floor((y - top()) / size())),
  };
}

export function TrafficToy() {
  const gameRef = useRef<ReturnType<typeof createGame> | null>(null);
  const [tally, setTally] = useState({ passed: 0, best: 0 });
  const { canvasRef, paused, togglePaused, wake } = useCanvasToy(() => {
    gameRef.current = createGame((passed, best) => setTally({ passed, best }));
    return gameRef.current.painter;
  });

  const steerTo = (event: MouseEvent<HTMLCanvasElement>) => {
    wake();
    gameRef.current?.steerTo(pointIn(event, event.currentTarget).y);
  };

  // A mouse steers on press. Touch waits for the tap to finish, so scrolling past does nothing.
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === "mouse" && event.button === 0) steerTo(event);
  };

  const onClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if ((event.nativeEvent as globalThis.PointerEvent).pointerType !== "mouse") steerTo(event);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    wake();
    gameRef.current?.steerBy(step);
  };

  return (
    <ToyFrame
      hint="Click a lane to steer"
      score={tally.best ? `${tally.passed} passed, best ${tally.best}` : "Nothing passed yet"}
      paused={paused}
      onTogglePaused={togglePaused}
    >
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas is played with the keyboard */}
      <canvas
        ref={canvasRef}
        className={`${styles.canvas} ${styles.press}`}
        tabIndex={0}
        role="application"
        aria-label="Driving toy. Press the up and down arrows to change lanes."
        onPointerDown={onPointerDown}
        onClick={onClick}
        onKeyDown={onKeyDown}
      />
    </ToyFrame>
  );
}
