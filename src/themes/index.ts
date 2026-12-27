import type { Project } from "@/utils/projects";
import type { ComponentType, ReactNode } from "react";
import * as classic from "./classic";
import type { ThemeId } from "./config";
import * as playtest from "./playtest";

/**
 * The pages a theme has to provide. Content always comes from `src/resources/content.tsx` and
 * `src/app/work/projects`, so editing your content updates every theme at once.
 */
export type ThemeViews = {
  /** Header, footer and background around every page */
  Shell: ComponentType<{ children: ReactNode }>;
  Home: ComponentType;
  Work: ComponentType;
  Project: ComponentType<{ project: Project }>;
  About: ComponentType;
  NotFound: ComponentType;
  /** Optional class for the page body */
  bodyClass?: string;
};

export const themeViews: Record<ThemeId, ThemeViews> = { classic, playtest };
