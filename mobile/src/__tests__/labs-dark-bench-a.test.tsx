// The benches in dark mode: the words and controls round a bench take the
// dark palette, while the drawing keeps the light apparatus on its own paper
// ground; and the coach's colours read on their dark grounds.
import { render, screen } from "@testing-library/react-native";

import type { Practical as PublicPractical } from "@/api/prep";
import { Reading } from "@/features/labs/bench/BenchControls";
import { lensTask } from "@/features/labs/bench/fixtures";
import type { LabGuide } from "@/features/labs/bench/guide";
import { LabCoach } from "@/features/labs/bench/LabGuide";
import { LensBench } from "@/features/labs/bench/LensBench";
import { contrast, palettes, SchemeProvider } from "@/lib/theme";

const d = palettes.dark;
const blank = (p: PublicPractical) => (p.table?.rows ?? []).map((r) => (r ?? []).map(() => ""));

test("the lens bench's words are dark mode's text, its drawing on paper", async () => {
  const task = lensTask();
  await render(
    <SchemeProvider scheme="dark">
      <LensBench practical={task} lab={task.lab!.lens!} table={blank(task)} onRecord={() => undefined} />
    </SchemeProvider>,
  );
  expect(screen.getByTestId("screen-seen")).toHaveStyle({ color: d.text });
});

test("the coach in dark: its count reads on its ground, its text is the dark text", async () => {
  const guide = { steps: [{ text: "Set the lens at 20 cm.", where: "bench" }, { text: "Plot v.", where: "graph" }] } as unknown as LabGuide;
  await render(
    <SchemeProvider scheme="dark">
      <LabCoach guide={guide} procedure={[]} at={0} onAt={() => undefined} met={[]} teach />
    </SchemeProvider>,
  );
  const count = screen.getByText("Step 1 of 2");
  expect(count).toHaveStyle({ color: d.text });
  expect(contrast(d.text, d.primarySoft)).toBeGreaterThanOrEqual(4.5);
  // The step's number on the primary dot is the text made for that fill.
  expect(screen.getByText("1")).toHaveStyle({ color: d.primaryFg });
  expect(contrast(d.primaryFg, d.primary)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(d.primaryFg, d.ok)).toBeGreaterThanOrEqual(4.5);
});

const field = <Reading value="" onChange={() => undefined} label="Reading" />;

test("a typed reading's field takes dark mode's field ground; light keeps its own", async () => {
  const r = await render(<SchemeProvider scheme="dark">{field}</SchemeProvider>);
  expect(screen.getByLabelText("Reading")).toHaveStyle({ backgroundColor: d.input, color: d.text });
  await r.rerender(<SchemeProvider scheme="light">{field}</SchemeProvider>);
  expect(screen.getByLabelText("Reading")).toHaveStyle({ backgroundColor: "#fafcfb", color: palettes.light.text });
});
