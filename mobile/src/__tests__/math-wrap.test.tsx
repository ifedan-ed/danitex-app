// Text with maths wraps as one paragraph whatever style its caller gives it
// (2026-11-27). A construction practical's self-check, "The first line is
// longer than $AB$, so that it continues beyond $B$ ...", stood one word per
// line on an iPhone: text with maths is a wrapping row of one <Text> per
// word, and the caller's `flex: 1` was copied onto every word, making each a
// flex item of its own. Words now take only the style's text keys; layout
// (flex, margins, padding, a background) goes on the box around the text.
import { render, screen } from "@testing-library/react-native";
import { StyleSheet, type TextStyle } from "react-native";

import { MathText } from "@/components/MathText";
import { CheckYourself } from "@/features/prep/CheckYourself";
import { splitTextStyle } from "@/lib/math/textStyle";

const check = "The first line is longer than $AB$, so that it continues beyond $B$ for the second side.";

/** Every key of a word's style that lays out or paints a box. */
const LAYOUT = ["flex", "flexGrow", "flexShrink", "flexBasis", "width", "minWidth", "alignSelf", "margin", "marginTop", "padding", "backgroundColor", "borderRadius"];

/** The words of the paragraph as drawn: each word's own <Text>. */
function wordStyles(...ws: string[]): TextStyle[] {
  return ws.map((w) => StyleSheet.flatten(screen.getByText(w).props.style) as TextStyle);
}

test("the split: text keys to the words, the rest to the box", () => {
  const { words, box } = splitTextStyle({ flex: 1, marginTop: 6, color: "#111", fontSize: 15, lineHeight: 21, fontWeight: "700" });
  expect(words).toEqual({ color: "#111", fontSize: 15, lineHeight: 21, fontWeight: "700" });
  expect(box).toEqual({ flex: 1, marginTop: 6 });
  // A style with only text keys asks for no box at all.
  expect(splitTextStyle({ color: "#111", fontSize: 15 }).box).toBeUndefined();
});

test("a caller's flex: 1 sizes the paragraph's box, not each word", async () => {
  await render(<MathText text={check} style={{ flex: 1, color: "#111", fontSize: 15, lineHeight: 21 }} testID="para" />);
  for (const s of wordStyles("first", "longer", "continues", "beyond")) {
    for (const k of LAYOUT) expect(s).not.toHaveProperty(k);
    expect(s).toMatchObject({ color: "#111", fontSize: 15, lineHeight: 21 });
  }
  expect(StyleSheet.flatten(screen.getByTestId("para").props.style)).toMatchObject({ flex: 1 });
});

test("a padded note with maths is one padded box, not a box per word", async () => {
  await render(<MathText text="Take $g = 10$ m/s² throughout." style={{ padding: 12, backgroundColor: "#eee", borderRadius: 12, fontSize: 15 }} testID="note" />);
  for (const s of wordStyles("Take", "throughout.")) for (const k of LAYOUT) expect(s).not.toHaveProperty(k);
  expect(StyleSheet.flatten(screen.getByTestId("note").props.style)).toMatchObject({ padding: 12, backgroundColor: "#eee", borderRadius: 12 });
});

test("words without maths are still one <Text> with the whole style", async () => {
  await render(<MathText text="Each length was measured from the ruler's zero mark." style={{ flex: 1, fontSize: 15 }} />);
  expect(screen.getByText("Each length was measured from the ruler's zero mark.")).toHaveStyle({ flex: 1, fontSize: 15 });
});

test("a self-check with maths: its words carry no layout of their own", async () => {
  await render(<CheckYourself checks={["Every construction arc is still on the drawing.", check]} open title="Check your whole practical" />);
  // The plain check is one line of text; the one with maths is words in a row.
  expect(screen.getByText("Every construction arc is still on the drawing.")).toBeTruthy();
  for (const s of wordStyles("The", "first", "line", "continues", "beyond")) {
    for (const k of LAYOUT) expect(s).not.toHaveProperty(k);
  }
  // The row it wraps in takes the rest of the bullet's line.
  const words = screen.getAllByTestId("check-yourself-words")[1];
  expect(StyleSheet.flatten(words.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
});
