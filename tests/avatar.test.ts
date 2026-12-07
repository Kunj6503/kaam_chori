// Tests for profile picture processing. Run with: npm test
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { makeAvatar } from "../lib/avatar-image";

// A fake "phone photo": 800×600, with camera + GPS data hidden inside, like a real one
async function phonePhoto(orientation?: number) {
  return sharp({ create: { width: 800, height: 600, channels: 3, background: "#d8692a" } })
    .jpeg()
    .withMetadata({
      orientation,
      exif: { IFD0: { Make: "TestPhone", Model: "X" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "43/1 39/1 0/1" } },
    })
    .toBuffer();
}

describe("profile pictures", () => {
  it("become a small 256×256 WebP square", async () => {
    const out = await makeAvatar(await phonePhoto());
    const meta = await sharp(out!).metadata();
    expect(meta.format).toBe("webp");
    expect([meta.width, meta.height]).toEqual([256, 256]);
  });

  it("lose hidden photo data like GPS location", async () => {
    const input = await phonePhoto();
    expect((await sharp(input).metadata()).exif).toBeDefined(); // it was there going in
    const meta = await sharp((await makeAvatar(input))!).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("refuse files that aren't images", async () => {
    expect(await makeAvatar(Buffer.from("<script>alert(1)</script>"))).toBeNull();
    expect(await makeAvatar(Buffer.alloc(0))).toBeNull();
  });

  it("stand sideways phone photos upright", async () => {
    // orientation 6 = the phone was held sideways; the output must have no rotation tag left
    const meta = await sharp((await makeAvatar(await phonePhoto(6)))!).metadata();
    expect(meta.orientation).toBeUndefined();
  });
});
