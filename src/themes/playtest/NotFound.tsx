import styles from "./NotFound.module.scss";
import { ThemeLink } from "./ThemeLink";
import { getProjects } from "@/utils/projects";
import { getRoom } from "./rooms";
import { DuckToy } from "./toys/DuckToy";

export function NotFound() {
  const duckHunt = getProjects().find((project) => project.slug === "duck-hunt-vr");

  return (
    <section className={styles.lost} style={duckHunt && getRoom(duckHunt).style}>
      <div className={styles.text}>
        <h1>This page flew away</h1>
        <p>The address may be mistyped, or the page may have moved.</p>
        <ThemeLink href="/" className={styles.home}>
          Back to home
        </ThemeLink>
      </div>
      {duckHunt && (
        <div className={styles.toy}>
          <DuckToy />
        </div>
      )}
    </section>
  );
}
