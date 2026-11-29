// One formula drawn natively: MathJax's SVG (lib/math/tex.ts) at the size of
// the words around it, sitting on their baseline. Shared by MathText's
// marked library text and the Markdown renderer (components/Markdown.tsx).
import { useEffect, useRef, useState } from "react";
import { Platform, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { plainTeX } from "@/features/shared/plainMath";
import { drawTex, EX_PER_EM } from "@/lib/math/tex";
import { makeStyles } from "@/lib/theme";

/** One formula, at the size of the words around it. A formula MathJax
 * cannot read shows its TeX in a muted box, as the website does, never blank.
 *
 * Its baseline is where a flex row aligned on `baseline` (MathText's and
 * Markdown's lines of words and formulas) puts the words' baseline: the
 * box's only in-flow child is the part above the baseline, `ascent` high,
 * and Yoga (and the web build's CSS) take a box's baseline from its first
 * child, whose own is its bottom edge, since the SVG in it is placed
 * absolutely and takes no part (in flow, the browser took the SVG's own
 * bottom as the baseline and sat every formula above its words). What
 * hangs below (a fraction's denominator) is the padding under it, drawn by
 * the SVG overflowing its box. Lining formulas up by guesswork, as
 * before, put the words of a line with a tall fraction at the line's top,
 * above the formula's baseline: "log" sat below the text and a full stop
 * after a fraction floated. */
export function Formula({ tex, display = false, size, colour }: { tex: string; display?: boolean; size: number; colour: string }) {
  const codeStyle = useCodeStyle();
  // The words beside it grow with the phone's text size and so does the
  // formula: drawn at a fixed size, maths stayed small at 200% (Android
  // cloud test, 2026-11-21).
  const { fontScale } = useWindowDimensions();
  const d = drawTex(tex, display);
  if (!d.xml || d.error) return <Text style={[codeStyle.code, { fontSize: size * 0.9 }]}>{tex}</Text>;
  const ex = size * fontScale * EX_PER_EM;
  const w = d.width * ex;
  const h = d.height * ex;
  // MathJax says how far below the baseline the formula reaches (valign,
  // in ex, negative).
  const below = Math.max(0, -d.valign * ex);
  const ascent = h - below;
  return (
    // Read aloud as words and symbols ("Q = mc Δθ"), never the TeX source.
    <View style={{ paddingBottom: below }} accessibilityLabel={plainTeX(tex)} accessible testID="formula">
      <View style={{ width: w, height: ascent, overflow: "visible" }}>
        {/* Overflow visible, as MathJax's own stylesheet sets for its SVGs:
            a glyph that reaches the box's very edge (the 6 of a small 2/6
            in an exam option) was cut off along it in the web build. */}
        <SvgXml xml={d.xml} width={w} height={h} color={colour} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }} />
      </View>
    </View>
  );
}

/** A display formula that is only a little wider than its row is drawn
 * smaller to fit it, down to this share of its size; one wider still
 * scrolls sideways at full size, since shrinking it more would make it
 * hard to read. A bar notation line in the logarithms lesson was 380
 * points in a 370-point row: it scrolled by ten points, which a finger
 * barely notices, and read as cut off ("−2 + 0.558"). */
export const FIT_LEAST = 0.8;

/** The size a display formula `natural` points wide is drawn at in a row
 * `row` points wide, as a share of its own: 1, or less to fit. Pure. */
export function displayFit(natural: number, row: number): number {
  if (!(row > 0) || !(natural > row)) return 1;
  const share = row / natural;
  return share >= FIT_LEAST ? share : 1;
}

/** Display maths on a line of its own, centred. A formula wider than the
 * phone (a long word equation in a lesson) scrolls sideways inside its own
 * row and never runs off the screen: the one way every reader draws it
 * (Markdown's lessons and help articles, MathText's marked library
 * chapters, which drew it in a plain View and cut it off). One only a
 * little too wide is drawn a little smaller to fit instead (displayFit).
 * Phones hide a
 * scroll bar until it is touched, so when the formula really is wider than
 * its row the bar is shown, flashed once when it first appears (iOS) and
 * kept on screen (Android), as the hint that there is more; a formula that
 * fits shows nothing new. */
export function DisplayFormula({ tex, size, colour }: { tex: string; size: number; colour: string }) {
  const codeStyle = useCodeStyle();
  const scroller = useRef<ScrollView>(null);
  const [row, setRow] = useState(0);
  const [content, setContent] = useState(0);
  // A point's slack: rounding is not overflow.
  const wide = row > 0 && content > row + 1;
  // Slightly too wide: drawn a little smaller instead (displayFit). The
  // row is measured before this matters; the first frame is at full size.
  const { fontScale } = useWindowDimensions();
  const fit = displayFit(drawTex(tex, true).width * size * fontScale * EX_PER_EM, row - 1);
  useEffect(() => {
    if (wide) scroller.current?.flashScrollIndicators();
  }, [wide]);
  return (
    <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={wide} persistentScrollbar={wide}
      onLayout={(e) => setRow(e.nativeEvent.layout.width)} onContentSizeChange={(w) => setContent(w)}
      contentContainerStyle={codeStyle.display} testID={wide ? "display-maths-wide" : "display-maths"}>
      <Formula tex={tex} display size={size * fit} colour={colour} />
    </ScrollView>
  );
}

const useCodeStyle = makeStyles((colors) => ({
  // At least the row's width, so a formula that fits stays centred.
  display: { flexGrow: 1, justifyContent: "center", paddingVertical: 4 },
  code: { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), backgroundColor: colors.well, color: colors.text, fontSize: 14 },
}));
