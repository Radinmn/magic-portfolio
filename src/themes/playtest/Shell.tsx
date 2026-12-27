import { TemplateCredit } from "@/components/TemplateCredit";
import { person, social } from "@/resources";
import type { ReactNode } from "react";
import { FlexText } from "./FlexText";
import { LocalTime } from "./LocalTime";
import { ModeToggle } from "./ModeToggle";
import { Nav } from "./Nav";
import styles from "./Shell.module.scss";
import { ThemeLink } from "./ThemeLink";
import { display } from "./fonts";

export const bodyClass = `${styles.body} ${display.variable}`;

export function Shell({ children }: { children: ReactNode }) {
  const links = social.filter((item) => item.link && !item.link.startsWith("mailto:"));

  return (
    <div className={styles.root}>
      <a className={`button ${styles.skip}`} href="#content">
        Skip to content
      </a>
      <header className={styles.header}>
        <ThemeLink href="/" className={styles.name}>
          {person.name}
        </ThemeLink>
        <Nav />
        <ModeToggle />
      </header>

      <main id="content" className={styles.main} tabIndex={-1}>
        {children}
      </main>

      <footer className={styles.footer}>
        <h2 className={styles.footerTitle}>Have a project in mind? Write to me.</h2>
        <ThemeLink
          href={`mailto:${person.email}`}
          className={styles.email}
          aria-label={`Email ${person.email}`}
        >
          <FlexText lines={[person.email]} />
        </ThemeLink>
        <div className={styles.footerRow}>
          <ul className={styles.footerLinks}>
            {links.map((item) => (
              <li key={item.name}>
                <ThemeLink href={item.link} className={styles.footerLink}>
                  {item.name}
                </ThemeLink>
              </li>
            ))}
          </ul>
          <p>
            {person.displayLocation}
            <LocalTime timeZone={person.location} />
          </p>
          <p className={styles.credit}>
            © {new Date().getFullYear()} {person.name}. <TemplateCredit />
          </p>
        </div>
      </footer>
    </div>
  );
}
