// Turns an uploaded photo into a small, safe profile picture.
// sharp re-draws it from scratch: anything that isn't a real image fails, and hidden photo data
// (GPS location, camera details) is dropped because metadata is never copied to the output.
import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // phones already shrink it; this is a safety limit

export async function makeAvatar(input: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(input, { limitInputPixels: 50_000_000 }) // refuse giant "pixel bomb" images
      .rotate() //                     stand the photo up the way the phone took it, then forget the rotation tag
      .resize(256, 256, { fit: "cover", position: "attention" }) // square, centred on the interesting part (usually the face)
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return null; // not an image, or a broken one
  }
}
