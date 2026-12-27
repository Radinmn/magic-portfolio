/**
 * Mouse and keyboard for the game. The game reads `window.duckHuntInput` once a frame
 * (see PcBridge.cs in the Unity project), so the order of these slots has to match.
 */
const TURN = 0;
const LOOK = 1;
const FIRE_HELD = 2;
const FIRE_PRESSES = 3;
const ZOOM = 4;
const STRAFE = 5;
const WALK = 6;
const RELOAD_PRESSES = 7;
const FREE_AIM = 8;
const AIM_X = 9;
const AIM_Y = 10;
const WEATHER_PRESSES = 11;
const RUN = 12;
const SLOTS = 13;

declare global {
  interface Window {
    duckHuntInput?: Float32Array;
  }
}

/** Keys that would otherwise scroll the page. */
const PAGE_KEYS = ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

type ControlsOptions = {
  canvas: HTMLCanvasElement;
  /** Called when the player leaves the game: Esc, another tab, another window */
  onPause: () => void;
  onFullscreen: () => void;
};

/** Connects the controls. They only do something between `start` and `stop`. */
export function createControls({ canvas, onPause, onFullscreen }: ControlsOptions) {
  const input = new Float32Array(SLOTS);
  input[AIM_X] = 0.5;
  input[AIM_Y] = 0.5;
  window.duckHuntInput = input;

  const held = new Set<string>();
  const listeners = new AbortController();
  const { signal } = listeners;
  let playing = false;
  let locked = false;
  let hasLocked = false;

  const updateKeys = () => {
    const down = (...codes: string[]) => (codes.some((code) => held.has(code)) ? 1 : 0);
    input[STRAFE] = down("KeyD", "ArrowRight") - down("KeyA", "ArrowLeft");
    input[WALK] = down("KeyW", "ArrowUp") - down("KeyS", "ArrowDown");
    input[RUN] = down("ShiftLeft", "ShiftRight");
    input[FIRE_HELD] = down("Mouse0", "Space");
    input[ZOOM] = down("Mouse2");
  };

  const press = (code: string) => {
    if (held.has(code)) return;
    held.add(code);
    if (code === "Mouse0" || code === "Space") input[FIRE_PRESSES] += 1;
    if (code === "KeyR") input[RELOAD_PRESSES] += 1;
    if (code === "KeyE") input[WEATHER_PRESSES] += 1;
    updateKeys();
  };

  const release = (code: string) => {
    held.delete(code);
    updateKeys();
  };

  const stop = () => {
    playing = false;
    held.clear();
    const { [AIM_X]: x, [AIM_Y]: y } = input;
    input.fill(0);
    input[AIM_X] = x;
    input[AIM_Y] = y;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  };

  const pause = () => {
    if (!playing) return;
    stop();
    onPause();
  };

  const useFreeAim = () => {
    // No mouse lock here (some embedded browsers refuse it): the sight follows the pointer instead.
    if (playing && !locked) input[FREE_AIM] = 1;
  };

  const lock = async (retry = true) => {
    try {
      await canvas.requestPointerLock();
    } catch {
      useFreeAim();
      // Right after Esc, browsers refuse for a moment. Ask once more when that has passed.
      if (retry && hasLocked) setTimeout(() => playing && !locked && lock(false), 1400);
    }
  };

  document.addEventListener(
    "pointerlockchange",
    () => {
      const wasLocked = locked;
      locked = document.pointerLockElement === canvas;
      if (locked) {
        hasLocked = true;
        input[FREE_AIM] = 0;
      } else if (wasLocked) {
        pause();
      }
    },
    { signal },
  );
  document.addEventListener("pointerlockerror", useFreeAim, { signal });

  document.addEventListener(
    "mousemove",
    (event) => {
      if (!playing) return;
      if (locked) {
        input[TURN] += event.movementX;
        input[LOOK] += event.movementY;
        return;
      }
      const box = canvas.getBoundingClientRect();
      input[AIM_X] = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1);
      input[AIM_Y] = 1 - Math.min(Math.max((event.clientY - box.top) / box.height, 0), 1);
    },
    { signal },
  );
  canvas.addEventListener(
    "mousedown",
    (event) => {
      if (!playing) return;
      event.preventDefault();
      press(`Mouse${event.button}`);
    },
    { signal },
  );
  window.addEventListener("mouseup", (event) => release(`Mouse${event.button}`), { signal });
  canvas.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
  // The wheel would scroll the page away from the game.
  canvas.addEventListener("wheel", (event) => playing && event.preventDefault(), {
    signal,
    passive: false,
  });

  window.addEventListener(
    "keydown",
    (event) => {
      if (!playing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (PAGE_KEYS.includes(event.code)) event.preventDefault();
      if (event.repeat) return;
      if (event.code === "Escape" || event.code === "KeyP") pause();
      else if (event.code === "KeyF") onFullscreen();
      else press(event.code);
    },
    { signal },
  );
  window.addEventListener("keyup", (event) => release(event.code), { signal });
  window.addEventListener("blur", pause, { signal });
  document.addEventListener("visibilitychange", () => document.hidden && pause(), { signal });

  return {
    /** Call from a click, or the browser won't lock the mouse. */
    start() {
      held.clear();
      input.fill(0);
      input[AIM_X] = 0.5;
      input[AIM_Y] = 0.5;
      playing = true;
      // The button that was just clicked must not keep the keyboard: Space would press it again.
      canvas.focus({ preventScroll: true });
      void lock();
    },
    stop,
    destroy() {
      stop();
      listeners.abort();
      window.duckHuntInput = undefined;
    },
  };
}

export type Controls = ReturnType<typeof createControls>;
