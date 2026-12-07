// Draws the app logo once and saves every size the phone and browser need.
// Run with:  npm run icons   (after changing the drawing below)
//   public/icon-192.png, public/icon-512.png → installed app (Android/Chrome), notifications
//   app/apple-icon.png (180)                 → iPhone Home Screen
//   app/favicon.ico (16, 32, 48)             → browser tab
//   public/brand-mark.svg                    → logo on the sign-in screen
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const BG_TOP = "#F29452"; //    warm orange, matches the app's accent (#d8692a)
const BG_BOTTOM = "#C9561C";
const HOUSE = "#FFF8EE"; //     cream, like the app's background
const DOOR = "#D8692A"; //      the accent
const SPARKLE = "#FFE3A8"; //   the app's sunny yellow

// A 4-point sparkle with curved sides
const sparkle = (cx, cy, r) =>
  `M${cx} ${cy - r}Q${cx} ${cy} ${cx + r} ${cy}Q${cx} ${cy} ${cx} ${cy + r}Q${cx} ${cy} ${cx - r} ${cy}Q${cx} ${cy} ${cx} ${cy - r}Z`;

// rounded = corner radius of the square (0 for app icons: the phone rounds them itself)
function logo(rounded) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="House Cleaning">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
      <stop stop-color="${BG_TOP}"/>
      <stop offset="1" stop-color="${BG_BOTTOM}"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="${rounded}" fill="url(#bg)"/>
  <!-- House: one solid shape; the thick round stroke softens every corner -->
  <path d="M256 130 384 236V384H128V236Z" fill="${HOUSE}" stroke="${HOUSE}" stroke-width="40" stroke-linejoin="round"/>
  <!-- Arched door -->
  <path d="M222 404V326a34 34 0 0 1 68 0V404Z" fill="${DOOR}"/>
  <!-- Sparkles: it's clean -->
  <path d="${sparkle(394, 118, 46)}" fill="${SPARKLE}"/>
  <path d="${sparkle(444, 196, 20)}" fill="${SPARKLE}"/>
  <circle cx="338" cy="84" r="9" fill="${SPARKLE}"/>
</svg>
`;
}

const square = Buffer.from(logo(0));
const png = (size) => sharp(square, { density: 300 }).resize(size, size).png().toBuffer();

writeFileSync("public/icon-512.png", await png(512));
writeFileSync("public/icon-192.png", await png(192));
writeFileSync("app/apple-icon.png", await png(180));
writeFileSync("public/brand-mark.svg", logo(116)); // iPhone-like rounded square for the sign-in screen

// favicon.ico: a small header + PNG images inside (all browsers accept PNG in .ico)
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(png));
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

console.log("Icons saved: icon-512, icon-192, apple-icon, favicon.ico, brand-mark.svg");
