import { DuckHunt } from "@/components/duck-hunt/DuckHunt";
import { GamePage } from "@/components/games/GamePage";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";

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
  requireRoute("/play");

  return (
    <GamePage
      game={<DuckHunt />}
      controls={controls}
      title="How it differs from VR"
      project="/work/duck-hunt-vr"
    >
      <p>
        It's the same Unity project: the same meadow, dog, ducks, weapons and scoring. In the
        headset you pump the shotgun, load every shell and draw every arrow by hand. Here the game
        does that for you, so all you have to do is aim.
      </p>
    </GamePage>
  );
}
