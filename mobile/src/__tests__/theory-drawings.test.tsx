// A drawing in Prep theory practice. For a question whose drawings are not
// marked it stays on the phone, never sent, and is shown again beside the
// model answer with a note that it is not marked. For one that asks for a
// drawing (drawing_marked), the pad's picture goes with the answer and the
// result says what the drawing earned, as practice marked by the AI.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { configure } from "@/api/client";
import TheoryQuestion from "@/app/(app)/prep/theory/[subject]";

jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => "iVBORw0KGgo=") }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ subject: "3", name: "Biology" }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
jest.setTimeout(30_000);
const slow = { timeout: 8000 };
let sent: { url: string; body: unknown }[];
let drawingMarked = false;
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

// Whether the server marks theory answers (GET /prep/theory's on).
let theoryOn = true;

beforeEach(() => {
  theoryOn = true;
  sent = [];
  drawingMarked = false;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    sent.push({ url: u, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    if (u === "/prep/theory") return reply({ on: theoryOn, subjects: [] });
    if (u.startsWith("/prep/theory/3/next")) return reply({ id: 9, stem: "Draw and label a plant cell.", points: 2, stem_image_key: null, drawing_marked: drawingMarked });
    if (u === "/prep/theory/questions/9/mark") {
      if (drawingMarked) {
        return reply({ points: [{ text: "Cell wall", made: true, p: 0.9, drawing_p: 0.2, by: "text" }, { text: "Nucleus", made: true, p: 0.1, drawing_p: 0.9, by: "drawing" }],
          made: 2, total: 2, says_wrong: false, wrong_p: 0.1, model_answer: "A cell wall...", drawing: { status: "marked", asked: 2, says_wrong: false, doubtful: 0 } });
      }
      return reply({ points: [{ text: "Cell wall", made: true, p: 0.9, drawing_p: null, by: "text" }, { text: "Nucleus", made: false, p: 0.1, drawing_p: null, by: "none" }],
        made: 1, total: 2, says_wrong: false, wrong_p: 0.1, model_answer: "A cell wall...", drawing: { status: "not_marked", reason: "not_asked", asked: 0, says_wrong: false, doubtful: 0 } });
    }
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const screenAndDraw = async () => {
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TheoryQuestion /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByText("Draw and label a plant cell.", {}, slow);
  await act(async () => { fireEvent.press(screen.getByTestId("theory-drawing-add")); });
  await act(async () => { fireEvent(screen.getByTestId("draw-area"), "layout", { nativeEvent: { layout: { width: 400, height: 600 } } }); });
  const surface = screen.getByTestId("draw-surface");
  const ev = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y, touches: [{}] } });
  await act(async () => {
    fireEvent(surface, "responderGrant", ev(10, 10));
    fireEvent(surface, "responderMove", ev(90, 70));
    fireEvent(surface, "responderRelease", ev(90, 70));
  });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  expect(screen.getByTestId("theory-drawing-0")).toBeTruthy();
};

test("a drawing stays on the phone and is shown beside the model answer", async () => {
  await screenAndDraw();
  await act(async () => { fireEvent.changeText(screen.getByTestId("theory-answer"), "A plant cell has a cell wall."); });
  await act(async () => { fireEvent.press(screen.getByTestId("theory-mark")); });
  expect(await screen.findByTestId("theory-your-drawings", {}, slow)).toBeTruthy();
  expect(screen.getByText("Drawings are not marked here.")).toBeTruthy();
  // Only the words went to the marker; nothing about a drawing.
  const marked = sent.find((s) => s.url === "/prep/theory/questions/9/mark");
  expect(marked?.body).toEqual({ answer: "A plant cell has a cell wall." });
  expect(sent.some((s) => s.url.includes("drawing"))).toBe(false);
});

test("a drawing is marked with the answer when the question asks for one", async () => {
  drawingMarked = true;
  await screenAndDraw();
  // The drawing alone is enough to be marked.
  await act(async () => { fireEvent.press(screen.getByTestId("theory-mark")); });
  expect(await screen.findByText("You made 2 of 2 points", {}, slow)).toBeTruthy();
  expect(screen.getByText("In your drawing")).toBeTruthy();
  expect(screen.getByTestId("theory-ai-note")).toBeTruthy();
  expect(screen.queryByText("Drawings are not marked here.")).toBeNull();
  const marked = sent.find((s) => s.url === "/prep/theory/questions/9/mark");
  expect(marked?.body).toEqual({ answer: "", drawings: [{ image: "iVBORw0KGgo=" }] });
});
