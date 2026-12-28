import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  ExtrudeGeometry,
  FogExp2,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Points,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  SpotLight,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { type TileKind, tiles } from "./board";
import { type Figure, biohazard, createFigures } from "./figures";
import { type GameEvent, MAX_THREAT, type State, living } from "./rules";
import type { Sound } from "./sound";

export type Pick = { tile: number; mutant?: number; explorer?: number };
export type Marks = {
  selected?: { kind: "explorer" | "mutant"; id: number };
  /** Tiles the selected piece can walk to now */
  reach?: Iterable<number>;
  /** The way to the tile under the mouse */
  path?: number[];
  /** Tiles that can be attacked or used */
  targets?: Iterable<number>;
  /** Tiles the Game Master can spawn on */
  spawns?: Iterable<number>;
};

const TILE_HEIGHT = 0.5;
const WALL_HEIGHT = 1.05;
const DOOR_UP = 0.78;

const looks: Record<TileKind, { base: string; glow: string; strength: number }> = {
  path: { base: "#8d94a1", glow: "#cfdcff", strength: 0.13 },
  start: { base: "#a9dfe6", glow: "#4fd6ff", strength: 0.55 },
  exit: { base: "#a9dfe6", glow: "#4fd6ff", strength: 0.55 },
  loot: { base: "#a5dc6c", glow: "#5dff2a", strength: 0.75 },
  console: { base: "#4d6be0", glow: "#2b5bff", strength: 1.05 },
  spawn: { base: "#ee9440", glow: "#ff6a0a", strength: 0.6 },
  door: { base: "#d23a20", glow: "#ff2410", strength: 0.35 },
  gate: { base: "#d23a20", glow: "#ff2410", strength: 0.6 },
  wall: { base: "#1a1b1f", glow: "#000000", strength: 0 },
};

const colors = {
  white: new Color("#eaf2ff"),
  green: new Color("#4dff4a"),
  blue: new Color("#3a78ff"),
  red: new Color("#ff2a12"),
  orange: new Color("#ff7a14"),
  violet: new Color("#c04bff"),
  reach: new Color("#7fe9ff"),
  path: new Color("#ffffff"),
};

const mix = MathUtils.lerp;
const ease = (t: number) => t * t * (3 - 2 * t);
const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt));

export function createView(
  canvas: HTMLCanvasElement,
  handlers: { onHover: (pick: Pick | null) => void; onPick: (pick: Pick) => void },
) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.background = new Color("#07080b");
  scene.fog = new FogExp2("#07080b", 0.0085);
  const maker = new PMREMGenerator(renderer);
  const room = maker.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = room.texture;
  scene.environmentIntensity = 0.16;
  maker.dispose();

  const camera = new PerspectiveCamera(30, 1.7, 0.5, 200);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enableDamping: true,
    dampingFactor: 0.08,
    minDistance: 13,
    maxDistance: 62,
    minPolarAngle: 0.12,
    maxPolarAngle: 1.16,
    zoomSpeed: 0.8,
    rotateSpeed: 0.6,
    screenSpacePanning: false,
  });

  const lamp = new SpotLight("#ffd9ad", 560, 90, 0.62, 0.8, 1.75);
  lamp.position.set(-13, 31, 15);
  lamp.target.position.set(1, 0, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.camera.near = 12;
  lamp.shadow.camera.far = 60;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.03;
  const cool = new SpotLight("#6d8dff", 190, 90, 0.7, 1, 1.75);
  cool.position.set(20, 20, -20);
  /** Follows the piece whose turn it is. */
  const follow = new PointLight("#a8e6ff", 0, 7, 1.6);
  follow.position.y = 2.4;
  scene.add(lamp, lamp.target, cool, cool.target, follow, new AmbientLight("#8b9cc0", 0.16));

  /* The table and the box */
  const woodShader = (material: MeshStandardMaterial, scale: number) => {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWood;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvWood = (modelMatrix * vec4(position, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vWood;
          float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
          float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`,
        )
        .replace(
          "#include <color_fragment>",
          `vec2 grain = vec2(vWood.x * 0.09, (vWood.z + vWood.y * 0.7) * 1.1) * ${scale.toFixed(2)};
          float rings = noise(grain + noise(grain * 0.7) * 1.6);
          float line = noise(vec2(vWood.x * 0.5, (vWood.z + vWood.y) * 26.0) * ${scale.toFixed(2)});
          diffuseColor.rgb *= 0.55 + 0.6 * smoothstep(0.15, 0.85, fract(rings * 4.0)) * (0.7 + 0.3 * rings) + 0.28 * (line - 0.5);`,
        );
    };
    material.customProgramCacheKey = () => `wood-${scale}`;
    return material;
  };
  const table = new Mesh(
    new PlaneGeometry(260, 260).rotateX(-Math.PI / 2),
    woodShader(new MeshStandardMaterial({ color: "#2a1a12", roughness: 0.62 }), 0.5),
  );
  table.position.y = -2.1;
  table.receiveShadow = true;
  const walnut = woodShader(new MeshStandardMaterial({ color: "#7a4526", roughness: 0.5 }), 1);
  const [wide, deep] = [36.6, 22.4];
  const frame = [
    [wide + 2.2, 0, deep / 2 + 0.55, 1.1],
    [wide + 2.2, 0, -deep / 2 - 0.55, 1.1],
  ].map(([length, x, z, thick]) => {
    const beam = new Mesh(new RoundedBoxGeometry(length, 2.9, thick, 3, 0.12), walnut);
    beam.position.set(x, -0.75, z);
    return beam;
  });
  for (const side of [-1, 1]) {
    const beam = new Mesh(new RoundedBoxGeometry(1.1, 2.9, deep, 3, 0.12), walnut);
    beam.position.set(side * (wide / 2 + 0.55), -0.75, 0);
    frame.push(beam);
  }
  for (const beam of frame) {
    beam.castShadow = true;
    beam.receiveShadow = true;
  }
  const floor = new Mesh(
    new PlaneGeometry(wide, deep).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: "#0b0c10", roughness: 0.9 }),
  );
  floor.position.y = -0.62;
  scene.add(table, floor, ...frame);

  const paint = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const sheet = document.createElement("canvas");
    sheet.width = w;
    sheet.height = h;
    const ctx = sheet.getContext("2d");
    if (ctx) draw(ctx);
    const map = new CanvasTexture(sheet);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };

  // Three lamps on the Game Master's side of the box show the threat, as on the real board.
  const threatLamps = Array.from({ length: MAX_THREAT }, (_, i) => {
    const bulb = new Mesh(new SphereGeometry(0.24, 20, 14), new MeshBasicMaterial());
    bulb.position.set(-0.9 + i * 0.9, 0.72, -deep / 2 - 0.55);
    scene.add(bulb);
    return { bulb, level: 0, target: 0 };
  });

  /* Tiles */
  const hexagon = (radius: number) =>
    new Shape(
      Array.from({ length: 6 }, (_, i) => {
        const angle = (i / 6) * Math.PI * 2;
        return new Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
      }),
    );
  const prism = (radius: number, height: number, bevel: number) =>
    new ExtrudeGeometry(hexagon(radius - bevel), {
      depth: height - bevel * 2,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
    })
      .rotateX(-Math.PI / 2)
      .translate(0, bevel - height, 0);

  const floors = tiles.filter((tile) => tile.kind !== "wall");
  const walls = tiles.filter((tile) => tile.kind === "wall");
  const slot = new Map(floors.map((tile, index) => [tile.id, index]));

  const glow = new InstancedBufferAttribute(new Float32Array(floors.length * 4), 4);
  glow.setUsage(DynamicDrawUsage);
  const tileShape = prism(0.955, TILE_HEIGHT + 0.7, 0.07);
  tileShape.setAttribute("glow", glow);
  const tileMaterial = new MeshStandardMaterial({ roughness: 0.42, metalness: 0 });
  tileMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 glow; varying vec4 vGlow; varying vec3 vSpot;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGlow = glow; vSpot = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec4 vGlow; varying vec3 vSpot;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        // Light from an LED under the middle of the tile, spreading through the plastic
        float spread = length(vSpot.xz);
        float under = 0.42 + 0.95 * exp(-spread * spread * 2.6);
        float side = smoothstep(-0.02, -0.5, vSpot.y);
        totalEmissiveRadiance += vGlow.rgb * mix(under, 1.25, side) * 0.62;`,
      )
      // Sections without power stay dark until their doors open.
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb *= mix(0.1, 1.0, vGlow.w);",
      );
  };
  const tileMesh = new InstancedMesh(tileShape, tileMaterial, floors.length);
  tileMesh.instanceMatrix.setUsage(DynamicDrawUsage);
  tileMesh.receiveShadow = true;
  tileMesh.castShadow = true;
  tileMesh.frustumCulled = false;

  const wallMesh = new InstancedMesh(
    prism(0.975, WALL_HEIGHT + 0.7, 0.09),
    new MeshStandardMaterial({ color: "#ffffff", roughness: 0.36, metalness: 0.25 }),
    walls.length,
  );
  wallMesh.receiveShadow = true;
  wallMesh.castShadow = true;
  const matrix = new Matrix4();
  walls.forEach((tile, index) => {
    const lift = WALL_HEIGHT - TILE_HEIGHT + ((tile.id * 7919) % 13) * 0.012;
    wallMesh.setMatrixAt(index, matrix.makeTranslation(tile.x, lift, tile.z));
    const shade = 0.018 + ((tile.id * 31) % 7) * 0.0025;
    wallMesh.setColorAt(index, new Color(shade, shade, shade * 1.15));
  });
  scene.add(tileMesh, wallMesh);

  // What each tile is showing, and what it should be showing
  const lights = floors.map((tile) => {
    const look = looks[tile.kind];
    return {
      tile,
      look,
      glowColor: new Color(look.glow),
      now: new Color(0, 0, 0),
      height: 0,
      heightGoal: 0,
      delay: 0,
      sink: 0,
      on: 0,
      onGoal: 0,
      onDelay: 0,
      spent: 0,
    };
  });
  floors.forEach((tile, index) => tileMesh.setColorAt(index, new Color(looks[tile.kind].base)));

  /* Small signs printed on the special tiles */
  const icon = (draw: (ctx: CanvasRenderingContext2D) => void) =>
    paint(128, 128, (ctx) => {
      ctx.translate(64, 64);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 10;
      draw(ctx);
    });
  const icons: Partial<Record<TileKind, CanvasTexture>> = {
    console: icon((ctx) => {
      ctx.strokeStyle = "#ffffff";
      ctx.strokeRect(-40, -34, 80, 58);
      ctx.beginPath();
      ctx.moveTo(-24, -18);
      ctx.lineTo(-10, -5);
      ctx.lineTo(-24, 8);
      ctx.moveTo(2, 8);
      ctx.lineTo(22, 8);
      ctx.moveTo(-18, 44);
      ctx.lineTo(18, 44);
      ctx.stroke();
    }),
    loot: icon((ctx) => {
      ctx.fillStyle = "#10350a";
      ctx.fillRect(-13, -40, 26, 80);
      ctx.fillRect(-40, -13, 80, 26);
    }),
    spawn: icon((ctx) => biohazard(ctx, "#4a1c00")),
    exit: icon((ctx) => {
      ctx.strokeStyle = "#06343f";
      ctx.beginPath();
      ctx.moveTo(0, 36);
      ctx.lineTo(0, -34);
      ctx.moveTo(-26, -8);
      ctx.lineTo(0, -36);
      ctx.lineTo(26, -8);
      ctx.stroke();
    }),
  };
  const decals = Object.entries(icons).map(([kind, map]) => {
    const spots = lights.filter(({ tile }) => tile.kind === kind);
    const mesh = new InstancedMesh(
      new PlaneGeometry(0.86, 0.86).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map, transparent: true, depthWrite: false, opacity: 0.9 }),
      spots.length,
    );
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, spots };
  });

  /* Rings of light that run across the board from where something happened */
  type Wave = {
    x: number;
    z: number;
    age: number;
    speed: number;
    color: Color;
    strength: number;
    reach: number;
  };
  let waves: Wave[] = [];
  const wave = (tile: number, color: Color, strength = 1.6, reach = 40, speed = 17) =>
    waves.push({ x: tiles[tile].x, z: tiles[tile].z, age: 0, speed, color, strength, reach });

  /* Sparks */
  const SPARKS = 420;
  const spark = {
    position: new Float32Array(SPARKS * 3).fill(-99),
    velocity: new Float32Array(SPARKS * 3),
    tint: new Float32Array(SPARKS * 4),
    life: new Float32Array(SPARKS),
    next: 0,
  };
  const sparkShape = new BufferGeometry();
  const sparkSpots = new BufferAttribute(spark.position, 3);
  const sparkTints = new BufferAttribute(spark.tint, 4);
  sparkShape.setAttribute("position", sparkSpots);
  sparkShape.setAttribute("tint", sparkTints);
  const sparkMaterial = new ShaderMaterial({
    uniforms: { scale: { value: 500 } },
    vertexShader: `attribute vec4 tint; uniform float scale; varying vec4 vTint;
      void main() { vTint = tint; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = 0.24 * scale / -p.z; }`,
    fragmentShader:
      "varying vec4 vTint; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vTint.rgb, vTint.a * smoothstep(1.0, 0.0, r)); }",
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const sparks = new Points(sparkShape, sparkMaterial);
  sparks.frustumCulled = false;
  scene.add(sparks);
  const burst = (at: Vector3, color: Color, count: number, force = 5) => {
    for (let n = 0; n < count; n++) {
      const i = spark.next;
      spark.next = (i + 1) % SPARKS;
      const angle = Math.random() * Math.PI * 2;
      const out = Math.random() * force;
      spark.position.set([at.x, at.y, at.z], i * 3);
      spark.velocity.set(
        [Math.cos(angle) * out, 1 + Math.random() * force * 1.3, Math.sin(angle) * out],
        i * 3,
      );
      spark.tint.set([color.r * 3, color.g * 3, color.b * 3, 1], i * 4);
      spark.life[i] = 0.5 + Math.random() * 0.7;
    }
  };

  /* Pieces */
  const figures = createFigures();
  type Piece = Figure & {
    kind: "explorer" | "mutant";
    id: number;
    tile: number;
    /** Where it stands on a tile it shares */
    aside: Vector3;
    moving: boolean;
    bob: number;
  };
  let pieces: Piece[] = [];
  const pieceOf = (kind: Piece["kind"], id: number) =>
    pieces.find((piece) => piece.kind === kind && piece.id === id);
  const addPiece = (kind: Piece["kind"], id: number, tile: number) => {
    const figure = kind === "explorer" ? figures.explorer(id) : figures.mutant();
    const piece: Piece = {
      ...figure,
      kind,
      id,
      tile,
      aside: new Vector3(),
      moving: false,
      bob: Math.random() * 6,
    };
    piece.group.position.set(tiles[tile].x, 0, tiles[tile].z);
    piece.group.rotation.y = kind === "explorer" ? 0 : Math.PI;
    scene.add(piece.group);
    pieces.push(piece);
    return piece;
  };
  const removePiece = (piece: Piece) => {
    scene.remove(piece.group);
    pieces = pieces.filter((other) => other !== piece);
  };
  /** Two pieces on one tile stand side by side. */
  const settle = () => {
    for (const piece of pieces) {
      const mates = pieces.filter((other) => other.tile === piece.tile);
      const place = mates.indexOf(piece);
      piece.aside.set(
        mates.length > 1 ? (place === 0 ? -0.42 : 0.42) : 0,
        0,
        mates.length > 1 ? (place === 0 ? 0.12 : -0.12) : 0,
      );
    }
  };

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(256, 256, { type: HalfFloatType, samples: 4 }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.34, 0.6, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  /* Small animations that finish in turn */
  type Tween = { age: number; seconds: number; step: (t: number) => void; done: () => void };
  let tweens: Tween[] = [];
  let pace = 1;
  let stopped = false;
  const animate = (seconds: number, step: (t: number) => void) =>
    new Promise<void>((done) => {
      if (stopped) return;
      tweens.push({ age: 0, seconds: seconds / pace, step, done });
    });
  const wait = (seconds: number) => animate(seconds, () => {});

  let sound: Sound | null = null;
  let marks: Marks = {};
  let reach = new Set<number>();
  let path = new Set<number>();
  let targets = new Set<number>();
  let spawns = new Set<number>();
  let state: State | null = null;
  let clock = 0;
  let locked: number[] = [0, 0, 0, 0];

  /** How each tile should look, from the state of the game. */
  const readState = (next: State, origin?: number) => {
    state = next;
    locked = [...next.locked];
    for (const light of lights) {
      const { tile } = light;
      const lit = tile.section <= next.reached ? 1 : 0;
      if (lit !== light.onGoal) {
        const from = origin === undefined ? null : tiles[origin];
        light.onGoal = lit;
        light.onDelay = from ? Math.hypot(tile.x - from.x, tile.z - from.z) * 0.055 : 0;
      }
      if (tile.kind === "door" || tile.kind === "gate") {
        const goal = next.open[tile.id] ? 0 : DOOR_UP;
        if (goal !== light.heightGoal) light.delay = Math.random() * 0.25;
        light.heightGoal = goal;
      }
      const spent =
        tile.kind === "console" ? next.used[tile.id] : tile.kind === "loot" && next.looted[tile.id];
      light.spent = spent ? 1 : 0;
    }
    threatLamps.forEach((item, index) => {
      item.target = index < next.threat ? 1 : 0;
    });
  };

  const heightOf = (tile: number) => {
    const light = lights[slot.get(tile) ?? 0];
    return light.height - light.sink;
  };

  const temp = new Vector3();
  const face = (piece: Piece, to: Vector3) => {
    const dx = to.x - piece.group.position.x;
    const dz = to.z - piece.group.position.z;
    if (Math.hypot(dx, dz) > 0.2) turnTo.set(piece, Math.atan2(dx, dz));
  };
  const turnTo = new Map<Piece, number>();

  const walk = async (piece: Piece, to: number) => {
    const from = piece.group.position.clone();
    piece.tile = to;
    settle();
    const goal = new Vector3(tiles[to].x, 0, tiles[to].z).add(piece.aside);
    face(piece, goal);
    piece.moving = true;
    await animate(0.27, (t) => {
      const k = ease(t);
      piece.group.position.lerpVectors(from, goal, k);
      piece.group.position.y = mix(from.y, heightOf(to), k) + Math.sin(t * Math.PI) * 0.62;
      piece.body.rotation.x = Math.sin(t * Math.PI) * 0.16;
    });
    piece.moving = false;
    piece.body.rotation.x = 0;
    const light = lights[slot.get(to) ?? 0];
    light.sink = 0.07;
    sound?.step(piece.kind === "mutant");
  };

  const fall = async (piece: Piece) => {
    const side = Math.random() < 0.5 ? -1 : 1;
    const start = piece.group.position.y;
    piece.moving = true;
    await animate(0.9, (t) => {
      piece.group.rotation.z = side * Math.min(1, ease(Math.min(1, t * 1.7))) * 1.5;
      piece.group.position.y =
        start + 0.25 * Math.sin(Math.min(1, t * 1.7) * Math.PI) - Math.max(0, t - 0.6) * 5;
    });
    removePiece(piece);
    settle();
  };

  const show = async (event: GameEvent, after: State) => {
    if (event.type === "step") {
      const piece = pieceOf(event.piece, event.id);
      if (piece) await walk(piece, event.to);
    } else if (event.type === "spawn") {
      const { x, z } = tiles[event.tile];
      const piece = addPiece("mutant", event.mutant, event.tile);
      settle();
      const home = new Vector3(x, 0, z).add(piece.aside);
      sound?.spawn();
      wave(event.tile, colors.orange, 2.4, 7, 9);
      const light = lights[slot.get(event.tile) ?? 0];
      piece.moving = true;
      await animate(0.85, (t) => {
        const down = t < 0.5 ? ease(t * 2) : ease(2 - t * 2);
        light.sink = down * 1.5;
        piece.group.position.set(home.x, t < 0.45 ? -9 : -light.sink, home.z);
        piece.group.rotation.y = Math.PI + (1 - t) * 2;
      });
      piece.moving = false;
      piece.group.position.y = 0;
      burst(home.clone().setY(0.4), colors.orange, 26, 3);
    } else if (event.type === "battle") {
      const explorer = pieceOf("explorer", event.explorer);
      const mutant = pieceOf("mutant", event.mutant);
      if (!explorer || !mutant) return;
      const [lead, other] = event.by === "explorers" ? [explorer, mutant] : [mutant, explorer];
      face(lead, other.group.position);
      face(other, lead.group.position);
      await wait(0.16);
      const from = lead.group.position.clone();
      const to = other.group.position.clone();
      lead.moving = true;
      await animate(0.2, (t) => {
        lead.group.position.lerpVectors(from, to, t * t * 0.62);
        lead.group.position.y = from.y + Math.sin(t * Math.PI * 0.8) * 0.7;
      });
      sound?.battle();
      const hit = to.clone().lerp(from, 0.3).setY(1);
      burst(hit, colors.white, 30, 5);
      burst(mutant.group.position.clone().setY(0.9), colors.orange, 60, 6);
      wave(mutant.tile, colors.red, 2.2, 8, 13);
      shake = 0.35;
      explorer.setPower(event.power);
      removePiece(mutant);
      if (lead === explorer) {
        await animate(0.22, (t) => {
          lead.group.position.lerpVectors(to.clone().lerp(from, 0.38), from, ease(t));
        });
      } else {
        await animate(0.22, (t) => {
          explorer.body.rotation.x = -Math.sin(t * Math.PI) * 0.4;
        });
        explorer.body.rotation.x = 0;
      }
      lead.moving = false;
      settle();
      if (event.power <= 0) {
        sound?.down();
        wave(explorer.tile, colors.red, 2.4, 30, 14);
        await fall(explorer);
      }
    } else if (event.type === "console") {
      const color = {
        gate: colors.white,
        lockdown: colors.red,
        refill: colors.green,
        calm: colors.blue,
        unlock: colors.white,
      }[event.result];
      sound?.console();
      wave(event.tile, colors.blue, 1.4, 5, 8);
      await wait(0.3);
      wave(event.tile, color, event.result === "gate" ? 2.2 : 1.9);
      if (event.result === "lockdown") sound?.alarm();
      else if (event.result === "calm") sound?.calm();
      else if (event.result === "gate") sound?.gate();
      await wait(event.result === "gate" ? 0.3 : 0.45);
    } else if (event.type === "trap") {
      sound?.trap();
      wave(event.tile, colors.violet, 2.4, 14, 12);
      burst(
        temp.set(tiles[event.tile].x, 0.4, tiles[event.tile].z).clone(),
        colors.violet,
        34,
        3.4,
      );
      shake = 0.2;
      await wait(0.5);
    } else if (event.type === "doors") {
      readState(after, event.tiles[0]);
      sound?.doors(event.open, event.tiles.length);
      await wait(0.42);
    } else if (event.type === "section") {
      readState(after, event.section > 1 ? lastGate : undefined);
      await wait(0.5);
    } else if (event.type === "threat") {
      readState(after);
      await wait(0.2);
    } else if (event.type === "loot") {
      sound?.loot();
      pieceOf("explorer", event.explorer)?.setPower(3);
      wave(event.tile, colors.green, 2, 6, 9);
      burst(temp.set(tiles[event.tile].x, 0.4, tiles[event.tile].z).clone(), colors.green, 26, 3);
      readState(after);
      await wait(0.25);
    } else if (event.type === "refill") {
      sound?.refill();
      readState(after);
      for (const id of event.tiles) wave(id, colors.green, 2, 6, 9);
      await wait(0.3);
    } else if (event.type === "turn") {
      sound?.turn(event.side === "master");
      readState(after);
      await wait(0.25);
    } else if (event.type === "over") {
      const escaped = event.winner === "explorers";
      if (escaped) sound?.win();
      else sound?.lose();
      const from = escaped
        ? living(after).find(({ at }) => tiles[at].kind === "exit")?.at
        : undefined;
      wave(
        from ?? tiles.findIndex(({ col, row }) => col === 11 && row === 5),
        escaped ? colors.reach : colors.red,
        3,
        60,
        12,
      );
      await wait(1.1);
    }
  };
  let lastGate = 0;
  let shake = 0;

  /* Camera */
  const goal = { target: new Vector3(0, 0, 0.6), distance: 47, polar: 0.62, azimuth: 0 };
  let steering = 0;
  let handled = 0;
  controls.addEventListener("start", () => {
    steering = 0;
    handled = clock;
  });
  const spherical = { distance: 60, polar: 0.4, azimuth: -0.5 };
  const placeCamera = () => {
    const { distance, polar, azimuth } = spherical;
    camera.position
      .set(
        Math.sin(polar) * Math.sin(azimuth),
        Math.cos(polar),
        Math.sin(polar) * Math.cos(azimuth),
      )
      .multiplyScalar(distance)
      .add(controls.target);
  };
  const readCamera = () => {
    temp.copy(camera.position).sub(controls.target);
    spherical.distance = temp.length();
    spherical.polar = Math.acos(MathUtils.clamp(temp.y / spherical.distance, -1, 1));
    spherical.azimuth = Math.atan2(temp.x, temp.z);
  };
  /** How far back the camera must be to show this much of the board. */
  const fit = (width: number, depth: number) => {
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
    return Math.max(width / 2 / (half * camera.aspect), depth / 2 / half) * 1.04;
  };

  /* Pointing */
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const top = new Plane(new Vector3(0, 1, 0), 0);
  const pickAt = (event: PointerEvent): Pick | null => {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    // Pieces first: they stand up in front of the tiles behind them.
    let found: { piece: Piece; near: number } | null = null;
    for (const piece of pieces) {
      temp.copy(piece.group.position).setY(piece.group.position.y + 0.85);
      const miss = raycaster.ray.distanceToPoint(temp);
      const near = temp.distanceTo(camera.position);
      if (miss < 0.52 && (!found || near < found.near)) found = { piece, near };
    }
    if (found) return { tile: found.piece.tile, [found.piece.kind]: found.piece.id };
    const spot = raycaster.ray.intersectPlane(top, temp);
    if (!spot) return null;
    let best: { id: number; away: number } | null = null;
    for (const tile of tiles) {
      const away = Math.hypot(tile.x - spot.x, tile.z - spot.z);
      if (away < 1 && (!best || away < best.away)) best = { id: tile.id, away };
    }
    return best && { tile: best.id };
  };
  let pressed: { x: number; y: number } | null = null;
  const onDown = (event: PointerEvent) => {
    pressed = { x: event.clientX, y: event.clientY };
  };
  const onUp = (event: PointerEvent) => {
    if (!pressed || event.button !== 0) return;
    const moved = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
    pressed = null;
    if (moved > 7) return;
    const pick = pickAt(event);
    if (pick) handlers.onPick(pick);
  };
  const onMove = (event: PointerEvent) => {
    if (event.buttons === 0) handlers.onHover(pickAt(event));
  };
  const onLeave = () => handlers.onHover(null);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);

  /* Every frame */
  const wanted = new Color();
  const extra = new Color();
  const rotation = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const updateTiles = (dt: number) => {
    lights.forEach((light, index) => {
      const { tile, look } = light;
      if (light.onDelay > 0) light.onDelay -= dt;
      else light.on = approach(light.on, light.onGoal, 4, dt);
      if (light.delay > 0) light.delay -= dt;
      else {
        // Servos turn at one speed and stop dead.
        const step = dt * 2.4;
        light.height += MathUtils.clamp(light.heightGoal - light.height, -step, step);
      }
      if (!pieces.some((piece) => piece.moving && piece.tile === tile.id))
        light.sink = approach(light.sink, 0, 7, dt);

      let strength = look.strength * light.on * (1 - light.spent * 0.86);
      if (tile.kind === "console" && !light.spent)
        strength *= 0.75 + 0.35 * Math.sin(clock * 2.6 + tile.id);
      if (tile.kind === "spawn") strength *= 0.8 + 0.25 * Math.sin(clock * 1.7 + tile.id);
      if (tile.kind === "exit")
        strength *= state && state.reached === 4 ? 1.5 + 0.7 * Math.sin(clock * 4) : 0.5;
      if ((tile.kind === "door" || tile.kind === "gate") && light.heightGoal === 0) strength *= 0.4;
      wanted.copy(light.glowColor).multiplyScalar(strength + 0.012);
      // The lights in a locked section flicker red.
      if (locked[tile.section] && tile.kind === "path") {
        wanted.lerp(extra.copy(colors.red).multiplyScalar(0.16 + 0.06 * Math.sin(clock * 5)), 0.75);
      }
      if (reach.has(tile.id))
        wanted.lerp(
          extra.copy(colors.reach).multiplyScalar(0.8 + 0.12 * Math.sin(clock * 3.5)),
          0.85,
        );
      if (path.has(tile.id)) wanted.lerp(extra.copy(colors.path).multiplyScalar(1.15), 0.85);
      if (spawns.has(tile.id))
        wanted.copy(colors.orange).multiplyScalar(1.5 + 0.6 * Math.sin(clock * 5));
      if (targets.has(tile.id))
        wanted.copy(colors.red).multiplyScalar(1.3 + 0.6 * Math.sin(clock * 6));
      for (const ring of waves) {
        const away = Math.hypot(tile.x - ring.x, tile.z - ring.z);
        const front = ring.age * ring.speed;
        if (away > front || away > ring.reach) continue;
        const fade = Math.exp(-(front - away) * 0.42) * (1 - away / ring.reach) * ring.strength;
        if (fade > 0.01) wanted.add(extra.copy(ring.color).multiplyScalar(fade));
      }
      light.now.lerp(wanted, 1 - Math.exp(-11 * dt));
      light.now.toArray(glow.array, index * 4);
      glow.array[index * 4 + 3] = light.on;
      tileMesh.setMatrixAt(
        index,
        matrix.compose(temp.set(tile.x, light.height - light.sink, tile.z), rotation, one),
      );
    });
    glow.needsUpdate = true;
    tileMesh.instanceMatrix.needsUpdate = true;
    for (const { mesh, spots } of decals) {
      spots.forEach(({ tile, height, sink, on, spent }, index) => {
        const size = on > 0.02 ? mix(0.4, 1, on) * (1 - spent * 0.25) : 0.4;
        matrix.makeScale(size, 1, size).setPosition(tile.x, height - sink + 0.012, tile.z);
        mesh.setMatrixAt(index, matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    waves = waves.filter((ring) => {
      ring.age += dt;
      return ring.age * ring.speed < ring.reach + 16;
    });
  };

  const updatePieces = (dt: number) => {
    const { selected } = marks;
    let lit = 0;
    for (const piece of pieces) {
      const chosen = selected?.kind === piece.kind && selected.id === piece.id;
      const angle = turnTo.get(piece);
      if (angle !== undefined) {
        const turn =
          MathUtils.euclideanModulo(angle - piece.group.rotation.y + Math.PI, Math.PI * 2) -
          Math.PI;
        piece.group.rotation.y += turn * (1 - Math.exp(-12 * dt));
      }
      if (!piece.moving) {
        const { x, z } = tiles[piece.tile];
        const goalY = heightOf(piece.tile) + (chosen ? 0.16 + Math.sin(clock * 3.4) * 0.05 : 0);
        const { position } = piece.group;
        position.set(
          approach(position.x, x + piece.aside.x, 9, dt),
          approach(position.y, goalY, 12, dt),
          approach(position.z, z + piece.aside.z, 9, dt),
        );
        // Mutants never quite stand still.
        if (piece.kind === "mutant") {
          piece.body.rotation.z = Math.sin(clock * 2.1 + piece.bob) * 0.05;
          piece.body.scale.y = 1 + Math.sin(clock * 3 + piece.bob) * 0.025;
        }
      }
      if (chosen) {
        lit = 1;
        follow.position.set(piece.group.position.x, 3.1, piece.group.position.z + 0.6);
        follow.color.set(piece.kind === "mutant" ? "#ff9a4a" : "#a8e6ff");
      }
    }
    follow.intensity = approach(follow.intensity, lit * 5, 7, dt);
    for (const item of threatLamps) {
      item.level = approach(item.level, item.target, 6, dt);
      const pulse = item.target ? 0.85 + 0.25 * Math.sin(clock * 3) : 1;
      item.bulb.material.color.setRGB(
        0.08 + item.level * 3.4 * pulse,
        0.03 + item.level * 0.12,
        0.03,
      );
    }
  };

  const updateSparks = (dt: number) => {
    for (let i = 0; i < SPARKS; i++) {
      if (spark.life[i] <= 0) continue;
      spark.life[i] -= dt;
      const at = i * 3;
      spark.velocity[at + 1] -= 12 * dt;
      for (let axis = 0; axis < 3; axis++)
        spark.position[at + axis] += spark.velocity[at + axis] * dt;
      if (spark.position[at + 1] < 0.05) {
        spark.position[at + 1] = 0.05;
        spark.velocity[at + 1] *= -0.4;
      }
      spark.tint[i * 4 + 3] = Math.max(0, Math.min(1, spark.life[i] * 2));
    }
    sparkSpots.needsUpdate = true;
    sparkTints.needsUpdate = true;
  };

  const updateCamera = (dt: number) => {
    if (steering > 0) {
      // Glide to where the game wants to look, unless the player has taken hold of the camera.
      const rate = 2.6;
      controls.target.set(
        approach(controls.target.x, goal.target.x, rate, dt),
        0,
        approach(controls.target.z, goal.target.z, rate, dt),
      );
      readCameraOnce();
      spherical.distance = approach(spherical.distance, goal.distance, rate, dt);
      spherical.polar = approach(spherical.polar, goal.polar, rate, dt);
      spherical.azimuth = approach(spherical.azimuth, goal.azimuth, rate, dt);
      placeCamera();
    }
    controls.target.x = MathUtils.clamp(controls.target.x, -17, 17);
    controls.target.z = MathUtils.clamp(controls.target.z, -10, 10);
    controls.update(dt);
    shake = Math.max(0, shake - dt * 1.4);
    if (shake > 0)
      camera.position.add(
        temp.set((Math.random() - 0.5) * shake * 0.4, (Math.random() - 0.5) * shake * 0.4, 0),
      );
  };
  let fresh = true;
  const readCameraOnce = () => {
    if (fresh) return;
    readCamera();
  };

  let pixelRatio = Math.min(window.devicePixelRatio, 1.75);
  let slowFrames = 0;
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    sparkMaterial.uniforms.scale.value = height * pixelRatio * 1.86;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  let last = performance.now();
  let frameId = 0;
  const draw = (now: number) => {
    frameId = requestAnimationFrame(draw);
    const delta = Math.max(0, (now - last) / 1000);
    last = now;
    const dt = Math.min(delta, 0.05);
    clock += dt;
    const finished: Tween[] = [];
    for (const tween of tweens) {
      tween.age += dt;
      tween.step(Math.min(1, tween.age / tween.seconds));
      if (tween.age >= tween.seconds) finished.push(tween);
    }
    if (finished.length) {
      tweens = tweens.filter((tween) => !finished.includes(tween));
      for (const tween of finished) tween.done();
    }
    updateTiles(dt);
    updatePieces(dt);
    updateSparks(dt);
    updateCamera(dt);
    fresh = false;
    composer.render();

    if (delta > 1 / 40 && delta < 0.3) slowFrames += 1;
    else slowFrames = Math.max(0, slowFrames - 0.4);
    if (slowFrames > 40 && pixelRatio > 0.65) {
      pixelRatio = Math.max(0.65, pixelRatio * 0.8);
      slowFrames = 0;
      resize();
    }
  };
  placeCamera();
  frameId = requestAnimationFrame(draw);

  return {
    /** Puts the pieces out for a new game. */
    reset(next: State) {
      tweens = [];
      waves = [];
      turnTo.clear();
      for (const piece of [...pieces]) removePiece(piece);
      for (const { id, at, power } of living(next)) addPiece("explorer", id, at).setPower(power);
      for (const { id, at } of next.mutants) addPiece("mutant", id, at);
      settle();
      for (const light of lights) light.on = 0;
      const start = next.explorers[0].at;
      readState(next, start);
      wave(start, colors.reach, 1.2, 40, 14);
    },
    /** Shows what happened, one thing after another. */
    async show(events: GameEvent[], after: State) {
      for (const event of events) {
        if (stopped) return;
        if (event.type === "doors") lastGate = event.tiles[0];
        await show(event, after);
      }
      readState(after);
    },
    mark(next: Marks) {
      marks = next;
      reach = new Set(next.reach);
      path = new Set(next.path);
      targets = new Set(next.targets);
      spawns = new Set(next.spawns);
    },
    /** Moves the camera so these tiles are in view. With none, it shows the whole board. */
    look(ids: number[] = [], { close = 1, force = false, polar = 0.7, azimuth = 0 } = {}) {
      if (!force && clock - handled < 6 && handled) return;
      steering = 1;
      goal.azimuth = azimuth;
      if (ids.length === 0) {
        goal.target.set(0, 0, 0.4);
        goal.distance = fit(39.5, 27);
        goal.polar = 0.5;
        return;
      }
      const xs = ids.map((id) => tiles[id].x);
      const zs = ids.map((id) => tiles[id].z);
      const width = Math.max(...xs) - Math.min(...xs) + 13;
      const depth = Math.max(...zs) - Math.min(...zs) + 9;
      goal.target.set(
        (Math.max(...xs) + Math.min(...xs)) / 2,
        0,
        (Math.max(...zs) + Math.min(...zs)) / 2 + 0.6,
      );
      // Corners would show more table than board, so stay a little towards the middle.
      goal.target.x = MathUtils.clamp(goal.target.x, -11.5, 11.5);
      goal.target.z = MathUtils.clamp(goal.target.z, -4.5, 5.2);
      goal.distance = Math.max(25, Math.min(fit(39.5, 27), fit(width, depth) / close));
      goal.polar = polar;
      // The cards cover the bottom of the picture, so keep the action above its middle.
      goal.target.z += goal.distance * 0.055;
    },
    /** A slow drift over the board, behind the menu. */
    drift(on: boolean) {
      controls.autoRotate = on;
      controls.autoRotateSpeed = 0.35;
      controls.enabled = !on;
      steering = on ? 0 : 1;
      if (on) {
        const wideScreen = camera.aspect > 1.2;
        controls.target.set(wideScreen ? -5 : 0, 0, 0);
        Object.assign(spherical, { distance: wideScreen ? 34 : 50, polar: 0.92, azimuth: -0.35 });
        placeCamera();
      }
    },
    setPace(next: number) {
      pace = next;
    },
    setSound(next: Sound) {
      sound = next;
    },
    /** Where a piece is on screen, for tests. */
    screenOf(tile: number) {
      temp.set(tiles[tile].x, 0.1, tiles[tile].z).project(camera);
      return { x: (temp.x + 1) / 2, y: (1 - temp.y) / 2 };
    },
    destroy() {
      stopped = true;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      controls.dispose();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      room.dispose();
      scene.traverse((part) => {
        if (part instanceof Mesh || part instanceof Points) part.geometry.dispose();
      });
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}

export type View = ReturnType<typeof createView>;
