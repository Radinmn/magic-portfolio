import { DuckHunt } from "@/components/duck-hunt/DuckHunt";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";
import Link from "next/link";
import styles from "./page.module.scss";

export const metadata = pageMetadata({
  title: "Play Duck Hunt",
  description: "Shoot ducks over a storybook meadow, in your browser. Mouse only, no install.",
  path: "/play/duck-hunt",
  image: "/images/projects/duck-hunt/cover.jpg",
});

const controls = [
  { action: "Aim", keys: "Move the mouse" },
  { action: "Shoot", keys: "Left click or Space" },
  { action: "Zoom in", keys: "Hold right click" },
  { action: "Walk", keys: "W A S D, with Shift to run" },
  { action: "Reload early", keys: "R" },
  { action: "Change the weather", keys: "E, or shoot the floating badge" },
  { action: "Full screen", keys: "F" },
  { action: "Pause", keys: "Esc" },
];

export default function PlayDuckHunt() {
  requireRoute("/work");

  return (
    <div className={styles.page}>
      <DuckHunt />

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
          <h2>How it differs from VR</h2>
          <p>
            It's the same Unity project: the same meadow, dog, ducks, weapons and scoring. In the
            headset you pump the shotgun, load every shell and draw every arrow by hand. Here the
            game does that for you, so all you have to do is aim.
          </p>
          <p>
            <Link href="/work/duck-hunt-vr" className={`button ${styles.link}`}>
              See how I made it
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}
