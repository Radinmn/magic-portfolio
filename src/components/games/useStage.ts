"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** The window a game is played in: full screen, and knowing when nobody is looking. */
export function useStage(onHidden?: () => void) {
  const stageRef = useRef<HTMLDivElement>(null);
  const hiddenRef = useRef(onHidden);
  hiddenRef.current = onHidden;
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement !== null);
    const onVisibility = () => {
      if (document.hidden) hiddenRef.current?.();
    };
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else stageRef.current?.requestFullscreen().catch(() => {});
  }, []);

  return { stageRef, fullscreen, toggleFullscreen };
}

/** Reads something the game saved in this browser, or the fallback if there's nothing (or storage is off). */
export function readSaved<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : (JSON.parse(saved) as T);
  } catch {
    return fallback;
  }
}

export function writeSaved(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private windows can refuse to store things. The game still works, it just won't remember.
  }
}
