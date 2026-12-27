"use client";

import { type KeyboardEvent, type MouseEvent, type PointerEvent, useRef, useState } from "react";
import { ToyFrame } from "./ToyFrame";
import styles from "./toys.module.scss";
import { type Painter, pointIn, useCanvasToy } from "./useCanvasToy";

type Point = [number, number];
type Duck = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  flap: number;
  turnIn: number;
  hit: boolean;
  spin: number;
};
type Feather = { x: number; y: number; vx: number; vy: number; angle: number; life: number };
type Shot = { x: number; y: number; life: number };

const DUCKS = 3;

function createGame() {
  let width = 0;
  let height = 0;
  let ducks: Duck[] = [];
  let feathers: Feather[] = [];
  let shots: Shot[] = [];
  let spawnIn = 0;

  const unit = () => Math.min(width, height * 1.3);

  const spawn = (somewhere = false) => {
    const fromLeft = Math.random() < 0.5;
    const speed = unit() * (0.16 + Math.random() * 0.1);
    ducks.push({
      x: width * (fromLeft ? 0.1 + Math.random() * 0.3 : 0.6 + Math.random() * 0.3),
      y: somewhere ? height * (0.2 + Math.random() * 0.35) : height * 0.86,
      vx: speed * (fromLeft ? 1 : -1),
      vy: -speed * (0.5 + Math.random() * 0.4),
      size: Math.max(22, unit() * (0.045 + Math.random() * 0.012)),
      flap: Math.random() * 6,
      turnIn: 0.8 + Math.random(),
      hit: false,
      spin: 0,
    });
  };

  const update = (dt: number) => {
    spawnIn -= dt;
    if (ducks.length < DUCKS && spawnIn <= 0) {
      spawn();
      spawnIn = 0.7 + Math.random() * 0.8;
    }

    for (const duck of ducks) {
      if (duck.hit) {
        duck.vy += height * 1.5 * dt;
        duck.spin += dt * 5 * Math.sign(duck.vx || 1);
      } else {
        duck.flap += dt * 15;
        duck.turnIn -= dt;
        if (duck.turnIn <= 0) {
          duck.vy = unit() * (Math.random() * 0.26 - 0.15);
          duck.turnIn = 0.6 + Math.random() * 1.2;
        }
        if (duck.y < height * 0.12) duck.vy = Math.abs(duck.vy);
        if (duck.y > height * 0.62 && duck.vy > 0) duck.vy = -duck.vy;
      }
      duck.x += duck.vx * dt;
      duck.y += duck.vy * dt;
    }
    ducks = ducks.filter(
      (duck) => duck.y < height * 1.1 && duck.x > -duck.size * 3 && duck.x < width + duck.size * 3,
    );

    for (const feather of feathers) {
      feather.vy += height * 0.25 * dt;
      feather.vx *= 1 - dt * 1.5;
      feather.x += feather.vx * dt;
      feather.y += feather.vy * dt;
      feather.angle += dt * 4;
      feather.life -= dt;
    }
    feathers = feathers.filter((feather) => feather.life > 0);
    for (const shot of shots) shot.life -= dt * 3;
    shots = shots.filter((shot) => shot.life > 0);
  };

  const shape = (ctx: CanvasRenderingContext2D, color: string, points: Point[]) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  };

  /** Scenery points are given as fractions of the stage. */
  const land = (ctx: CanvasRenderingContext2D, color: string, points: Point[]) =>
    shape(
      ctx,
      color,
      points.map(([x, y]) => [x * width, y * height]),
    );

  const tree = (ctx: CanvasRenderingContext2D, x: number, base: number, size: number) => {
    const at = ([px, py]: Point): Point => [x * width + px * size, base * height + py * size];
    const part = (color: string, points: Point[]) => shape(ctx, color, points.map(at));
    part("#4b2a2c", [
      [-0.05, 0],
      [0.05, 0],
      [0.03, -0.6],
      [-0.03, -0.6],
    ]);
    part("#9c6420", [
      [-0.55, -0.45],
      [0, -0.3],
      [0.55, -0.5],
      [0.4, -0.95],
      [-0.35, -0.95],
    ]);
    part("#c98a2a", [
      [-0.5, -0.65],
      [0.1, -0.5],
      [0.35, -0.95],
      [0, -1.3],
      [-0.4, -1.05],
    ]);
    part("#e5ad45", [
      [-0.4, -0.95],
      [-0.05, -0.8],
      [0.12, -1.25],
      [-0.1, -1.38],
    ]);
  };

  const scenery = (ctx: CanvasRenderingContext2D) => {
    const sky = ["#ee8a5c", "#f29a69", "#f5ab7c", "#f4b695", "#efb4ab", "#e3a8bb"];
    sky.forEach((color, index) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, (index * height * 0.72) / sky.length, width, height * 0.13);
    });
    ctx.fillStyle = "#ffe9b8";
    ctx.beginPath();
    ctx.arc(width * 0.7, height * 0.5, unit() * 0.1, 0, Math.PI * 2);
    ctx.fill();

    land(ctx, "#a377ab", [
      [0, 0.72],
      [0, 0.55],
      [0.12, 0.46],
      [0.24, 0.57],
      [0.4, 0.42],
      [0.56, 0.58],
      [0.72, 0.49],
      [0.88, 0.56],
      [1, 0.47],
      [1, 0.72],
    ]);
    land(ctx, "#8a5f9a", [
      [0.12, 0.46],
      [0.24, 0.57],
      [0.2, 0.72],
      [0.1, 0.72],
    ]);
    land(ctx, "#8a5f9a", [
      [0.4, 0.42],
      [0.56, 0.58],
      [0.52, 0.72],
      [0.38, 0.72],
    ]);
    land(ctx, "#8a5f9a", [
      [0.72, 0.49],
      [0.88, 0.56],
      [0.86, 0.72],
      [0.7, 0.72],
    ]);
    land(ctx, "#6a4583", [
      [0, 0.7],
      [0.18, 0.62],
      [0.38, 0.69],
      [0.62, 0.61],
      [0.82, 0.68],
      [1, 0.62],
      [1, 0.8],
      [0, 0.8],
    ]);

    tree(ctx, 0.08, 0.8, unit() * 0.3);
    tree(ctx, 0.93, 0.79, unit() * 0.36);
    tree(ctx, 0.79, 0.77, unit() * 0.17);
    land(ctx, "#86902f", [
      [0, 0.77],
      [0.3, 0.73],
      [0.65, 0.77],
      [1, 0.73],
      [1, 0.9],
      [0, 0.9],
    ]);
  };

  const meadow = (ctx: CanvasRenderingContext2D) => {
    land(ctx, "#5c7427", [
      [0, 0.85],
      [0.25, 0.81],
      [0.55, 0.86],
      [0.8, 0.82],
      [1, 0.86],
      [1, 1],
      [0, 1],
    ]);
    const blades = Math.ceil(width / 16);
    for (let i = 0; i <= blades; i++) {
      const x = i * 16;
      const tall = height * (0.05 + 0.05 * Math.abs(Math.sin(i * 12.9)));
      shape(ctx, i % 3 ? "#3f571d" : "#4c6721", [
        [x - 9, height],
        [x + 9, height],
        [x + Math.sin(i * 7.3) * 9, height - tall],
      ]);
    }
  };

  const drawDuck = (ctx: CanvasRenderingContext2D, duck: Duck) => {
    ctx.save();
    ctx.translate(duck.x, duck.y);
    ctx.scale(duck.vx < 0 ? -duck.size : duck.size, duck.size);
    ctx.rotate(duck.hit ? Math.abs(duck.spin) : Math.max(-0.45, Math.min(0.35, duck.vy / unit())));

    const wing = duck.hit ? 0.5 : Math.sin(duck.flap);
    shape(ctx, "#5b351f", [
      [0.35, -0.2],
      [-0.25, -0.2],
      [-0.05, -0.2 - wing * 1.15],
    ]);
    shape(ctx, "#6d4226", [
      [-1.35, -0.18],
      [-0.6, -0.34],
      [0.35, -0.36],
      [0.85, -0.12],
      [0.3, 0.32],
      [-0.6, 0.2],
    ]);
    shape(ctx, "#d9c4a4", [
      [-0.75, 0.05],
      [0.4, 0.08],
      [0.3, 0.32],
      [-0.6, 0.2],
    ]);
    shape(ctx, "#4a2617", [
      [0.35, -0.36],
      [0.85, -0.12],
      [0.4, 0.2],
    ]);
    shape(ctx, "#f4efe4", [
      [0.55, -0.36],
      [0.72, -0.5],
      [0.95, -0.28],
      [0.82, -0.12],
    ]);
    shape(ctx, "#1f6b48", [
      [0.68, -0.5],
      [0.8, -0.82],
      [1.12, -0.84],
      [1.26, -0.6],
      [1.08, -0.36],
      [0.92, -0.3],
    ]);
    shape(ctx, "#f3b52f", [
      [1.22, -0.7],
      [1.66, -0.54],
      [1.18, -0.46],
    ]);
    ctx.fillStyle = duck.hit ? "#f4efe4" : "#120c08";
    ctx.beginPath();
    ctx.arc(1.03, -0.66, 0.06, 0, Math.PI * 2);
    ctx.fill();
    shape(ctx, "#8f5b34", [
      [0.3, -0.16],
      [-0.55, -0.1],
      [-0.5, -0.16 - wing * 1.35],
      [-0.15, -0.16 - wing * 1.2],
    ]);
    shape(ctx, "#3e63cf", [
      [-0.2, -0.13],
      [-0.55, -0.1],
      [-0.53, -0.13 - wing * 0.5],
      [-0.24, -0.13 - wing * 0.5],
    ]);
    ctx.restore();
  };

  const painter: Painter = {
    resize(nextWidth, nextHeight) {
      const first = !width;
      if (!first) {
        for (const duck of ducks) {
          duck.x *= nextWidth / width;
          duck.y *= nextHeight / height;
        }
      }
      width = nextWidth;
      height = nextHeight;
      if (first) for (let i = 0; i < DUCKS; i++) spawn(true);
    },
    frame(ctx, dt) {
      if (dt) update(dt);
      scenery(ctx);
      for (const duck of ducks) drawDuck(ctx, duck);
      meadow(ctx);
      for (const feather of feathers) {
        ctx.save();
        ctx.translate(feather.x, feather.y);
        ctx.rotate(feather.angle);
        ctx.globalAlpha = Math.min(1, feather.life);
        ctx.fillStyle = "#f4efe4";
        ctx.fillRect(-7, -2, 14, 4);
        ctx.restore();
      }
      for (const shot of shots) {
        ctx.strokeStyle = `rgba(43, 16, 56, ${shot.life})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(shot.x, shot.y, 10 + (1 - shot.life) * 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    },
  };

  return {
    painter,
    shoot(x: number, y: number) {
      shots.push({ x, y, life: 1 });
      const target = ducks
        .filter((duck) => !duck.hit)
        .map((duck) => ({ duck, distance: Math.hypot(duck.x - x, duck.y - y) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (!target || target.distance > Math.max(34, target.duck.size * 1.25)) return false;

      target.duck.hit = true;
      target.duck.vx *= 0.35;
      target.duck.vy = -height * 0.22;
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const speed = unit() * (0.1 + Math.random() * 0.2);
        feathers.push({
          x: target.duck.x,
          y: target.duck.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          angle,
          life: 1 + Math.random() * 0.7,
        });
      }
      return true;
    },
    /** Where the keyboard aims: the duck closest to the middle */
    aim() {
      const middle = { x: width / 2, y: height * 0.4 };
      return (
        ducks
          .filter((duck) => !duck.hit && duck.y < height * 0.78)
          .sort(
            (a, b) =>
              Math.hypot(a.x - middle.x, a.y - middle.y) -
              Math.hypot(b.x - middle.x, b.y - middle.y),
          )[0] ?? middle
      );
    },
  };
}

export function DuckToy() {
  const gameRef = useRef<ReturnType<typeof createGame> | null>(null);
  const [tally, setTally] = useState({ shots: 0, hits: 0 });
  const { canvasRef, paused, togglePaused, wake } = useCanvasToy(() => {
    gameRef.current = createGame();
    return gameRef.current.painter;
  });

  const shootAt = (x: number, y: number) => {
    wake();
    const hit = gameRef.current?.shoot(x, y);
    setTally(({ shots, hits }) => ({ shots: shots + 1, hits: hit ? hits + 1 : hits }));
  };

  // A mouse fires on press. Touch waits for the tap to finish, so scrolling past doesn't shoot.
  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const { x, y } = pointIn(event, event.currentTarget);
    shootAt(x, y);
  };

  const onClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if ((event.nativeEvent as globalThis.PointerEvent).pointerType === "mouse") return;
    const { x, y } = pointIn(event, event.currentTarget);
    shootAt(x, y);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    const target = gameRef.current?.aim();
    if (target && !event.repeat) shootAt(target.x, target.y);
  };

  return (
    <ToyFrame
      hint="Click the ducks"
      score={tally.shots ? `${tally.hits} of ${tally.shots} shots hit` : "No shots yet"}
      paused={paused}
      onTogglePaused={togglePaused}
    >
      {/* biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas is played with the keyboard */}
      <canvas
        ref={canvasRef}
        className={`${styles.canvas} ${styles.aim}`}
        tabIndex={0}
        role="application"
        aria-label="Duck shooting toy. Press space to shoot at the nearest duck."
        onPointerDown={onPointerDown}
        onClick={onClick}
        onKeyDown={onKeyDown}
      />
    </ToyFrame>
  );
}
