// The tutor's drawings (a graph from plot_function, a molecule, a diagram)
// arrive as base64 PNG or sanitised SVG inside the message, with no size:
// the API's image part carries only mime, data and alt. The website's <img>
// takes the picture's own shape for free; a phone's image or SVG view needs
// it given, and the old fixed 4:3 box squashed tall molecules and left
// bands round wide graphs. Both formats say their size in their first
// bytes, so it is read from there: no fetch, no decode of the whole picture.

/** The SVG text inside a base64 data part, for react-native-svg. */
export function svgFromBase64(data: string): string {
  try {
    // atob gives Latin-1 bytes; escape + decodeURIComponent turns UTF-8
    // labels (a degree sign, a Greek letter) back into characters.
    return decodeURIComponent(escape(atob(data)));
  } catch {
    return "";
  }
}

/** Width over height of a PNG, from its IHDR chunk; null if it is not a PNG. */
export function pngRatio(data: string): number | null {
  // The 8-byte signature, the chunk length and "IHDR", then width and
  // height as big-endian 32-bit numbers: 24 bytes, which are the first 32
  // base64 characters. Only those are decoded, however big the picture.
  let head: string;
  try {
    head = atob(data.slice(0, 32));
  } catch {
    return null;
  }
  if (head.length < 24 || head.slice(1, 4) !== "PNG" || head.slice(12, 16) !== "IHDR") return null;
  const u32 = (i: number) =>
    ((head.charCodeAt(i) << 24) >>> 0) + (head.charCodeAt(i + 1) << 16) + (head.charCodeAt(i + 2) << 8) + head.charCodeAt(i + 3);
  const w = u32(16);
  const h = u32(20);
  return w > 0 && h > 0 ? w / h : null;
}

/** Width over height of an SVG, from its viewBox or else its width and height. */
export function svgRatio(xml: string): number | null {
  // Only the root element's own attributes: a viewBox further down belongs
  // to a marker or a nested picture.
  const root = /<svg\b[^>]*>/i.exec(xml)?.[0];
  if (!root) return null;
  const vb = /\bviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)\s*["']/i.exec(root);
  if (vb) {
    const r = Number(vb[1]) / Number(vb[2]);
    if (Number.isFinite(r) && r > 0) return r;
  }
  // width="420" or width="420px"; a percentage says nothing about shape.
  const w = /\bwidth\s*=\s*["']\s*([\d.]+)(px)?\s*["']/i.exec(root);
  const h = /\bheight\s*=\s*["']\s*([\d.]+)(px)?\s*["']/i.exec(root);
  if (w && h) {
    const r = Number(w[1]) / Number(h[1]);
    if (Number.isFinite(r) && r > 0) return r;
  }
  return null;
}

/**
 * The shape to draw a tutor's picture at: its own, kept between a tall
 * portrait (1:2) and a wide strip (3:1) so a strange picture cannot make
 * the chat a sliver or a page long; 4:3 (matplotlib's own default) when the
 * picture does not say.
 */
export function figureRatio(mime: string | undefined, data: string, xml?: string): number {
  const own = mime === "image/png" ? pngRatio(data) : mime === "image/svg+xml" ? svgRatio(xml ?? svgFromBase64(data)) : null;
  return own ? Math.min(3, Math.max(0.5, own)) : 4 / 3;
}
