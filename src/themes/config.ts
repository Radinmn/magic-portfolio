import liveThemeFile from "./live-theme.json";

/**
 * The theme library.
 *
 * To add a theme: add its id and details here, then add its views in `src/themes/index.ts`.
 * To change which theme visitors see: edit `src/themes/live-theme.json`, or use the
 * Publish button on /themes while the site is running on your computer.
 */
export const themes = {
  classic: {
    name: "Classic",
    description:
      "The original site. Centred layout, rounded cards, a soft blue glow and a ripple wherever you click.",
    screenshot: "/images/themes/classic-home.jpg",
  },
  playtest: {
    name: "Playtest",
    description:
      "Every project gets its own colour world and a small toy you can play. Headlines stretch towards the pointer.",
    screenshot: "/images/themes/playtest-home.jpg",
  },
} as const;

export type ThemeId = keyof typeof themes;

export const themeIds = Object.keys(themes) as ThemeId[];

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && Object.hasOwn(themes, value);
}

/** The theme visitors see. Falls back to Classic if live-theme.json holds a name that doesn't exist. */
export const liveTheme: ThemeId = isThemeId(liveThemeFile.live) ? liveThemeFile.live : "classic";

/** Remembers which theme you are previewing. Only set in your own browser. */
export const PREVIEW_COOKIE = "preview-theme";
