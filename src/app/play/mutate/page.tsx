import { GamePage } from "@/components/games/GamePage";
import { Mutate } from "@/components/games/mutate/Mutate";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";

export const metadata = pageMetadata({
  title: "Play Mutate",
  description: "Escape the reactor as four explorers, or stop them as the Game Master.",
  path: "/play/mutate",
  image: "/images/projects/mutate/cover.jpg",
});

const controls = [
  { action: "Choose a piece", keys: "Click it, or press its number" },
  { action: "Walk", keys: "Click a tile, or Q W E A S D" },
  { action: "Attack, or use a console", keys: "Click it, or F" },
  { action: "End your turn", keys: "Enter" },
  { action: "Turn the board", keys: "Drag" },
  { action: "Zoom", keys: "Scroll" },
];

export default function PlayMutate() {
  requireRoute("/play");

  return (
    <GamePage
      game={<Mutate />}
      controls={controls}
      title="How it differs from the original"
      project="/work/mutate"
    >
      <p>
        The original is a wooden board with lights, motors and 3D printed pieces, made by a team of
        five at York University: Daniel Doris, Robin Tarnocai, Julia Scheerer, Radin Moayyedian and
        Johnny Tahhan. This version copies its layout tile by tile and follows its rule booklet.
      </p>
      <p>
        A few things are different. The computer can play either side, shut doors open again after
        two rounds, and a piece can attack the tile next to it as well as its own.
      </p>
    </GamePage>
  );
}
