import {
  BoxGeometry,
  type BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FULL_POWER } from "./rules";

/** The four explorers. Each is based on one of the miniatures printed for the real game. */
export const team = [
  { name: "Gentleman", color: "#d98a55" },
  { name: "Soldier", color: "#4f8fe8" },
  { name: "Heavy", color: "#e9edf2" },
  { name: "Creature", color: "#63c46a" },
];

type Turn = [x: number, y: number, z: number];

/** Moves a part into place and paints it, so a whole figure can be one mesh. */
function part(
  geometry: BufferGeometry,
  color: string,
  [x, y, z]: Turn = [0, 0, 0],
  [rx, ry, rz]: Turn = [0, 0, 0],
  scale: number | Turn = 1,
) {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  const [sx, sy, sz] = typeof scale === "number" ? [scale, scale, scale] : scale;
  plain.scale(sx, sy, sz).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
  plain.deleteAttribute("uv");
  const shade = new Color(color);
  const { count } = plain.attributes.position;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([shade.r, shade.g, shade.b], i * 3);
  plain.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return plain;
}

function join(parts: BufferGeometry[]) {
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("These parts can't be joined.");
  return merged;
}

const ball = (radius: number) => new SphereGeometry(radius, 20, 14);
const limb = (radius: number, length: number) => new CapsuleGeometry(radius, length, 6, 14);
const spun = (points: [number, number][]) =>
  new LatheGeometry(
    points.map(([x, y]) => new Vector2(x, y)),
    26,
  );

function gentleman() {
  const [coat, dark, skin] = ["#b8693a", "#5c3220", "#e0a878"];
  return join([
    // A long coat that flares at the bottom, open at the front
    part(
      spun([
        [0.36, 0],
        [0.33, 0.12],
        [0.24, 0.5],
        [0.2, 0.78],
        [0.25, 1],
        [0.2, 1.12],
        [0, 1.16],
      ]),
      coat,
    ),
    part(new BoxGeometry(0.1, 0.78, 0.06), dark, [0, 0.42, 0.29], [-0.18, 0, 0]),
    part(new TorusGeometry(0.13, 0.05, 8, 20), dark, [0, 1.13, 0], [1.4, 0, 0]),
    part(ball(0.15), skin, [0, 1.29, 0]),
    part(new ConeGeometry(0.04, 0.1, 8), skin, [0, 1.28, 0.16], [1.6, 0, 0]),
    part(new BoxGeometry(0.16, 0.03, 0.05), dark, [0, 1.225, 0.135]),
    part(new CylinderGeometry(0.25, 0.25, 0.03, 26), dark, [0, 1.4, 0], [0.06, 0, 0]),
    part(new CylinderGeometry(0.165, 0.15, 0.32, 26), dark, [0, 1.56, 0], [0.06, 0, 0]),
    part(new CylinderGeometry(0.158, 0.155, 0.05, 26), coat, [0, 1.44, 0], [0.06, 0, 0]),
    // One hand holds out the gem, the other a cane
    part(limb(0.065, 0.3), coat, [0.26, 0.93, 0.14], [1.25, 0.35, 0]),
    part(ball(0.06), skin, [0.3, 0.97, 0.36]),
    part(limb(0.065, 0.36), coat, [-0.29, 0.82, 0.04], [0.15, 0, -0.25]),
    part(ball(0.055), skin, [-0.35, 0.6, 0.08]),
    part(new CylinderGeometry(0.02, 0.02, 0.62, 8), dark, [-0.36, 0.31, 0.1]),
  ]);
}

function soldier() {
  const [cloth, armour, dark, skin] = ["#2f62b8", "#4f8fe8", "#1c2a48", "#d9a37c"];
  return join([
    ...[-0.13, 0.13].flatMap((x) => [
      part(limb(0.1, 0.36), cloth, [x, 0.36, x * 0.4], [x * 0.7, 0, x * 0.5]),
      part(new BoxGeometry(0.17, 0.12, 0.28), dark, [x * 1.35, 0.06, 0.05 + x * 0.4]),
    ]),
    part(
      spun([
        [0, 0.6],
        [0.2, 0.62],
        [0.23, 0.8],
        [0.27, 1.05],
        [0.17, 1.17],
        [0, 1.18],
      ]),
      cloth,
    ),
    part(new BoxGeometry(0.4, 0.34, 0.36), armour, [0, 0.94, 0.02]),
    part(new BoxGeometry(0.3, 0.36, 0.16), dark, [0, 0.96, -0.24]),
    part(new BoxGeometry(0.44, 0.08, 0.38), dark, [0, 0.68, 0.01]),
    part(ball(0.14), skin, [0, 1.3, 0.02]),
    part(new SphereGeometry(0.2, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), armour, [0, 1.32, 0]),
    part(new CylinderGeometry(0.215, 0.215, 0.025, 24), armour, [0, 1.3, 0.02], [0.08, 0, 0]),
    ...[-0.29, 0.29].map((x) => part(ball(0.11), armour, [x, 1.08, 0])),
    part(limb(0.07, 0.3), cloth, [0.3, 0.9, 0.12], [0.9, -0.4, 0]),
    part(limb(0.07, 0.3), cloth, [-0.26, 0.88, 0.18], [1.2, 0.6, 0]),
    // The rifle, held across the chest
    part(new BoxGeometry(0.07, 0.11, 0.62), dark, [0.04, 0.86, 0.34], [0.12, 1.25, 0]),
    part(new CylinderGeometry(0.022, 0.022, 0.3, 8), dark, [-0.36, 0.93, 0.48], [1.57, 1.25, 0.1]),
  ]);
}

function heavy() {
  const [plate, seam, dark] = ["#e9edf2", "#aab3bf", "#2a3038"];
  return join([
    ...[-0.17, 0.17].flatMap((x) => [
      part(new CylinderGeometry(0.13, 0.17, 0.42, 16), plate, [x, 0.3, 0]),
      part(new TorusGeometry(0.135, 0.03, 8, 18), seam, [x, 0.5, 0], [1.57, 0, 0]),
      part(new BoxGeometry(0.27, 0.14, 0.38), seam, [x, 0.07, 0.05]),
    ]),
    part(ball(0.36), plate, [0, 0.92, 0], [0, 0, 0], [1, 1, 0.86]),
    part(new BoxGeometry(0.36, 0.26, 0.1), seam, [0, 0.9, 0.29], [-0.08, 0, 0]),
    part(new BoxGeometry(0.42, 0.5, 0.22), seam, [0, 1, -0.32]),
    ...[-0.13, 0.13].map((x) =>
      part(new CylinderGeometry(0.08, 0.08, 0.5, 14), dark, [x, 1.03, -0.45]),
    ),
    ...[-0.41, 0.41].flatMap((x) => [
      part(ball(0.2), plate, [x, 1.12, 0], [0, 0, 0], [1, 0.85, 1]),
      part(limb(0.11, 0.24), plate, [x * 1.12, 0.84, 0.06], [0.35, 0, 0]),
      part(ball(0.13), seam, [x * 1.14, 0.62, 0.17]),
    ]),
    part(ball(0.21), plate, [0, 1.38, 0.02]),
    part(
      new SphereGeometry(0.17, 18, 10, 0, Math.PI, 0.9, 1.2),
      dark,
      [0, 1.38, 0.065],
      [0, 0, 0],
      [1.1, 1, 1],
    ),
    part(new CylinderGeometry(0.012, 0.012, 0.26, 6), dark, [0.17, 1.6, -0.08]),
  ]);
}

function creature() {
  const [skin, belly, fin] = ["#3f9e55", "#a6d98a", "#1f6b52"];
  const fins = Array.from({ length: 5 }, (_, i) =>
    part(
      new ConeGeometry(0.11, 0.34 - Math.abs(i - 2) * 0.05, 4),
      fin,
      [0, 1.12 - i * 0.17, -0.2 - i * 0.055],
      [-0.95 - i * 0.12, 0, 0],
      [0.24, 1, 1],
    ),
  );
  return join([
    // Crouching, leaning forward
    part(ball(0.3), skin, [0, 0.55, -0.1], [0.5, 0, 0], [0.92, 1.25, 0.9]),
    part(ball(0.24), belly, [0, 0.56, 0.02], [0.5, 0, 0], [0.8, 1.2, 0.85]),
    part(ball(0.22), skin, [0, 1.02, 0.14], [0.2, 0, 0], [1, 0.86, 1.15]),
    part(ball(0.14), belly, [0, 0.95, 0.31], [0, 0, 0], [1.05, 0.55, 0.8]),
    ...[-0.12, 0.12].flatMap((x) => [
      part(ball(0.065), "#f4f0c8", [x, 1.12, 0.29]),
      part(ball(0.03), "#101510", [x * 1.05, 1.13, 0.345]),
    ]),
    ...[-0.24, 0.24].flatMap((x) => [
      part(
        new ConeGeometry(0.13, 0.34, 4),
        fin,
        [x * 1.05, 1.08, 0.02],
        [0, 0, x > 0 ? -1.15 : 1.15],
        [0.9, 1, 0.22],
      ),
      part(limb(0.1, 0.26), skin, [x * 1.15, 0.36, 0.08], [1.05, x, 0]),
      part(limb(0.08, 0.26), skin, [x * 1.2, 0.2, 0.06], [-0.5, 0, 0]),
      part(ball(0.12), fin, [x * 1.3, 0.07, 0.2], [0, 0, 0], [1, 0.4, 1.7]),
      part(limb(0.065, 0.4), skin, [x * 1.35, 0.62, 0.2], [0.5, 0, x * 0.9]),
      part(new ConeGeometry(0.09, 0.2, 4), fin, [x * 1.2, 0.38, 0.32], [2.6, 0, 0], [1, 1, 0.4]),
    ]),
    ...fins,
    part(new ConeGeometry(0.1, 0.6, 10), skin, [0, 0.24, -0.42], [-1.9, 0, 0]),
  ]);
}

function mutant() {
  const [skin, dark, bone] = ["#f07a1c", "#a8430c", "#ffe2b0"];
  const spikes = Array.from({ length: 16 }, (_, i) => {
    const around = i * 2.4;
    const up = 0.35 + (i / 16) * 1.05;
    const [x, z] = [Math.cos(around), Math.sin(around)];
    const height = 0.3 + (i % 3) * 0.08;
    return part(
      new ConeGeometry(0.06, height, 7).rotateX(Math.PI / 2),
      i % 2 ? bone : dark,
      [x * 0.32, 0.62 + (up - 0.35) * 0.62, z * 0.27 - 0.05],
      [-up * 0.8, Math.atan2(x, z), 0],
    );
  });
  return join([
    part(new DodecahedronGeometry(0.34, 1), skin, [0, 0.76, -0.04], [0.3, 0, 0], [1, 1.12, 0.9]),
    part(new DodecahedronGeometry(0.2, 1), skin, [0, 1.14, 0.2], [0, 0, 0], [1.05, 0.9, 1.1]),
    // Jaw, teeth and eyes
    part(new BoxGeometry(0.26, 0.08, 0.2), dark, [0, 0.99, 0.32], [0.3, 0, 0]),
    ...[-0.09, -0.03, 0.03, 0.09].map((x) =>
      part(new ConeGeometry(0.022, 0.09, 5), bone, [x, 1.06, 0.41]),
    ),
    ...[-0.1, 0, 0.1].map((x) => part(ball(0.036), "#fff7c4", [x, 1.2 - Math.abs(x) * 0.4, 0.38])),
    ...[-1, 1].flatMap((side) => [
      part(limb(0.09, 0.3), skin, [side * 0.42, 0.86, 0.14], [1, side * 0.4, side * 0.5]),
      part(limb(0.08, 0.28), dark, [side * 0.52, 0.72, 0.4], [1.3, 0, 0]),
      ...[-0.07, 0, 0.07].map((x) =>
        part(new ConeGeometry(0.03, 0.24, 6), bone, [side * 0.52 + x, 0.66, 0.66], [1.75, 0, 0]),
      ),
      part(limb(0.12, 0.24), skin, [side * 0.22, 0.38, -0.02], [side * 0.15, 0, side * 0.25]),
      part(new BoxGeometry(0.2, 0.12, 0.34), dark, [side * 0.26, 0.07, 0.08]),
    ]),
    ...spikes,
  ]);
}

/** Gives a painted figure the fine ridges of a 3D print. */
function printed(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vLayer;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLayer = position.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLayer;")
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        float ridge = clamp(1.0 - fwidth(vLayer) * 26.0, 0.0, 1.0);
        normal = normalize(normal + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz * sin(vLayer * 170.0) * 0.16 * ridge);`,
      );
  };
  return material;
}

function badge(paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.translate(64, 64);
    paint(ctx);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map, transparent: true, roughness: 0.6 });
}

const radiation = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = "#ffd21f";
  ctx.beginPath();
  ctx.arc(0, 0, 60, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#15130d";
  for (let i = 0; i < 3; i++) {
    const from = -Math.PI / 6 - Math.PI / 2 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(0, 0, 50, from, from + Math.PI / 3);
    ctx.arc(0, 0, 17, from + Math.PI / 3, from, true);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
};

export const biohazard = (ctx: CanvasRenderingContext2D, color = "#f2952b") => {
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  for (let i = 0; i < 3; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / 3;
    const [x, y] = [Math.cos(angle) * 27, Math.sin(angle) * 27];
    ctx.beginPath();
    // Each ring is open on its outer side.
    ctx.arc(x, y, 24, angle + 0.55, angle - 0.55);
    ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.stroke();
};

export type Figure = {
  group: Group;
  /** Everything above the base, so it can lean and fall over */
  body: Group;
  setPower: (power: number) => void;
};

export function createFigures() {
  const material = printed(
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.05 }),
  );
  const shapes = [gentleman(), soldier(), heavy(), creature()];
  const mutantShape = mutant();
  const baseMaterial = new MeshStandardMaterial({ color: "#17181b", roughness: 0.6 });
  const mutantBase = new MeshStandardMaterial({ color: "#4a2c18", roughness: 0.7 });
  const signs = [badge(radiation), badge((ctx) => biohazard(ctx))];

  const plinth = (outline: [number, number][]) => {
    const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
    return new ExtrudeGeometry(shape, {
      depth: 0.09,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, 0.03, 0);
  };
  const explorerBase = plinth([
    [-0.34, -0.5],
    [0.34, -0.5],
    [0.46, 0],
    [0.34, 0.42],
    [-0.34, 0.42],
    [-0.46, 0],
  ]);
  const triangle = plinth([
    [-0.52, 0.38],
    [0.52, 0.38],
    [0, -0.58],
  ]);
  const pip = ball(0.055);
  const signShape = new CircleGeometry(0.12, 24).rotateX(-Math.PI / 2);

  return {
    gem: new OctahedronGeometry(0.085),
    explorer(index: number): Figure {
      const group = new Group();
      const body = new Group();
      const figure = new Mesh(shapes[index], material);
      figure.castShadow = true;
      figure.receiveShadow = true;
      body.add(figure);
      body.position.y = 0.14;
      body.scale.setScalar(1.12);
      const base = new Mesh(explorerBase, baseMaterial);
      base.castShadow = true;
      const sign = new Mesh(signShape, signs[0]);
      sign.position.set(0, 0.156, 0.37);
      group.add(base, body, sign);
      if (index === 0) {
        const gem = new Mesh(
          new OctahedronGeometry(0.085),
          new MeshBasicMaterial({ color: new Color(0.5, 2.6, 2.2) }),
        );
        gem.position.set(0.3, 1.09, 0.4);
        body.add(gem);
      }
      // One light on the base for every point of firepower
      const pips = Array.from({ length: FULL_POWER }, (_, i) => {
        const light = new Mesh(pip, new MeshBasicMaterial());
        light.position.set(-0.22 + i * 0.22, 0.14, 0.53);
        group.add(light);
        return light.material;
      });
      return {
        group,
        body,
        setPower(power) {
          pips.forEach((light, i) =>
            light.color.setRGB(...((i < power ? [0.3, 2.6, 0.7] : [0.05, 0.05, 0.06]) as Turn)),
          );
        },
      };
    },
    mutant(): Figure {
      const group = new Group();
      const body = new Group();
      const figure = new Mesh(mutantShape, material);
      figure.castShadow = true;
      figure.receiveShadow = true;
      body.add(figure);
      body.position.y = 0.13;
      const base = new Mesh(triangle, mutantBase);
      base.castShadow = true;
      const sign = new Mesh(signShape, signs[1]);
      sign.position.set(0, 0.156, 0.44);
      group.add(base, body, sign);
      return { group, body, setPower: () => {} };
    },
  };
}
