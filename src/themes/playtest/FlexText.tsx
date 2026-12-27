"use client";

import { type CSSProperties, useEffect, useRef } from "react";
import styles from "./FlexText.module.scss";

const WIDTHS = [50, 75, 100, 125, 150];
const SAMPLE_SIZE = 200;
/** How much wider letters get right under the pointer */
const STRETCH = 85;

type Letter = { element: HTMLElement; advances: number[]; centre: number };
type Line = { element: HTMLElement; letters: Letter[]; room: number; reach: number; pull: number };

function advanceAt(advances: number[], width: number) {
  const position = (Math.min(150, Math.max(50, width)) - 50) / 25;
  const index = Math.min(WIDTHS.length - 2, Math.floor(position));
  return advances[index] + (advances[index + 1] - advances[index]) * (position - index);
}

/** Finds the width for every letter so the line fills its space exactly. */
function solve(line: Line, pointer: number) {
  const wanted = line.letters.map((letter) => {
    const distance = (letter.centre - pointer) / line.reach;
    return line.pull * STRETCH * Math.exp(-distance * distance);
  });
  let low = -150;
  let high = 150;
  for (let step = 0; step < 18; step++) {
    const middle = (low + high) / 2;
    let total = 0;
    line.letters.forEach((letter, index) => {
      total += advanceAt(letter.advances, middle + wanted[index]);
    });
    if (total > line.room) high = middle;
    else low = middle;
  }
  return wanted.map((extra) => Math.min(150, Math.max(50, low + extra)));
}

type FlexTextProps = {
  lines: string[];
  className?: string;
};

/**
 * Text that always fills the full width. Letters near the pointer stretch and the rest of the line
 * squeezes to make room. Purely visual: the caller provides the real text for screen readers.
 */
export function FlexText({ lines, className = "" }: FlexTextProps) {
  const rootRef = useRef<HTMLSpanElement>(null);
  const longest = Math.max(...lines.map((line) => line.length), 1);

  // biome-ignore lint/correctness/useExhaustiveDependencies: measure again when the text changes
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let measured: Line[] = [];
    let frameId = 0;
    let pointer = 0;
    let pointerTarget = 0;
    let pointerY = Number.NEGATIVE_INFINITY;
    let introUntil = 0;
    let introFrom = 0;
    let disposed = false;

    const measure = () => {
      const width = root.clientWidth;
      if (!width) {
        measured = [];
        return;
      }
      const fontSize = Number.parseFloat(getComputedStyle(root).fontSize);
      const lineElements = [...root.querySelectorAll<HTMLElement>("[data-line]")];

      // Measure each different letter once at a few widths, all in one go
      const characters = [...new Set(lines.join(""))];
      const ruler = document.createElement("span");
      ruler.className = styles.ruler;
      ruler.style.fontSize = `${SAMPLE_SIZE}px`;
      const samples = characters.map((character) =>
        WIDTHS.map((stretch) => {
          const sample = document.createElement("span");
          sample.style.fontStretch = `${stretch}%`;
          sample.textContent = (character === " " ? "\u00a0" : character).repeat(4);
          ruler.append(sample);
          return sample;
        }),
      );
      root.append(ruler);
      const advances = new Map(
        characters.map((character, index) => [
          character,
          samples[index].map((sample) => sample.getBoundingClientRect().width / 4 / SAMPLE_SIZE),
        ]),
      );
      ruler.remove();

      measured = lineElements.map((element) => {
        const letters = [...element.children].map((child) => ({
          element: child as HTMLElement,
          advances: advances.get((child as HTMLElement).dataset.letter ?? "") ?? [],
          centre: 0,
        }));
        const previous = measured.find((line) => line.element === element);
        const line: Line = {
          element,
          letters,
          room: (width * 0.998) / fontSize,
          reach: Math.max(width * 0.16, 60),
          pull: previous?.pull ?? 0,
        };
        const resting = solve({ ...line, pull: 0 }, 0);
        let from = 0;
        letters.forEach((letter, index) => {
          const advance = advanceAt(letter.advances, resting[index]) * fontSize;
          letter.centre = from + advance / 2;
          from += advance;
        });
        return line;
      });
    };

    const paint = () => {
      for (const line of measured) {
        solve(line, pointer).forEach((width, index) => {
          line.letters[index].element.style.fontStretch = `${width.toFixed(2)}%`;
        });
      }
    };

    const step = (now: number) => {
      const box = root.getBoundingClientRect();
      const inIntro = now < introUntil;
      if (inIntro) {
        pointerTarget = ((now - introFrom) / (introUntil - introFrom)) * box.width;
        pointer = pointerTarget;
      }

      pointer += (pointerTarget - pointer) * 0.16;
      let moving = inIntro || Math.abs(pointerTarget - pointer) > 0.5;

      const lineHeight = box.height / Math.max(measured.length, 1);
      measured.forEach((line, index) => {
        const middle = box.top + lineHeight * (index + 0.5);
        const distance = (pointerY - middle) / (lineHeight * 0.95);
        const target = inIntro
          ? Math.sin((Math.PI * (now - introFrom)) / (introUntil - introFrom))
          : Math.exp(-distance * distance);
        line.pull += (target - line.pull) * 0.12;
        if (Math.abs(target - line.pull) > 0.004) moving = true;
      });

      paint();
      frameId = moving ? requestAnimationFrame(step) : 0;
    };

    const wake = () => {
      if (!frameId && measured.length) frameId = requestAnimationFrame(step);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!measured.length) return;
      const box = root.getBoundingClientRect();
      if (event.clientY < box.top - box.height || event.clientY > box.bottom + box.height) {
        if (pointerY === Number.NEGATIVE_INFINITY) return;
        pointerY = Number.NEGATIVE_INFINITY;
      } else {
        pointerY = event.clientY;
        pointerTarget = event.clientX - box.left;
      }
      wake();
    };

    const onPointerOut = (event: PointerEvent) => {
      if (event.relatedTarget) return;
      pointerY = Number.NEGATIVE_INFINITY;
      wake();
    };

    const setUp = () => {
      if (disposed) return;
      measure();
      paint();
      root.dataset.ready = "true";
    };

    const sizeObserver = new ResizeObserver(setUp);

    // `document.fonts.ready` can resolve before the browser has even asked for this font,
    // and letters measured in the fallback font make the line too long.
    const { fontWeight, fontFamily } = getComputedStyle(root);
    const fontLoaded = document.fonts
      .load(`${fontWeight} ${SAMPLE_SIZE}px ${fontFamily}`, lines.join(""))
      .catch(() => []);
    document.fonts.addEventListener("loadingdone", setUp);

    fontLoaded.then(() => {
      if (disposed) return;
      sizeObserver.observe(root);
      setUp();
      if (calm) return;
      introFrom = performance.now() + 250;
      introUntil = introFrom + 1500;
      window.setTimeout(() => !disposed && wake(), 260);
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.addEventListener("pointerout", onPointerOut, { passive: true });
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      sizeObserver.disconnect();
      document.fonts.removeEventListener("loadingdone", setUp);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerout", onPointerOut);
    };
  }, [lines.join("\n")]);

  return (
    <span className={`${styles.holder} ${className}`} aria-hidden="true">
      <span ref={rootRef} className={styles.text} style={{ "--longest": longest } as CSSProperties}>
        {lines.map((line, lineIndex) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional
          <span key={lineIndex} className={styles.line} data-line>
            {[...line].map((letter, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: letters are positional
              <span key={index} data-letter={letter}>
                {letter === " " ? "\u00a0" : letter}
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  );
}
