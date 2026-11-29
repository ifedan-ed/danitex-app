// A graph question in Prep theory on the phone (docs/theory.md, "Graph and
// table questions"): Open graph shows the table, graph paper preset to the
// stem's scale and the readings; Mark sends them, and the result ticks each
// part, shows the right table and draws the true curve over the paper.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import TheoryQuestion from "@/app/(app)/prep/theory/[subject]";
import { waecMarked, waecQuestion, waecTyped } from "../../../web/src/prep/workedFixtures";

jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => "iVBORw0KGgo=") }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ subject: "33", name: "Mathematics" }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
jest.setTimeout(30_000);
const slow = { timeout: 8000 };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

let sent: { answer: string; worked?: { table: string[][]; steps: string[]; graph?: unknown } }[];

beforeEach(() => {
  sent = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    if (u === "/prep/theory") return reply({ on: true, subjects: [] });
    if (u.startsWith("/prep/theory/33/next")) return reply(waecQuestion);
    if (u === "/prep/theory/questions/65588/mark") {
      sent.push(JSON.parse(String(init?.body)));
      return reply(waecMarked());
    }
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const open = async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><TheoryQuestion /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByTestId("worked-open", {}, slow);
};

test("the table, graph paper and readings are behind Open graph, and marked by code", async () => {
  await open();
  expect(screen.queryByTestId("worked")).toBeNull();
  expect(screen.getByTestId("theory-mark").props.accessibilityState?.disabled ?? true).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("worked-open")); });
  expect(screen.getByTestId("worked")).toBeTruthy();
  // The given cells are shown; the rest are boxes.
  expect(screen.getByText("−15.5")).toBeTruthy();
  const rows = waecQuestion.worked.table.rows;
  for (const [x, v] of Object.entries(waecTyped)) {
    const i = rows.findIndex((r) => r[0] === x);
    await act(async () => { fireEvent.changeText(screen.getByTestId(`worked-cell-${i}-1`), v); });
  }
  await act(async () => { fireEvent.changeText(screen.getByTestId("worked-step-0"), "2.6"); });
  await act(async () => { fireEvent.changeText(screen.getByTestId("worked-step-1"), "-0.5"); });
  await act(async () => { fireEvent.press(screen.getByTestId("theory-mark")); });
  await screen.findByTestId("worked-result", {}, slow);
  expect(screen.getByText("8.5 of 10 marks")).toBeTruthy();
  expect(screen.getByText("Scale")).toBeTruthy();
  expect(screen.getByText("Curve")).toBeTruthy();
  expect(screen.getByText("−0.6754 ± 0.1")).toBeTruthy();
  // The true table: −5 at x = 1.5, where −4 was typed.
  expect(screen.getByText("−5")).toBeTruthy();
  expect(screen.getByTestId("worked-true-graph")).toBeTruthy();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.answer).toBe("");
  expect(sent[0]!.worked!.steps).toEqual(["2.6", "-0.5", ""]);
  expect(sent[0]!.worked!.table[1]).toEqual(["", "-8"]);
  expect(sent[0]!.worked!.graph).toBeUndefined();
});

test("marked on its worked parts alone: the worked total, no answer box, one result", async () => {
  await open();
  expect(screen.getByText("10 marks")).toBeTruthy();
  expect(screen.queryByTestId("theory-answer")).toBeNull();
  expect(screen.queryByTestId("theory-drawings")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId("worked-open")); });
  await act(async () => { fireEvent.changeText(screen.getByTestId("worked-step-0"), "2.6"); });
  await act(async () => { fireEvent.press(screen.getByTestId("theory-mark")); });
  await screen.findByTestId("worked-result", {}, slow);
  expect(screen.queryByText(/points/)).toBeNull();
  expect(sent[0]).toEqual({ answer: "", worked: { table: expect.any(Array), steps: ["2.6", "", ""] } });
});
