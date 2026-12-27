"use client";

import { useTheme } from "@once-ui-system/core";
import styles from "./Shell.module.scss";

export function ModeToggle() {
  const { setTheme } = useTheme();

  return (
    <button
      type="button"
      className={styles.mode}
      aria-label="Switch between light and dark"
      onClick={() =>
        setTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark")
      }
    >
      <span className={styles.modeIcon} aria-hidden="true" />
    </button>
  );
}
