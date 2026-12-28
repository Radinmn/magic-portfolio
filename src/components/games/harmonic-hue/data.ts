import type { ShapeName } from "./shapes";

export type SoundName =
  | "very-slow"
  | "slow"
  | "fast"
  | "very-fast"
  | "danceable"
  | "not-danceable"
  | "high-energy"
  | "low-energy"
  | "loudness"
  | "acoustic"
  | "electronic"
  | "instrumental"
  | "vocal"
  | "positive"
  | "negative"
  | "complex"
  | "simple"
  | "irregular"
  | "steady";

export type Option = {
  label: string;
  /** Where this answer sits on the question's scale, from -1 to 1 */
  value: number;
  shape: ShapeName;
  color: string;
  sound?: SoundName;
  /** How loud the track plays, from 0 to 1 */
  volume?: number;
};

export type Question = {
  /** The musical element, as the results list it */
  name: string;
  text: string;
  /** What the particles show before you point at an answer */
  shape: ShapeName;
  options: Option[];
};

const NEUTRAL = "#8d93a8";

/** The nine questions of the original, with its own tracks behind the answers. */
export const questions: Question[] = [
  {
    name: "Tempo",
    text: "What tempo do you prefer?",
    shape: "clock",
    options: [
      {
        label: "Very slow",
        value: -1,
        shape: "clockVerySlow",
        color: "#5b6bff",
        sound: "very-slow",
      },
      { label: "Slow", value: -0.5, shape: "clockSlow", color: "#3fa0ff", sound: "slow" },
      { label: "Neutral", value: 0, shape: "clock", color: NEUTRAL },
      { label: "Fast", value: 0.5, shape: "clockFast", color: "#ff7a45", sound: "fast" },
      {
        label: "Very fast",
        value: 1,
        shape: "clockVeryFast",
        color: "#ff3d5e",
        sound: "very-fast",
      },
    ],
  },
  {
    name: "Danceability",
    text: "Do you enjoy danceable music?",
    shape: "record",
    options: [
      { label: "Danceable", value: 1, shape: "disco", color: "#ff4fc3", sound: "danceable" },
      { label: "Neutral", value: 0, shape: "record", color: NEUTRAL },
      {
        label: "Not danceable",
        value: -1,
        shape: "galaxy",
        color: "#7f6bff",
        sound: "not-danceable",
      },
    ],
  },
  {
    name: "Energy",
    text: "Do you prefer high or low energy?",
    shape: "orb",
    options: [
      { label: "High energy", value: 1, shape: "burst", color: "#ffb02e", sound: "high-energy" },
      { label: "Neutral", value: 0, shape: "orb", color: NEUTRAL },
      { label: "Low energy", value: -1, shape: "moon", color: "#58b8d8", sound: "low-energy" },
    ],
  },
  {
    name: "Loudness",
    text: "Do you prefer loud or quiet music?",
    shape: "speaker",
    options: [
      {
        label: "Very quiet",
        value: -1,
        shape: "speakerVeryQuiet",
        color: "#4a7dff",
        sound: "loudness",
        volume: 0.05,
      },
      {
        label: "Quiet",
        value: -0.5,
        shape: "speakerQuiet",
        color: "#35c2c9",
        sound: "loudness",
        volume: 0.18,
      },
      {
        label: "Neutral",
        value: 0,
        shape: "speaker",
        color: NEUTRAL,
        sound: "loudness",
        volume: 0.4,
      },
      {
        label: "Loud",
        value: 0.5,
        shape: "speakerLoud",
        color: "#ff9a3c",
        sound: "loudness",
        volume: 0.7,
      },
      {
        label: "Very loud",
        value: 1,
        shape: "speakerVeryLoud",
        color: "#ff3b30",
        sound: "loudness",
        volume: 1,
      },
    ],
  },
  {
    name: "Sound",
    text: "Do you prefer acoustic or electronic sounds?",
    shape: "wave",
    options: [
      { label: "Acoustic", value: 1, shape: "guitar", color: "#e39a4b", sound: "acoustic" },
      { label: "Neutral", value: 0, shape: "wave", color: NEUTRAL },
      { label: "Electronic", value: -1, shape: "equalizer", color: "#2fe6c8", sound: "electronic" },
    ],
  },
  {
    name: "Voices",
    text: "Do you prefer instrumentals or vocals?",
    shape: "notes",
    options: [
      { label: "Instrumental", value: 1, shape: "piano", color: "#7fb2ff", sound: "instrumental" },
      { label: "Neutral", value: 0, shape: "notes", color: NEUTRAL },
      { label: "Vocals", value: -1, shape: "microphone", color: "#ff6f91", sound: "vocal" },
    ],
  },
  {
    name: "Lyrics",
    text: "Do you prefer positive or negative lyrics?",
    shape: "speech",
    options: [
      { label: "Positive", value: 1, shape: "heart", color: "#ff5f8a", sound: "positive" },
      { label: "Neutral", value: 0, shape: "speech", color: NEUTRAL },
      { label: "Negative", value: -1, shape: "rain", color: "#5f86c9", sound: "negative" },
    ],
  },
  {
    name: "Chords",
    text: "Do you prefer complex or simple chords?",
    shape: "chordRing",
    options: [
      { label: "Complex", value: 1, shape: "chordComplex", color: "#c06bff", sound: "complex" },
      { label: "Neutral", value: 0, shape: "chordRing", color: NEUTRAL },
      { label: "Simple", value: -1, shape: "chordSimple", color: "#7ee081", sound: "simple" },
    ],
  },
  {
    name: "Beat",
    text: "Do you prefer irregular or steady beats?",
    shape: "metronome",
    options: [
      {
        label: "Irregular",
        value: 1,
        shape: "beatIrregular",
        color: "#ff8a3d",
        sound: "irregular",
      },
      { label: "Neutral", value: 0, shape: "metronome", color: NEUTRAL },
      { label: "Steady", value: -1, shape: "beatSteady", color: "#4fd1ff", sound: "steady" },
    ],
  },
];

export type EraName = "1960s" | "1970s" | "1980s" | "1990s" | "2000s" | "2010s" | "2020s";

export type Era = {
  name: EraName;
  /** One value per question, on the same -1 to 1 scales as the answers */
  profile: number[];
  line: string;
  colors: [string, string, string];
  songs: { title: string; artist: string }[];
};

export const eras: Era[] = [
  {
    name: "1960s",
    profile: [0.1, -0.3, -0.3, -0.8, 0.9, 0.1, 0.7, 0.1, -0.3],
    line: "Warm, acoustic and hopeful. You like real rooms and real strings.",
    colors: ["#ffb454", "#ff7d5c", "#ffe3a8"],
    songs: [
      { title: "He'll Have to Go", artist: "Jim Reeves" },
      { title: "Theme from A Summer Place", artist: "Percy Faith" },
      { title: "It's Now or Never", artist: "Elvis Presley" },
      { title: "I'm Sorry", artist: "Brenda Lee" },
    ],
  },
  {
    name: "1970s",
    profile: [0, 0.2, 0.1, -0.4, 0.6, 0.6, 0.5, 0.9, 0.4],
    line: "Rich chords and long solos. You listen for the musicianship.",
    colors: ["#33c08d", "#f2a33a", "#d9f7c5"],
    songs: [
      { title: "Raindrops Keep Fallin' on My Head", artist: "B.J. Thomas" },
      { title: "Let It Be", artist: "The Beatles" },
      { title: "Close to You", artist: "The Carpenters" },
      { title: "I Want You Back", artist: "The Jackson 5" },
    ],
  },
  {
    name: "1980s",
    profile: [0.6, 0.4, 0.6, 0, -0.7, 0.3, 0.8, 0.2, -0.8],
    line: "Bright synths over a steady drum machine. You want it upbeat.",
    colors: ["#ff3f81", "#38c6ff", "#ffd1f3"],
    songs: [
      { title: "Do That to Me One More Time", artist: "Captain & Tennille" },
      { title: "Call Me", artist: "Blondie" },
      { title: "Upside Down", artist: "Diana Ross" },
      { title: "Another Brick in the Wall, Part II", artist: "Pink Floyd" },
    ],
  },
  {
    name: "1990s",
    profile: [-0.2, -0.2, 0.5, 0.4, 0.3, -0.2, -0.7, 0.2, 0.6],
    line: "Loud guitars, loose beats and honest lyrics. You don't need it pretty.",
    colors: ["#5aa2e0", "#c7e04a", "#dfe9ff"],
    songs: [
      { title: "Hold On", artist: "Wilson Phillips" },
      { title: "It Must Have Been Love", artist: "Roxette" },
      { title: "Poison", artist: "Bell Biv DeVoe" },
      { title: "Nothing Compares 2 U", artist: "Sinéad O'Connor" },
    ],
  },
  {
    name: "2000s",
    profile: [0.4, 0.3, 0.8, 1, -0.1, -0.6, 0, -0.3, -0.2],
    line: "Big vocals, bigger volume. You want the chorus to hit hard.",
    colors: ["#ff4a3d", "#b9c6d8", "#ffffff"],
    songs: [
      { title: "Breathe", artist: "Faith Hill" },
      { title: "I Wanna Know", artist: "Joe" },
      { title: "Smooth", artist: "Santana featuring Rob Thomas" },
      { title: "Everything You Want", artist: "Vertical Horizon" },
    ],
  },
  {
    name: "2010s",
    profile: [0.5, 0.9, 0.5, 0.6, -0.8, -0.2, 0.3, -0.8, -0.6],
    line: "Four on the floor and made to move to. You build playlists for parties.",
    colors: ["#ff62d2", "#7c5cff", "#ffe066"],
    songs: [
      { title: "Need You Now", artist: "Lady Antebellum" },
      { title: "Hey, Soul Sister", artist: "Train" },
      { title: "Tik Tok", artist: "Kesha" },
      { title: "Airplanes", artist: "B.o.B featuring Hayley Williams" },
    ],
  },
  {
    name: "2020s",
    profile: [-0.5, 0.6, -0.5, 0.1, -0.4, -0.7, -0.5, -0.4, 0.3],
    line: "Close vocals, slow grooves and a bit of melancholy. You wear headphones.",
    colors: ["#a78bff", "#3de0b8", "#f5c6ff"],
    songs: [
      { title: "Blinding Lights", artist: "The Weeknd" },
      { title: "Drivers License", artist: "Olivia Rodrigo" },
      { title: "As It Was", artist: "Harry Styles" },
      { title: "Levitating", artist: "Dua Lipa" },
    ],
  },
];

export type Match = { era: Era; percent: number };

export type Result = {
  matches: Match[];
  /** The visitor's own colour, mixed from their nine answers */
  hue: string;
  /** True when every answer was neutral, so no decade really won */
  undecided: boolean;
};

function mixColors(answers: number[]) {
  let red = 0;
  let green = 0;
  let blue = 0;
  let total = 0;
  answers.forEach((answer, index) => {
    const { color, value } = questions[index].options[answer];
    const weight = 0.08 + Math.abs(value);
    const number = Number.parseInt(color.slice(1), 16);
    red += ((number >> 16) & 255) ** 2 * weight;
    green += ((number >> 8) & 255) ** 2 * weight;
    blue += (number & 255) ** 2 * weight;
    total += weight;
  });
  const channels = [red, green, blue].map((sum) => Math.sqrt(sum / total));
  // Mixing pulls colours towards grey, so push the result back out to a clear hue.
  const middle = (Math.max(...channels) + Math.min(...channels)) / 2;
  const spread = Math.max(...channels) - Math.min(...channels);
  const boost = Math.min(3.2, 170 / Math.max(spread, 12));
  return `#${channels
    .map((channel) => Math.round(Math.min(255, Math.max(36, 150 + (channel - middle) * boost))))
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Compares the answers with each decade's sound profile. Takes the chosen option per question. */
export function getResult(answers: number[]): Result {
  const values = answers.map((answer, index) => questions[index].options[answer].value);
  const size = Math.hypot(...values) || 1;
  const scores = eras.map((era) => {
    const overlap = values.reduce((sum, value, index) => sum + value * era.profile[index], 0);
    return { era, score: overlap / Math.hypot(...era.profile) / size };
  });

  return {
    matches: scores
      .map(({ era, score }) => ({ era, percent: Math.round(50 + score * 49) }))
      .sort((a, b) => b.percent - a.percent),
    hue: mixColors(answers),
    undecided: values.every((value) => value === 0),
  };
}
