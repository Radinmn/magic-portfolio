import { GamePage } from "@/components/games/GamePage";
import { HarmonicHue } from "@/components/games/harmonic-hue/HarmonicHue";
import { pageMetadata } from "@/utils/metadata";
import { requireRoute } from "@/utils/requireRoute";

export const metadata = pageMetadata({
  title: "Play Harmonic Hue",
  description:
    "Listen to nine sets of original tracks and find out which decade your taste is from.",
  path: "/play/harmonic-hue",
  image: "/images/projects/harmonic-hue/cover.jpg",
});

const controls = [
  { action: "Hear an answer", keys: "Point at it, or press its number" },
  { action: "Choose it", keys: "Click, or press its number again" },
  { action: "Look through answers", keys: "Left and right arrows, then Enter" },
  { action: "Go back", keys: "Backspace" },
  { action: "Push the particles", keys: "Move the mouse through them" },
];

export default function PlayHarmonicHue() {
  requireRoute("/play");

  return (
    <GamePage
      game={<HarmonicHue />}
      controls={controls}
      title="How it differs from the original"
      project="/work/harmonichue"
    >
      <p>
        The nine questions and the music are from the p5.js version we made at York University.
        Everything you see is new: each picture is made of 42,000 points that move to the track
        that's playing.
      </p>
      <p>
        The result is new too. Your answers are compared with a rough sound profile of each decade,
        so treat it as fun and not as science.
      </p>
    </GamePage>
  );
}
