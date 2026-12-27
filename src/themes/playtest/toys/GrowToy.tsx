"use client";

import { useCallback, useRef, useState } from "react";
import { ToyFrame } from "./ToyFrame";
import styles from "./toys.module.scss";
import { type Painter, useCanvasToy } from "./useCanvasToy";

type Stage = "empty" | "sprouting" | "thirsty" | "growing" | "ready";
type Plot = { stage: Stage; growth: number };
type Leaf = { x: number; y: number; vx: number; vy: number; life: number };
type Box = { left: number; top: number; width: number; height: number };

const COLUMNS = 4;
const ROWS = 2;
const PLOT_W = 32;
const PLOT_H = 38;
const WALL = 46;

const labels: Record<Stage, string> = {
  empty: "empty, press to plant",
  sprouting: "sprouting",
  thirsty: "thirsty, press to water",
  growing: "growing",
  ready: "ready, press to harvest",
};

/** One canvas pixel is this many CSS pixels, so the whole farm always fits. */
const pixelSize = (width: number) => Math.max(2, Math.floor(width / 150));

function createFarm(onChange: () => void) {
  let width = 0;
  let height = 0;
  let time = 0;
  let leaves: Leaf[] = [];
  const plots: Plot[] = [
    { stage: "ready", growth: 1 },
    { stage: "growing", growth: 0.7 },
    { stage: "thirsty", growth: 0.5 },
    { stage: "empty", growth: 0 },
    { stage: "sprouting", growth: 0.2 },
    { stage: "empty", growth: 0 },
    { stage: "ready", growth: 1 },
    { stage: "thirsty", growth: 0.5 },
  ];

  const plotBox = (index: number): Box => {
    const gap = 3;
    const farmWidth = COLUMNS * PLOT_W + (COLUMNS - 1) * gap;
    const rowGap = Math.max(4, Math.min(16, Math.floor((height - WALL - ROWS * PLOT_H) / 3)));
    const farmHeight = ROWS * PLOT_H + (ROWS - 1) * rowGap;
    const wall = Math.min(WALL, Math.max(0, height - farmHeight - 6));
    return {
      left: Math.floor((width - farmWidth) / 2) + (index % COLUMNS) * (PLOT_W + gap),
      top:
        Math.floor(wall + (height - wall - farmHeight) / 2) +
        Math.floor(index / COLUMNS) * (PLOT_H + rowGap),
      width: PLOT_W,
      height: PLOT_H,
    };
  };

  /** A broad, pointed leaf that bends down towards its tip */
  const drawLeaf = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    angle: number,
    length: number,
    [edge, fill, vein]: [string, string, string],
  ) => {
    const steps = Math.max(2, Math.round(length));
    const at = (step: number) => {
      const along = step / steps;
      return {
        px: Math.round(x + Math.cos(angle) * step),
        py: Math.round(y + Math.sin(angle) * step + along * along * length * 0.45),
        half: Math.round(Math.sin(Math.PI * along ** 0.8) * length * 0.2),
      };
    };
    for (const [color, grow] of [
      [edge, 1],
      [fill, 0],
    ] as const) {
      ctx.fillStyle = color;
      for (let step = 0; step <= steps; step++) {
        const { px, py, half } = at(step);
        const reach = half + grow;
        ctx.fillRect(px - (grow && 1), py - reach, 1 + grow * 2, reach * 2 + 1);
      }
    }
    if (length < 8) return;
    ctx.fillStyle = vein;
    for (let step = 2; step < steps - 1; step++) {
      const { px, py } = at(step);
      ctx.fillRect(px, py, 1, 1);
    }
  };

  const drawPlant = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    growth: number,
    sway: number,
  ) => {
    const tall = Math.round(2 + growth * 12);
    const top = y - tall;
    const length = 4 + growth * 11;
    const back: [string, string, string] = ["#1d4d22", "#2f7a2f", "#3f913a"];
    const front: [string, string, string] = ["#1d4d22", "#52ad3c", "#8fd95e"];

    ctx.fillStyle = "#1d4d22";
    ctx.fillRect(x - 1, top, 4, tall);
    ctx.fillStyle = "#4a9a37";
    ctx.fillRect(x, top, 2, tall);

    // Behind, then in front, fanning out from the top of the stem
    const fan = (angles: number[], size: number, colors: [string, string, string]) => {
      for (const angle of angles) drawLeaf(ctx, x + 1, top, angle + sway, length * size, colors);
    };
    if (growth > 0.3) fan([-Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5], 1, back);
    fan([-Math.PI + 0.35, -0.35], 1, back);
    if (growth > 0.6) fan([-Math.PI - 0.2, 0.2], 0.8, front);
    fan([-Math.PI + 0.75, -0.75], 0.8, front);
    fan([-Math.PI / 2], 0.72, front);
  };

  const drawFan = (
    ctx: CanvasRenderingContext2D,
    centreX: number,
    centreY: number,
    size: number,
  ) => {
    for (let py = -size; py <= size; py++) {
      for (let px = -size; px <= size; px++) {
        const distance = Math.hypot(px, py);
        if (distance > size) continue;
        const blade = Math.sin((Math.atan2(py, px) + time * 5 + distance * 0.06) * 3);
        ctx.fillStyle =
          distance > size - 2
            ? "#4a3d94"
            : distance < 3
              ? "#c9c0f5"
              : blade > 0.15
                ? "#9d90e6"
                : "#372c78";
        ctx.fillRect(centreX + px, centreY + py, 1, 1);
      }
    }
  };

  const painter: Painter = {
    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      onChange();
    },
    frame(ctx, dt) {
      time += dt;
      let changed = false;
      for (const plot of plots) {
        if (plot.stage === "sprouting") {
          plot.growth = Math.min(0.5, plot.growth + dt * 0.16);
          if (plot.growth >= 0.5) {
            plot.stage = "thirsty";
            changed = true;
          }
        } else if (plot.stage === "growing") {
          plot.growth = Math.min(1, plot.growth + dt * 0.16);
          if (plot.growth >= 1) {
            plot.stage = "ready";
            changed = true;
          }
        }
      }
      if (changed) onChange();

      for (let y = 0; y < height; y += 12) {
        for (let x = 0; x < width; x += 12) {
          ctx.fillStyle = (x + y) % 24 ? "#eebd8d" : "#4e83dc";
          ctx.fillRect(x, y, 12, 12);
        }
      }

      const wall = Math.max(0, plotBox(0).top - 10);
      ctx.fillStyle = "#7466cc";
      ctx.fillRect(0, 0, width, wall);
      ctx.fillStyle = "#5a4cae";
      for (let x = 0; x < width; x += 38) ctx.fillRect(x, 0, 2, wall);
      ctx.fillStyle = "#3b3080";
      ctx.fillRect(0, wall - 3, width, 3);
      const fan = Math.min(15, Math.floor(wall / 2) - 5);
      if (fan > 5) {
        for (let x = 20; x < width + 19; x += 76) drawFan(ctx, x, Math.floor(wall / 2) - 1, fan);
        for (let x = 58; x < width; x += 76) {
          for (let vent = 0; vent < 4; vent++) {
            ctx.fillStyle = "#4a3d94";
            ctx.fillRect(x - 12, Math.floor(wall / 2) - 8 + vent * 5, 24, 2);
          }
        }
      }

      plots.forEach((plot, index) => {
        const box = plotBox(index);
        const bed = box.top + box.height - 13;
        ctx.fillStyle = "#2b8a80";
        ctx.fillRect(box.left, bed, box.width, 13);
        ctx.fillStyle = "#62c9b8";
        ctx.fillRect(box.left, bed, box.width, 2);
        ctx.fillStyle = plot.stage === "thirsty" ? "#a37350" : "#5f3c29";
        ctx.fillRect(box.left + 2, bed + 3, box.width - 4, 6);

        const middle = box.left + box.width / 2 - 1;
        if (plot.stage !== "empty") {
          const sway = Math.round(Math.sin(time * 1.6 + index) * 2) * 0.04;
          drawPlant(ctx, middle, bed + 5, plot.growth, plot.stage === "thirsty" ? 0 : sway);
        }
        const bob = Math.round(Math.sin(time * 4 + index) * 1);
        if (plot.stage === "thirsty") {
          const drop = [1, 1, 3, 3, 5, 7, 7, 7, 5];
          const x = middle + 1;
          const y = box.top - 5 + bob;
          ctx.fillStyle = "#ffffff";
          drop.forEach((wide, row) =>
            ctx.fillRect(x - (wide - 1) / 2 - 1, y + row - 1, wide + 2, 3),
          );
          ctx.fillStyle = "#1f62d6";
          drop.forEach((wide, row) => ctx.fillRect(x - (wide - 1) / 2, y + row, wide, 1));
          ctx.fillStyle = "#bcd9ff";
          ctx.fillRect(x - 2, y + 5, 1, 2);
        }
        if (plot.stage === "ready") {
          const x = box.left + box.width - 4;
          const y = box.top + bob;
          for (const [color, arm] of [
            ["#7a4b00", 4],
            ["#ffe27a", 3],
          ] as const) {
            ctx.fillStyle = color;
            const thick = arm === 4 ? 3 : 1;
            ctx.fillRect(x - (thick - 1) / 2, y + 3 - arm, thick, arm * 2 + 1);
            ctx.fillRect(x - arm, y + 3 - (thick - 1) / 2, arm * 2 + 1, thick);
          }
        }
      });

      for (const leaf of leaves) {
        leaf.vy += 90 * dt;
        leaf.x += leaf.vx * dt;
        leaf.y += leaf.vy * dt;
        leaf.life -= dt;
        ctx.fillStyle = leaf.life > 0.5 ? "#7fd052" : "#4fae3a";
        ctx.fillRect(Math.round(leaf.x), Math.round(leaf.y), 3, 2);
      }
      leaves = leaves.filter((leaf) => leaf.life > 0);
    },
  };

  return {
    painter,
    stages: () => plots.map((plot) => plot.stage),
    boxes: () => plots.map((_, index) => plotBox(index)),
    /** Returns true when something was harvested */
    press(index: number) {
      const plot = plots[index];
      if (plot.stage === "empty") {
        plot.stage = "sprouting";
        plot.growth = 0.05;
      } else if (plot.stage === "thirsty") {
        plot.stage = "growing";
      } else if (plot.stage === "ready") {
        const box = plotBox(index);
        for (let i = 0; i < 14; i++) {
          leaves.push({
            x: box.left + box.width / 2,
            y: box.top + box.height / 2,
            vx: (Math.random() - 0.5) * 70,
            vy: -30 - Math.random() * 40,
            life: 0.7 + Math.random() * 0.4,
          });
        }
        plot.stage = "empty";
        plot.growth = 0;
        onChange();
        return true;
      }
      onChange();
      return false;
    },
  };
}

export function GrowToy() {
  const farmRef = useRef<ReturnType<typeof createFarm> | null>(null);
  const [harvested, setHarvested] = useState(0);
  const [plots, setPlots] = useState<{ stage: Stage; box: Box }[]>([]);

  const syncRef = useRef(() => {});
  const { canvasRef, paused, togglePaused, wake, redraw } = useCanvasToy(
    () => {
      farmRef.current = createFarm(() => syncRef.current());
      return farmRef.current.painter;
    },
    { pixelSize },
  );

  // Keeps the real buttons lined up with the drawing, at whatever size it is.
  syncRef.current = useCallback(() => {
    const farm = farmRef.current;
    const holder = canvasRef.current?.parentElement;
    if (!farm || !holder) return;
    const pixel = pixelSize(holder.clientWidth);
    const stages = farm.stages();
    setPlots(
      farm.boxes().map((box, index) => ({
        stage: stages[index],
        box: {
          left: box.left * pixel,
          top: box.top * pixel,
          width: box.width * pixel,
          height: box.height * pixel,
        },
      })),
    );
  }, [canvasRef]);

  return (
    <ToyFrame
      hint="Plant, water, harvest"
      score={harvested ? `${harvested} harvested` : "Nothing harvested yet"}
      paused={paused}
      onTogglePaused={togglePaused}
    >
      {/* biome-ignore lint/a11y/noAriaHiddenOnFocusable: this canvas is a picture and cannot be focused */}
      <canvas ref={canvasRef} className={`${styles.canvas} ${styles.pixel}`} aria-hidden="true" />
      {plots.map(({ stage, box }, index) => (
        <button
          // biome-ignore lint/suspicious/noArrayIndexKey: plots never move or change order
          key={index}
          type="button"
          className={styles.plot}
          style={box}
          aria-label={`Plot ${index + 1}: ${labels[stage]}`}
          onClick={() => {
            wake();
            if (farmRef.current?.press(index)) setHarvested((value) => value + 1);
            redraw();
          }}
        />
      ))}
    </ToyFrame>
  );
}
