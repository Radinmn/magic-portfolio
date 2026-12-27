import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { person } from "@/resources";

export const runtime = "nodejs";

/** Reads the avatar from the project, so the image never depends on the site reaching itself. */
async function loadAvatar() {
  try {
    // next.config.mjs lists this file, so it ships with the route
    const file = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", person.avatar);
    const type = path.extname(file) === ".png" ? "image/png" : "image/jpeg";
    return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const title = (url.searchParams.get("title") || "Portfolio").slice(0, 120);

  // Falls back to the built-in font if Google Fonts can't be reached.
  async function loadGoogleFont(font: string) {
    try {
      const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${font}`)).text();
      const resource = css.match(/src: url\((.+)\) format\('(opentype|truetype)'\)/);
      const response = resource ? await fetch(resource[1]) : null;

      return response?.ok ? await response.arrayBuffer() : null;
    } catch {
      return null;
    }
  }

  const [geist, avatar] = await Promise.all([loadGoogleFont("Geist:wght@400"), loadAvatar()]);

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        padding: "6rem",
        background: "#151515",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: "4rem",
          fontStyle: "normal",
          color: "white",
        }}
      >
        <span
          style={{
            padding: "1rem",
            fontSize: "6rem",
            lineHeight: "8rem",
            letterSpacing: "-0.05em",
            whiteSpace: "wrap",
            textWrap: "balance",
            overflow: "hidden",
          }}
        >
          {title}
        </span>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "5rem",
          }}
        >
          {avatar && (
            <img
              alt=""
              src={avatar}
              style={{
                width: "12rem",
                height: "12rem",
                objectFit: "cover",
                borderRadius: "100%",
              }}
            />
          )}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            <span
              style={{
                fontSize: "4.5rem",
                lineHeight: "4.5rem",
                whiteSpace: "pre-wrap",
                textWrap: "balance",
              }}
            >
              {person.name}
            </span>
            <span
              style={{
                fontSize: "2.5rem",
                lineHeight: "2.5rem",
                whiteSpace: "pre-wrap",
                textWrap: "balance",
                opacity: "0.6",
              }}
            >
              {person.role}
            </span>
          </div>
        </div>
      </div>
    </div>,
    {
      width: 1280,
      height: 720,
      ...(geist ? { fonts: [{ name: "Geist", data: geist, style: "normal" as const }] } : {}),
    },
  );
}
