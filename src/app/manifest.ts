import { person, play } from "@/resources";
import type { MetadataRoute } from "next";

/** Lets Chrome and Edge install the games as an app that opens in its own window. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: play.path,
    name: `Games by ${person.name}`,
    short_name: "Games",
    description: play.description,
    start_url: play.path,
    scope: "/",
    display: "standalone",
    background_color: "#15181d",
    theme_color: "#15181d",
    icons: [192, 512].map((size) => ({
      src: `/images/app-icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  };
}
