import { getActiveTheme } from "@/themes/active";
import { type ThemeId, liveTheme, themeIds, themes } from "@/themes/config";
import type { Metadata } from "next";
import Image from "next/image";
import styles from "./themes.module.scss";

export const metadata: Metadata = {
  title: "Themes",
  description: "Preview and publish themes.",
  robots: { index: false, follow: false },
};

const EDIT_ON_GITHUB =
  "https://github.com/Radinmn/magic-portfolio/edit/main/src/themes/live-theme.json";

const isLocal = process.env.NODE_ENV === "development";

function ThemeForm({
  action,
  theme,
  label,
  main = false,
}: { action: "preview" | "publish"; theme: ThemeId; label: string; main?: boolean }) {
  return (
    <form action="/api/theme" method="post">
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="theme" value={theme} />
      <button type="submit" className={main ? styles.main : styles.plain}>
        {label}
      </button>
    </form>
  );
}

/** The theme library: like Online Store > Themes in Shopify. */
export default async function ThemesPage() {
  const active = await getActiveTheme();
  const ordered = [...themeIds].sort((a, b) => Number(b === liveTheme) - Number(a === liveTheme));

  return (
    <div className={styles.page}>
      <h1>Themes</h1>
      <p className={styles.lead}>
        Previewing changes the site in this browser only. Publishing changes it for everyone.
      </p>

      <ul className={styles.list}>
        {ordered.map((id) => {
          const theme = themes[id];
          const isLive = id === liveTheme;

          return (
            <li key={id} className={styles.theme}>
              <div className={styles.shot}>
                <Image
                  src={theme.screenshot}
                  alt={`${theme.name} home page`}
                  fill
                  sizes="(max-width: 768px) 100vw, 640px"
                />
              </div>
              <div className={styles.details}>
                <h2>
                  {theme.name}
                  {isLive && <span className={styles.live}>Live</span>}
                </h2>
                <p>{theme.description}</p>
                <div className={styles.actions}>
                  <ThemeForm action="preview" theme={id} label="Preview" main={!isLive} />
                  {!isLive &&
                    (isLocal ? (
                      <ThemeForm action="publish" theme={id} label="Publish" />
                    ) : (
                      <a
                        className={`button ${styles.plain}`}
                        href={EDIT_ON_GITHUB}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Publish on GitHub
                      </a>
                    ))}
                </div>
                {!isLive && !isLocal && (
                  <p className={styles.help}>
                    On GitHub, change the theme name to <code>{id}</code> and commit. The site
                    updates once Vercel finishes building.
                  </p>
                )}
                {active.previewing && active.id === id && (
                  <p className={styles.help}>You are previewing this theme now.</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {isLocal && (
        <p className={styles.help}>
          Publish sets the live theme in <code>src/themes/live-theme.json</code>. Visitors see it
          after you commit and push.
        </p>
      )}
    </div>
  );
}
