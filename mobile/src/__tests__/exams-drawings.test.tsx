// Drawings in an exam's written answer in the School app: a drawing is
// added under the essay, shown at once, counts the question as answered,
// and goes to the server on this phone's key; with no connection it waits
// on the phone and goes when the connection is back; once the attempt is
// over the server's refusal drops it rather than retrying for ever.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { drawingStore } from "@/features/exams/drawingOutbox";
import { ExamPlayer } from "@/features/exams/ExamPlayer";
import type { ExamPaper } from "@/features/exams/sitting";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({}) }));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: () => () => {}, fetch: async () => ({ isConnected: true }) } }));
jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => "iVBORw0KGgo=") }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
jest.setTimeout(30_000);
const slow = { timeout: 8000 };
const DEVICE = "phone-key-0123456789abcdef";
const kept = { v: 1, w: 1024, h: 768, bg: "grid", items: [{ k: "line", s: 4, p: [0, 0, 300, 300] }] };

const paper = (): ExamPaper => ({
  attempt_id: 77, attempt_no: 1, exam_id: 7, title: "Biology Theory", instructions: "", status: "in_progress", result_policy: "immediately",
  deadline: "2026-11-12T10:20:00Z", server_now: "2026-11-12T10:00:00Z", seconds_left: 1200, started_at: "2026-11-12T10:00:00Z", submitted_at: null,
  resumed_on_new_device: false, groups: null, proctoring: { mode: "hall", camera_required: false, snapshot_seconds: 45 }, calculator: "none", sections: [],
  questions: [
    { question_id: 201, number: 1, marks: 6, answer: null, group: null, written: true, drawings: [],
      question: { stem: "Draw and label a plant cell.", options: null, type: "essay", stem_image_key: null, stem_image_size: null } },
    { question_id: 202, number: 2, marks: 6, answer: null, group: null, written: true,
      drawings: [{ key: "dKEPT0001", url: "https://media/i/x", strokes: kept, width: 1024, height: 768, bytes: 900, saved_at: "2026-11-12T10:01:00Z", question_id: 202 }],
      question: { stem: "Sketch the graph.", options: null, type: "essay", stem_image_key: null, stem_image_size: null } },
  ],
} as never);

type Sent = { url: string; method: string; body: Record<string, unknown> | undefined; device: string | undefined };
let sent: Sent[];
let offline: boolean;
let over: boolean;
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(async () => {
  sent = [];
  offline = false;
  over = false;
  for (const w of await drawingStore().list(77)) await drawingStore().remove(77, w);
  configure({ origin: "https://demo.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://demo.danitex.org/api/v1", "");
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    if (u.includes("/drawings/")) {
      if (offline) throw new TypeError("Network request failed");
      sent.push({ url: u, method, body, device: (init?.headers as Record<string, string> | undefined)?.["X-Exam-Device"] });
      if (over) return reply({ status: 409, detail: "Time is up for this exam" }, 409);
      return method === "DELETE" ? reply(null, 204) : reply({ drawing: { key: "x", url: "u", width: 1024, height: 768, bytes: 8, saved_at: "t" }, ignored: false });
    }
    if (u === "/exams/7/attempt/answers") return reply({ saved: 1, ignored: 0, closed: 0, deadline: "2026-11-12T10:20:00Z", seconds_left: 1100 });
    if (u === "/exams/7/attempt/events") return reply({});
    if (u.startsWith("/exams/7/attempt/live")) return reply({ status: "in_progress", deadline: "2026-11-12T10:20:00Z", server_now: "2026-11-12T10:00:00Z", seconds_left: 1200, end_reason: "", poll_seconds: 20, paused: null, notices: [] });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });

async function drawOne() {
  await act(async () => { fireEvent.press(screen.getByTestId("exam-drawing-add")); });
  await act(async () => { fireEvent(screen.getByTestId("draw-area"), "layout", { nativeEvent: { layout: { width: 512, height: 800 } } }); });
  const surface = screen.getByTestId("draw-surface");
  const ev = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y, touches: [{}] } });
  await act(async () => {
    fireEvent(surface, "responderGrant", ev(20, 20));
    fireEvent(surface, "responderMove", ev(120, 90));
    fireEvent(surface, "responderRelease", ev(120, 90));
  });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
}

test("a drawing under an essay is shown, counts as answered, and is sent on this phone's key", async () => {
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client()}><ExamPlayer paper={paper()} deviceKey={DEVICE} /></QueryClientProvider></SafeAreaProvider>);
  expect(await screen.findByText(/1 answered/, {}, slow)).toBeTruthy();
  await drawOne();
  expect(await screen.findByTestId("exam-drawing-0", {}, slow)).toBeTruthy();
  await waitFor(() => expect(sent.filter((s) => s.method === "PUT")).toHaveLength(1), slow);
  const put = sent[0];
  expect(put.url).toMatch(/^\/exams\/7\/attempt\/questions\/201\/drawings\/d[A-Za-z0-9_-]+$/);
  expect(put.device).toBe(DEVICE);
  expect(put.body).toMatchObject({ image: "iVBORw0KGgo=", strokes: { v: 1, bg: "grid" } });
  expect(typeof put.body?.saved_at).toBe("string");
  expect(screen.getByText(/2 answered/)).toBeTruthy();
  expect(await drawingStore().list(77)).toEqual([]);
});

test("offline, the drawing waits on the phone, and goes when the player saves again", async () => {
  offline = true;
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client()}><ExamPlayer paper={paper()} deviceKey={DEVICE} /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByText(/1 answered/, {}, slow);
  await drawOne();
  await waitFor(async () => expect(await drawingStore().list(77)).toHaveLength(1), slow);
  expect(sent).toEqual([]);
  offline = false;
  // The next question: its kept drawing shows, and Remove queues a removal.
  await act(async () => { fireEvent.press(screen.getByTestId("exam-next")); });
  await act(async () => { fireEvent.press(screen.getByTestId("exam-drawing-remove-0")); });
  await waitFor(() => expect(sent.map((s) => s.method)).toEqual(["PUT", "DELETE"]), slow);
  expect(sent[1].url).toBe("/exams/7/attempt/questions/202/drawings/dKEPT0001");
  expect(await drawingStore().list(77)).toEqual([]);
});

test("once time is up, the server's refusal drops the drawing", async () => {
  over = true;
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client()}><ExamPlayer paper={paper()} deviceKey={DEVICE} /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByText(/1 answered/, {}, slow);
  await drawOne();
  await waitFor(() => expect(sent).toHaveLength(1), slow);
  await waitFor(async () => expect(await drawingStore().list(77)).toEqual([]), slow);
  expect(await screen.findByText("Time is up for this exam", {}, slow)).toBeTruthy();
});
