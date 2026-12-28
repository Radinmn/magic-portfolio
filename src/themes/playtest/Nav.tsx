"use client";

import { about, blog, gallery, play, routes, work } from "@/resources";
import { usePathname } from "next/navigation";
import styles from "./Shell.module.scss";
import { ThemeLink } from "./ThemeLink";

const pages = [work, play, about, blog, gallery].filter((page) => routes[page.path as `/${string}`]);

export function Nav() {
  const pathname = usePathname() ?? "/";

  return (
    <nav className={styles.nav} aria-label="Main">
      {pages.map((page) => (
        <ThemeLink
          key={page.path}
          href={page.path}
          className={styles.navLink}
          aria-current={pathname.startsWith(page.path) ? "page" : undefined}
        >
          {page.label}
        </ThemeLink>
      ))}
    </nav>
  );
}
