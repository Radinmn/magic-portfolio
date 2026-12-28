import { type Result, eras, questions } from "./data";

const WIDTH = 1200;
const HEIGHT = 1600;

/** Draws a poster only this visitor could get: one ring per question, shaped by the answer they gave. */
export function drawPoster(
  result: Result,
  answers: number[],
  fonts: { era: string; text: string },
) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the poster.");
  const [best] = result.matches;

  ctx.fillStyle = "#07070d";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = ctx.createRadialGradient(600, 610, 40, 600, 610, 900);
  glow.addColorStop(0, `${result.hue}88`);
  glow.addColorStop(0.5, `${best.era.colors[0]}26`);
  glow.addColorStop(1, "#07070d00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.globalCompositeOperation = "lighter";
  answers.forEach((answer, index) => {
    const { color, value } = questions[index].options[answer];
    const radius = 150 + index * 40;
    const waves = 3 + index * 2;
    const height = 5 + Math.abs(value) * 25;
    for (let line = 0; line < 9; line++) {
      ctx.beginPath();
      for (let step = 0; step <= 540; step++) {
        const angle = (step / 540) * Math.PI * 2;
        const bend =
          Math.sin(angle * waves + line * 0.17 * (value || 0.3)) * height * (1 - line * 0.07);
        const extra = value < 0 ? Math.sin(angle * 2 + index) * height * 0.5 : 0;
        const r = radius + bend + extra + (line - 4) * 1.6;
        const [x, y] = [600 + Math.cos(angle) * r, 610 + Math.sin(angle) * r];
        if (step) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  });
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  ctx.font = `210px ${fonts.era}`;
  const width = ctx.measureText(best.era.name).width;
  ctx.font = `${Math.min(210, (210 * 900) / width)}px ${fonts.era}`;
  ctx.shadowColor = "#07070d";
  ctx.shadowBlur = 50;
  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  for (let pass = 0; pass < 3; pass++) ctx.fillText(best.era.name, 600, 615);
  ctx.shadowBlur = 0;

  ctx.textBaseline = "alphabetic";
  ctx.font = `64px ${fonts.text}`;
  ctx.fillText("Harmonic Hue", 600, 1255);
  ctx.font = `30px ${fonts.text}`;
  ctx.fillStyle = "#c9cbdc";
  ctx.fillText(`My music comes from the ${best.era.name}`, 600, 1310);

  const swatch = 120;
  eras.forEach((era, index) => {
    const match = result.matches.find((item) => item.era === era);
    const x = 600 + (index - 3) * (swatch + 16);
    const tall = 14 + ((match?.percent ?? 0) / 100) * 90;
    ctx.fillStyle = era === best.era ? result.hue : "#ffffff30";
    ctx.fillRect(x - swatch / 2, 1470 - tall, swatch, tall);
    ctx.fillStyle = "#c9cbdc";
    ctx.font = `24px ${fonts.text}`;
    ctx.fillText(era.name, x, 1508);
  });
  return canvas;
}

export function save(content: Blob, name: string) {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function savePoster(
  result: Result,
  answers: number[],
  fonts: { era: string; text: string },
) {
  drawPoster(result, answers, fonts).toBlob((blob) => {
    if (blob) save(blob, `harmonic-hue-${result.matches[0].era.name}.png`);
  }, "image/png");
}

export function saveSongs() {
  const text = eras
    .map((era) =>
      [
        `${era.name}:`,
        ...era.songs.map((song, index) => `${index + 1}. ${song.title} by ${song.artist}`),
      ].join("\r\n"),
    )
    .join("\r\n\r\n");
  save(
    new Blob([`Songs by decade, from Harmonic Hue\r\n\r\n${text}\r\n`], { type: "text/plain" }),
    "harmonic-hue-songs.txt",
  );
}
