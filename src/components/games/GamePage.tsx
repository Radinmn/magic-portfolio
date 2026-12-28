import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./GamePage.module.scss";

type GamePageProps = {
  game: ReactNode;
  controls: { action: string; keys: string }[];
  /** The heading and text beside the controls */
  title: string;
  children: ReactNode;
  /** The project's own page */
  project: string;
};

/** The page around every game: the game itself, then how to play it and where it came from. */
export function GamePage({ game, controls, title, children, project }: GamePageProps) {
  return (
    <div className={styles.page}>
      {game}

      <div className={styles.below}>
        <section>
          <h2>Controls</h2>
          <dl className={styles.controls}>
            {controls.map(({ action, keys }) => (
              <div key={action}>
                <dt>{action}</dt>
                <dd>{keys}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2>{title}</h2>
          {children}
          <p className={styles.links}>
            <Link href={project} className={`button ${styles.link}`}>
              See how I made it
            </Link>
            <Link href="/play" className={`button ${styles.link}`}>
              Play another game
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
