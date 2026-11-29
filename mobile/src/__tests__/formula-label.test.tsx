// A formula is read to a screen reader as maths in words, not as its TeX
// source: the Prep click-through (2026-11-20) found "\dfrac{1}{t}" and
// "Q = mc\,\Delta\theta" as the labels of a bench's formulas.
import { render, screen } from "@testing-library/react-native";

import { MathText } from "@/components/MathText";

test("an inline formula is labelled in words and symbols", async () => {
  await render(<MathText text={"Rate is $\\dfrac{1}{t}$ and $Q = mc\\,\\Delta\\theta$."} />);
  expect(screen.getByLabelText("1/t")).toBeTruthy();
  expect(screen.getByLabelText("Q = mc Δθ")).toBeTruthy();
  expect(screen.queryByLabelText(/\\/)).toBeNull();
});
