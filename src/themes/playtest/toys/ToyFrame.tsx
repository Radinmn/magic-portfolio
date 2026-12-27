import type { ReactNode } from "react";
import styles from "./toys.module.scss";

type ToyFrameProps = {
  children: ReactNode;
  /** What to do, in a few words */
  hint: string;
  /** What has happened so far */
  score: string;
  paused: boolean;
  onTogglePaused: () => void;
  /** Extra controls */
  actions?: ReactNode;
};

export function ToyFrame({
  children,
  hint,
  score,
  paused,
  onTogglePaused,
  actions,
}: ToyFrameProps) {
  return (
    <div className={styles.toy}>
      <div className={styles.stage} data-no-ripple="true">
        {children}
      </div>
      <div className={styles.hud}>
        <p className={styles.hint}>{hint}</p>
        <p className={styles.score} aria-live="polite">
          {score}
        </p>
        <div className={styles.controls}>
          {actions}
          <button type="button" className={styles.control} onClick={onTogglePaused}>
            {paused ? "Play" : "Pause"}
          </button>
        </div>
      </div>
    </div>
  );
}
