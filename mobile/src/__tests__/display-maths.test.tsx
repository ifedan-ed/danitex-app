// Display maths wider than the phone (the JSS2 oxidation lesson's rusting
// word equation) scrolls sideways in its own row in every reader: a lesson
// (Markdown), and a library chapter with marks (MathText's blocks), which
// drew it in a plain View and cut it off at the screen's edge. The scroll bar
// shows only when the formula really is wider than its row.
import { fireEvent, render, screen } from "@testing-library/react-native";

import { DisplayFormula } from "@/components/Formula";
import { MathText } from "@/components/MathText";
import { ReadingView } from "@/features/learn/ReadingView";

const rusting = "$$\\text{iron} + \\text{oxygen} + \\text{water} \\rightarrow \\text{hydrated iron(III) oxide (rust)}$$";

// The row is laid out at a phone's text width and the formula at its own.
async function lay(row: number, content: number, id = "display-maths") {
  const el = screen.getByTestId(id);
  await fireEvent(el, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: row, height: 40 } } });
  await fireEvent(el, "contentSizeChange", content, 40);
}

test("a formula wider than its row scrolls and shows its scroll bar", async () => {
  await render(<DisplayFormula tex="\\text{iron} + \\text{oxygen}" size={17} colour="#111" />);
  const el = screen.getByTestId("display-maths");
  expect(el.props.horizontal).toBe(true);
  expect(el.props.showsHorizontalScrollIndicator).toBe(false);
  await lay(340, 620);
  const wide = screen.getByTestId("display-maths-wide");
  expect(wide.props.showsHorizontalScrollIndicator).toBe(true);
  expect(wide.props.persistentScrollbar).toBe(true);
});

test("a formula that fits shows nothing new", async () => {
  await render(<DisplayFormula tex="x + 1" size={17} colour="#111" />);
  await lay(340, 340);
  expect(screen.getByTestId("display-maths").props.showsHorizontalScrollIndicator).toBe(false);
});

test("a lesson's display maths scrolls in its own row", async () => {
  await render(<ReadingView body={`## Rusting\n\n${rusting}\n\nRust is flaky.`} />);
  expect(screen.getByTestId("display-maths").props.horizontal).toBe(true);
});

test("a marked library chapter's display maths scrolls too, not cut off", async () => {
  const marks = { stretches: [], cuts: [], base: 0, onPress: () => {} };
  await render(<MathText text={`Rusting:\n\n${rusting}`} marks={marks as never} />);
  expect(screen.getByTestId("display-maths").props.horizontal).toBe(true);
});
