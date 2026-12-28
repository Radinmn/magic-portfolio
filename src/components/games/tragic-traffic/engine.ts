import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  FogExp2,
  type Group,
  HalfFloatType,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  SpotLight,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import {
  type VehicleKind,
  createCone,
  createMaterials,
  createSportsCar,
  createVehicle,
} from "./models";
import type { Sound } from "./sound";
import { LANE, LANES, RAIL, createBend, createWorld, themes } from "./world";

/** Metres a second at each level, for you and for everyone else. */
const LEVELS = [
  { speed: 35, traffic: 15, gap: 44, steer: 11.5 },
  { speed: 41, traffic: 17, gap: 46, steer: 13 },
  { speed: 47, traffic: 19, gap: 50, steer: 14.5 },
  { speed: 53, traffic: 21, gap: 55, steer: 15.5 },
  { speed: 60, traffic: 23, gap: 62, steer: 17 },
];
/** Every level is a stretch of traffic, then a stretch of road works. All in metres from its start. */
const STAGE = 1160;
const TRAFFIC_FROM = 165;
const TRAFFIC_TO = 720;
const WORKS_FROM = 780;
const WORKS_TO = 1090;
const BOOST = 1.32;
const AHEAD = 270;

export type View = "chase" | "bonnet" | "classic";
export const views: View[] = ["chase", "bonnet", "classic"];

export type Hud = {
  score: number;
  speed: number;
  level: number;
  boost: number;
  boosting: boolean;
  combo: number;
  comboLeft: number;
};

export type Summary = {
  score: number;
  best: number;
  newBest: boolean;
  metres: number;
  passes: number;
  topSpeed: number;
  level: number;
  hit: "traffic" | "cone";
};

export type EngineEvents = {
  onHud: (hud: Hud) => void;
  onNews: (text: string, small?: string) => void;
  onPass: (points: number, combo: number) => void;
  onCrash: () => void;
  onOver: (summary: Summary) => void;
};

type Mode = "demo" | "countdown" | "driving" | "crashing" | "over";

type Vehicle = {
  group: Group;
  kind: VehicleKind;
  x: number;
  lane: number;
  z: number;
  speed: number;
  passed: boolean;
  /** Seconds until it starts moving over, once it has decided to */
  changing: number;
  heading: number;
  active: boolean;
};

type Cone = {
  x: number;
  z: number;
  active: boolean;
  passed: boolean;
  lift: Vector3 | null;
  at: Vector3;
  spin: number;
};

const finishShader = {
  uniforms: {
    tDiffuse: { value: null },
    rush: { value: 0 },
    hurt: { value: 0 },
    middle: { value: new Vector2(0.5, 0.52) },
  },
  vertexShader:
    "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float rush, hurt; uniform vec2 middle; varying vec2 vUv;
    void main() {
      vec2 out_ = vUv - middle;
      float edge = dot(out_, out_);
      vec4 color = vec4(0.0);
      // The faster you go, the more the edges of the picture stretch.
      for (int i = 0; i < 8; i++) color += texture2D(tDiffuse, vUv - out_ * edge * rush * float(i) * 0.05);
      color /= 8.0;
      float split = rush * edge * 0.012 + hurt * 0.006;
      color.r = mix(color.r, texture2D(tDiffuse, vUv + out_ * split).r, 0.6);
      color.b = mix(color.b, texture2D(tDiffuse, vUv - out_ * split).b, 0.6);
      float grey = dot(color.rgb, vec3(0.3, 0.6, 0.1));
      color.rgb = mix(color.rgb, vec3(grey) * vec3(1.1, 0.9, 0.85), hurt * 0.55);
      color.rgb *= 1.0 - edge * (0.75 + hurt * 0.6);
      gl_FragColor = color;
    }`,
};

const approach = (value: number, target: number, rate: number, dt: number) =>
  value + (target - value) * (1 - Math.exp(-rate * dt));
const pick = <T>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

export function createEngine(
  canvas: HTMLCanvasElement,
  events: EngineEvents,
  /** @param calm no camera shake, for people who ask their computer for less motion */
  { savedBest, calm }: { savedBest: number; calm: boolean },
) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.fog = new FogExp2("#ffb765", 0.005);
  const camera = new PerspectiveCamera(62, 1.7, 0.1, 700);
  const { bend, amount: curve } = createBend();
  const world = createWorld(scene, renderer, bend);
  const materials = createMaterials(bend);

  const car = createSportsCar(materials, bend);
  scene.add(car);
  const beam = new SpotLight("#fff1d6", 0, 95, 0.5, 0.65, 1.1);
  beam.position.set(0, 1, -2);
  beam.target.position.set(0, -0.4, -30);
  car.add(beam, beam.target);

  /* Traffic: a fixed set of vehicles that keep being sent round again */
  const fleet: VehicleKind[] = [
    ...Array<VehicleKind>(9).fill("pickup"),
    ...Array<VehicleKind>(5).fill("hatchback"),
    ...Array<VehicleKind>(4).fill("van"),
    "lorry",
    "lorry",
  ];
  const vehicles: Vehicle[] = fleet.map((kind, index) => {
    // The pickups are blue, like the trucks in the original.
    const paint =
      kind === "pickup"
        ? materials.traffic[0]
        : materials.traffic[1 + (index % (materials.traffic.length - 1))];
    const group = createVehicle(kind, paint, materials);
    group.visible = false;
    scene.add(group);
    return {
      group,
      kind,
      x: 0,
      lane: 0,
      z: 0,
      speed: 0,
      passed: false,
      changing: 0,
      heading: 0,
      active: false,
    };
  });

  const coneParts = createCone(bend);
  const CONES = 90;
  const coneMeshes = [
    new InstancedMesh(coneParts.base, coneParts.orange, CONES),
    new InstancedMesh(coneParts.stripes, coneParts.white, CONES),
  ];
  for (const mesh of coneMeshes) {
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
  }
  const cones: Cone[] = Array.from({ length: CONES }, () => ({
    x: 0,
    z: 0,
    active: false,
    passed: false,
    lift: null,
    at: new Vector3(),
    spin: 0,
  }));

  /* Sparks, smoke and boost flames share one set of points */
  const MOTES = 700;
  const motes = {
    position: new Float32Array(MOTES * 3).fill(-999),
    velocity: new Float32Array(MOTES * 3),
    color: new Float32Array(MOTES * 4),
    size: new Float32Array(MOTES),
    life: new Float32Array(MOTES),
    fade: new Float32Array(MOTES),
    grow: new Float32Array(MOTES),
    drop: new Float32Array(MOTES),
    next: 0,
  };
  const moteShape = new BufferGeometry();
  const moteAttributes = [
    new BufferAttribute(motes.position, 3),
    new BufferAttribute(motes.color, 4),
    new BufferAttribute(motes.size, 1),
  ];
  for (const [index, name] of ["position", "tint", "size"].entries()) {
    moteAttributes[index].setUsage(DynamicDrawUsage);
    moteShape.setAttribute(name, moteAttributes[index]);
  }
  const moteMaterial = bend(
    new ShaderMaterial({
      uniforms: { scale: { value: 500 } },
      vertexShader: /* glsl */ `
        #include <common>
        attribute vec4 tint; attribute float size; uniform float scale; varying vec4 vTint;
        void main() {
          vTint = tint;
          vec3 transformed = position;
          #include <project_vertex>
          gl_PointSize = size * scale / max(0.1, -mvPosition.z);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vTint;
        void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vTint.rgb, vTint.a * smoothstep(1.0, 0.1, r)); }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
    "motes",
  );
  const moteCloud = new Points(moteShape, moteMaterial);
  moteCloud.frustumCulled = false;
  scene.add(moteCloud);

  const mote = (
    at: Vector3,
    velocity: [number, number, number],
    color: Color,
    { alpha = 1, size = 0.1, life = 0.6, grow = 0, drop = 9 } = {},
  ) => {
    const i = motes.next;
    motes.next = (i + 1) % MOTES;
    motes.position.set([at.x, at.y, at.z], i * 3);
    motes.velocity.set(velocity, i * 3);
    motes.color.set([color.r, color.g, color.b, alpha], i * 4);
    motes.size[i] = size;
    motes.life[i] = life;
    motes.fade[i] = alpha / life;
    motes.grow[i] = grow;
    motes.drop[i] = drop;
  };
  const spark = new Color(5, 2.4, 0.7);
  const flame = new Color(0.5, 1.4, 4.5);
  const smoke = new Color(0.16, 0.16, 0.19);
  const spray = new Color(0.4, 0.46, 0.52);

  /* Pieces that fly off in a crash */
  const PIECES = 34;
  const pieces = new InstancedMesh(new BoxGeometry(0.22, 0.05, 0.3), materials.red, PIECES);
  pieces.frustumCulled = false;
  pieces.visible = false;
  scene.add(pieces);
  const pieceState = Array.from({ length: PIECES }, () => ({
    at: new Vector3(),
    velocity: new Vector3(),
    turn: new Vector3(),
    angle: 0,
  }));

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(256, 256, { type: HalfFloatType, samples: 4 }),
  );
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.42, 0.55, 0.92);
  composer.addPass(bloom);
  const finish = new ShaderPass(finishShader);
  composer.addPass(finish);
  composer.addPass(new OutputPass());

  /* State */
  let mode: Mode = "demo";
  let sound: Sound | null = null;
  let view: View = "chase";
  let paused = false;
  let driverless = false;
  let best = savedBest;
  const keys = { left: false, right: false, boost: false, brake: false };

  const run = {
    x: LANES[1],
    slide: 0,
    speed: 25,
    level: 1,
    metres: 0,
    score: 0,
    boost: 0.4,
    boosting: false,
    combo: 0,
    comboLeft: 0,
    passes: 0,
    topSpeed: 0,
    stage: 0,
    works: false,
    /** Where the player will catch up with the next row of traffic, and where the next cones stand */
    nextRow: 190,
    nextCones: WORKS_FROM,
    lastFree: 1,
    themeIndex: 0,
    clock: 0,
    countdown: 0,
    slow: 1,
    shake: 0,
    crashTime: 0,
    hit: "traffic" as "traffic" | "cone",
    drift: new Vector3(),
    tumble: new Vector3(),
    lift: 0,
    scraping: 0,
    /** Seconds on the hard shoulder */
    hiding: 0,
    aim: 1,
  };

  const settings = () => LEVELS[Math.min(run.level, LEVELS.length) - 1];

  const clearRoad = () => {
    for (const vehicle of vehicles) {
      vehicle.active = false;
      vehicle.group.visible = false;
    }
    for (const cone of cones) {
      cone.active = false;
      cone.lift = null;
    }
  };

  const send = (kind: VehicleKind, lane: number, z: number) => {
    const vehicle =
      vehicles.find((item) => !item.active && item.kind === kind) ??
      vehicles.find((item) => !item.active && item.kind !== "lorry");
    if (!vehicle) return;
    Object.assign(vehicle, {
      active: true,
      passed: false,
      lane,
      x: LANES[lane] + (Math.random() - 0.5) * 0.4,
      z,
      changing: 0,
      heading: 0,
      speed: settings().traffic,
    });
    vehicle.group.visible = true;
  };

  /** One row of traffic across the road. There's always a lane left open, and it's never far from the last one. */
  const sendRow = (z: number) => {
    const { level } = run;
    const free = MathUtils.clamp(run.lastFree + pick([-1, 1, level > 1 ? 2 : 1, -1, 1]), 0, 3);
    run.lastFree = free;
    const others = [0, 1, 2, 3].filter((lane) => lane !== free).sort(() => Math.random() - 0.5);
    const count = level === 1 ? pick([1, 2, 2]) : level === 2 ? pick([2, 2, 3]) : pick([2, 3, 3]);
    let lorry = false;
    for (const lane of others.slice(0, count)) {
      const roll = Math.random();
      let kind: VehicleKind = roll < 0.55 ? "pickup" : roll < 0.8 ? "hatchback" : "van";
      if (!lorry && level > 1 && Math.random() < 0.13) {
        kind = "lorry";
        lorry = true;
      }
      send(kind, lane, z - Math.random() * 7 - (kind === "lorry" ? 4 : 0));
    }
  };

  const setCone = (x: number, z: number) => {
    const cone = cones.find((item) => !item.active);
    if (cone) Object.assign(cone, { active: true, passed: false, lift: null, x, z, spin: 0 });
  };

  /** One stretch of road works. Returns how much road it takes up. */
  const sendWorks = (z: number) => {
    const { level } = run;
    const kind = Math.random();
    if (kind < 0.45) {
      // A line of cones across the road with a gap to aim for
      const gap = MathUtils.clamp(run.aim + (Math.random() - 0.5) * (9 + level), -5.2, 5.2);
      run.aim = gap;
      const width = 2.9 - level * 0.12;
      for (let x = -8.2; x <= 8.2; x += 1.25) if (Math.abs(x - gap) > width) setCone(x, z);
      return 1;
    }
    if (kind < 0.75) {
      // Scattered, as they were in the original
      for (let i = 0; i < 5 + level; i++) setCone((Math.random() - 0.5) * 15, z - i * 7);
      return 1.3;
    }
    // A funnel that closes one side of the road
    const side = pick([-1, 1]);
    for (let i = 0; i < 9; i++) setCone(side * (8.4 - Math.min(i, 6) * 1.35), z - i * 3.6);
    run.aim = -side * 4;
    return 1.15;
  };

  const restart = () => {
    clearRoad();
    world.reset();
    Object.assign(run, {
      x: LANES[1],
      slide: 0,
      speed: LEVELS[0].speed * 0.72,
      level: 1,
      metres: 0,
      score: 0,
      boost: 0.4,
      boosting: false,
      combo: 0,
      comboLeft: 0,
      passes: 0,
      topSpeed: 0,
      stage: 0,
      works: false,
      nextRow: 190,
      nextCones: WORKS_FROM,
      lastFree: 1,
      aim: LANES[1],
      slow: 1,
      shake: 0,
      crashTime: 0,
      lift: 0,
      scraping: 0,
      hiding: 0,
    });
    if (run.themeIndex !== 0) {
      run.themeIndex = 0;
      world.setTheme(0, true);
    }
    car.rotation.set(0, 0, 0);
    car.position.set(run.x, 0, 0);
    car.userData.body.rotation.set(0, 0, 0);
    pieces.visible = false;
    finish.uniforms.hurt.value = 0;
  };

  const crash = (hit: "traffic" | "cone", side: number) => {
    if (mode === "demo") {
      // Nobody is watching the score in the demo, so just start over.
      restart();
      run.speed = 25;
      return;
    }
    mode = "crashing";
    run.hit = hit;
    run.crashTime = 0;
    run.slow = 0.18;
    run.shake = hit === "traffic" ? 1.5 : 0.8;
    run.boosting = false;
    run.combo = 0;
    const force = run.speed / 40;
    if (hit === "traffic") {
      run.drift.set(-side * (3 + Math.random() * 3), 5.2 * force, 0);
      run.tumble.set(-4.4 * force, side * 3.2, side * (2.5 + Math.random() * 2.5));
      pieces.visible = true;
      for (const piece of pieceState) {
        piece.at.set(
          run.x + (Math.random() - 0.5) * 1.8,
          0.4 + Math.random() * 0.8,
          -1.8 + Math.random() * 1.6,
        );
        piece.velocity.set(
          (Math.random() - 0.5) * 11,
          3 + Math.random() * 8,
          -4 - Math.random() * 14 * force,
        );
        piece.turn.randomDirection();
        piece.angle = 0;
      }
    } else {
      // Hitting a cone sends you into a spin instead.
      run.drift.set((Math.random() - 0.5) * 4, 0, 0);
      run.tumble.set(0, pick([-1, 1]) * 7.5, 0);
    }
    const at = new Vector3(run.x, 0.7, -1.9);
    for (let i = 0; i < (hit === "traffic" ? 150 : 40); i++) {
      mote(at, [(Math.random() - 0.5) * 17, Math.random() * 10, -Math.random() * 20], spark, {
        size: 0.05 + Math.random() * 0.12,
        life: 0.5 + Math.random() * 0.9,
      });
    }
    for (let i = 0; i < 26; i++) {
      mote(at, [(Math.random() - 0.5) * 5, 1 + Math.random() * 3, -Math.random() * 9], smoke, {
        alpha: 0.4,
        size: 0.9,
        life: 1.5 + Math.random(),
        grow: 2.6,
        drop: -0.7,
      });
    }
    sound?.crash();
    sound?.duck(true);
    events.onCrash();
  };

  const finishRun = () => {
    mode = "over";
    const score = Math.floor(run.score);
    const newBest = score > best;
    best = Math.max(best, score);
    events.onOver({
      score,
      best,
      newBest,
      metres: Math.floor(run.metres),
      passes: run.passes,
      topSpeed: Math.round(run.topSpeed * 3.6),
      level: run.level,
      hit: run.hit,
    });
  };

  const levelUp = () => {
    run.level += 1;
    run.themeIndex = (run.themeIndex + 1) % themes.length;
    world.setTheme(run.themeIndex);
    if (mode === "demo") return;
    sound?.level();
    sound?.setMusic(true, Math.min(5, run.level));
    events.onNews(`Speed level ${run.level}`, themes[run.themeIndex].name);
  };

  /* Looks along each lane and says how far it is to the first thing in it */
  const roomAt = (x: number, width: number) => {
    let room = AHEAD;
    for (const vehicle of vehicles) {
      if (!vehicle.active || vehicle.z > 6) continue;
      const { halfWidth, halfLength } = vehicle.group.userData;
      const target = vehicle.changing > 0 ? LANES[vehicle.lane] : vehicle.x;
      if (Math.min(Math.abs(vehicle.x - x), Math.abs(target - x)) < halfWidth + width)
        room = Math.min(room, Math.max(0, -vehicle.z - halfLength - 2));
    }
    for (const cone of cones) {
      if (cone.active && !cone.lift && cone.z < 3 && Math.abs(cone.x - x) < 0.34 + width)
        room = Math.min(room, Math.max(0, -cone.z - 2));
    }
    return room;
  };

  /** The demo's driver: heads for whichever part of the road is open for longest. */
  const autopilot = () => {
    let choice = run.x;
    let most = Number.NEGATIVE_INFINITY;
    for (let x = -7; x <= 7; x += 0.5) {
      const room = Math.min(170, roomAt(x, 1.35));
      // Something in the way between here and there makes it a bad choice.
      const between = Math.min(
        roomAt((run.x + x) / 2, 1.1),
        roomAt(run.x + (x - run.x) * 0.25, 1.1),
      );
      const worth =
        room + Math.min(between, 45) * 1.2 - Math.abs(x - run.x) * 3.2 - Math.abs(x) * 0.6;
      if (worth > most) {
        most = worth;
        choice = x;
      }
    }
    return MathUtils.clamp((choice - run.x) * 0.9, -1, 1);
  };

  const scorePass = (side: number, close: boolean) => {
    sound?.pass(side, close);
    if (mode !== "driving" || !close) return;
    run.combo = Math.min(run.combo + 1, 10);
    run.comboLeft = 1;
    run.passes += 1;
    const points = 50 * run.combo * Math.min(run.level, 5);
    run.score += points;
    run.boost = Math.min(1, run.boost + 0.17);
    events.onPass(points, run.combo);
    if (Math.random() < 0.3) sound?.horn(side);
  };

  const matrix = new Matrix4();
  const rotation = new Quaternion();
  const one = new Vector3(1, 1, 1);
  const up = new Vector3(0, 1, 0);
  const temp = new Vector3();
  const looking = new Vector3(0, 1, -10);
  const cameraAt = new Vector3(4, 1.6, 6);
  let cameraRoll = 0;
  let menuTurn = 0;
  let cutTo = true;

  const updateTraffic = (dt: number, forward: number) => {
    const { halfWidth, halfLength } = car.userData;
    for (const vehicle of vehicles) {
      if (!vehicle.active) continue;
      vehicle.speed = approach(vehicle.speed, settings().traffic, 0.6, dt);
      vehicle.z += forward - vehicle.speed * dt;
      const { group } = vehicle;
      const size = group.userData;

      // From level three, some drivers change lanes. They always signal first.
      if (
        run.level > 2 &&
        !vehicle.changing &&
        vehicle.kind !== "lorry" &&
        vehicle.z < -70 &&
        vehicle.z > -150 &&
        Math.random() < dt * 0.09
      ) {
        const lane = vehicle.lane + pick([-1, 1]);
        const blocked = vehicles.some(
          (other) =>
            other !== vehicle &&
            other.active &&
            Math.abs(other.z - vehicle.z) < 15 &&
            (other.lane === lane || Math.abs(other.x - LANES[lane]) < 2.5),
        );
        // Never close the only way through.
        const taken = new Set(
          vehicles
            .filter(
              (other) => other.active && other !== vehicle && Math.abs(other.z - vehicle.z) < 22,
            )
            .map((other) => other.lane),
        );
        if (lane >= 0 && lane < 4 && !blocked && taken.size < 2) {
          vehicle.lane = lane;
          vehicle.changing = 1.1;
        }
      }
      const side = Math.sign(LANES[vehicle.lane] - vehicle.x);
      const signalling = Math.abs(LANES[vehicle.lane] - vehicle.x) > 0.6;
      const blink = signalling && Math.sin(run.clock * 16) > 0;
      size.blinkers[0].material = blink && side < 0 ? materials.amber : materials.amberOff;
      size.blinkers[1].material = blink && side > 0 ? materials.amber : materials.amberOff;
      if (vehicle.changing > 0) vehicle.changing = Math.max(0.001, vehicle.changing - dt);
      const drift =
        vehicle.changing > 0 && vehicle.changing <= 0.002 && signalling ? side * 3.1 : 0;
      vehicle.x += drift * dt;
      if (vehicle.changing && !signalling) vehicle.changing = 0;
      vehicle.heading = approach(vehicle.heading, -drift * 0.035, 5, dt);
      group.position.set(vehicle.x, 0, vehicle.z);
      group.rotation.y = vehicle.heading;
      for (const wheel of size.wheels) wheel.rotation.x -= (vehicle.speed * dt) / size.radius;

      if (mode !== "crashing" && mode !== "over") {
        const apart = Math.abs(vehicle.x - run.x) - size.halfWidth - halfWidth;
        const ahead = Math.abs(vehicle.z) - size.halfLength - halfLength;
        if (apart < -0.12 && ahead < -0.15) {
          crash("traffic", Math.sign(vehicle.x - run.x) || 1);
          vehicle.speed += 6;
          return;
        }
        if (!vehicle.passed && vehicle.z > halfLength) {
          vehicle.passed = true;
          if (apart < 3) scorePass(Math.sign(vehicle.x - run.x), apart < 0.95);
        }
      }
      if (vehicle.z > 24 || vehicle.z < -AHEAD - 60) {
        vehicle.active = false;
        group.visible = false;
      }
    }
  };

  const updateCones = (dt: number, forward: number) => {
    const { halfWidth, halfLength } = car.userData;
    cones.forEach((cone, index) => {
      if (cone.active) {
        cone.z += forward;
        if (!cone.lift) {
          // If you hang back, the traffic reaches the road works first and ploughs through them.
          const truck = vehicles.find(
            ({ active, x, z, group }) =>
              active &&
              Math.abs(z - cone.z) < group.userData.halfLength &&
              Math.abs(x - cone.x) < group.userData.halfWidth + 0.25,
          );
          if (truck) {
            cone.lift = new Vector3((cone.x - truck.x) * 4, 3 + Math.random() * 3, -truck.speed);
            cone.at.set(cone.x, 0.1, cone.z);
          }
        }
        if (cone.lift) {
          cone.lift.y -= 14 * dt;
          cone.at.addScaledVector(cone.lift, dt);
          cone.spin += dt * 11;
          if (cone.at.y < 0) {
            cone.at.y = 0;
            cone.lift.y *= -0.4;
          }
          cone.at.z += forward;
          rotation.setFromAxisAngle(temp.set(1, 0, 0.4).normalize(), cone.spin);
          matrix.compose(cone.at, rotation, one);
        } else {
          matrix.makeTranslation(cone.x, 0, cone.z);
          const apart = Math.abs(cone.x - run.x) - 0.27 - halfWidth;
          if (
            mode !== "crashing" &&
            mode !== "over" &&
            apart < -0.1 &&
            Math.abs(cone.z) < halfLength
          ) {
            cone.lift = new Vector3((cone.x - run.x) * 5, 5.5, -run.speed * 0.8);
            cone.at.set(cone.x, 0.1, cone.z);
            sound?.cone();
            crash("cone", Math.sign(cone.x - run.x) || 1);
          } else if (!cone.passed && cone.z > halfLength) {
            cone.passed = true;
            if (apart < 0.45 && mode === "driving") {
              run.boost = Math.min(1, run.boost + 0.05);
              run.score += 20 * Math.min(run.level, 5);
            }
          }
        }
        if (cone.z > 16) cone.active = false;
      }
      if (!cone.active) matrix.makeTranslation(0, -50, 0);
      for (const mesh of coneMeshes) mesh.setMatrixAt(index, matrix);
    });
    for (const mesh of coneMeshes) mesh.instanceMatrix.needsUpdate = true;
  };

  const updateMotes = (dt: number, forward: number) => {
    for (let i = 0; i < MOTES; i++) {
      if (motes.life[i] <= 0) continue;
      motes.life[i] -= dt;
      const at = i * 3;
      motes.velocity[at + 1] -= motes.drop[i] * dt;
      motes.position[at] += motes.velocity[at] * dt;
      motes.position[at + 1] += motes.velocity[at + 1] * dt;
      motes.position[at + 2] += motes.velocity[at + 2] * dt + forward;
      if (motes.position[at + 1] < 0.03 && motes.drop[i] > 0) {
        motes.position[at + 1] = 0.03;
        motes.velocity[at + 1] *= -0.45;
      }
      motes.size[i] += motes.grow[i] * dt;
      motes.color[i * 4 + 3] = motes.life[i] > 0 ? Math.max(0, motes.life[i] * motes.fade[i]) : 0;
      if (motes.life[i] <= 0) motes.position[at + 1] = -999;
    }
    for (const attribute of moteAttributes) attribute.needsUpdate = true;
  };

  /** Puts out what's coming, before it can be seen. */
  const plan = () => {
    // Traffic drives away while you catch up, so rows are planned by where you'll meet them.
    // That keeps the trucks out of the road works.
    const { speed, traffic, gap } = settings();
    const chase = speed / (speed - traffic);
    while (run.nextRow < run.metres + AHEAD * chase) {
      const into = run.nextRow % STAGE;
      if (into > TRAFFIC_TO) {
        run.nextRow += STAGE - into + TRAFFIC_FROM;
        continue;
      }
      sendRow(-(run.nextRow - run.metres) / chase);
      run.nextRow += gap * (1 + Math.random() * 0.35);
    }
    while (run.nextCones < run.metres + AHEAD) {
      const into = run.nextCones % STAGE;
      if (into > WORKS_TO) {
        run.nextCones += STAGE - into + WORKS_FROM;
        continue;
      }
      run.nextCones += sendWorks(run.metres - run.nextCones) * (44 + run.level * 6);
    }
    // Trucks can't reach the hard shoulder, so whoever stays on it finds it closed further on.
    if (run.hiding > 1.2) {
      const side = Math.sign(run.x);
      for (let i = 0; i < 4; i++) setCone(side * (8.5 - i * 0.55), -AHEAD - i * 3.5);
      run.hiding = -1.5;
    }
  };

  /** Notices when the player reaches road works or the next level, and says so. */
  const watchStages = () => {
    const stage = Math.floor(run.metres / STAGE);
    const into = run.metres - stage * STAGE;
    if (stage !== run.stage) {
      run.stage = stage;
      levelUp();
    }
    const works = into > WORKS_FROM - 70 && into < WORKS_TO + 20;
    if (works !== run.works) {
      run.works = works;
      if (!works) return;
      if (mode === "driving") events.onNews("Road works", "Mind the cones");
      world.announce(
        world.travelled.value + STAGE - into,
        `SPEED LEVEL ${run.level + 1}`,
        themes[(run.themeIndex + 1) % themes.length].name,
      );
    }
  };

  const updateCar = (dt: number) => {
    const { speed, steer } = settings();
    let direction = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    let boosting = keys.boost && run.boost > 0 && !keys.brake;
    if (mode === "demo" || driverless) direction = autopilot();
    if (mode === "demo") boosting = false;
    if (boosting && !run.boosting) sound?.boost();
    run.boosting = boosting;
    if (boosting) run.boost = Math.max(0, run.boost - dt * 0.3);
    else run.boost = Math.min(1, run.boost + dt * 0.022);

    const cruise =
      mode === "demo" ? speed * 0.86 : speed + Math.min(8, Math.max(0, run.level - 5) * 2);
    const goal = keys.brake && mode !== "demo" ? cruise * 0.62 : cruise * (boosting ? BOOST : 1);
    run.speed = approach(run.speed, goal, keys.brake ? 2.6 : boosting ? 2 : 0.9, dt);
    run.slide = approach(
      run.slide,
      direction * steer * (boosting ? 1.08 : 1),
      direction ? 7.5 : 10,
      dt,
    );
    run.x += run.slide * dt;

    const limit = RAIL - 1.08;
    run.hiding = Math.abs(run.x) > LANES[3] + 0.9 ? run.hiding + dt : Math.min(run.hiding, 0);
    run.scraping = Math.max(0, run.scraping - dt);
    if (Math.abs(run.x) > limit) {
      const side = Math.sign(run.x);
      run.x = side * limit;
      if (Math.abs(run.slide) > 2 && run.scraping === 0) {
        sound?.scrape();
        run.shake = Math.max(run.shake, 0.25);
        run.scraping = 0.18;
        run.comboLeft = Math.min(run.comboLeft, 0.25);
      }
      run.slide *= -0.12;
      run.speed *= 1 - 0.5 * dt;
      for (let i = 0; i < 3; i++) {
        mote(
          temp.set(run.x + side * 0.98, 0.6, -1 + Math.random() * 2),
          [-side * Math.random() * 3, Math.random() * 4, 8 + Math.random() * 10],
          spark,
          { size: 0.07, life: 0.4 },
        );
      }
    }

    const { body, front, wheels } = car.userData;
    const lean = run.slide / 17;
    car.position.set(run.x, 0, 0);
    car.rotation.set(0, -lean * 0.16, 0);
    body.rotation.z = approach(body.rotation.z, lean * 0.075, 9, dt);
    body.rotation.x = approach(body.rotation.x, keys.brake ? 0.022 : boosting ? -0.024 : 0, 6, dt);
    body.position.y = Math.sin(run.clock * 31) * 0.004 + Math.sin(run.clock * 13) * 0.004;
    for (const wheel of front) wheel.rotation.y = -lean * 0.3;
    for (const wheel of wheels) wheel.rotation.x -= (run.speed * dt) / 0.34;
    materials.tail.color.setRGB(keys.brake ? 6 : 1.9, keys.brake ? 0.2 : 0.02, 0.03);

    if (boosting) {
      for (const x of [-0.24, 0.24]) {
        mote(
          temp.set(run.x + x, 0.34, 2.35),
          [(Math.random() - 0.5) * 0.8, (Math.random() - 0.3) * 0.7, 5 + Math.random() * 5],
          flame,
          { size: 0.19, life: 0.13 + Math.random() * 0.08, grow: -0.5, drop: 0 },
        );
      }
    }
    if (world.live.rain > 0.4) {
      for (const x of [-0.85, 0.85]) {
        mote(
          temp.set(run.x + x, 0.12, 1.9),
          [(Math.random() - 0.5) * 2, 1 + Math.random() * 1.6, 4],
          spray,
          { alpha: 0.13, size: 0.5, life: 0.5, grow: 2, drop: 1 },
        );
      }
    }
  };

  const updateCrash = (dt: number, realDt: number) => {
    run.crashTime += realDt;
    run.slow = approach(run.slow, run.crashTime > 0.75 ? 1 : 0.18, 3, realDt);
    run.speed = approach(run.speed, 0, run.hit === "traffic" ? 0.95 : 1.15, dt);
    run.x = MathUtils.clamp(run.x + run.drift.x * dt, -RAIL + 1, RAIL - 1);
    if (run.hit === "traffic") {
      run.drift.y -= 13 * dt;
      run.lift = Math.max(0, run.lift + run.drift.y * dt);
      car.rotation.x += run.tumble.x * dt;
      car.rotation.y += run.tumble.y * dt;
      car.rotation.z += run.tumble.z * dt;
      if (run.lift <= 0.01 && run.drift.y < 0) {
        if (run.drift.y < -2.5) {
          run.shake = Math.max(run.shake, 0.5);
          for (let i = 0; i < 24; i++)
            mote(
              temp.set(run.x, 0.2, 0),
              [(Math.random() - 0.5) * 9, Math.random() * 6, -Math.random() * 8],
              spark,
              { size: 0.08, life: 0.7 },
            );
        }
        run.drift.y *= -0.38;
        run.tumble.multiplyScalar(0.55);
      }
      // Settle on whichever side it lands on.
      if (run.crashTime > 1.8) {
        const flat = Math.round(car.rotation.z / Math.PI) * Math.PI;
        car.rotation.z = approach(car.rotation.z, flat, 5, dt);
        car.rotation.x = approach(
          car.rotation.x,
          Math.round(car.rotation.x / Math.PI) * Math.PI,
          5,
          dt,
        );
      }
      // Keep it on top of the road while it turns over.
      const tilt =
        Math.abs(Math.sin(car.rotation.z)) * 0.9 +
        (Math.cos(car.rotation.z) * Math.cos(car.rotation.x) < 0 ? 1.2 : 0) +
        Math.abs(Math.sin(car.rotation.x)) * 1.3;
      car.position.set(run.x, run.lift + tilt, 0);
      if (Math.random() < 0.35)
        mote(
          temp.set(run.x + Math.random() - 0.5, 0.6 + run.lift, -0.6),
          [(Math.random() - 0.5) * 1.5, 1.6, 0],
          smoke,
          {
            alpha: 0.3,
            size: 0.5 + Math.random(),
            life: 1.6,
            grow: 1.9,
            drop: -0.6,
          },
        );
    } else {
      run.tumble.y *= 1 - 0.55 * dt;
      car.rotation.y += run.tumble.y * dt * Math.min(1, run.speed / 12);
      car.position.set(run.x, 0, 0);
      for (const x of [-0.8, 0.8]) {
        mote(temp.set(run.x + x, 0.1, 1.3), [(Math.random() - 0.5) * 2, 0.8, 1], smoke, {
          alpha: 0.24,
          size: 0.6,
          life: 1.1,
          grow: 2.4,
          drop: -0.5,
        });
      }
    }
    pieceState.forEach((piece, index) => {
      piece.velocity.y -= 14 * dt;
      piece.at.addScaledVector(piece.velocity, dt);
      piece.at.z += run.speed * dt;
      piece.angle += dt * 12;
      if (piece.at.y < 0.05) {
        piece.at.y = 0.05;
        piece.velocity.multiplyScalar(0.5);
        piece.velocity.y = Math.abs(piece.velocity.y) * 0.5;
      }
      rotation.setFromAxisAngle(piece.turn, piece.angle);
      pieces.setMatrixAt(index, matrix.compose(piece.at, rotation, one));
    });
    pieces.instanceMatrix.needsUpdate = true;
    finish.uniforms.hurt.value = approach(finish.uniforms.hurt.value, 1, 4, realDt);
    if (mode === "crashing" && run.crashTime > 2.3) finishRun();
  };

  const updateCamera = (dt: number, realDt: number) => {
    const rush = MathUtils.clamp((run.speed - 24) / 52, 0, 1);
    let fov = 58 + rush * 14 + (run.boosting ? 9 : 0);
    const goal = temp.clone();
    const look = new Vector3();
    let ease = 9;
    let roll = 0;

    if (mode === "demo") {
      // The menu's camera drifts round the car while it drives itself.
      menuTurn += realDt * 0.12;
      const angle = Math.sin(menuTurn) * 0.95 + 0.62;
      const away = 5.6 + Math.sin(menuTurn * 0.7) * 0.7;
      goal.set(
        run.x + Math.sin(angle) * away,
        1.25 + Math.sin(menuTurn * 1.3) * 0.45,
        Math.cos(angle) * away,
      );
      const wide = camera.aspect > 1.2 ? 1 : 0;
      look.set(run.x - 1.5 * wide * Math.cos(angle), 0.85, 1.5 * wide * Math.sin(angle) - 0.4);
      fov = 46;
      ease = 3;
    } else if (mode === "crashing" || mode === "over") {
      const angle = 0.55 + run.crashTime * 0.2;
      goal.set(run.x + Math.sin(angle) * 7.6, 2.3 + run.lift * 0.35, Math.cos(angle) * 7.6);
      look.set(run.x, 0.7 + run.lift * 0.9, 0);
      fov = 52;
      ease = 3.2;
    } else if (view === "bonnet") {
      goal.set(run.x, 1.22, -1.25);
      look.set(run.x + run.slide * 0.12, 1.1, -20);
      fov += 6;
      ease = 60;
      roll = -run.slide * 0.0022;
    } else if (view === "classic") {
      // Straight down, like the original
      goal.set(0, 27, -9);
      look.set(0, 0, -9.6);
      fov = 58;
      ease = 8;
    } else {
      goal.set(
        run.x * (camera.aspect < 1 ? 1 : 0.86) - run.slide * 0.03,
        2.2 - rush * 0.25,
        5.9 + rush * 0.4 - (run.boosting ? 0.5 : 0),
      );
      look.set(run.x * (camera.aspect < 1 ? 1 : 0.92) + run.slide * 0.1, 1.15, -9);
      roll = -run.slide * 0.0035;
    }
    if (cutTo) {
      cameraAt.copy(goal);
      looking.copy(look);
      camera.fov = fov;
      cutTo = false;
    }
    cameraAt.x = approach(cameraAt.x, goal.x, ease * 1.2, realDt);
    cameraAt.y = approach(cameraAt.y, goal.y, ease * 0.6, realDt);
    cameraAt.z = approach(cameraAt.z, goal.z, ease * 0.6, realDt);
    looking.x = approach(looking.x, look.x, ease * 1.4, realDt);
    looking.y = approach(looking.y, look.y, ease, realDt);
    looking.z = approach(looking.z, look.z, ease, realDt);
    run.shake = Math.max(0, run.shake - realDt * 1.5);
    const shake = calm
      ? 0
      : run.shake ** 2 * 0.3 + rush * rush * 0.012 + (run.boosting ? 0.016 : 0);
    camera.position
      .copy(cameraAt)
      .add(temp.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0));
    camera.up.copy(
      view === "classic" && mode !== "demo" && mode !== "crashing" && mode !== "over"
        ? temp.set(0, 0, -1)
        : up,
    );
    camera.lookAt(looking);
    cameraRoll = approach(cameraRoll, roll, 6, realDt);
    camera.rotateZ(cameraRoll);
    camera.fov = approach(camera.fov, fov, 4, realDt);
    camera.updateProjectionMatrix();

    // The road bends left and right as you go. Seen from above it stays straight.
    // The lamps would be right under the bonnet camera, and dazzle it.
    car.userData.lamps.visible = view !== "bonnet" || (mode !== "driving" && mode !== "countdown");
    const flat = view === "classic" && (mode === "driving" || mode === "countdown") ? 0 : 1;
    const along = world.travelled.value;
    curve.x = approach(
      curve.x,
      flat * (Math.sin(along * 0.0021) + 0.6 * Math.sin(along * 0.0053)) * 0.00042,
      1.5,
      realDt,
    );
    curve.y = approach(curve.y, flat * (-0.00034 + Math.sin(along * 0.0034) * 0.0002), 1.5, realDt);
    finish.uniforms.rush.value = approach(
      finish.uniforms.rush.value,
      view === "classic" ? 0 : rush * 0.75 + (run.boosting ? 1.5 : 0),
      5,
      realDt,
    );
  };

  const step = (realDt: number) => {
    const dt = realDt * (mode === "crashing" || mode === "over" ? run.slow : 1);
    run.clock += dt;
    if (mode === "crashing" || mode === "over") updateCrash(dt, realDt);
    else updateCar(dt);

    const forward = run.speed * dt;
    if (mode !== "crashing" && mode !== "over") {
      run.metres += forward;
      plan();
      watchStages();
    }
    if (mode === "countdown") {
      run.countdown -= dt;
      if (run.countdown <= 0) mode = "driving";
    }
    if (mode === "driving") {
      run.score += forward * 0.5 * Math.min(run.level, 5) * (run.boosting ? 2 : 1);
      run.topSpeed = Math.max(run.topSpeed, run.speed);
      run.comboLeft = Math.max(0, run.comboLeft - dt * 0.28);
      if (run.comboLeft === 0) run.combo = 0;
    }
    updateTraffic(dt, forward);
    updateCones(dt, forward);
    updateMotes(dt, forward);
    const struck = world.update(dt, forward, run.speed, run.x);
    if (struck && mode !== "demo") sound?.thunder();
    beam.intensity = world.night.value * 62;
    updateCamera(dt, realDt);
    sound?.drive(
      run.speed,
      run.boosting,
      world.live.rain,
      mode === "driving" || mode === "countdown",
    );
    if (mode === "driving" || mode === "countdown") {
      events.onHud({
        score: Math.floor(run.score),
        speed: Math.round(run.speed * 3.6),
        level: run.level,
        boost: run.boost,
        boosting: run.boosting,
        combo: run.combo,
        comboLeft: run.comboLeft,
      });
    }
  };

  /* Drawing */
  let pixelRatio = Math.min(window.devicePixelRatio, 1.75);
  let slowFrames = 0;
  let frame = 0;
  let last = performance.now();

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    moteMaterial.uniforms.scale.value = height * pixelRatio * 0.9;
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    // The first frame can be stamped a moment before the clock was read.
    const delta = Math.max(0, (now - last) / 1000);
    last = now;
    if (paused) return;
    step(Math.min(delta, 0.05));
    composer.render();

    // A slow graphics card gets fewer pixels, then no shadows, so it can keep up.
    if (delta > 1 / 42 && delta < 0.3) slowFrames += 1;
    else slowFrames = Math.max(0, slowFrames - 0.4);
    if (slowFrames > 40 && pixelRatio > 0.6) {
      pixelRatio = Math.max(0.6, pixelRatio * 0.8);
      if (pixelRatio < 0.75) world.shadows(false);
      slowFrames = 0;
      resize();
    }
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  restart();
  run.speed = 25;
  frame = requestAnimationFrame(draw);

  return {
    keys,
    setSound(next: Sound) {
      sound = next;
    },
    start() {
      restart();
      mode = "countdown";
      run.countdown = 0.9;
      paused = false;
      sound?.duck(false);
      sound?.restartMusic();
      sound?.setMusic(true, 1);
      events.onNews("Go", themes[0].name);
    },
    demo() {
      mode = "demo";
      restart();
      cutTo = true;
      paused = false;
      sound?.setMusic(false);
    },
    pause(on: boolean) {
      paused = on;
      last = performance.now();
      if (on) sound?.pause();
      else sound?.resume();
    },
    setView(next: View) {
      view = next;
    },
    noBoost() {
      if (run.boost <= 0.01) sound?.empty();
    },
    /** Goes straight to a level, for tests. */
    skipTo(level: number, into = 0) {
      clearRoad();
      run.stage = level - 1;
      run.level = level;
      run.metres = run.stage * STAGE + into;
      run.nextRow = run.metres + 150;
      run.nextCones = run.stage * STAGE + Math.max(WORKS_FROM, into + 60);
      run.themeIndex = (level - 1) % themes.length;
      world.setTheme(run.themeIndex, true);
    },
    /** Lets the demo's driver take the wheel, for tests. */
    drive(on: boolean) {
      driverless = on;
    },
    inside: { scene, camera, renderer, composer },
    /** What the game is up to, for tests. */
    report: () => ({
      mode,
      level: run.level,
      metres: Math.round(run.metres),
      x: run.x,
      score: Math.floor(run.score),
      theme: themes[run.themeIndex].name,
      steer: autopilot(),
      draws: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      pixelRatio,
    }),
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      world.destroy();
      scene.traverse((part) => {
        if (part instanceof Mesh || part instanceof Points) part.geometry.dispose();
      });
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
