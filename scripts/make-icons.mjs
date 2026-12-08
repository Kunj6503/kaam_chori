// Turns the logo picture (assets/logo.jpg) into every size the phone and browser need.
// Run with:  npm run icons   (after replacing assets/logo.jpg with a new square picture)
//   public/icon-192.png, public/icon-512.png → installed app (Android/Chrome), notifications
//   app/apple-icon.png (180)                 → iPhone Home Screen
//   app/favicon.ico (16, 32, 48)             → browser tab (close-up of the face)
//   public/brand-mark.png                    → logo on the sign-in screen
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const SOURCE = "assets/logo.jpg";

// The part of the picture used for the tiny tab icon, as fractions of its width.
// Change these if a new logo has its face somewhere else.
const FACE = { left: 0.215, top: 0.3, size: 0.39 };

const { width } = await sharp(SOURCE).metadata();
const part = (fraction) => Math.round(width * fraction);

// The phone rounds app icons itself, so these stay square
const full = (size) => sharp(SOURCE).resize(size, size).ensureAlpha().png().toBuffer();
const face = (size) =>
  sharp(SOURCE)
    .extract({ left: part(FACE.left), top: part(FACE.top), width: part(FACE.size), height: part(FACE.size) })
    .resize(size, size)
    .ensureAlpha()
    .png()
    .toBuffer();

writeFileSync("public/icon-512.png", await full(512));
writeFileSync("public/icon-192.png", await full(192));
writeFileSync("app/apple-icon.png", await full(180));

// Sign-in screen: iPhone-like rounded square (216 = 72px shown, sharp on 3x screens)
const corners = Buffer.from(`<svg width="216" height="216"><rect width="216" height="216" rx="49"/></svg>`);
writeFileSync(
  "public/brand-mark.png",
  await sharp(await full(216)).composite([{ input: corners, blend: "dest-in" }]).png().toBuffer(),
);

// favicon.ico: a small header + PNG images inside (all browsers accept PNG in .ico)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(face));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(size, e);
  header.writeUInt8(size, e + 1);
  header.writeUInt16LE(1, e + 4); //  colour planes
  header.writeUInt16LE(32, e + 6); // bits per pixel
  header.writeUInt32LE(images[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
writeFileSync("app/favicon.ico", Buffer.concat([header, ...images]));

console.log("Icons saved: icon-512, icon-192, apple-icon, favicon.ico, brand-mark.png");
