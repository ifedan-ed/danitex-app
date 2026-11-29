/* eslint-disable @typescript-eslint/no-require-imports -- a jest.mock factory runs before imports, so it must require */
// The atlas in the phone's dark scheme: the quiz panel and the guide's cards
// take the dark palette, while the drawing keeps its atlas theme's own stage
// (the learner's choice of theme, not the phone's scheme).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import { Guide } from "@/features/labs/atlas/Guide";
import { looks } from "@/features/labs/atlas/draw";
import { Quiz } from "@/features/labs/atlas/Quiz";
import { systems } from "@/features/labs/atlas/systems";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";

jest.mock("@/features/labs/atlas/systems", () => {
  const fs = require("fs");
  const path = require("path");
  const dir = path.resolve(process.cwd(), "../web/src/atlas/content");
  const { orderSystems: order } = require("@/features/labs/atlas/order");
  const list = order(fs.readdirSync(dir).filter((f: string) => f.endsWith(".json")).map((f: string) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))));
  return { systems: list, systemOf: (id: string) => list.find((s: { id: string }) => s.id === id) };
});

const heart = systems.find((s) => s.id === "circulatory")!;
const figure = heart.figures[0]!;

const inScheme = (scheme: Scheme) => function Wrap({ children }: { children: ReactNode }) {
  return (
    <SchemeProvider scheme={scheme}>
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    </SchemeProvider>
  );
};

test.each(["light", "dark"] as const)("the quiz's question reads in the %s scheme; the drawing keeps its stage", async (scheme) => {
  await render(<Quiz system={heart} figure={figure} width={390} seed={5} />, { wrapper: inScheme(scheme) });
  expect(screen.getByTestId("atlas-ask")).toHaveStyle({ color: palettes[scheme].text });
  // The stage behind the drawing is Textbook's paper in both schemes.
  let stage = screen.getByLabelText(`${figure.name}: tap a spot`).parent;
  while (stage && !StyleSheet.flatten(stage.props.style)?.backgroundColor) stage = stage.parent;
  expect(stage).toHaveStyle({ backgroundColor: looks.textbook.stage.bg });
});

test("the guide's cards sit on the dark card in dark", async () => {
  await render(<Guide system={heart} onShowPart={() => {}} focus={null} />, { wrapper: inScheme("dark") });
  const title = screen.getByText(heart.guide.sections[0]!.cards[0]!.title);
  expect(title).toHaveStyle({ color: palettes.dark.text });
  expect(screen.getByText(/^How the /)).toHaveStyle({ color: palettes.dark.text });
});
