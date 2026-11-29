// Dark mode in the shared feature parts: the calculator and its graph, the
// drawing pad (its page stays paper), the paper being sat, and mentoring.
// Each is rendered under the dark scheme and a key surface or text checked
// against the dark token; light keeps its old values.
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import MentoringHome from "@/app/(app)/mentoring/index";
import { configure } from "@/api/client";
import { CalcSheet } from "@/features/calc/CalcSheet";
import { GraphView, lineColours } from "@/features/calc/GraphView";
import { calcState0 } from "@/features/calc/state";
import type { GraphState } from "@/features/calc/logic";
import { Drawings } from "@/features/drawing/Drawings";
import { DrawPad } from "@/features/drawing/DrawPad";
import { emptyDrawing } from "@/features/drawing/model";
import { ClockPill, QuestionGrid } from "@/features/sitting/parts";
import { contrast, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

jest.mock("@/components/mathfield/MathField", () => ({ MathField: () => null, MathWarm: () => null }));
jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => null) }));
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useNavigation: () => ({ setOptions: jest.fn() }),
}));

jest.setTimeout(30_000);

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const inScheme = (scheme: Scheme, children: ReactNode) => (
  <SafeAreaProvider initialMetrics={metrics}><SchemeProvider scheme={scheme}>{children}</SchemeProvider></SafeAreaProvider>
);

const graph: GraphState = {
  lines: [{ id: 1, text: "y = a x", colour: 0, hidden: false }, { id: 2, text: "a = 2", colour: 1, hidden: false }],
  view: { cx: 0, cy: 0, scale: 40 }, nextId: 3, angle: "deg",
};

test("the graph's line colours read on the card in each scheme", () => {
  // The light set is the website's and stays as it was.
  expect(lineColours("light")[0]).toBe("#1f6fd1");
  for (const scheme of ["light", "dark"] as const) {
    for (const c of lineColours(scheme)) expect(contrast(c, palettes[scheme].card)).toBeGreaterThanOrEqual(3);
  }
});

test("the calculator follows the scheme", async () => {
  const d = palettes.dark;
  await render(inScheme("dark", <CalcSheet open onClose={() => {}} modes={["basic"]} state={calcState0(["basic"])} onState={() => {}} />));
  expect(screen.getByTestId("calculator")).toHaveStyle({ backgroundColor: d.card });
  expect(screen.getByTestId("calc-display")).toHaveStyle({ color: d.text });
});

test("a graph line's swatch takes the dark set, and its slider too", async () => {
  const dark = lineColours("dark");
  await render(inScheme("dark", <GraphView state={graph} onState={() => {}} />));
  expect(screen.getByTestId("graph-swatch-0")).toHaveStyle({ backgroundColor: dark[0], borderColor: dark[0] });
  expect(screen.getByTestId("graph-swatch-1")).toHaveStyle({ backgroundColor: dark[1] });
  expect(screen.getByTestId("graph-slider-min-a")).toHaveStyle({ backgroundColor: palettes.dark.well, color: palettes.dark.muted });
});

test("the drawing pad is dark around a page that stays paper", async () => {
  const d = palettes.dark;
  await render(inScheme("dark", <DrawPad open initial={null} picture={false} onDone={() => {}} onCancel={() => {}} />));
  expect(screen.getByTestId("draw-pad")).toHaveStyle({ backgroundColor: d.bg });
  await render(inScheme("dark", <Drawings items={[{ key: "k1", drawing: emptyDrawing() }]} max={2} picture={false} />));
  // The thumbnail's frame is the paper, white in dark too.
  expect(screen.getByTestId("drawing-0").parent).toHaveStyle({ backgroundColor: d.paper });
  expect(d.paper).toBe("#ffffff");
});

test("the paper being sat: the clock and the question grid in dark", async () => {
  const d = palettes.dark;
  await render(inScheme("dark", <ClockPill label="12:00" spoken="12 minutes left" testID="clock" />));
  expect(screen.getByTestId("clock")).toHaveStyle({ color: d.text });
  await render(inScheme("dark", <ClockPill label="0:30" tone="danger" spoken="30 seconds left" testID="clock" />));
  expect(screen.getByTestId("clock")).toHaveStyle({ color: d.dangerFg });
  expect(contrast(d.dangerFg, d.dangerBg)).toBeGreaterThanOrEqual(4.5);
  await render(inScheme("dark", (
    <QuestionGrid visible onClose={() => {}} cells={[{ key: 1, number: 1, answered: false, label: "Question 1" }]} current={-1} onGo={() => {}} summary="0 of 1" />
  )));
  expect(screen.getByTestId("grid-1")).toHaveStyle({ backgroundColor: d.card, borderColor: d.border });
  expect(screen.getByText("1")).toHaveStyle({ color: d.text });
});

test("the mentoring list in dark", async () => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  const body = { manages: [], mentoring: [{ id: 1, side: "scholar", active: true, scholar: "Chidi Okafor", mentor: "Ada Nwosu",
    organisation: { slug: "delta", name: "Delta Foundation" }, programme: "Delta Scholars", scholar_answer: "accepted", unread: 0, last_body: "", next_meeting: null }] };
  globalThis.fetch = jest.fn(async () => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body) }) as Response) as typeof fetch;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(inScheme("dark", <QueryClientProvider client={client}><MentoringHome /></QueryClientProvider>));
  expect(await screen.findByText("Ada Nwosu", {}, { timeout: 8000 })).toHaveStyle({ color: palettes.dark.text });
});
