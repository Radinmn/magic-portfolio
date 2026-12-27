import { Children, type ReactNode, isValidElement } from "react";

/** The plain text inside a piece of content, so headings can be laid out letter by letter. */
export function toText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) => {
      if (typeof child === "string" || typeof child === "number") return String(child);
      return isValidElement<{ children?: ReactNode }>(child) ? toText(child.props.children) : "";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits text into at most `count` lines, keeping the longest line as short as possible. */
export function splitLines(text: string, count: number): string[] {
  const words = text.split(" ").filter(Boolean);
  if (count <= 1 || words.length <= 1) return [words.join(" ")];

  let best: string[] = [words.join(" ")];
  let bestLength = Number.POSITIVE_INFINITY;
  for (let index = 1; index < words.length; index++) {
    const lines = [
      words.slice(0, index).join(" "),
      ...splitLines(words.slice(index).join(" "), count - 1),
    ];
    const longest = Math.max(...lines.map((line) => line.length));
    if (longest < bestLength) {
      best = lines;
      bestLength = longest;
    }
  }
  return best;
}
