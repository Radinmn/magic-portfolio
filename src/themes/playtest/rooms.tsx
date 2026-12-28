import type { Project } from "@/utils/projects";
import type { CSSProperties, ComponentType } from "react";
import { DuckToy } from "./toys/DuckToy";
import { GrowToy } from "./toys/GrowToy";
import { HueToy } from "./toys/HueToy";
import { MutateToy } from "./toys/MutateToy";
import { TrafficToy } from "./toys/TrafficToy";

type Room = {
  /** What it is, in two words */
  kind: string;
  /** Which of the project's images to use as its cover, counting from 0 */
  cover: number;
  /** Show the whole cover on black instead of cropping it */
  wholeCover?: boolean;
  Toy?: ComponentType;
  colors: { bg: string; ink: string; button: string; buttonInk: string };
};

/**
 * Each project's colours and toy, by file name in src/app/work/projects.
 * The colours come from the projects' own screenshots.
 */
const rooms: Record<string, Room> = {
  "duck-hunt-vr": {
    kind: "VR game",
    cover: 0,
    Toy: DuckToy,
    colors: { bg: "#f2915f", ink: "#2b1038", button: "#2b1038", buttonInk: "#ffe3cf" },
  },
  harmonichue: {
    kind: "Web experience",
    cover: 0,
    Toy: HueToy,
    colors: { bg: "#0b0a12", ink: "#f1eeff", button: "#f0b04f", buttonInk: "#1d1204" },
  },
  "tweed-grow-to-win": {
    kind: "Web game",
    cover: 1,
    Toy: GrowToy,
    colors: { bg: "#79aaf2", ink: "#1b1550", button: "#1b1550", buttonInk: "#e4eeff" },
  },
  mutate: {
    kind: "Hybrid board game",
    cover: 0,
    Toy: MutateToy,
    colors: { bg: "#4a2c20", ink: "#f7ece1", button: "#f2952b", buttonInk: "#27130a" },
  },
  "tragic-traffic": {
    kind: "Driving game",
    cover: 0,
    Toy: TrafficToy,
    colors: { bg: "#0b6b43", ink: "#ffffff", button: "#ffc629", buttonInk: "#171200" },
  },
};

/** Projects without an entry above still get a room, with their first image in place of a toy. */
const plainRoom: Room = {
  kind: "Project",
  cover: 0,
  colors: { bg: "#2a3038", ink: "#f1f4f7", button: "#f1f4f7", buttonInk: "#14171c" },
};

export function getRoom(project: Project) {
  const room = rooms[project.slug] ?? plainRoom;
  const { images } = project.metadata;

  return {
    ...room,
    image: images[room.cover] ?? images[0],
    imageStyle: room.wholeCover
      ? ({ objectFit: "contain", background: "#000" } as CSSProperties)
      : undefined,
    style: {
      "--room-bg": room.colors.bg,
      "--room-ink": room.colors.ink,
      "--room-button": room.colors.button,
      "--room-button-ink": room.colors.buttonInk,
    } as CSSProperties,
  };
}
