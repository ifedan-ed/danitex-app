// A MathText style split in two: what the words are drawn with, and what
// the box around the whole text is laid out with.
//
// Text with maths is not one <Text>: it is a wrapping row of words and
// formulas (components/Markdown.tsx Flow, MathText's Line), each word its own
// <Text>. A style written for "the text" (as a caller writes it for a plain
// <Text>) was copied onto every one of those words, layout and all. `flex: 1`
// then made each word a flex item of its own in the row, and a self-check
// with maths stood one word per line in a narrow column on the iPhone;
// padding, a background or a margin was drawn around every word. Words take
// only the keys that style text; the rest belong to the text's box.
import type { TextStyle, ViewStyle } from "react-native";

/** The keys that style the words themselves, everything a <Text> has that a
 * <View> has not. Any other key (flex, margins, padding, sizes, a
 * background, borders, opacity) lays out or paints the text's box. */
const WORD_KEYS: ReadonlySet<string> = new Set<keyof TextStyle>([
  "color", "fontFamily", "fontSize", "fontStyle", "fontWeight", "fontVariant", "letterSpacing", "lineHeight",
  "textAlign", "textAlignVertical", "textDecorationLine", "textDecorationStyle", "textDecorationColor",
  "textShadowColor", "textShadowOffset", "textShadowRadius", "textTransform", "writingDirection",
  "includeFontPadding", "verticalAlign", "userSelect",
]);

/** A flattened style as the words' part and the box's part. `box` is
 * undefined when the style has nothing for the box (the usual case), so a
 * caller adds no View and no style object for it. */
export function splitTextStyle(style: TextStyle): { words: TextStyle; box: ViewStyle | undefined } {
  const words: Record<string, unknown> = {};
  const box: Record<string, unknown> = {};
  let boxed = false;
  for (const [k, v] of Object.entries(style)) {
    if (v === undefined) continue;
    if (WORD_KEYS.has(k)) words[k] = v;
    else { box[k] = v; boxed = true; }
  }
  return { words: words as TextStyle, box: boxed ? (box as ViewStyle) : undefined };
}
