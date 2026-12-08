// Cuts the four mascot poses out of assets/poses.jpg and removes the orange background.
// Run with:  npm run mascot   → public/mascot/happy.png, peek.png, sleep.png, panic.png
import { mkdirSync } from "node:fs";
import sharp from "sharp";

// Where each pose sits in the sheet, as fractions: [left, top, right, bottom]
const POSES = {
  happy: [0.02, 0.03, 0.52, 0.5],
  peek: [0.53, 0.15, 0.97, 0.45],
  sleep: [0.04, 0.54, 0.5, 0.97],
  panic: [0.57, 0.5, 0.92, 0.97],
};
const OUTLINE = [45, 30, 20]; // the dark line around the mascot
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const { data, info } = await sharp("assets/poses.jpg").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height } = info;
const bg = [data[0], data[1], data[2]];
const pixel = (i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];

// 1. Everything close to the background colour is background
const isBg = new Uint8Array(width * height);
for (let i = 0; i < isBg.length; i++) isBg[i] = distance(pixel(i), bg) < 45 ? 1 : 0;

// 2. Make it see-through, and smooth the 2px edge where orange blends into the outline
const out = Buffer.from(data);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (isBg[i]) {
      out[i * 4 + 3] = 0;
      continue;
    }
    let edge = false;
    for (let dy = -2; dy <= 2 && !edge; dy++)
      for (let dx = -2; dx <= 2 && !edge; dx++) edge = isBg[(y + dy) * width + x + dx] === 1;
    if (!edge) continue;
    const alpha = distance(pixel(i), bg) / distance(OUTLINE, bg);
    if (alpha >= 1) continue;
    out.set(OUTLINE, i * 4);
    out[i * 4 + 3] = Math.round(alpha * 255);
  }
}

mkdirSync("public/mascot", { recursive: true });
const sheet = { raw: { width, height, channels: 4 } };
for (const [name, [l, t, r, b]] of Object.entries(POSES)) {
  const box = {
    left: Math.round(l * width),
    top: Math.round(t * height),
    width: Math.round((r - l) * width),
    height: Math.round((b - t) * height),
  };
  const cut = await sharp(out, sheet).extract(box).png().toBuffer();
  await sharp(cut).trim().resize(480, 480, { fit: "inside" }).png().toFile(`public/mascot/${name}.png`);
}
console.log("Mascot saved: public/mascot/happy, peek, sleep, panic");
