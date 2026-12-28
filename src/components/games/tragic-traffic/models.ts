import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Bend } from "./world";

type Station = [z: number, halfWidth: number, bottom: number, top: number];

/** Reads a value from a list of stations, curving smoothly between them. */
function along(stations: Station[], t: number, field: number) {
  const place = t * (stations.length - 1);
  const index = Math.min(stations.length - 2, Math.floor(place));
  const f = place - index;
  const at = (i: number) => stations[Math.max(0, Math.min(stations.length - 1, i))][field];
  const [a, b, c, d] = [at(index - 1), at(index), at(index + 1), at(index + 2)];
  return (
    0.5 *
    (2 * b +
      (c - a) * f +
      (2 * a - 5 * b + 4 * c - d) * f * f +
      (3 * b - a - 3 * c + d) * f * f * f)
  );
}

/**
 * A smooth shell stretched over a row of cross-sections, front to back.
 * This is how the car bodies get their curves without any model files.
 */
function hull(
  stations: Station[],
  {
    square = 3.2,
    from = 0,
    to = Math.PI * 2,
    slices = 44,
    around = 36,
    grow = 0,
  }: {
    square?: number;
    from?: number;
    to?: number;
    slices?: number;
    around?: number;
    grow?: number;
  },
) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let slice = 0; slice <= slices; slice++) {
    const t = slice / slices;
    const z = along(stations, t, 0);
    const width = Math.max(0.01, along(stations, t, 1) + grow);
    const bottom = along(stations, t, 2) - grow;
    const top = along(stations, t, 3) + grow;
    for (let step = 0; step <= around; step++) {
      const angle = from + (step / around) * (to - from);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const power = 2 / square;
      positions.push(
        Math.sign(cos) * Math.abs(cos) ** power * width,
        (bottom + top) / 2 + (Math.sign(sin) * Math.abs(sin) ** power * (top - bottom)) / 2,
        z,
      );
    }
  }
  const row = around + 1;
  for (let slice = 0; slice < slices; slice++) {
    for (let step = 0; step < around; step++) {
      const a = slice * row + step;
      indices.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
    }
  }
  // Close both ends with a fan.
  if (to - from > 6) {
    for (const slice of [0, slices]) {
      const middle = positions.length / 3;
      const z = along(stations, slice / slices, 0);
      positions.push(
        0,
        (along(stations, slice / slices, 2) + along(stations, slice / slices, 3)) / 2,
        z,
      );
      for (let step = 0; step < around; step++) {
        const a = slice * row + step;
        if (slice) indices.push(middle, a, a + 1);
        else indices.push(middle, a + 1, a);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Joins parts that share a material, so each is one draw call. */
function join(parts: BufferGeometry[]) {
  const plain = parts.map((part) => {
    const geometry = part.index ? part.toNonIndexed() : part;
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
    }
    return geometry;
  });
  const merged = mergeGeometries(plain);
  if (!merged) throw new Error("These parts can't be joined.");
  return merged;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number) =>
  new BoxGeometry(w, h, d).translate(x, y, z);
const rounded = (w: number, h: number, d: number, r: number, x: number, y: number, z: number) =>
  new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z);

export type Materials = ReturnType<typeof createMaterials>;

export function createMaterials(bend: Bend) {
  const paint = (color: string) =>
    bend(
      new MeshPhysicalMaterial({
        color,
        roughness: 0.34,
        metalness: 0.25,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.15,
      }),
    );
  return {
    red: paint("#d3121c"),
    traffic: ["#2f8fe8", "#2f8fe8", "#e8e6df", "#f2b632", "#3a4454", "#38a07a"].map(paint),
    glass: bend(new MeshStandardMaterial({ color: "#05070b", roughness: 0.06, metalness: 0.7 })),
    dark: bend(new MeshStandardMaterial({ color: "#111216", roughness: 0.75 })),
    metal: bend(new MeshStandardMaterial({ color: "#b9bec8", roughness: 0.28, metalness: 0.9 })),
    pipe: bend(
      new MeshStandardMaterial({
        color: "#3b3e45",
        roughness: 0.55,
        metalness: 0.8,
        side: DoubleSide,
      }),
    ),
    tail: bend(new MeshBasicMaterial({ color: new Color(1.9, 0.02, 0.03) })),
    head: bend(new MeshBasicMaterial({ color: new Color(3, 2.7, 2.2) })),
    amber: bend(new MeshBasicMaterial({ color: new Color(3.2, 1.3, 0.1) })),
    amberOff: bend(new MeshStandardMaterial({ color: "#7a4a10", roughness: 0.5 })),
  };
}

function wheel(radius: number, width: number) {
  const tyre = new CylinderGeometry(radius, radius, width, 28).rotateZ(Math.PI / 2);
  const rims: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * (width / 2 + 0.004);
    rims.push(
      new TorusGeometry(radius * 0.66, radius * 0.05, 8, 28)
        .rotateY(Math.PI / 2)
        .translate(x, 0, 0),
    );
    rims.push(
      new CylinderGeometry(radius * 0.16, radius * 0.16, 0.03, 12)
        .rotateZ(Math.PI / 2)
        .translate(x, 0, 0),
    );
    for (let spoke = 0; spoke < 5; spoke++) {
      rims.push(
        new BoxGeometry(0.02, radius * 0.6, radius * 0.13)
          .translate(x, radius * 0.36, 0)
          .rotateX((spoke / 5) * Math.PI * 2),
      );
    }
  }
  return { tyre, rim: join(rims) };
}

export type Car = Group & {
  userData: {
    wheels: Group[];
    front: Group[];
    halfWidth: number;
    halfLength: number;
    body: Group;
    lamps: Mesh;
  };
};

function addWheels(
  car: Group,
  m: Materials,
  spots: [x: number, z: number][],
  radius: number,
  width: number,
) {
  const { tyre, rim } = wheel(radius, width);
  return spots.map(([x, z]) => {
    const steer = new Group();
    const spin = new Group();
    spin.add(new Mesh(tyre, m.dark), new Mesh(rim, m.metal));
    steer.position.set(x, radius, z);
    steer.add(spin);
    car.add(steer);
    return { steer, spin };
  });
}

function plate(text: string, bend: Bend) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#f3f1e6";
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = "#1a2550";
    ctx.font = "700 48px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 35);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(
    new PlaneGeometry(0.46, 0.115),
    bend(new MeshStandardMaterial({ map, roughness: 0.6 })),
  );
}

/** The player's car. Front faces -z. */
export function createSportsCar(m: Materials, bend: Bend): Car {
  const car = new Group();
  const body = new Group();
  car.add(body);

  const shell: Station[] = [
    [-2.24, 0.5, 0.36, 0.5],
    [-2.16, 0.76, 0.25, 0.6],
    [-1.92, 0.87, 0.2, 0.7],
    [-1.5, 0.93, 0.18, 0.79],
    [-1.05, 0.93, 0.18, 0.82],
    [-0.5, 0.91, 0.17, 0.83],
    [0.1, 0.92, 0.17, 0.84],
    [0.65, 0.96, 0.17, 0.88],
    [1.15, 1.01, 0.18, 0.93],
    [1.55, 1.01, 0.2, 0.93],
    [1.92, 0.95, 0.26, 0.88],
    [2.16, 0.85, 0.34, 0.78],
    [2.24, 0.62, 0.42, 0.68],
  ];
  const cabin: Station[] = [
    [-0.98, 0.5, 0.6, 0.76],
    [-0.72, 0.62, 0.6, 0.94],
    [-0.36, 0.68, 0.6, 1.14],
    [0.05, 0.7, 0.6, 1.25],
    [0.5, 0.69, 0.6, 1.25],
    [0.95, 0.63, 0.6, 1.14],
    [1.4, 0.54, 0.6, 0.99],
    [1.82, 0.42, 0.6, 0.86],
  ];
  const roof = cabin.slice(2, 7);

  const painted = [
    hull(shell, { square: 3.4 }),
    hull(roof, { square: 2.7, from: Math.PI * 0.3, to: Math.PI * 0.7, grow: 0.012, around: 14 }),
    // Lips over the wheels
    ...[-1.36, 1.4].flatMap((z) =>
      [-1, 1].map((side) =>
        new TorusGeometry(0.4, 0.05, 10, 26, Math.PI)
          .rotateY(Math.PI / 2)
          .translate(side * (z < 0 ? 0.9 : 0.965), 0.35, z),
      ),
    ),
    // The ducktail at the back
    new BoxGeometry(1.46, 0.035, 0.34)
      .rotateX(0.24)
      .translate(0, 0.965, 1.86),
    // Door mirrors
    rounded(0.2, 0.11, 0.13, 0.05, -0.98, 0.9, -0.48),
    rounded(0.2, 0.11, 0.13, 0.05, 0.98, 0.9, -0.48),
  ];
  const dark = [
    // Wheel arches
    ...[-1.36, 1.4].flatMap((z) =>
      [-1, 1].map((side) =>
        new CylinderGeometry(0.4, 0.4, 0.09, 30)
          .rotateZ(Math.PI / 2)
          .translate(side * (z < 0 ? 0.9 : 0.975), 0.36, z),
      ),
    ),
    // Splitter, sills and diffuser
    rounded(1.5, 0.07, 0.3, 0.03, 0, 0.17, -2.02),
    box(1.84, 0.08, 2, 0, 0.16, 0),
    rounded(1.42, 0.22, 0.24, 0.05, 0, 0.32, 2.12),
    ...[-0.42, -0.14, 0.14, 0.42].map((x) => box(0.03, 0.16, 0.2, x, 0.28, 2.18)),
    // Engine grille below the rear window
    ...[0, 1, 2, 3, 4].map((index) =>
      box(0.72, 0.012, 0.028, 0, 0.945 - index * 0.008, 1.52 + index * 0.05),
    ),
    // Front intakes
    rounded(0.42, 0.11, 0.12, 0.03, -0.45, 0.36, -2.14),
    rounded(0.42, 0.11, 0.12, 0.03, 0.45, 0.36, -2.14),
  ];
  const tails = [
    rounded(1.5, 0.045, 0.06, 0.02, 0, 0.735, 2.17),
    rounded(0.34, 0.08, 0.1, 0.03, -0.64, 0.735, 2.12),
    rounded(0.34, 0.08, 0.1, 0.03, 0.64, 0.735, 2.12),
  ];
  const heads = [-1, 1].map((side) =>
    new CylinderGeometry(0.115, 0.125, 0.05, 20).rotateX(1.05).translate(side * 0.64, 0.66, -1.96),
  );
  const pipes = [-0.24, 0.24].map((x) =>
    new CylinderGeometry(0.06, 0.06, 0.16, 18, 1, true)
      .rotateX(Math.PI / 2)
      .translate(x, 0.34, 2.24),
  );

  const lamps = new Mesh(join(heads), m.head);
  body.add(
    new Mesh(join(painted), m.red),
    new Mesh(hull(cabin, { square: 2.7 }), m.glass),
    new Mesh(join(dark), m.dark),
    new Mesh(join(tails), m.tail),
    lamps,
    new Mesh(join(pipes), m.pipe),
  );
  const number = plate("TRAGIC", bend);
  number.position.set(0, 0.55, 2.252);
  number.rotation.x = -0.12;
  body.add(number);

  const wheels = addWheels(
    car,
    m,
    [
      [-0.83, -1.36],
      [0.83, -1.36],
      [-0.88, 1.4],
      [0.88, 1.4],
    ],
    0.34,
    0.25,
  );
  car.traverse((part) => {
    part.castShadow = true;
  });
  Object.assign(car.userData, {
    body,
    lamps,
    wheels: wheels.map((item) => item.spin),
    front: wheels.slice(0, 2).map((item) => item.steer),
    halfWidth: 0.95,
    halfLength: 2.2,
  });
  return car as unknown as Car;
}

export type VehicleKind = "pickup" | "hatchback" | "van" | "lorry";

/** Everyone else on the road. The blue pickups are the ones from the original game. */
export function createVehicle(kind: VehicleKind, paint: MeshPhysicalMaterial, m: Materials): Group {
  const car = new Group();
  const painted: BufferGeometry[] = [];
  const glass: BufferGeometry[] = [];
  const dark: BufferGeometry[] = [];
  const tails: BufferGeometry[] = [];
  const heads: BufferGeometry[] = [];
  let size = { halfWidth: 0.95, halfLength: 2.6, radius: 0.38, axles: [-1.6, 1.6] };

  if (kind === "pickup") {
    painted.push(
      rounded(1.92, 0.62, 2.95, 0.14, 0, 0.78, -1.18),
      rounded(1.92, 0.36, 2.5, 0.08, 0, 0.56, 1.36),
      rounded(0.13, 0.52, 2.4, 0.05, -0.89, 0.9, 1.36),
      rounded(0.13, 0.52, 2.4, 0.05, 0.89, 0.9, 1.36),
      rounded(1.9, 0.52, 0.13, 0.05, 0, 0.9, 2.52),
      rounded(1.56, 0.09, 1.3, 0.04, 0, 1.72, -0.32),
      rounded(0.18, 0.13, 0.12, 0.04, -1.06, 1.18, -1),
      rounded(0.18, 0.13, 0.12, 0.04, 1.06, 1.18, -1),
    );
    glass.push(
      hull(
        [
          [-1.32, 0.8, 1.02, 1.12],
          [-0.96, 0.8, 1.02, 1.56],
          [-0.6, 0.79, 1.02, 1.73],
          [0.1, 0.79, 1.02, 1.73],
          [0.36, 0.8, 1.02, 1.66],
        ],
        { square: 6, slices: 16 },
      ),
    );
    dark.push(
      box(1.68, 0.05, 2.3, 0, 0.77, 1.36),
      rounded(1.9, 0.2, 0.2, 0.05, 0, 0.42, 2.62),
      rounded(1.9, 0.24, 0.2, 0.05, 0, 0.44, -2.62),
      rounded(1.3, 0.2, 0.06, 0.02, 0, 0.8, -2.65),
    );
    for (const x of [-0.84, 0.84]) {
      tails.push(rounded(0.13, 0.34, 0.06, 0.02, x, 0.9, 2.585));
      heads.push(rounded(0.3, 0.16, 0.06, 0.03, x * 0.88, 0.84, -2.65));
    }
  } else if (kind === "hatchback") {
    painted.push(
      hull(
        [
          [-2.02, 0.62, 0.3, 0.6],
          [-1.9, 0.82, 0.24, 0.76],
          [-1.2, 0.88, 0.2, 0.88],
          [0, 0.89, 0.2, 0.94],
          [1.3, 0.88, 0.2, 0.96],
          [1.88, 0.83, 0.26, 0.92],
          [1.98, 0.7, 0.34, 0.8],
        ],
        { square: 4.5, slices: 30 },
      ),
      rounded(1.32, 0.08, 1.7, 0.04, 0, 1.46, 0.5),
    );
    glass.push(
      hull(
        [
          [-1.02, 0.72, 0.8, 0.94],
          [-0.5, 0.74, 0.8, 1.3],
          [0, 0.73, 0.8, 1.46],
          [1.2, 0.71, 0.8, 1.45],
          [1.86, 0.68, 0.8, 1],
        ],
        { square: 4, slices: 24 },
      ),
    );
    dark.push(rounded(1.6, 0.2, 0.2, 0.05, 0, 0.36, 1.92), box(1.7, 0.1, 3.2, 0, 0.2, 0));
    for (const x of [-0.7, 0.7]) {
      tails.push(rounded(0.3, 0.15, 0.06, 0.03, x, 0.78, 1.95));
      heads.push(rounded(0.3, 0.13, 0.06, 0.03, x, 0.68, -1.93));
    }
    size = { halfWidth: 0.88, halfLength: 2, radius: 0.32, axles: [-1.25, 1.25] };
  } else if (kind === "van") {
    painted.push(
      rounded(2, 1.9, 3.7, 0.16, 0, 1.4, 0.82),
      hull(
        [
          [-2.6, 0.8, 0.4, 0.84],
          [-2.45, 0.95, 0.4, 1.06],
          [-1.9, 1, 0.4, 1.24],
          [-1, 1, 0.4, 1.4],
        ],
        { square: 6, slices: 14 },
      ),
    );
    glass.push(
      hull(
        [
          [-2.02, 0.86, 1.1, 1.24],
          [-1.55, 0.9, 1.1, 1.8],
          [-1.05, 0.92, 1.1, 2.2],
          [-0.7, 0.92, 1.1, 2.26],
        ],
        { square: 6, slices: 14 },
      ),
      box(0.72, 0.5, 0.04, -0.44, 1.72, 2.68),
      box(0.72, 0.5, 0.04, 0.44, 1.72, 2.68),
    );
    dark.push(
      rounded(2, 0.24, 0.2, 0.05, 0, 0.5, 2.62),
      box(0.03, 1.6, 0.03, 0, 1.4, 2.67),
      box(1.8, 0.14, 4.6, 0, 0.4, 0),
    );
    for (const x of [-0.9, 0.9]) {
      tails.push(rounded(0.12, 0.44, 0.06, 0.02, x, 1.05, 2.66));
      heads.push(rounded(0.3, 0.18, 0.08, 0.03, x * 0.84, 0.84, -2.52));
    }
    size = { halfWidth: 1, halfLength: 2.65, radius: 0.36, axles: [-1.75, 1.75] };
  } else {
    painted.push(
      rounded(2.36, 2.3, 2, 0.16, 0, 1.75, -4.7),
      rounded(2.36, 0.5, 1.2, 0.1, 0, 3, -4.4),
    );
    glass.push(box(2.1, 0.86, 0.06, 0, 2.2, -5.71), box(2.4, 0.62, 0.9, 0, 2.2, -5));
    dark.push(
      box(2.2, 0.24, 10.6, 0, 0.72, 0.3),
      rounded(2.44, 0.4, 0.3, 0.06, 0, 0.6, -5.66),
      box(2.4, 0.14, 0.12, 0, 0.62, 5.66),
    );
    for (const x of [-1, 1]) {
      tails.push(rounded(0.34, 0.16, 0.08, 0.03, x, 0.76, 5.72));
      heads.push(rounded(0.34, 0.2, 0.08, 0.03, x * 0.9, 0.9, -5.72));
      // Small lights along the top of the trailer
      tails.push(box(0.14, 0.06, 0.05, x * 1.05, 3.62, 5.7));
    }
    const trailer = new Mesh(join([rounded(2.5, 2.8, 9, 0.06, 0, 2.3, 1.2)]), m.traffic[2]);
    const doors = new Mesh(
      join([
        box(0.03, 2.6, 0.03, 0, 2.3, 5.71),
        ...[-0.5, 0.5].map((x) => box(0.05, 2.6, 0.04, x, 2.3, 5.72)),
      ]),
      m.metal,
    );
    car.add(trailer, doors);
    size = { halfWidth: 1.24, halfLength: 5.7, radius: 0.5, axles: [-4.6, 3.1, 4.3] };
  }

  car.add(
    new Mesh(join(painted), paint),
    new Mesh(join(glass), m.glass),
    new Mesh(join(dark), m.dark),
    new Mesh(join(tails), m.tail),
    new Mesh(join(heads), m.head),
  );
  const wheels = addWheels(
    car,
    m,
    size.axles.flatMap((z): [number, number][] => [
      [-size.halfWidth + 0.13, z],
      [size.halfWidth - 0.13, z],
    ]),
    size.radius,
    0.26,
  );
  // Indicators on both sides, blinking before a lane change
  const blinkers = [-1, 1].map((side) => {
    const z = size.halfLength - 0.02;
    const lamp = new Mesh(
      box(0.16, 0.12, 0.08, side * (size.halfWidth - 0.2), kind === "lorry" ? 0.98 : 0.62, z),
      m.amberOff,
    );
    car.add(lamp);
    return lamp;
  });
  car.traverse((part) => {
    part.castShadow = true;
  });
  Object.assign(car.userData, { ...size, wheels: wheels.map((item) => item.spin), blinkers });
  return car;
}

export function createCone(bend: Bend) {
  const orange = bend(
    new MeshStandardMaterial({
      color: "#ff5a14",
      roughness: 0.55,
      emissive: "#ff3c00",
      emissiveIntensity: 0.22,
    }),
  );
  const white = bend(
    new MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.3,
      emissive: "#ffffff",
      emissiveIntensity: 0.3,
    }),
  );
  const base = join([
    new ConeGeometry(0.27, 0.86, 22, 1).translate(0, 0.47, 0),
    rounded(0.68, 0.07, 0.68, 0.03, 0, 0.035, 0),
  ]);
  const stripes = join([
    new CylinderGeometry(0.128, 0.176, 0.15, 22, 1, true).translate(0, 0.52, 0),
    new CylinderGeometry(0.068, 0.1, 0.1, 22, 1, true).translate(0, 0.72, 0),
  ]);
  return { orange, white, base, stripes };
}

/** One palm, in two shades. Its colours are stored in the shape, so a whole row is one draw call. */
export function createPalm() {
  const paintShape = (geometry: BufferGeometry, shade: (y: number, part: number) => Color) => {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    plain.deleteAttribute("uv");
    plain.computeVertexNormals();
    const { count } = plain.attributes.position;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const color = shade(plain.attributes.position.getY(i), i / count);
      colors.set([color.r, color.g, color.b], i * 3);
    }
    plain.setAttribute("color", new BufferAttribute(colors, 3));
    return plain;
  };
  const trunkPath = new CatmullRomCurve3([
    new Vector3(0, -0.6, 0),
    new Vector3(0.1, 2, 0),
    new Vector3(0.5, 4.6, 0),
    new Vector3(1.2, 7, 0),
  ]);
  const trunk = new TubeGeometry(trunkPath, 14, 0.16, 7);
  const [low, high] = [new Color("#5d4632"), new Color("#a5835a")];
  const [leafDark, leafLight] = [new Color("#1f5a34"), new Color("#5fa84a")];
  const parts = [paintShape(trunk, (y) => low.clone().lerp(high, (Math.sin(y * 6) + 1) / 2))];

  for (let leaf = 0; leaf < 11; leaf++) {
    const long = 2.7 + (leaf % 3) * 0.35;
    const strip = new PlaneGeometry(long, 0.62, 7, 2);
    const { position } = strip.attributes;
    for (let i = 0; i < position.count; i++) {
      const t = position.getX(i) / long + 0.5;
      const side = position.getY(i);
      const taper = 0.04 + Math.sin(Math.min(1, t * 1.1 + 0.12) * Math.PI) ** 0.7;
      position.setXYZ(
        i,
        t * long,
        0.75 * Math.sin(t * 2.1) - t * t * (1.5 + (leaf % 2) * 0.7) - Math.abs(side) * 0.5 * taper,
        side * taper,
      );
    }
    strip.rotateY((leaf / 11) * Math.PI * 2 + (leaf % 2) * 0.2).translate(1.2, 6.95, 0);
    parts.push(
      paintShape(strip, (_, part) =>
        leafDark.clone().lerp(leafLight, (leaf % 4) / 4 + (part % 0.2)),
      ),
    );
  }
  const palm = mergeGeometries(parts);
  if (!palm) throw new Error("The palm didn't join up.");
  return palm;
}
