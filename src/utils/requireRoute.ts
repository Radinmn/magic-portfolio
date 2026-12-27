import { routes } from "@/resources";
import { notFound } from "next/navigation";

/** Shows the "not found" page when a page is switched off in `routes` (once-ui.config.ts). */
export function requireRoute(path: keyof typeof routes) {
  if (!routes[path]) notFound();
}
