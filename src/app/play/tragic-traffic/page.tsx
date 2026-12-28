import { GamePage } from "@/components/games/GamePage";
import { TragicTraffic } from "@/components/games/tragic-traffic/TragicTraffic";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";

export const metadata = pageMetadata({
  title: "Play Tragic Traffic",
  description: "Weave through traffic and road works at higher and higher speed.",
  path: "/play/tragic-traffic",
  image: "/images/projects/tragic-traffic/cover.jpg",
});

const controls = [
  { action: "Steer", keys: "Left and right arrows, or A and D" },
  { action: "Boost", keys: "Up arrow, W or Shift" },
  { action: "Brake", keys: "Down arrow or S" },
  { action: "Change camera", keys: "C" },
  { action: "Pause", keys: "P or Esc" },
  { action: "Start, or start again", keys: "Space" },
];

export default function PlayTragicTraffic() {
  requireRoute("/play");

  return (
    <GamePage
      game={<TragicTraffic />}
      controls={controls}
      title="How it differs from the original"
      project="/work/tragic-traffic"
    >
      <p>
        The first Tragic Traffic was a p5.js sketch seen from above. The rules are the same: a red
        sports car, blue trucks, stretches of orange cones, and five speed levels.
      </p>
      <p>
        This version is in 3D. The car, the road, the weather, the music and every sound are made by
        code while you play, so there are no models or recordings to download. The original camera
        is still in the menu.
      </p>
    </GamePage>
  );
}
