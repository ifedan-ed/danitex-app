// The graph's slider on the phone (features/calc/GraphView.tsx), from the
// parity check of 2026-11-15: its least, greatest and step are typed over
// to change them, as on the website (web/src/calc/Graph.tsx SliderRow),
// taken when the box is left, and a range that would be empty or backwards
// is refused with the box put back.
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { View } from "react-native";

import { GraphView } from "@/features/calc/GraphView";
import type { GraphState } from "@/features/calc/logic";

// The maths field is a web view on the phone; a line's text is set in the
// state here, so a plain view stands in for it.
jest.mock("@/components/mathfield/MathField", () => ({ MathField: () => null }));

jest.setTimeout(30_000);

const start: GraphState = { lines: [{ id: 1, text: "y = a x", colour: 0, hidden: false }, { id: 2, text: "a = 2", colour: 1, hidden: false }], view: { cx: 0, cy: 0, scale: 40 }, nextId: 3, angle: "deg" };

// The state the graph last handed on, read by the tests.
const seen: { g: GraphState } = { g: start };
function Host() {
  const [g, setG] = useState(start);
  return <View><GraphView state={g} onState={(next) => { seen.g = next; setG(next); }} /></View>;
}
beforeEach(() => { seen.g = start; });

const leave = async (id: string, typed: string) => {
  await fireEvent.changeText(screen.getByTestId(id), typed);
  await fireEvent(screen.getByTestId(id), "endEditing");
};

test("the least, greatest and step are typed over and kept with the line", async () => {
  await render(<Host />);
  expect(screen.getByTestId("graph-slider-min-a").props.value).toBe("-10");
  expect(screen.getByTestId("graph-slider-max-a").props.value).toBe("10");
  expect(screen.getByTestId("graph-slider-step-a").props.value).toBe("0.1");
  await leave("graph-slider-min-a", "−2");
  await leave("graph-slider-max-a", "5");
  await leave("graph-slider-step-a", "0.5");
  expect(seen.g.lines[1]!.slider).toEqual({ min: -2, max: 5, step: 0.5 });
  expect(screen.getByTestId("graph-slider-min-a").props.value).toBe("-2");
});

test("a backwards range or a word is refused, and the box shows what stands", async () => {
  await render(<Host />);
  await leave("graph-slider-min-a", "20");
  expect(seen.g.lines[1]!.slider).toBeUndefined();
  expect(screen.getByTestId("graph-slider-min-a").props.value).toBe("-10");
  await leave("graph-slider-max-a", "ten");
  expect(screen.getByTestId("graph-slider-max-a").props.value).toBe("10");
  await leave("graph-slider-step-a", "-1");
  expect(seen.g.lines[1]!.slider).toBeUndefined();
});
