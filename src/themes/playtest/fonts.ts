import { Anybody } from "next/font/google";

/** A variable typeface whose letters can be any width, which is what lets the headlines stretch. */
export const display = Anybody({
  variable: "--pt-display",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});
