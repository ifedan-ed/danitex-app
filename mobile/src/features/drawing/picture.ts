// The picture sent with a drawing: react-native-svg draws the page into a
// PNG on the phone itself (Svg's toDataURL), so the server only stores it.
// A line drawing on squared paper at the page's 1024 by 768 is tens of
// kilobytes; a very dense one that comes out over the server's limit is
// drawn again smaller rather than refused.
import type Svg from "react-native-svg";

import { LIMITS } from "./model";

/** The bytes a base64 string stands for. */
export function base64Bytes(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

// The page, then three quarters, then half: each a quarter or more fewer
// pixels, and still readable to a marker at half.
const SCALES = [1, 0.75, 0.5];

type Shot = (width: number, height: number) => Promise<string>;

/** Draws until the picture fits the limit, and answers it in base64, or
 * null when even the smallest is too big (a drawing nobody could make on
 * the pad's limits, kept as a guard). */
export async function fitPicture(shot: Shot, w: number, h: number): Promise<string | null> {
  // A grown sheet (graph paper at a stem's scale) is drawn whole, fitted to
  // the longest side the server takes.
  const fit = Math.min(1, LIMITS.pictureSide / Math.max(w, h));
  for (const s of SCALES) {
    const b64 = await shot(Math.round(w * s * fit), Math.round(h * s * fit));
    if (base64Bytes(b64) <= LIMITS.imageBytes) return b64;
  }
  return null;
}

/** The PNG of the Svg the pad shows, at the page's own size. */
export function pictureOf(svg: Svg | null, w: number, h: number): Promise<string | null> {
  if (!svg) return Promise.resolve(null);
  return fitPicture((width, height) => new Promise<string>((resolve) => {
    svg.toDataURL((data: string) => resolve(data), { width, height });
  }), w, h);
}
