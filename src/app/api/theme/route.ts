import { writeFile } from "node:fs/promises";
import path from "node:path";
import { cookies, draftMode } from "next/headers";
import { PREVIEW_COOKIE, isThemeId } from "@/themes/config";

/** Only ever send people back to a page on this site. */
function safePath(value: FormDataEntryValue | null) {
  return typeof value === "string" && /^\/(?![/\\])[^\\]*$/.test(value) ? value : "/";
}

function redirectTo(location: string) {
  return new Response(null, { status: 303, headers: { Location: location } });
}

/**
 * Theme actions, sent by the forms on /themes and in the preview bar.
 *
 * preview: show a theme in this browser only
 * exit:    go back to the live theme
 * publish: make a theme live by writing live-theme.json (only while running on your computer)
 */
export async function POST(request: Request) {
  const form = await request.formData();
  const action = form.get("action");
  const theme = form.get("theme");
  const returnTo = safePath(form.get("returnTo"));

  const draft = await draftMode();
  const cookieStore = await cookies();

  if (action === "exit") {
    cookieStore.delete(PREVIEW_COOKIE);
    draft.disable();
    return redirectTo(returnTo);
  }

  if (!isThemeId(theme)) {
    return Response.json({ error: "Unknown theme" }, { status: 400 });
  }

  if (action === "preview") {
    cookieStore.set(PREVIEW_COOKIE, theme, { path: "/", httpOnly: true, sameSite: "lax" });
    draft.enable();
    return redirectTo(returnTo);
  }

  if (action === "publish") {
    if (process.env.NODE_ENV !== "development") {
      return Response.json(
        { error: "Themes can only be published from your computer or on GitHub" },
        { status: 403 },
      );
    }
    await writeFile(
      path.join(process.cwd(), "src", "themes", "live-theme.json"),
      `${JSON.stringify({ live: theme }, null, 2)}\n`,
    );
    cookieStore.delete(PREVIEW_COOKIE);
    draft.disable();
    return redirectTo("/themes");
  }

  return Response.json({ error: "Unknown action" }, { status: 400 });
}
