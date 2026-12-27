"use client";

import { usePathname } from "next/navigation";
import styles from "./PreviewBar.module.scss";

/** Shown only in a browser that is previewing a theme, like the bar in Shopify. */
export function PreviewBar({ themeName }: { themeName: string }) {
  const pathname = usePathname() ?? "/";

  return (
    <aside className={styles.bar} aria-label="Theme preview">
      <p className={styles.text}>
        Previewing <strong>{themeName}</strong>
        <span className={styles.note}>Only you can see this</span>
      </p>
      {pathname !== "/themes" && (
        <a className={`button ${styles.link}`} href="/themes">
          All themes
        </a>
      )}
      <form action="/api/theme" method="post">
        <input type="hidden" name="action" value="exit" />
        <input type="hidden" name="returnTo" value={pathname} />
        <button type="submit" className={styles.exit}>
          Exit preview
        </button>
      </form>
    </aside>
  );
}
