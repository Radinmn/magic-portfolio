import { Color } from "three";

/** How many points the pictures are made of. */
export const COUNT = 42000;

/**
 * Ways a point can move by itself once the picture has formed. Each point carries four numbers:
 * the kind of motion, then three settings that mean something different for each kind.
 * The shader in particles.ts and moved() below must agree on these.
 */
export const motion = {
  still: 0,
  /** speed: turns around the middle like a clock hand */
  spinZ: 1,
  /** speed: turns around the upright axis like a globe */
  spinY: 2,
  /** amount, band: grows with the sound */
  pulse: 3,
  /** amount, waves per unit, speed: a travelling wave */
  wave: 4,
  /** place in the sound from bass (0) to treble (1), floor: a bar that follows the music */
  bar: 5,
  /** speed, bottom, top: falls and starts again from the top */
  fall: 6,
  /** amount, pivot height, speed: swings like a pendulum */
  swing: 7,
  /** amount, waves per unit, speed: rings that travel outwards */
  ripple: 8,
} as const;

export type Shape = { position: Float32Array; color: Float32Array; move: Float32Array };

const TAU = Math.PI * 2;
const random = Math.random;
const between = (low: number, high: number) => low + random() * (high - low);
/** A random number that is usually near zero */
const near = (size: number) => (random() + random() + random() - 1.5) * size * 1.3;

type Point = [x: number, y: number, z: number];
type Move = [kind: number, a?: number, b?: number, c?: number];

const colorCache = new Map<string, Color>();
function toColor(value: string) {
  let color = colorCache.get(value);
  if (!color) {
    color = new Color(value);
    colorCache.set(value, color);
  }
  return color;
}

/** Collects parts of a picture, then hands out exactly COUNT points in proportion to each part. */
class Sketch {
  private parts: { weight: number; make: () => { at: Point; color: string; move?: Move } }[] = [];

  add(weight: number, make: () => { at: Point; color: string; move?: Move }) {
    this.parts.push({ weight, make });
    return this;
  }

  /** @param gain how bright the points are: spread-out pictures need more, dense ones less */
  build(gain = 1): Shape {
    const position = new Float32Array(COUNT * 3);
    const color = new Float32Array(COUNT * 3);
    const move = new Float32Array(COUNT * 4);
    const total = this.parts.reduce((sum, part) => sum + part.weight, 0);
    let index = 0;

    this.parts.forEach((part, partIndex) => {
      const last = partIndex === this.parts.length - 1;
      const end = last ? COUNT : index + Math.round((part.weight / total) * COUNT);
      for (; index < Math.min(end, COUNT); index++) {
        const point = part.make();
        const shade = toColor(point.color);
        const glow = between(0.55, 1.1) * gain;
        position.set(point.at, index * 3);
        color.set([shade.r * glow, shade.g * glow, shade.b * glow], index * 3);
        move.set(
          [point.move?.[0] ?? 0, point.move?.[1] ?? 0, point.move?.[2] ?? 0, point.move?.[3] ?? 0],
          index * 4,
        );
      }
    });
    return { position, color, move };
  }
}

const onCircle = (radius: number, spread = 0.03): Point => {
  const angle = random() * TAU;
  const r = radius + near(spread);
  return [Math.cos(angle) * r, Math.sin(angle) * r, near(0.06)];
};
const onSphere = (radius: number): Point => {
  const z = between(-1, 1);
  const angle = random() * TAU;
  const flat = Math.sqrt(1 - z * z);
  return [Math.cos(angle) * flat * radius, z * radius, Math.sin(angle) * flat * radius];
};
const onLine = (from: Point, to: Point, spread = 0.03): Point => {
  const t = random();
  return [
    from[0] + (to[0] - from[0]) * t + near(spread),
    from[1] + (to[1] - from[1]) * t + near(spread),
    from[2] + (to[2] - from[2]) * t + near(spread),
  ];
};
const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];

/** Loose dust around every picture, so the space never looks empty. */
const dust = (color: string) => () => ({
  at: [between(-8.5, 8.5), between(-4.6, 4.6), between(-5, 1.5)] as Point,
  color,
  move: [motion.wave, 0.16, 0.6, 0.35] as Move,
});

/** Draws a picture on a hidden canvas and scatters points over it. The canvas is 1000 units wide. */
function trace(
  draw: (ctx: CanvasRenderingContext2D) => void,
  options: { size: number; width?: number; height?: number; depth?: number },
) {
  const width = options.width ?? 1000;
  const height = options.height ?? 1000;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser can't draw.");
  ctx.translate(width / 2, height / 2);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw(ctx);
  const { data } = ctx.getImageData(0, 0, width, height);
  const filled: number[] = [];
  for (let index = 0; index < width * height; index += 1) {
    if (data[index * 4 + 3] > 100) filled.push(index);
  }
  const scale = options.size / width;

  return (): { at: Point; color: string } => {
    const index = filled.length ? pick(filled) : 0;
    const hex = (offset: number) => data[index * 4 + offset].toString(16).padStart(2, "0");
    return {
      at: [
        ((index % width) + random() - width / 2) * scale,
        -(Math.floor(index / width) + random() - height / 2) * scale,
        near(options.depth ?? 0.12),
      ],
      color: `#${hex(0)}${hex(1)}${hex(2)}`,
    };
  };
}

function clock(speed: number, hands: string, ring: string) {
  const sketch = new Sketch();
  const turn: Move = speed ? [motion.spinZ, -speed] : [motion.still];
  sketch
    .add(20, () => ({ at: onCircle(2.62, 0.05), color: ring }))
    .add(9, () => ({ at: onCircle(2.4, 0.02), color: ring, move: [motion.pulse, 0.05, 0] }))
    .add(12, () => {
      const hour = Math.floor(random() * 12);
      const angle = (hour / 12) * TAU;
      const r = between(hour % 3 ? 2.12 : 1.9, 2.28);
      const side = near(hour % 3 ? 0.035 : 0.06);
      return {
        at: [
          Math.cos(angle) * r - Math.sin(angle) * side,
          Math.sin(angle) * r + Math.cos(angle) * side,
          near(0.05),
        ],
        color: "#ffffff",
      };
    })
    .add(9, () => ({
      at: onLine([0, -0.3, 0], [0, 1.25, 0], 0.07),
      color: hands,
      move: speed ? [motion.spinZ, -speed / 12] : [motion.spinZ, -0.02],
    }))
    .add(11, () => ({
      at: onLine([0, -0.4, 0.1], [0, 1.95, 0.1], 0.045),
      color: "#ffffff",
      move: turn,
    }))
    .add(3, () => ({ at: onCircle(0.1, 0.06), color: hands }));

  // The faster the tempo, the more hands you see blurring behind the first one.
  const trail = Math.min(5, speed / 2);
  if (trail > 0.4) {
    sketch.add(10, () => {
      const angle = Math.PI / 2 + random() ** 1.6 * trail * 0.5;
      const r = between(0.2, 1.95);
      return {
        at: [Math.cos(angle) * r, Math.sin(angle) * r, near(0.05)],
        color: hands,
        move: turn,
      };
    });
  }
  // The waves behind the clock, as in the original.
  for (let line = 0; line < 5; line++) {
    sketch.add(4, () => ({
      at: [between(-8, 8), (line - 2) * 0.34 + near(0.015), -1.4],
      color: line % 2 ? hands : ring,
      move: [motion.wave, 0.62, 0.85, speed ? 0.5 + speed * 1.1 : 0.18],
    }));
  }
  return sketch.add(8, dust(ring)).build();
}

function speaker(power: number, color: string, glow: string) {
  const sketch = new Sketch();
  for (let ring = 0; ring < 9; ring++) {
    const radius = 0.55 + ring * 0.3;
    sketch.add(3 + ring, () => {
      const [x, y] = onCircle(radius, 0.035);
      return {
        at: [x, y, -((radius / 3) ** 2) * 0.9],
        color: ring % 3 === 1 ? "#ffffff" : ring % 2 ? color : glow,
        move: [motion.ripple, 0.06 + power * 0.7, 2.2, 3 + power * 9],
      };
    });
  }
  return sketch
    .add(9, () => {
      const r = Math.sqrt(random()) * 0.42;
      const angle = random() * TAU;
      return {
        at: [Math.cos(angle) * r, Math.sin(angle) * r, 0.25],
        color: "#ffffff",
        move: [motion.pulse, 0.3 + power, 0],
      };
    })
    .add(4 + power * 46, () => {
      const angle = random() * TAU;
      const r = 3.3 + random() ** 2 * (1 + power * 5);
      return {
        at: [Math.cos(angle) * r, Math.sin(angle) * r * 0.75, near(1)],
        color: pick([color, glow]),
        move: [motion.pulse, power * 0.7, 0.2],
      };
    })
    .add(10, dust(color))
    .build();
}

/** Twelve notes in a circle of fifths, with the chord's notes joined up. */
function chord(notes: number[], line: string, ring: string) {
  const at = (note: number, radius = 2.35): Point => {
    const angle = Math.PI / 2 - (note / 12) * TAU;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
  };
  const pairs = notes.flatMap((from, index) => notes.slice(index + 1).map((to) => [from, to]));
  const sketch = new Sketch()
    .add(10, () => ({ at: onCircle(2.35, 0.015), color: ring }))
    .add(18, () => {
      const note = Math.floor(random() * 12);
      const [x, y] = at(note);
      const [dx, dy, dz] = onSphere(notes.includes(note) ? 0.27 : 0.13);
      return {
        at: [x + dx, y + dy, dz],
        color: notes.includes(note) ? "#ffffff" : ring,
        move: [motion.pulse, 0.05, 0.3],
      };
    });
  if (pairs.length) {
    sketch.add(34, () => {
      const [from, to] = pick(pairs);
      return {
        at: onLine(at(from), at(to), 0.028),
        color: random() < 0.25 ? "#ffffff" : line,
        move: [motion.pulse, 0.07, 0.15],
      };
    });
  }
  return sketch.add(8, dust(ring)).build();
}

function beats(steady: boolean, color: string, glow: string) {
  const bars = steady
    ? Array.from({ length: 17 }, (_, index) => ({
        x: (index - 8) * 0.62,
        tall: index % 4 === 0 ? 2.1 : 1.15,
        band: 0.04,
      }))
    : [-5, -4.65, -3.7, -2.4, -2.15, -1.9, -0.6, 0.5, 0.75, 2.05, 2.8, 3.05, 4.4, 4.95].map(
        (x, index) => ({
          x,
          tall: [1.9, 0.6, 1.3, 2.3, 0.9, 0.5, 1.6, 2.2, 0.7, 1.1, 2.4, 1.2, 0.8, 1.7][index],
          band: (index * 0.37) % 0.5,
        }),
      );
  return new Sketch()
    .add(60, () => {
      const bar = pick(bars);
      return {
        at: [bar.x + near(0.08), between(-bar.tall, bar.tall), near(0.08)],
        color: random() < 0.3 ? "#ffffff" : bar.tall > 1.8 ? color : glow,
        move: [motion.bar, bar.band, 0],
      };
    })
    .add(10, () => ({ at: [between(-5.6, 5.6), near(0.02), 0], color: glow }))
    .add(8, dust(color))
    .build();
}

const GREY = "#7d849c";
const PALE = "#c9cfe0";

const builders = {
  dust: () => new Sketch().add(1, dust(GREY)).build(),

  clock: () => clock(0, PALE, GREY),
  clockVerySlow: () => clock(0.22, "#5b6bff", "#8fa0ff"),
  clockSlow: () => clock(0.7, "#3fa0ff", "#9fd0ff"),
  clockFast: () => clock(4, "#ff7a45", "#ffc089"),
  clockVeryFast: () => clock(11, "#ff3d5e", "#ff9f6b"),

  record: () =>
    new Sketch()
      .add(60, () => {
        const groove = Math.floor(random() * 17);
        const [x, y, z] = onCircle(0.98 + groove * 0.1, 0.012);
        // Two bright wedges, like light catching the grooves
        const shine = Math.abs(Math.sin(Math.atan2(y, x) + 0.6)) > 0.93;
        return { at: [x, y, z], color: shine ? "#ffffff" : GREY, move: [motion.spinZ, -1.2] };
      })
      .add(10, () => {
        const r = Math.sqrt(random()) * 0.82;
        const angle = random() * TAU;
        return {
          at: [Math.cos(angle) * r, Math.sin(angle) * r, 0.05],
          color: r < 0.1 ? "#ffffff" : "#d0504a",
          move: [motion.spinZ, -1.2],
        };
      })
      .add(8, () => ({ at: onLine([3.3, 2.2, 0.4], [2.9, 0.2, 0.35], 0.04), color: PALE }))
      .add(6, () => ({ at: onLine([2.9, 0.2, 0.35], [1.75, -0.9, 0.25], 0.04), color: PALE }))
      .add(3, () => {
        const [x, y, z] = onSphere(0.22);
        return { at: [3.3 + x, 2.2 + y, 0.4 + z], color: "#ffffff" };
      })
      .add(8, dust(GREY))
      .build(),

  disco: () =>
    new Sketch()
      .add(52, () => {
        // Mirror tiles: points gather on a grid of latitude and longitude
        const rows = 17;
        const row = Math.floor(random() * rows);
        const latitude = ((row + 0.14 + random() * 0.72) / rows - 0.5) * Math.PI;
        const columns = Math.max(4, Math.round(30 * Math.cos(latitude)));
        const column = Math.floor(random() * columns);
        const angle = ((column + 0.14 + random() * 0.72) / columns) * TAU;
        const r = 1.75;
        const tile = (row * 7 + column * 13) % 9;
        return {
          at: [
            Math.cos(angle) * Math.cos(latitude) * r,
            Math.sin(latitude) * r + 0.2,
            Math.sin(angle) * Math.cos(latitude) * r,
          ],
          color:
            tile < 4
              ? "#ffffff"
              : ["#ff4fc3", "#4fc3ff", "#ffd24f", "#8d6bff", "#5dffb0"][tile - 4],
          move: [motion.spinY, 0.7],
        };
      })
      .add(4, () => ({ at: onLine([0, 1.95, 0], [0, 5, 0], 0.02), color: PALE }))
      .add(38, () => {
        const beam = Math.floor(random() * 14);
        const angle = (beam / 14) * TAU + 0.2;
        const r = between(1.9, 9);
        const width = 0.012 * r;
        return {
          at: [Math.cos(angle) * r + near(width), 0.2 + Math.sin(angle) * r + near(width), -0.8],
          color: ["#ff4fc3", "#4fc3ff", "#ffd24f", "#8d6bff", "#5dffb0", "#ff7a5c", "#ffffff"][
            beam % 7
          ],
          move: [motion.spinZ, 0.32],
        };
      })
      .add(6, dust("#ff4fc3"))
      .build(),

  galaxy: () =>
    new Sketch()
      .add(62, () => {
        const arm = Math.floor(random() * 3);
        const r = random() ** 0.62 * 4.3 + 0.15;
        const angle = arm * (TAU / 3) + r * 1.05 + near(0.55 / (0.5 + r * 0.35));
        const [x, z] = [Math.cos(angle) * r, Math.sin(angle) * r];
        return {
          at: [x, z * 0.42 + near(0.12), z * 0.9],
          color: r < 0.9 ? "#fff3d6" : pick(["#7f6bff", "#b48bff", "#5fa8ff", "#e6e9ff"]),
          move: [motion.wave, 0.12, 0.5, 0.3],
        };
      })
      .add(24, () => ({
        at: [between(-8.5, 8.5), between(-4.6, 4.6), between(-5, -1)],
        color: pick(["#ffffff", "#aab4ff", "#7f6bff"]),
      }))
      .build(),

  orb: () =>
    new Sketch()
      .add(70, () => ({
        at: onSphere(2.1),
        color: random() < 0.3 ? PALE : GREY,
        move: [motion.spinY, 0.25],
      }))
      .add(10, dust(GREY))
      .build(),

  burst: () =>
    new Sketch()
      .add(26, () => ({
        at: onSphere(between(0.9, 1.25)),
        color: pick(["#fff4c9", "#ffd257"]),
        move: [motion.pulse, 0.35, 0],
      }))
      .add(64, () => {
        const spike = Math.floor(random() * 90);
        // Spread the spikes evenly over the sphere
        const y = 1 - (spike / 89) * 2;
        const flat = Math.sqrt(1 - y * y);
        const angle = spike * 2.39996;
        const r = 1.2 + random() ** 1.7 * (1.6 + (spike % 5) * 0.55);
        return {
          at: [
            Math.cos(angle) * flat * r + near(0.03),
            y * r + near(0.03),
            Math.sin(angle) * flat * r,
          ],
          color: r < 1.9 ? "#ffd257" : r < 2.7 ? "#ff8a2e" : "#ff4a3d",
          move: [motion.pulse, 0.5, (spike % 7) / 9],
        };
      })
      .add(8, dust("#ffb02e"))
      .build(),

  moon: () =>
    new Sketch()
      .add(26, () => {
        const r = Math.sqrt(random()) * 0.95;
        const angle = random() * TAU;
        return { at: [Math.cos(angle) * r, 1.35 + Math.sin(angle) * r, -0.5], color: "#e9f6ff" };
      })
      .add(54, () => {
        const x = between(-6.5, 6.5);
        const depth = random();
        // The moon's reflection is a bright path down the water
        const lit = Math.abs(x) < 0.4 + depth * 0.8;
        return {
          at: [x, -0.4 - depth * 2.1, depth * 2],
          color: lit ? "#e9f6ff" : pick(["#2e7fa3", "#58b8d8"]),
          move: [motion.wave, 0.1 + depth * 0.1, 1.4, 0.8],
        };
      })
      .add(10, dust("#58b8d8"))
      .build(),

  speaker: () => speaker(0.35, GREY, PALE),
  speakerVeryQuiet: () => speaker(0, "#4a7dff", "#9db8ff"),
  speakerQuiet: () => speaker(0.14, "#35c2c9", "#a4f0f0"),
  speakerLoud: () => speaker(0.65, "#ff9a3c", "#ffd9a0"),
  speakerVeryLoud: () => speaker(1, "#ff3b30", "#ffb14a"),

  wave: () => {
    const sketch = new Sketch();
    for (let line = 0; line < 7; line++) {
      sketch.add(10, () => ({
        at: [between(-6, 6), (line - 3) * 0.24 + near(0.015), (line - 3) * 0.2],
        color: line === 3 ? "#ffffff" : line % 2 ? GREY : PALE,
        move: [motion.wave, 0.55 + line * 0.06, 0.9 + line * 0.08, 0.9],
      }));
    }
    return sketch.add(8, dust(GREY)).build();
  },

  guitar: () => {
    const body = trace(
      (ctx) => {
        ctx.rotate(-0.62);
        ctx.fillStyle = "#c9752c";
        ctx.beginPath();
        ctx.ellipse(-215, 0, 165, 178, 0, 0, TAU);
        ctx.ellipse(-20, 0, 125, 132, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = "#ffd9a0";
        ctx.lineWidth = 12;
        ctx.beginPath();
        ctx.ellipse(-215, 0, 165, 178, 0, 0.62, TAU - 0.62);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-20, 0, 125, 132, 0, -2.2, 2.2);
        ctx.stroke();
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.arc(-75, 0, 56, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = "#ffe9c4";
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.arc(-75, 0, 60, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = "#8a4a1c";
        ctx.fillRect(-10, -25, 380, 50);
        ctx.fillRect(-300, -62, 26, 124);
        ctx.fillStyle = "#e39a4b";
        ctx.fillRect(370, -36, 96, 72);
        ctx.fillStyle = "#ffffff";
        for (let peg = 0; peg < 3; peg++) {
          ctx.fillRect(382 + peg * 28, -56, 13, 20);
          ctx.fillRect(382 + peg * 28, 36, 13, 20);
        }
      },
      { size: 7.9, depth: 0.2 },
    );
    const along = (t: number, side: number): Point => {
      const [x, y] = [-2.3 + t * 5.4, side];
      return [
        Math.cos(0.62) * x - Math.sin(0.62) * y,
        Math.sin(0.62) * x + Math.cos(0.62) * y,
        0.35,
      ];
    };
    return new Sketch()
      .add(70, body)
      .add(16, () => {
        const string = Math.floor(random() * 6);
        return {
          at: along(random(), (string - 2.5) * 0.062),
          color: random() < 0.5 ? "#fff6e2" : "#e39a4b",
          move: [motion.wave, 0.05, 9 + string, 26],
        };
      })
      .add(8, dust("#e39a4b"))
      .build();
  },

  equalizer: () =>
    new Sketch()
      .add(78, () => {
        const [column, row] = [Math.floor(random() * 18), Math.floor(random() * 4)];
        const block = Math.floor(random() * 12);
        const height = (block + 0.12 + random() * 0.7) * 0.27;
        return {
          at: [
            (column - 8.5) * 0.5 + between(-0.17, 0.17),
            height - 1.9,
            (row - 2.6) * 1.05 + between(-0.12, 0.12),
          ],
          color: block > 9 ? "#ff6fd8" : block > 6 ? "#8d6bff" : "#17a892",
          move: [motion.bar, Math.abs(column - 8.5) / 11 + row * 0.03, -1.9],
        };
      })
      .add(6, dust("#2fe6c8"))
      .build(0.95),

  notes: () => {
    const picture = trace(
      (ctx) => {
        ctx.strokeStyle = GREY;
        ctx.lineWidth = 5;
        for (let line = -2; line <= 2; line++) {
          ctx.beginPath();
          ctx.moveTo(-480, line * 44);
          ctx.lineTo(480, line * 44);
          ctx.stroke();
        }
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 11;
        const note = (x: number, y: number) => {
          ctx.beginPath();
          ctx.ellipse(x, y, 30, 22, -0.35, 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x + 27, y - 6);
          ctx.lineTo(x + 27, y - 148);
          ctx.stroke();
        };
        note(-360, 44);
        note(-190, 0);
        note(-60, 22);
        ctx.beginPath();
        ctx.moveTo(-163, -148);
        ctx.lineTo(-33, -126);
        ctx.lineWidth = 24;
        ctx.stroke();
        ctx.lineWidth = 11;
        note(130, 66);
        note(290, -22);
        note(410, 22);
      },
      { size: 8, height: 460 },
    );
    return new Sketch()
      .add(80, () => ({ ...picture(), move: [motion.wave, 0.24, 0.7, 1.1] }))
      .add(10, dust(GREY))
      .build();
  },

  piano: () =>
    new Sketch()
      .add(66, () => {
        const key = Math.floor(random() * 15);
        const x = (key - 7) * 0.55 + between(-0.24, 0.24);
        return {
          at: [x, between(-1.5, 1.3), near(0.03)],
          color: random() < 0.12 ? "#7fb2ff" : "#f1f5ff",
          move: [motion.ripple, 0.14, 1.1, 2.4],
        };
      })
      .add(30, () => {
        const gaps = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12];
        const x = (pick(gaps) - 6.5) * 0.55 + between(-0.16, 0.16);
        return {
          at: [x, between(-0.15, 1.42), 0.32],
          color: pick(["#2f62c9", "#4a86ff"]),
          move: [motion.ripple, 0.14, 1.1, 2.4],
        };
      })
      .add(6, dust("#7fb2ff"))
      .build(),

  microphone: () => {
    const [cos, sin] = [Math.cos(-0.5), Math.sin(-0.5)];
    const tilt = ([x, y, z]: Point): Point => [cos * x - sin * y, sin * x + cos * y, z];
    return new Sketch()
      .add(48, () => {
        const [x, y, z] = onSphere(1.12);
        const mesh =
          Math.abs(Math.sin(y * 13)) > 0.55 || Math.abs(Math.sin(Math.atan2(z, x) * 11)) > 0.72;
        return {
          at: tilt([x, y + 1.35, z]),
          color: mesh ? "#ffd9e2" : "#c23a5e",
          move: [motion.pulse, 0.05, 0.2],
        };
      })
      .add(8, () => {
        const angle = random() * TAU;
        return {
          at: tilt([Math.cos(angle) * 0.98, 0.62 + near(0.08), Math.sin(angle) * 0.98]),
          color: "#ffd1dc",
        };
      })
      .add(34, () => {
        const angle = random() * TAU;
        const t = random();
        const r = 0.68 - t * 0.3;
        return {
          at: tilt([Math.cos(angle) * r, 0.5 - t * 3.1, Math.sin(angle) * r]),
          color: t > 0.18 && t < 0.26 ? "#ffffff" : "#b9486a",
        };
      })
      .add(20, () => {
        const ring = Math.floor(random() * 5);
        const angle = between(-0.75, 0.75) + (random() < 0.5 ? 0 : Math.PI);
        const r = 2 + ring * 0.55;
        return {
          at: [0.6 + Math.cos(angle) * r, 1.1 + Math.sin(angle) * r, near(0.05)],
          color: "#ff6f91",
          move: [motion.pulse, 0.1 + ring * 0.05, 0.25],
        };
      })
      .add(6, dust("#ff6f91"))
      .build(0.6);
  },

  speech: () => {
    const picture = trace(
      (ctx) => {
        ctx.strokeStyle = PALE;
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.roundRect(-340, -240, 680, 400, 90);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-150, 160);
        ctx.lineTo(-200, 290);
        ctx.lineTo(-20, 160);
        ctx.stroke();
        ctx.lineWidth = 30;
        ctx.strokeStyle = GREY;
        for (const [y, end] of [
          [-130, 220],
          [-40, 130],
          [50, 200],
        ]) {
          ctx.beginPath();
          ctx.moveTo(-220, y);
          ctx.lineTo(end, y);
          ctx.stroke();
        }
      },
      { size: 7 },
    );
    return new Sketch()
      .add(80, () => ({ ...picture(), move: [motion.wave, 0.08, 0.8, 1] }))
      .add(10, dust(GREY))
      .build();
  },

  heart: () =>
    new Sketch()
      .add(84, () => {
        // The curve bunches up at the top and bottom, so skip most of the points that land there.
        let t = random() * TAU;
        while (Math.abs(Math.sin(t)) < random() * 0.95) t = random() * TAU;
        // Most points sit near the skin, some fill the inside
        const fill = 1 - random() ** 2.6 * 0.9;
        const x = 16 * Math.sin(t) ** 3;
        const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const depth = near(1) * (1.05 - fill * 0.75);
        return {
          at: [x * 0.142 * fill, (y + 2) * 0.142 * fill, depth],
          color: fill > 0.94 ? "#ffd0dc" : pick(["#ff5f8a", "#ff3f6e", "#ff8f6b"]),
          move: [motion.pulse, 0.26, 0],
        };
      })
      .add(12, () => ({
        at: [between(-7, 7), between(-4, 4), between(-2, 1)],
        color: pick(["#ff5f8a", "#ffc36b"]),
        move: [motion.fall, -0.5, -4.2, 4.2],
      }))
      .build(),

  rain: () => {
    const puffs = [
      [-1.5, 1.35, 0.85],
      [-0.5, 1.85, 1.12],
      [0.75, 1.65, 0.98],
      [1.75, 1.25, 0.72],
      [0.1, 1.2, 0.95],
    ];
    const streaks = Array.from({ length: 150 }, () => ({
      x: between(-2.5, 2.5),
      start: random() * 4.2,
      z: between(-0.5, 0.5),
    }));
    return new Sketch()
      .add(48, () => {
        const [cx, cy, r] = pick(puffs);
        const [x, y, z] = onSphere(r * Math.cbrt(between(0.45, 1)));
        return {
          at: [cx + x, Math.max(0.75, cy + y), z * 0.7],
          color: y > 0.2 ? "#a9bbdd" : "#4f6796",
          move: [motion.wave, 0.05, 0.6, 0.6],
        };
      })
      .add(34, () => {
        const { x, start, z } = pick(streaks);
        return {
          at: [x, -3.6 + ((start + random() * 0.3) % 4.2), z],
          color: random() < 0.25 ? "#ffffff" : "#6f9ff0",
          move: [motion.fall, 3.2, -3.6, 0.6],
        };
      })
      .add(8, () => ({
        at: [between(-3.4, 3.4), -3.55 + near(0.03), between(-1, 1)],
        color: "#6f9ff0",
        move: [motion.ripple, 0.05, 3, 5],
      }))
      .add(8, dust("#5f86c9"))
      .build();
  },

  chordRing: () => chord([], GREY, PALE),
  // C major: three notes, as simple as a chord gets
  chordSimple: () => chord([0, 1, 4], "#7ee081", "#bff2c0"),
  // C13: seven notes, every one of them joined to the rest
  chordComplex: () => chord([0, 1, 4, 10, 2, 11, 3], "#c06bff", "#dcb8ff"),

  metronome: () =>
    new Sketch()
      .add(48, () => {
        const corners: Point[] = [
          [-1.75, -2.4, 0],
          [1.75, -2.4, 0],
          [0.62, 2.3, 0],
          [-0.62, 2.3, 0],
        ];
        const side = Math.floor(random() * 4);
        return { at: onLine(corners[side], corners[(side + 1) % 4], 0.04), color: PALE };
      })
      .add(8, () => ({ at: onLine([-1.5, -1.35, 0], [1.5, -1.35, 0], 0.03), color: GREY }))
      .add(20, () => ({
        at: onLine([0, -1.6, 0.2], [0, 2.75, 0.2], 0.03),
        color: "#ffffff",
        move: [motion.swing, 0.42, -1.6, 3.2],
      }))
      .add(9, () => ({
        at: [near(0.2), 1.25 + near(0.18), 0.25],
        color: "#d0504a",
        move: [motion.swing, 0.42, -1.6, 3.2],
      }))
      .add(10, dust(GREY))
      .build(),

  beatSteady: () => beats(true, "#4fd1ff", "#2b7fd0"),
  beatIrregular: () => beats(false, "#ff8a3d", "#d0452b"),
} satisfies Record<string, () => Shape>;

export type ShapeName = keyof typeof builders;

const built = new Map<ShapeName, Shape>();

/** Shapes are only worked out when first needed, then kept. */
export function getShape(name: ShapeName): Shape {
  let shape = built.get(name);
  if (!shape) {
    shape = builders[name]();
    built.set(name, shape);
  }
  return shape;
}

export type Letter = { text: string; font: string; color: string };

/** Words made of points, each letter in its own typeface and colour. */
export function getWords(lines: Letter[][], size: number): Shape {
  const line = 300;
  const picture = trace(
    (ctx) => {
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      lines.forEach((letters, row) => {
        // Every typeface has its own proportions, so scale each letter to the same cap height.
        const measured = letters.map((letter) => {
          ctx.font = `${line * 0.8}px ${letter.font}`;
          const box = ctx.measureText(letter.text);
          const scale =
            (line * 0.72) / (box.actualBoundingBoxAscent + box.actualBoundingBoxDescent);
          const fontSize = line * 0.8 * Math.min(1.7, scale);
          ctx.font = `${fontSize}px ${letter.font}`;
          const final = ctx.measureText(letter.text);
          return {
            letter,
            font: ctx.font,
            left: final.actualBoundingBoxLeft,
            width: final.actualBoundingBoxLeft + final.actualBoundingBoxRight,
            drop: final.actualBoundingBoxDescent,
          };
        });
        const gap = 26;
        const total = measured.reduce((sum, item) => sum + item.width + gap, -gap);
        const shrink = Math.min(1, 1960 / total);
        ctx.save();
        ctx.translate(0, (row - (lines.length - 1) / 2) * line + line * 0.36);
        ctx.scale(shrink, shrink);
        let x = -total / 2;
        for (const item of measured) {
          ctx.font = item.font;
          ctx.fillStyle = item.letter.color;
          ctx.fillText(item.letter.text, x + item.left, -item.drop);
          x += item.width + gap;
        }
        ctx.restore();
      });
    },
    { size, width: 2000, height: line * lines.length + 80, depth: 0.16 },
  );
  return new Sketch()
    .add(86, () => ({ ...picture(), move: [motion.wave, 0.09, 0.7, 0.9] }))
    .add(12, dust("#7f86a8"))
    .build(2.6);
}

/** Nine rings, one per answer: its colour, and waves as tall as the answer was strong. */
export function getPortrait(rings: { color: string; value: number }[]): Shape {
  const sketch = new Sketch();
  rings.forEach(({ color, value }, index) => {
    const radius = 0.7 + index * 0.27;
    const waves = 3 + index * 2;
    const height = 0.03 + Math.abs(value) * 0.17;
    sketch.add(5 + index * 1.6, () => {
      const angle = random() * TAU;
      const strand = Math.floor(random() * 5) - 2;
      const bend = Math.sin(angle * waves + strand * 0.35 * (value || 0.3)) * height;
      const r = radius + bend + strand * 0.018 + near(0.008);
      return {
        at: [Math.cos(angle) * r, Math.sin(angle) * r, near(0.03)],
        color: random() < 0.12 ? "#ffffff" : color,
        move: [motion.spinZ, (index % 2 ? -0.09 : 0.09) * (1 + value * 0.6)],
      };
    });
  });
  return sketch.add(8, dust("#8d93b8")).build(1.25);
}
