// The photosynthesis journey in dark mode: the controls, panels and words
// follow the scheme, while the drawing keeps its warm paper stage (its
// colours are the science and are drawn for that ground).
import { render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";

import { strongInk } from "@/features/labs/photosynthesis/kit";
import { LeafZoom } from "@/features/labs/photosynthesis/LeafZoom";
import { ps } from "@/features/labs/photosynthesis/palette";
import { contrast, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

beforeEach(() => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
});

const leaf = (scheme: Scheme) => render(<SchemeProvider scheme={scheme}><LeafZoom onDone={() => {}} /></SchemeProvider>);

test("in dark, the leaf stop's controls take the dark tokens and the stage stays paper", async () => {
  const d = palettes.dark;
  await leaf("dark");
  expect(screen.getByTestId("goal")).toHaveStyle({ backgroundColor: d.primarySoft, borderColor: d.primaryLine });
  expect(screen.getByText("Zoom in")).toHaveStyle({ color: d.primaryFg });
  expect(screen.getByText("Zoom out")).toHaveStyle({ color: d.text });
  // The notes under the drawing are read on the dark page.
  expect(screen.getByText(/A leaf is an organ built for photosynthesis/)).toHaveStyle({ color: d.text });
  // The scene keeps its own ground.
  expect(screen.getByLabelText(/scale bar/)).toHaveStyle({ backgroundColor: ps.stage });
  // The chosen part's name, strong text on the soft green, reads in dark.
  expect(contrast(strongInk(d), d.primarySoft)).toBeGreaterThanOrEqual(4.5);
  expect(strongInk(palettes.light)).toBe(palettes.light.primaryDeep);
});

test("light keeps the light values", async () => {
  const l = palettes.light;
  await leaf("light");
  expect(screen.getByTestId("goal")).toHaveStyle({ backgroundColor: l.primarySoft });
  expect(screen.getByText("Zoom in")).toHaveStyle({ color: "#ffffff" });
  expect(screen.getByText(/A leaf is an organ built for photosynthesis/)).toHaveStyle({ color: l.text });
  expect(screen.getByLabelText(/scale bar/)).toHaveStyle({ backgroundColor: ps.stage });
});
