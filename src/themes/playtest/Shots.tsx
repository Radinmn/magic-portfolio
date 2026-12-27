"use client";

import Image from "next/image";
import { type KeyboardEvent, useRef, useState } from "react";
import styles from "./Shots.module.scss";

type ShotsProps = { images: string[]; title: string };

/** The project's images. Click one to see it large. */
export function Shots({ images, title }: ShotsProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState<number | null>(null);

  const open = (index: number) => {
    setCurrent(index);
    dialogRef.current?.showModal();
  };

  const step = (by: number) =>
    setCurrent((value) => (value === null ? 0 : (value + by + images.length) % images.length));

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") step(1);
    if (event.key === "ArrowLeft") step(-1);
  };

  const label = (index: number) => `${title}, image ${index + 1} of ${images.length}`;

  return (
    <>
      <ul className={styles.grid} data-count={images.length}>
        {images.map((image, index) => (
          <li key={image}>
            <button
              type="button"
              className={styles.shot}
              aria-label={`Enlarge ${label(index)}`}
              onClick={() => open(index)}
            >
              <Image src={image} alt="" fill sizes="(max-width: 768px) 100vw, 60vw" />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-label={`${title} images`}
        onClose={() => setCurrent(null)}
        onKeyDown={onKeyDown}
        // A click on the dark area around the image closes it
        onClick={(event) => {
          if (event.target === event.currentTarget) dialogRef.current?.close();
        }}
      >
        {current !== null && (
          <>
            <div className={styles.large}>
              <Image src={images[current]} alt={label(current)} fill sizes="100vw" />
            </div>
            <div className={styles.bar}>
              <p aria-live="polite">
                {current + 1} of {images.length}
              </p>
              {images.length > 1 && (
                <>
                  <button type="button" onClick={() => step(-1)}>
                    Previous
                  </button>
                  <button type="button" onClick={() => step(1)}>
                    Next
                  </button>
                </>
              )}
              <button type="button" onClick={() => dialogRef.current?.close()}>
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
