"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type Painter = {
  /** Called with the drawing size, before the first frame and whenever it changes */
  resize: (width: number, height: number) => void;
  /** Draws one frame. `dt` is seconds since the last one, 0 when redrawing while paused */
  frame: (ctx: CanvasRenderingContext2D, dt: number) => void;
};

type Options = {
  /** Size of one drawn pixel in CSS pixels, for pixel art. Leave out for normal drawing */
  pixelSize?: (width: number) => number;
};

/**
 * Runs a canvas toy. It only animates while it is on screen and not paused, and it starts paused
 * for people who ask their device for less motion.
 */
export function useCanvasToy(createPainter: () => Painter, options: Options = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const redrawRef = useRef<() => void>(() => {});
  const startRef = useRef<() => void>(() => {});
  const createRef = useRef(createPainter);
  const pixelSizeRef = useRef(options.pixelSize);

  useEffect(() => {
    const canvas = canvasRef.current;
    const holder = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !holder || !ctx) return;

    const painter = createRef.current();
    let frameId = 0;
    let last = 0;
    let visible = false;
    let sized = false;

    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      painter.frame(ctx, dt);
      frameId = requestAnimationFrame(tick);
    };

    const stop = () => {
      cancelAnimationFrame(frameId);
      frameId = 0;
      last = 0;
    };

    const start = () => {
      if (!frameId && visible && sized && !pausedRef.current) frameId = requestAnimationFrame(tick);
      if (pausedRef.current) stop();
    };

    const redraw = () => {
      if (sized && !frameId) painter.frame(ctx, 0);
    };

    const resize = () => {
      const width = holder.clientWidth;
      const height = holder.clientHeight;
      if (!width || !height) return;

      const pixel = pixelSizeRef.current?.(width);
      if (pixel) {
        canvas.width = Math.ceil(width / pixel);
        canvas.height = Math.ceil(height / pixel);
        canvas.style.width = `${canvas.width * pixel}px`;
        canvas.style.height = `${canvas.height * pixel}px`;
        painter.resize(canvas.width, canvas.height);
      } else {
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        painter.resize(width, height);
      }

      sized = true;
      redraw();
      start();
    };

    redrawRef.current = redraw;
    startRef.current = start;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      pausedRef.current = true;
      setPaused(true);
    }

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(holder);

    const viewObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    viewObserver.observe(holder);

    return () => {
      stop();
      sizeObserver.disconnect();
      viewObserver.disconnect();
      redrawRef.current = () => {};
      startRef.current = () => {};
    };
  }, []);

  const changePaused = useCallback((next: boolean) => {
    pausedRef.current = next;
    setPaused(next);
    startRef.current();
  }, []);

  const togglePaused = useCallback(() => changePaused(!pausedRef.current), [changePaused]);

  /** Call when someone plays with the toy: playing always un-pauses it. */
  const wake = useCallback(() => {
    if (pausedRef.current) changePaused(false);
  }, [changePaused]);

  const redraw = useCallback(() => redrawRef.current(), []);

  return { canvasRef, paused, togglePaused, wake, redraw };
}

/** Pointer position inside an element, in CSS pixels. */
export function pointIn(event: { clientX: number; clientY: number }, element: Element) {
  const rect = element.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}
