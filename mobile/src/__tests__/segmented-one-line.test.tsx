// A segmented switch's labels stay on one line, shrinking a little where a
// segment is narrow: on a 320-point Android phone the calculator's
// "Scientific", beside Deg and Rad, broke into "Scienti / fic" inside its
// one-line-high button (walkthrough 2026-11-28).
import { StyleSheet } from "react-native";
import { render, screen } from "@testing-library/react-native";

import { Segmented } from "@/components/ui";

test("every label is one line, allowed to shrink to fit", async () => {
  await render(<Segmented value="graphing" onChange={() => {}}
    options={[["scientific", "Scientific"], ["basic", "Basic"], ["graphing", "Graph"]]} />);
  for (const label of ["Scientific", "Basic", "Graph"]) {
    const t = screen.getByText(label);
    expect(t.props.numberOfLines).toBe(1);
    expect(t.props.adjustsFontSizeToFit).toBe(true);
    expect(t.props.minimumFontScale).toBeGreaterThanOrEqual(0.7);
  }
});

test("fit sizes each segment from its label; the default shares the row equally", async () => {
  const opts: ["a" | "b", string][] = [["a", "Scientific"], ["b", "Basic"]];
  const r = await render(<Segmented fit value="a" onChange={() => {}} options={opts} />);
  const fitted = r.getAllByRole("tab").map((t) => StyleSheet.flatten(t.props.style));
  expect(fitted[0]).toMatchObject({ flexBasis: "auto", flexGrow: 1 });
  expect(fitted[0].flex).toBeUndefined();
  await r.rerender(<Segmented value="a" onChange={() => {}} options={opts} />);
  const equal = r.getAllByRole("tab").map((t) => StyleSheet.flatten(t.props.style));
  expect(equal[0].flexBasis).toBeUndefined();
  expect(equal[0].flex).toBe(1);
});
