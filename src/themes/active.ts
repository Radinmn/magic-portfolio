import { cookies, draftMode } from "next/headers";
import { cache } from "react";
import { PREVIEW_COOKIE, type ThemeId, isThemeId, liveTheme } from "./config";

/**
 * Works out which theme to render.
 *
 * Visitors get the live theme from pages built ahead of time. A preview turns on Next.js draft
 * mode for that one browser, which is the only case where the cookie is read, so previewing
 * never slows the site down for anyone else.
 */
export const getActiveTheme = cache(async (): Promise<{ id: ThemeId; previewing: boolean }> => {
  const { isEnabled } = await draftMode();

  if (isEnabled) {
    const previewed = (await cookies()).get(PREVIEW_COOKIE)?.value;
    if (isThemeId(previewed)) return { id: previewed, previewing: true };
  }

  return { id: liveTheme, previewing: false };
});
