import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  Group,
  LinearFilter,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RedFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { COUNT, type Shape, motion } from "./shapes";

const BANDS = 64;
const MORPH_SECONDS = 1.25;
/** Points don't all leave at once: this much of the journey is the spread between first and last. */
const STAGGER = 0.55;

const pointVertex = /* glsl */ `
  attribute vec3 targetPosition;
  attribute vec3 colorFrom;
  attribute vec3 colorTo;
  attribute vec4 moveFrom;
  attribute vec4 moveTo;
  attribute vec4 seed;
  uniform float time, morph, size, bass, level, stand;
  uniform vec3 pointer;
  uniform float pointerForce;
  uniform sampler2D sound;
  varying vec3 vColor;
  varying float vFade;

  float band(float place) { return texture2D(sound, vec2(clamp(place, 0.01, 0.99), 0.5)).r; }
  vec2 turn(vec2 p, float angle) { float c = cos(angle), s = sin(angle); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

  vec3 moved(vec3 p, vec4 m) {
    if (m.x < 0.5) return p;
    if (m.x < 1.5) { p.xy = turn(p.xy, m.y * time); return p; }
    if (m.x < 2.5) { p.xz = turn(p.xz, m.y * time); return p; }
    if (m.x < 3.5) return p * (1.0 + m.y * band(m.z) * band(m.z));
    if (m.x < 4.5) { p.y += m.y * sin(p.x * m.z + time * m.w + p.z) * (0.45 + level); return p; }
    if (m.x < 5.5) { p.y = m.z + (p.y - m.z) * (0.12 + 1.5 * band(m.y)); return p; }
    if (m.x < 6.5) { p.y = m.z + mod(p.y - m.z - time * m.y, m.w - m.z); return p; }
    if (m.x < 7.5) { p.xy = turn(p.xy - vec2(0.0, m.z), m.y * sin(time * m.w)) + vec2(0.0, m.z); return p; }
    p.z += m.y * sin(length(p.xy) * m.z - time * m.w) * (0.25 + 1.4 * level);
    return p;
  }

  void main() {
    float t = clamp((morph - seed.x * ${STAGGER.toFixed(2)}) / ${(1 - STAGGER).toFixed(2)}, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec3 p = mix(moved(position, moveFrom), moved(targetPosition, moveTo), t);

    // On the way, points swing out in arcs instead of sliding along straight lines.
    float flight = sin(t * 3.14159);
    p += flight * (seed.yzw - 0.5) * vec3(2.6, 2.6, 3.4);
    p.xy = turn(p.xy, flight * (seed.y - 0.5) * 0.9);
    p += 0.018 * sin(time * (0.6 + seed.yzw) + seed.wyz * 40.0);

    vec2 away = p.xy - pointer.xy;
    float distance2 = dot(away, away);
    float push = pointerForce * exp(-distance2 * 1.5);
    p.xy += normalize(away + 0.0001) * push * 0.75;
    p.z += push * 0.8;

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    gl_PointSize = max(1.0, size * (0.5 + seed.w) * (1.0 + bass * 0.45 + push) / -view.z);
    vColor = mix(colorFrom, colorTo, t) * (0.62 + bass * 0.22 + 0.5 * flight);
    vFade = smoothstep(stand + 6.4, stand - 2.6, -view.z);
  }
`;

const pointFragment = /* glsl */ `
  varying vec3 vColor;
  varying float vFade;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    float glow = smoothstep(1.0, 0.0, r);
    gl_FragColor = vec4(vColor * vFade * (glow * glow * 0.75), 1.0);
  }
`;

const skyFragment = /* glsl */ `
  uniform float time, bass, bright;
  uniform vec2 aspect;
  uniform vec3 hueA, hueB;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float clouds(vec2 p) { return 0.55 * noise(p) + 0.28 * noise(p * 2.1 + 7.0) + 0.17 * noise(p * 4.3 + 3.0); }

  void main() {
    vec2 p = (vUv - 0.5) * aspect;
    vec2 bend = vec2(clouds(p * 1.6 + time * 0.03), clouds(p * 1.6 - time * 0.025 + 9.0));
    float a = clouds(p * 1.3 + bend * 1.8 + time * 0.02);
    float b = clouds(p * 1.7 - bend * 1.5 + 20.0);
    float middle = exp(-dot(p, p) * 1.3);
    vec3 color = hueA * pow(a, 2.6) * (0.3 + 0.35 * middle + bass * 0.2) + hueB * pow(b, 3.2) * 0.3;
    color *= bright * (0.3 + 0.7 * middle);
    // Bright shades level off instead of turning into flat patches.
    color = color / (1.0 + 2.2 * max(color.r, max(color.g, color.b)));
    // A little grain hides the steps between dark shades.
    gl_FragColor = vec4(color + (hash(gl_FragCoord.xy + time) - 0.5) * 0.008 + 0.0025, 1.0);
  }
`;

export type Particles = ReturnType<typeof createParticles>;

export function createParticles(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x05050a);

  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 0.1, 60);
  const picture = new Group();
  scene.add(picture);

  const bands = new Float32Array(BANDS);
  const soundTexture = new DataTexture(bands, BANDS, 1, RedFormat, FloatType);
  soundTexture.minFilter = LinearFilter;
  soundTexture.magFilter = LinearFilter;

  const shared = { time: { value: 0 }, bass: { value: 0 } };

  const sky = new ShaderMaterial({
    uniforms: {
      ...shared,
      bright: { value: 0.5 },
      aspect: { value: new Vector2(1.7, 1) },
      hueA: { value: new Color("#40406a") },
      hueB: { value: new Color("#5a2a55") },
    },
    vertexShader:
      "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }",
    fragmentShader: skyFragment,
    depthTest: false,
    depthWrite: false,
  });
  const skyMesh = new Mesh(new PlaneGeometry(2, 2), sky);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -1;
  scene.add(skyMesh);

  const geometry = new BufferGeometry();
  const seeds = new Float32Array(COUNT * 4).map(() => Math.random());
  const from = {
    position: new Float32Array(COUNT * 3).map(() => (Math.random() - 0.5) * 16),
    color: new Float32Array(COUNT * 3),
    move: new Float32Array(COUNT * 4),
  };
  const to = {
    position: from.position.slice(),
    color: new Float32Array(COUNT * 3),
    move: new Float32Array(COUNT * 4),
  };
  const attributes = {
    position: new BufferAttribute(from.position, 3),
    targetPosition: new BufferAttribute(to.position, 3),
    colorFrom: new BufferAttribute(from.color, 3),
    colorTo: new BufferAttribute(to.color, 3),
    moveFrom: new BufferAttribute(from.move, 4),
    moveTo: new BufferAttribute(to.move, 4),
    seed: new BufferAttribute(seeds, 4),
  };
  for (const [name, attribute] of Object.entries(attributes))
    geometry.setAttribute(name, attribute);

  const material = new ShaderMaterial({
    uniforms: {
      ...shared,
      morph: { value: 1 },
      size: { value: 30 },
      /** How far back the camera is */
      stand: { value: 9.6 },
      level: { value: 0 },
      pointer: { value: new Vector3(99, 99, 0) },
      pointerForce: { value: 0 },
      sound: { value: soundTexture },
    },
    vertexShader: pointVertex,
    fragmentShader: pointFragment,
    blending: AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  picture.add(points);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.42, 0.6, 0.16);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const band = (place: number) =>
    bands[
      Math.min(BANDS - 1, Math.max(0, Math.floor(Math.min(0.99, Math.max(0.01, place)) * BANDS)))
    ];

  /** The same motions as the shader, for working out where a point is right now. */
  const moved = (x: number, y: number, z: number, move: Float32Array, at: number) => {
    const time = shared.time.value;
    const [kind, a, b, c] = [move[at], move[at + 1], move[at + 2], move[at + 3]];
    const level = material.uniforms.level.value;
    if (kind === motion.spinZ) {
      const [cos, sin] = [Math.cos(a * time), Math.sin(a * time)];
      return [cos * x - sin * y, sin * x + cos * y, z];
    }
    if (kind === motion.spinY) {
      const [cos, sin] = [Math.cos(a * time), Math.sin(a * time)];
      return [cos * x - sin * z, y, sin * x + cos * z];
    }
    if (kind === motion.pulse) {
      const grow = 1 + a * band(b) ** 2;
      return [x * grow, y * grow, z * grow];
    }
    if (kind === motion.wave)
      return [x, y + a * Math.sin(x * b + time * c + z) * (0.45 + level), z];
    if (kind === motion.bar) return [x, b + (y - b) * (0.12 + 1.5 * band(a)), z];
    if (kind === motion.fall) {
      const range = c - b;
      const fallen = y - b - time * a;
      return [x, b + (((fallen % range) + range) % range), z];
    }
    if (kind === motion.swing) {
      const angle = a * Math.sin(time * c);
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      return [cos * x - sin * (y - b), sin * x + cos * (y - b) + b, z];
    }
    if (kind === motion.ripple) {
      return [x, y, z + a * Math.sin(Math.hypot(x, y) * b - time * c) * (0.25 + 1.4 * level)];
    }
    return [x, y, z];
  };

  /** Turns what's on screen right now into the starting point of the next change. */
  const freeze = () => {
    const morph = material.uniforms.morph.value;
    for (let i = 0; i < COUNT; i++) {
      const i3 = i * 3;
      let t = Math.min(1, Math.max(0, (morph - seeds[i * 4] * STAGGER) / (1 - STAGGER)));
      t = t * t * (3 - 2 * t);
      const start = moved(
        from.position[i3],
        from.position[i3 + 1],
        from.position[i3 + 2],
        from.move,
        i * 4,
      );
      const end = moved(to.position[i3], to.position[i3 + 1], to.position[i3 + 2], to.move, i * 4);
      for (let axis = 0; axis < 3; axis++) {
        from.position[i3 + axis] = start[axis] + (end[axis] - start[axis]) * t;
        from.color[i3 + axis] += (to.color[i3 + axis] - from.color[i3 + axis]) * t;
      }
    }
    from.move.fill(0);
  };

  const hue = { a: new Color("#40406a"), b: new Color("#5a2a55"), bright: 0.5 };
  const pointer = { x: 0, y: 0, inside: false };
  /** Where the picture sits, with its size in z */
  const home = new Vector3(0, 0, 1);
  let measure: ((bands: Float32Array) => void) | null = null;
  let frame = 0;
  let last = performance.now();
  let morphing = 0;
  let pixelRatio = Math.min(window.devicePixelRatio, 2);
  let slowFrames = 0;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    // Step back on narrow screens, so the whole picture still fits.
    camera.position.z = Math.max(9.6, 9.6 * (1.25 / camera.aspect));
    camera.updateProjectionMatrix();
    material.uniforms.stand.value = camera.position.z;
    sky.uniforms.aspect.value.set(camera.aspect * 1.6, 1.6);
    material.uniforms.size.value = height * pixelRatio * 0.034;
  };

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const delta = (now - last) / 1000;
    last = now;
    const dt = Math.min(delta, 0.05);
    shared.time.value += dt * (calm ? 0.35 : 1);

    bands.fill(0);
    measure?.(bands);
    soundTexture.needsUpdate = true;
    let bass = 0;
    let level = 0;
    for (let i = 0; i < BANDS; i++) {
      if (i < 14) bass += bands[i] / 14;
      level += bands[i] / BANDS;
    }
    const { uniforms } = material;
    const ease = 1 - Math.exp(-dt * 14);
    shared.bass.value += ((calm ? bass * 0.3 : bass * bass) - shared.bass.value) * ease;
    uniforms.level.value += (level - uniforms.level.value) * ease;

    if (morphing < 1) {
      morphing = Math.min(1, morphing + dt / MORPH_SECONDS);
      uniforms.morph.value = morphing;
    }

    const slow = 1 - Math.exp(-dt * 3);
    (sky.uniforms.hueA.value as Color).lerp(hue.a, slow);
    (sky.uniforms.hueB.value as Color).lerp(hue.b, slow);
    sky.uniforms.bright.value += (hue.bright - sky.uniforms.bright.value) * slow;
    uniforms.pointerForce.value +=
      ((pointer.inside ? 1 : 0) - uniforms.pointerForce.value) * slow * 2;

    picture.position.x += (home.x - picture.position.x) * slow;
    picture.position.y += (home.y - picture.position.y) * slow;
    picture.scale.setScalar(picture.scale.x + (home.z - picture.scale.x) * slow);
    const sway = calm ? 0 : 1;
    picture.rotation.y += (pointer.x * 0.22 * sway - picture.rotation.y) * slow;
    picture.rotation.x += (-pointer.y * 0.14 * sway - picture.rotation.x) * slow;

    composer.render(dt);

    // On a slow graphics card, draw fewer pixels rather than fewer frames.
    if (delta > 1 / 38 && delta < 0.3) slowFrames += 1;
    else slowFrames = Math.max(0, slowFrames - 0.5);
    if (slowFrames > 45 && pixelRatio > 0.7) {
      pixelRatio = Math.max(0.7, pixelRatio * 0.78);
      slowFrames = 0;
      resize();
    }
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  frame = requestAnimationFrame(draw);

  return {
    show(shape: Shape) {
      freeze();
      to.position.set(shape.position);
      to.color.set(shape.color);
      to.move.set(shape.move);
      for (const [name, attribute] of Object.entries(attributes)) {
        if (name !== "seed") attribute.needsUpdate = true;
      }
      morphing = 0;
      material.uniforms.morph.value = 0;
    },

    /** Moves the picture out of the way of the text around it, in world units. */
    place(x: number, y: number, scale: number) {
      home.set(x, y, scale);
    },

    setHue(a: string, b: string, bright = 0.6) {
      hue.a.set(a);
      hue.b.set(b);
      hue.bright = bright;
    },

    /** Where the pointer is, from -1 to 1 across and up the canvas. */
    point(x: number, y: number) {
      pointer.x = x;
      pointer.y = y;
      pointer.inside = true;
      const half = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      material.uniforms.pointer.value.set(
        (x * half * camera.aspect - picture.position.x) / picture.scale.x,
        (y * half - picture.position.y) / picture.scale.y,
        0,
      );
    },
    leave() {
      pointer.inside = false;
      pointer.x = 0;
      pointer.y = 0;
    },

    listen(source: ((bands: Float32Array) => void) | null) {
      measure = source;
    },

    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      geometry.dispose();
      material.dispose();
      sky.dispose();
      skyMesh.geometry.dispose();
      soundTexture.dispose();
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };
}
