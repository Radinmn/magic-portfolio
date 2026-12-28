import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineSegments,
  type Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { createPalm } from "./models";

export const LANE = 3.5;
export const LANES = [-1.5 * LANE, -0.5 * LANE, 0.5 * LANE, 1.5 * LANE];
/** Where the guard rails are, measured from the middle of the road. */
export const RAIL = 9.1;
const VIEW = 330;

const noise = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
`;

export type Bend = <T extends Material>(
  material: T,
  /** A name for materials with changes of their own, so they don't share a shader */
  key?: string,
  change?: (shader: WebGLProgramParametersWithUniforms) => void,
) => T;

/** Curves the world away from the camera, so the road turns and rolls without moving anything. */
export function createBend() {
  const amount = { value: new Vector2(0, -0.0006) };
  const bend: Bend = (material, key, change) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.bend = amount;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform vec2 bend;")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          float away = max(0.0, -mvPosition.z);
          mvPosition.xy += bend * away * away;
          gl_Position = projectionMatrix * mvPosition;`,
        );
      change?.(shader);
    };
    material.customProgramCacheKey = () => `bend-${key ?? ""}`;
    return material;
  };
  return { bend, amount: amount.value };
}

type Theme = {
  name: string;
  top: string;
  middle: string;
  low: string;
  sun: string;
  sunAt: [x: number, y: number, z: number];
  sunSize: number;
  light: number;
  sky: number;
  fog: number;
  ground: [low: string, high: string];
  sea: string;
  /** 0 to 1: lamps, headlights and stars */
  night: number;
  city: number;
  rain: number;
};

/** One for each speed level. After the fifth they go round again. */
export const themes: Theme[] = [
  {
    name: "Sunset coast",
    top: "#27357e",
    middle: "#e5645a",
    low: "#ffb765",
    sun: "#ffc27a",
    sunAt: [-0.38, 0.15, -1],
    sunSize: 0.075,
    light: 3.4,
    sky: 1.25,
    fog: 0.0052,
    ground: ["#8a6f45", "#5c7a3f"],
    sea: "#1f4a74",
    night: 0.12,
    city: 0,
    rain: 0,
  },
  {
    name: "Purple dusk",
    top: "#0e0b38",
    middle: "#7a2a94",
    low: "#ff5d83",
    sun: "#ff7da0",
    sunAt: [0.32, 0.09, -1],
    sunSize: 0.1,
    light: 2,
    sky: 1,
    fog: 0.0062,
    ground: ["#4a3352", "#33466a"],
    sea: "#241d5c",
    night: 0.65,
    city: 0.45,
    rain: 0,
  },
  {
    name: "Neon city",
    top: "#02030d",
    middle: "#0c1240",
    low: "#3a2a7c",
    sun: "#a9c3ff",
    sunAt: [-0.5, 0.5, -1],
    sunSize: 0.035,
    light: 0.8,
    sky: 0.75,
    fog: 0.0068,
    ground: ["#14162a", "#1a2040"],
    sea: "#070b24",
    night: 1,
    city: 1,
    rain: 0,
  },
  {
    name: "Storm",
    top: "#10181f",
    middle: "#2c3b47",
    low: "#607684",
    sun: "#b8cbd8",
    sunAt: [0.2, 0.7, -1],
    sunSize: 0,
    light: 1.1,
    sky: 1.15,
    fog: 0.0098,
    ground: ["#37443c", "#2b3a30"],
    sea: "#22323c",
    night: 0.7,
    city: 0.3,
    rain: 1,
  },
  {
    name: "First light",
    top: "#1c62b8",
    middle: "#86c5f4",
    low: "#f3d9ae",
    sun: "#ffdc9c",
    sunAt: [0.5, 0.34, -1],
    sunSize: 0.05,
    light: 2.7,
    sky: 1.15,
    fog: 0.0042,
    ground: ["#a08f58", "#4f8a44"],
    sea: "#1c7aa8",
    night: 0,
    city: 0,
    rain: 0,
  },
];

const skyFragment = /* glsl */ `
  uniform vec3 top, middle, low, sun, sunAt;
  uniform float sunSize, night, time, flash;
  varying vec3 vWay;
  ${noise}
  float ridge(float x, float scale, float seed) {
    return noise(vec2(x * scale + seed, seed)) * 0.6 + noise(vec2(x * scale * 2.7 + seed, seed + 4.0)) * 0.4;
  }
  void main() {
    vec3 way = normalize(vWay);
    float up = way.y;
    vec3 color = mix(low, middle, smoothstep(0.0, 0.22, up));
    color = mix(color, top, smoothstep(0.12, 0.62, up));

    vec3 at = normalize(sunAt);
    float close = max(0.0, dot(way, at));
    float angle = acos(min(1.0, close));
    color += sun * (0.42 * pow(close, 40.0) + 0.14 * pow(close, 6.0)) * step(0.001, sunSize);
    float disc = smoothstep(sunSize, sunSize * 0.9, angle) * step(0.001, sunSize);
    // Dark bands across a low sun, like an old poster
    float bands = smoothstep(-0.25, 0.25, sin((up - at.y) * 210.0)) + smoothstep(-0.01, 0.03, up - at.y);
    disc *= mix(1.0, min(1.0, bands), step(at.y, 0.2));
    color = mix(color, sun * 2.6, disc);

    vec2 sheet = way.xz / max(0.08, up + 0.08);
    float cloud = noise(sheet * vec2(0.7, 1.7) + time * 0.012) * 0.6 + noise(sheet * vec2(1.9, 4.1) - time * 0.01) * 0.4;
    cloud = smoothstep(0.5, 0.95, cloud) * smoothstep(0.03, 0.2, up);
    color = mix(color, mix(low * 1.15, middle, 0.45) + sun * 0.12, cloud * 0.5);

    vec2 grid = vec2(atan(way.x, -way.z) * 90.0, up * 110.0);
    float star = step(0.9965, hash(floor(grid))) * smoothstep(0.5, 0.0, length(fract(grid) - 0.5));
    color += star * night * smoothstep(0.08, 0.4, up) * (0.7 + 0.5 * sin(time * 2.0 + grid.x));

    float turn = atan(way.x, -way.z);
    float far = 0.02 + 0.085 * ridge(turn, 4.0, 3.0);
    float near = 0.005 + 0.06 * ridge(turn, 7.0, 11.0);
    color = mix(color, mix(low, top, 0.42) * 0.82, smoothstep(0.002, -0.002, up - far) * 0.75);
    color = mix(color, mix(low, top, 0.62) * 0.62, smoothstep(0.002, -0.002, up - near) * 0.8);
    color = mix(color, low, smoothstep(0.03, -0.01, up) * 0.65);
    gl_FragColor = vec4(color + flash * vec3(0.7, 0.8, 1.0) * (0.35 + cloud), 1.0);
  }
`;

type Row = {
  mesh: InstancedMesh;
  at: number[];
  span: number;
  place: (index: number, along: number) => Matrix4;
};

export function createWorld(scene: Scene, renderer: WebGLRenderer, bend: Bend) {
  /** How far the player has driven. Everything beside the road is placed by its distance along it. */
  const travelled = { value: 0 };
  const time = { value: 0 };
  const wet = { value: 0 };
  const night = { value: 0 };
  const lampColor = new Color("#ffb066");

  const sky = new ShaderMaterial({
    uniforms: {
      top: { value: new Color() },
      middle: { value: new Color() },
      low: { value: new Color() },
      sun: { value: new Color() },
      sunAt: { value: new Vector3() },
      sunSize: { value: 0.07 },
      flash: { value: 0 },
      night,
      time,
    },
    vertexShader:
      "varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: skyFragment,
    side: BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new Mesh(new SphereGeometry(520, 48, 32), sky);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // A copy of the sky alone, which the cars and the wet road reflect.
  const mirrorScene = new Scene();
  mirrorScene.add(new Mesh(dome.geometry, sky));
  const mirrorMaker = new PMREMGenerator(renderer);
  let mirror: WebGLRenderTarget | null = null;

  const sunLight = new DirectionalLight("#ffffff", 3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1536, 1536);
  Object.assign(sunLight.shadow.camera, {
    left: -15,
    right: 15,
    top: 22,
    bottom: -46,
    near: 1,
    far: 130,
  });
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.03;
  const hemisphere = new HemisphereLight("#ffffff", "#333333", 1);
  const flashLight = new AmbientLight("#cfe0ff", 0);
  scene.add(sunLight, sunLight.target, hemisphere, flashLight);

  /* Road */
  const road = new Mesh(
    new PlaneGeometry(RAIL * 2 + 0.6, VIEW + 50, 6, 90)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, -VIEW / 2 + 30),
    bend(new MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }), "road", (shader) => {
      Object.assign(shader.uniforms, { travelled, wet, night, lampColor: { value: lampColor } });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec2 vRoad; uniform float travelled;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvRoad = vec2(position.x, -position.z);",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vRoad; uniform float travelled, wet, night; uniform vec3 lampColor;
          ${noise}
          float stripe(float at, float halfWidth, float blur) { return smoothstep(halfWidth + blur, halfWidth - blur * 0.4, abs(at)); }`,
        )
        .replace(
          "#include <color_fragment>",
          `float along = vRoad.y + travelled;
          float x = vRoad.x;
          vec2 blur = fwidth(vec2(x, vRoad.y));
          float detail = clamp(1.0 - blur.y * 3.0, 0.0, 1.0);
          float grain = mix(0.5, noise(vec2(x, along) * 26.0), detail);
          float patches = noise(vec2(x * 0.35, along * 0.05));
          vec3 tarmac = vec3(0.058, 0.06, 0.07) * (0.62 + 0.5 * grain + 0.45 * patches);
          float inLane = mod(x + ${(LANE * 2).toFixed(1)}, ${LANE.toFixed(1)}) - ${(LANE / 2).toFixed(2)};
          float wheels = exp(-pow((abs(inLane) - 0.8) / 0.3, 2.0)) * step(abs(x), ${(LANE * 2).toFixed(1)});
          tarmac *= 1.0 - 0.28 * wheels;
          // Joins across the road every so often
          tarmac *= 1.0 - 0.4 * detail * stripe(mod(along, 46.0) - 23.0, 0.06, blur.y);
          float lines = 0.0;
          float dash = smoothstep(-blur.y, blur.y, 2.2 - abs(mod(along, 12.0) - 6.0));
          for (int i = -1; i <= 1; i++) lines = max(lines, stripe(x - float(i) * ${LANE.toFixed(1)}, 0.075, blur.x) * dash);
          lines = max(lines, stripe(abs(x) - ${(LANE * 2 + 0.15).toFixed(2)}, 0.085, blur.x));
          float worn = mix(0.8, 0.62 + 0.5 * noise(vec2(x * 9.0, along * 2.2)), detail);
          diffuseColor.rgb = mix(tarmac, vec3(0.85, 0.84, 0.78), lines * worn);
          float puddle = smoothstep(0.42, 0.62, patches * 0.7 + noise(vec2(x * 0.8, along * 0.16)) * 0.3);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          "float roughnessFactor = mix(0.86 - 0.12 * wheels, mix(0.34, 0.05, puddle), wet);",
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
          float lampAt = mod(along + (x > 0.0 ? 20.0 : 0.0), 40.0) - 20.0;
          float pool = exp(-lampAt * lampAt / 90.0) * exp(-pow((abs(x) - 5.6) / 3.6, 2.0));
          totalEmissiveRadiance += lampColor * (diffuseColor.rgb * 1.7 + 0.012 + wet * 0.02) * pool * night;`,
        );
    }),
  );
  road.receiveShadow = true;
  scene.add(road);

  /* Hills on the right, a beach on the left */
  const cell = 7;
  const groundColors = { low: new Color(), high: new Color() };
  const terrainMaterial = bend(
    new MeshStandardMaterial({ roughness: 1, flatShading: true }),
    "terrain",
    (shader) => {
      Object.assign(shader.uniforms, {
        travelled,
        groundLow: { value: groundColors.low },
        groundHigh: { value: groundColors.high },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vGround; uniform float travelled;\n${noise}`,
        )
        .replace(
          "#include <begin_vertex>",
          `vec3 transformed = position;
        vec3 spot = (modelMatrix * vec4(position, 1.0)).xyz;
        float along = travelled - spot.z;
        float out_ = abs(spot.x) - 9.4;
        float hills = noise(vec2(spot.x * 0.022, along * 0.016)) * 26.0 + noise(vec2(spot.x * 0.07, along * 0.06)) * 6.0;
        float rise = smoothstep(4.0, 95.0, out_) * hills + noise(vec2(spot.x, along) * 0.35) * 0.5 * smoothstep(1.0, 9.0, out_);
        float beach = -out_ * 0.17 + noise(vec2(spot.x, along) * 0.12) * 1.6 * smoothstep(2.0, 12.0, out_);
        transformed.y += spot.x > 0.0 ? rise - 0.12 : beach - 0.12;
        vGround = vec3(spot.x, transformed.y, along);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vGround; uniform vec3 groundLow, groundHigh;\n${noise}`,
        )
        .replace(
          "#include <color_fragment>",
          `float patchy = noise(vGround.xz * 0.12) * 0.6 + noise(vGround.xz * 0.9) * 0.4;
        diffuseColor.rgb = mix(groundLow, groundHigh, clamp(patchy * 1.3 - 0.15 + vGround.y * 0.05, 0.0, 1.0)) * (0.7 + 0.5 * patchy);`,
        );
    },
  );
  const terrain = new Group();
  for (const side of [-1, 1]) {
    const width = side > 0 ? 170 : 60;
    const strip = new PlaneGeometry(
      width,
      VIEW + 70,
      side > 0 ? 24 : 12,
      Math.round((VIEW + 70) / cell),
    )
      .rotateX(-Math.PI / 2)
      .translate(side * (9.3 + width / 2), 0, -VIEW / 2 + 25);
    const mesh = new Mesh(strip, terrainMaterial);
    mesh.frustumCulled = false;
    terrain.add(mesh);
  }
  scene.add(terrain);

  const seaMaterial = bend(
    new MeshStandardMaterial({ color: "#1f4a74", roughness: 0.16, metalness: 0.35 }),
    "sea",
    (shader) => {
      Object.assign(shader.uniforms, { travelled, time });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vSea;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvSea = vec2(position.x, -position.z);",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec2 vSea; uniform float travelled, time;\n${noise}`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `vec2 sea = vec2(vSea.x, vSea.y + travelled);
        float calm = 1.0 / (1.0 + length(fwidth(sea)) * 1.2);
        vec2 slope = vec2(noise(sea * 0.45 + time * 0.7) - noise(sea * 0.45 + vec2(1.3, 0.0) + time * 0.7), noise(sea * 0.6 - time * 0.5) - noise(sea * 0.6 + vec2(0.0, 1.3) - time * 0.5));
        normal = normalize(normal + (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * 0.5 * calm);`,
        );
    },
  );
  const sea = new Mesh(
    new PlaneGeometry(520, VIEW + 160, 12, 60)
      .rotateX(-Math.PI / 2)
      .translate(-285, -4.4, -VIEW / 2),
    seaMaterial,
  );
  sea.frustumCulled = false;
  scene.add(sea);

  /* Things that repeat beside the road */
  const rows: Row[] = [];
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const upright = new Vector3(0, 1, 0);
  const spot = new Vector3();
  const size = new Vector3();
  const put = (x: number, y: number, along: number, angle: number, sx: number, sy = sx, sz = sx) =>
    matrix.compose(
      spot.set(x, y, -along),
      turn.setFromAxisAngle(upright, angle),
      size.set(sx, sy, sz),
    );

  /** Everything here slides towards the camera together. What falls behind is moved to the front. */
  const roadside = new Group();
  scene.add(roadside);

  const addRow = (mesh: InstancedMesh, spacing: number, place: Row["place"]) => {
    mesh.frustumCulled = false;
    const row: Row = { mesh, place, at: [], span: mesh.count * spacing };
    for (let index = 0; index < mesh.count; index++) {
      const along = -20 + index * spacing;
      row.at.push(along);
      mesh.setMatrixAt(index, place(index, along));
    }
    rows.push(row);
    roadside.add(mesh);
  };

  const palms = new InstancedMesh(
    createPalm(),
    bend(
      new MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: DoubleSide }),
      "palm",
    ),
    56,
  );
  addRow(palms, 6.4, (index, along) => {
    const left = index % 2 === 0;
    const out = 11.5 + Math.random() ** 2 * (left ? 7 : 26);
    return put(
      left ? -out : out,
      left ? -(out - 9.4) * 0.17 - 0.2 : -0.2,
      along + Math.random() * 5,
      Math.random() * 6.3,
      0.75 + Math.random() * 0.55,
    );
  });

  const steel = bend(
    new MeshStandardMaterial({ color: "#8b929c", roughness: 0.42, metalness: 0.75 }),
    "steel",
  );
  const poleShape = new CylinderGeometry(0.07, 0.12, 8.6, 8).translate(0, 4.3, 0);
  addRow(new InstancedMesh(poleShape, steel, 18), 20, (index, along) =>
    put(index % 2 ? 9.7 : -9.7, 0, along, 0, 1),
  );
  const armShape = new BoxGeometry(2.6, 0.09, 0.12).translate(-1.2, 8.55, 0);
  addRow(new InstancedMesh(armShape, steel, 18), 20, (index, along) =>
    put(index % 2 ? 9.7 : -9.7, 0, along, index % 2 ? 0 : Math.PI, 1),
  );
  const lampMaterial = bend(new MeshBasicMaterial({ color: "#ffffff" }), "lamp");
  const lampShape = new BoxGeometry(0.9, 0.07, 0.3).translate(-2.1, 8.5, 0);
  addRow(new InstancedMesh(lampShape, lampMaterial, 18), 20, (index, along) =>
    put(index % 2 ? 9.7 : -9.7, 0, along, index % 2 ? 0 : Math.PI, 1),
  );

  const railPosts = new BoxGeometry(0.1, 0.75, 0.14).translate(0, 0.35, 0);
  addRow(new InstancedMesh(railPosts, steel, 176), 2, (index, along) =>
    put(index % 2 ? RAIL + 0.14 : -RAIL - 0.14, 0, along, 0, 1),
  );
  const reflectors = bend(
    new MeshBasicMaterial({ color: new Color(1.6, 0.55, 0.05) }),
    "reflector",
  );
  addRow(
    new InstancedMesh(new BoxGeometry(0.05, 0.09, 0.09).translate(0, 0.86, 0), reflectors, 44),
    8,
    (index, along) => put(index % 2 ? RAIL : -RAIL, 0, along, 0, 1),
  );
  for (const side of [-1, 1]) {
    for (const [y, height] of [
      [0.62, 0.3],
      [0.3, 0.1],
    ]) {
      const rail = new Mesh(
        new BoxGeometry(0.07, height, VIEW + 40, 1, 1, 80).translate(
          side * RAIL,
          y,
          -VIEW / 2 + 20,
        ),
        steel,
      );
      rail.frustumCulled = false;
      rail.castShadow = height > 0.2;
      scene.add(rail);
    }
  }

  const city = { value: 0 };
  const buildingMaterial = bend(
    new MeshStandardMaterial({ color: "#1d2238", roughness: 0.55, metalness: 0.2 }),
    "building",
    (shader) => {
      Object.assign(shader.uniforms, { night, city });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vWall; varying float vHouse; varying vec3 vFace; uniform float city;",
        )
        .replace(
          "#include <begin_vertex>",
          `vec3 transformed = position;
        transformed.y *= city;
        vec3 block = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vWall = transformed * block; vFace = normal; vHouse = fract(instanceMatrix[3].x * 0.37 + block.y);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>\nvarying vec3 vWall; varying float vHouse; varying vec3 vFace; uniform float night;\n${noise}`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
        vec2 wall = abs(vFace.x) > 0.5 ? vWall.zy : vWall.xy;
        vec2 grid = wall / vec2(1.7, 2.3);
        vec2 inside = abs(fract(grid) - 0.5);
        float lit = step(0.52, hash(floor(grid) + floor(vHouse * 97.0)));
        float window = smoothstep(0.36, 0.3, inside.x) * smoothstep(0.34, 0.28, inside.y) * lit * step(abs(vFace.y), 0.5);
        vec3 warm = vHouse < 0.33 ? vec3(1.0, 0.72, 0.38) : vHouse < 0.66 ? vec3(0.35, 0.8, 1.0) : vec3(1.0, 0.38, 0.8);
        totalEmissiveRadiance += warm * window * night * (0.55 + 0.7 * hash(floor(grid) + 3.0));
        // A strip of neon up some of the corners
        float edge = smoothstep(0.35, 0.0, abs(vWall.y - floor(vWall.y / 14.0) * 14.0 - 1.0)) * step(0.62, vHouse) * step(abs(vFace.y), 0.5);
        totalEmissiveRadiance += warm * edge * night * 1.6;`,
        );
    },
  );
  const buildings = new InstancedMesh(
    new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
    buildingMaterial,
    84,
  );
  addRow(buildings, 4.2, (index, along) => {
    const wide = 9 + Math.random() * 11;
    const out = 27 + Math.random() * 75 + wide / 2;
    // Buildings stay on the land side, with a few towers across the water.
    const left = index % 4 === 0;
    const tall = 14 + Math.random() ** 2.2 * (left ? 55 : 82);
    return put(
      left ? -out - 50 : out,
      -6,
      along,
      0,
      wide,
      tall,
      wide * (0.7 + Math.random() * 0.6),
    );
  });

  /* Rain */
  const drops = 1500;
  const dropPositions = new Float32Array(drops * 6);
  const dropEnds = new Float32Array(drops * 2);
  for (let i = 0; i < drops; i++) {
    const [x, y, z] = [(Math.random() - 0.5) * 34, Math.random() * 15, 6 - Math.random() * 52];
    dropPositions.set([x, y, z, x, y, z], i * 6);
    dropEnds[i * 2 + 1] = 1;
  }
  const rainShape = new BufferGeometry();
  rainShape.setAttribute("position", new BufferAttribute(dropPositions, 3));
  rainShape.setAttribute("tail", new BufferAttribute(dropEnds, 1));
  const rainMaterial = new ShaderMaterial({
    uniforms: { time, travelled, amount: { value: 0 }, speed: { value: 30 } },
    vertexShader: /* glsl */ `
      attribute float tail; uniform float time, travelled, speed; varying float vTail;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * 24.0, 15.0) + tail * 0.75;
        p.z = 6.0 - mod(6.0 - p.z - travelled * 0.8, 52.0) - tail * speed * 0.02;
        vTail = tail;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader:
      "uniform float amount; varying float vTail; void main() { gl_FragColor = vec4(0.75, 0.85, 1.0, amount * (0.34 - 0.3 * vTail)); }",
    transparent: true,
    depthWrite: false,
  });
  const rain = new LineSegments(rainShape, rainMaterial);
  rain.frustumCulled = false;
  scene.add(rain);

  /* Billboards for the other projects, and a sign over the road at every new level */
  const signs = new Group();
  roadside.add(signs);
  const adverts = [
    { title: "DUCK HUNT", line: "Play it in your browser", back: "#f2915f", ink: "#2b1038" },
    { title: "HARMONIC HUE", line: "What decade is your music?", back: "#17132c", ink: "#ffd98a" },
    { title: "MUTATE", line: "Escape the facility", back: "#f2952b", ink: "#27130a" },
    { title: "TWEED", line: "Grow to win", back: "#79aaf2", ink: "#1b1550" },
  ];
  const paintSign = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (ctx) draw(ctx);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 8;
    return map;
  };
  const billboards = adverts.map(({ title, line, back, ink }, index) => {
    const map = paintSign(1024, 420, (ctx) => {
      ctx.fillStyle = back;
      ctx.fillRect(0, 0, 1024, 420);
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.font = "900 150px 'Arial Black', Impact, sans-serif";
      ctx.fillText(title, 512, 210, 930);
      ctx.font = "600 62px Arial, sans-serif";
      ctx.fillText(line, 512, 320, 900);
      ctx.fillRect(0, 392, 1024, 28);
    });
    const group = new Group();
    const face = new Mesh(
      new PlaneGeometry(11, 4.5),
      bend(
        new MeshStandardMaterial({
          map,
          emissive: "#ffffff",
          emissiveMap: map,
          emissiveIntensity: 0.35,
          roughness: 0.7,
        }),
        "sign",
      ),
    );
    face.position.y = 7.4;
    const legs = [-3.4, 3.4].map(
      (x) => new Mesh(new BoxGeometry(0.34, 9, 0.34).translate(x, 3.6, -0.3), steel),
    );
    const backing = new Mesh(new BoxGeometry(11.3, 4.8, 0.2).translate(0, 7.4, -0.14), steel);
    group.add(face, backing, ...legs);
    group.position.x = 17.5;
    group.rotation.y = -0.22;
    signs.add(group);
    return { group, along: 150 + index * 290 };
  });

  const gantryTexture = paintSign(1024, 256, () => {});
  const gantry = new Group();
  {
    const board = new Mesh(
      new PlaneGeometry(9.6, 2.4),
      bend(new MeshBasicMaterial({ map: gantryTexture }), "gantry"),
    );
    board.position.set(0, 7.2, 0.3);
    gantry.add(
      board,
      new Mesh(new BoxGeometry(20.4, 0.4, 0.4).translate(0, 8.6, 0), steel),
      new Mesh(new BoxGeometry(20.4, 0.25, 0.3).translate(0, 5.9, 0), steel),
      ...[-10.1, 10.1].map(
        (x) => new Mesh(new BoxGeometry(0.5, 9, 0.5).translate(x, 4.3, 0), steel),
      ),
    );
    gantry.visible = false;
    roadside.add(gantry);
  }

  /* Changing from one theme to the next */
  type Live = { colors: Record<string, Color>; numbers: Record<string, number>; sunAt: Vector3 };
  const readTheme = (theme: Theme): Live => ({
    colors: {
      top: new Color(theme.top),
      middle: new Color(theme.middle),
      low: new Color(theme.low),
      sun: new Color(theme.sun),
      groundLow: new Color(theme.ground[0]),
      groundHigh: new Color(theme.ground[1]),
      sea: new Color(theme.sea),
    },
    numbers: {
      sunSize: theme.sunSize,
      light: theme.light,
      sky: theme.sky,
      fog: theme.fog,
      night: theme.night,
      city: theme.city,
      rain: theme.rain,
    },
    sunAt: new Vector3(...theme.sunAt),
  });
  const targets = themes.map(readTheme);
  const live = readTheme(themes[0]);
  let target = targets[0];
  let settling = 1;
  let mirrorAge = 9;
  let flash = 0;
  let nextFlash = 3;

  const apply = () => {
    const { colors, numbers } = live;
    for (const name of ["top", "middle", "low", "sun"])
      (sky.uniforms[name].value as Color).copy(colors[name]);
    sky.uniforms.sunAt.value.copy(live.sunAt);
    sky.uniforms.sunSize.value = numbers.sunSize;
    night.value = numbers.night;
    wet.value = numbers.rain;
    city.value = numbers.city;
    buildings.visible = numbers.city > 0.01;
    rain.visible = numbers.rain > 0.01;
    rainMaterial.uniforms.amount.value = numbers.rain;
    groundColors.low.copy(colors.groundLow);
    groundColors.high.copy(colors.groundHigh);
    seaMaterial.color.copy(colors.sea);
    sunLight.color.copy(colors.sun);
    sunLight.intensity = numbers.light;
    hemisphere.color.copy(colors.middle).lerp(colors.top, 0.3).lerp(new Color("#ffffff"), 0.25);
    hemisphere.groundColor.copy(colors.groundLow).multiplyScalar(0.6);
    hemisphere.intensity = numbers.sky;
    lampMaterial.color.copy(lampColor).multiplyScalar(0.25 + numbers.night * 3.4);
    if (scene.fog && "density" in scene.fog) {
      scene.fog.density = numbers.fog;
      scene.fog.color.copy(colors.low).lerp(colors.middle, 0.35);
    }
  };

  const refreshMirror = () => {
    const next = mirrorMaker.fromScene(mirrorScene, 0, 1, 600);
    scene.environment = next.texture;
    mirror?.dispose();
    mirror = next;
    mirrorAge = 0;
  };
  apply();
  refreshMirror();

  return {
    travelled,
    night,
    live: live.numbers,
    get flash() {
      return flash;
    },

    setTheme(index: number, now = false) {
      target = targets[index % targets.length];
      settling = 0;
      if (now) {
        for (const name of Object.keys(live.colors)) live.colors[name].copy(target.colors[name]);
        Object.assign(live.numbers, target.numbers);
        live.sunAt.copy(target.sunAt);
        apply();
        refreshMirror();
        settling = 1;
      }
    },

    /** Puts a sign over the road, this far along it. */
    announce(along: number, title: string, line: string) {
      const ctx = (gantryTexture.image as HTMLCanvasElement).getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#0b5a3c";
        ctx.fillRect(0, 0, 1024, 256);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 8;
        ctx.strokeRect(14, 14, 996, 228);
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.font = "800 118px Arial, sans-serif";
        ctx.fillText(title, 512, 132, 940);
        ctx.font = "600 62px Arial, sans-serif";
        ctx.fillText(line, 512, 208, 940);
        gantryTexture.needsUpdate = true;
      }
      gantry.position.z = -along;
      gantry.visible = true;
    },

    reset() {
      // Whole lamp spacings, so the lamps stay above their pools of light.
      const shift = Math.floor(travelled.value / 40) * 40;
      travelled.value -= shift;
      for (const row of rows) {
        row.at.forEach((along, index) => {
          row.at[index] = along - shift;
          row.mesh.getMatrixAt(index, matrix);
          matrix.elements[14] += shift;
          row.mesh.setMatrixAt(index, matrix);
        });
        row.mesh.instanceMatrix.needsUpdate = true;
      }
      for (const board of billboards)
        board.along = board.along - shift > 0 ? board.along - shift : 150 + Math.random() * 900;
      gantry.visible = false;
    },

    update(dt: number, distance: number, speed: number, playerX: number) {
      time.value += dt;
      travelled.value += distance;
      const now = travelled.value;
      roadside.position.z = now;
      terrain.position.z = now % cell;
      rainMaterial.uniforms.speed.value = speed;

      for (const row of rows) {
        let moved = false;
        for (let index = 0; index < row.at.length; index++) {
          if (row.at[index] < now - 22) {
            row.at[index] += row.span;
            row.mesh.setMatrixAt(index, row.place(index, row.at[index]));
            moved = true;
          }
        }
        if (moved) row.mesh.instanceMatrix.needsUpdate = true;
      }
      for (const board of billboards) {
        if (board.along < now - 20) board.along += adverts.length * 290;
        board.group.position.z = -board.along;
        board.group.visible = board.along < now + VIEW;
      }
      if (gantry.visible && -gantry.position.z < now - 20) gantry.visible = false;

      sunLight.target.position.set(playerX * 0.5, 0, -14);
      sunLight.position.copy(live.sunAt).normalize();
      // Keep the shadows a sensible length, even when the sun is almost down.
      sunLight.position.y = Math.max(0.42, sunLight.position.y);
      sunLight.position.multiplyScalar(60).add(sunLight.target.position);

      if (settling < 1) {
        settling = Math.min(1, settling + dt / 5);
        const ease = 1 - Math.exp(-dt * 1.1);
        for (const name of Object.keys(live.colors))
          live.colors[name].lerp(target.colors[name], settling === 1 ? 1 : ease);
        for (const name of Object.keys(live.numbers)) {
          live.numbers[name] =
            settling === 1
              ? target.numbers[name]
              : MathUtils.lerp(live.numbers[name], target.numbers[name], ease);
        }
        live.sunAt.lerp(target.sunAt, settling === 1 ? 1 : ease);
        apply();
        mirrorAge += dt;
        if (mirrorAge > 0.5 || settling === 1) refreshMirror();
      }

      flash = Math.max(0, flash - dt * 3.2);
      let struck = false;
      if (live.numbers.rain > 0.6) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          flash = 0.8 + Math.random() * 0.5;
          nextFlash = Math.random() < 0.35 ? 0.16 : 3 + Math.random() * 6;
          struck = true;
        }
      }
      sky.uniforms.flash.value = flash;
      flashLight.intensity = flash * 2.2;
      return struck;
    },

    shadows(on: boolean) {
      sunLight.castShadow = on;
    },

    destroy() {
      mirror?.dispose();
      mirrorMaker.dispose();
    },
  };
}

export type World = ReturnType<typeof createWorld>;
