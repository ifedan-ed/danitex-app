// A formula as a run of a selectable paragraph (components/ReadingText.tsx,
// ReadingParagraph): the very drawing components/Formula.tsx shows (MathJax's
// SVG from lib/math/tex.ts, the same size from EX_PER_EM, on the same
// baseline), made into drawing ops for the native text view once per
// formula (modules/rich-text, svgPicture), with its text form for Copy and
// for screen readers (features/shared/plainMath).
//
// A formula MathJax cannot read, or whose drawing the native view cannot
// take, shows its TeX in the code style, as Formula does: never a blank.
import type { TextStyle } from "react-native";

import { svgPicture, type Drawing, type RichRun } from "../../../modules/rich-text";
import { copyTeX, plainTeX } from "@/features/shared/plainMath";
import { drawTex, EX_PER_EM } from "@/lib/math/tex";

/** Each formula's drawing ops, or why it has none; kept as long as tex.ts
 * keeps its SVG (the same bound), so a lesson scrolled back up or an option
 * met again costs nothing. */
const drawings = new Map<string, Drawing | Error>();
const KEEP = 400;

function drawingOf(tex: string, xml: string): Drawing | Error {
  const hit = drawings.get(tex);
  if (hit) return hit;
  let out: Drawing | Error;
  try {
    out = svgPicture(xml);
  } catch (e) {
    out = e instanceof Error ? e : new Error(String(e));
  }
  if (drawings.size >= KEEP) drawings.delete(drawings.keys().next().value as string);
  drawings.set(tex, out);
  return out;
}

/** An inline formula at the size of the words around it (`size`, before
 * the phone's text size setting: the view scales words and pictures
 * alike). `code` is the style a formula that cannot be drawn is shown in. */
export function formulaRun(tex: string, size: number, code: TextStyle): RichRun {
  const d = drawTex(tex, false);
  const drawing = d.xml && !d.error ? drawingOf(tex, d.xml) : null;
  if (!drawing || drawing instanceof Error) {
    return {
      text: tex, monospace: true, fontSize: size * 0.9,
      color: code.color, backgroundColor: code.backgroundColor,
    };
  }
  const ex = size * EX_PER_EM;
  return {
    picture: {
      // One id per formula: the native caches key on it.
      id: `I${tex}`,
      drawing,
      width: d.width * ex,
      height: d.height * ex,
      // MathJax's valign is how far the formula reaches below the
      // baseline, in ex, negative (Formula's paddingBottom).
      descent: Math.max(0, -d.valign * ex),
    },
    // Copy's form takes a calculator's "-" and puts an aligned working's
    // rows on lines; the spoken form keeps the true minus sign.
    copyText: copyTeX(tex),
    spokenText: plainTeX(tex),
  };
}
