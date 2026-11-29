// Drawings in a student's assignment work in the School app: a drawing is
// added to the work and saved with its picture and strokes; the student's
// own come off again; a parent sees them and changes nothing; marked work
// keeps its drawings and offers no way to change them.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { MyAssignments } from "@/features/school/Assignments";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({}), useNavigation: () => ({ dispatch: jest.fn() }) }));
jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => "iVBORw0KGgo=") }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
jest.setTimeout(30_000);
const slow = { timeout: 8000 };
const strokes = { v: 1, w: 1024, h: 768, bg: "plain", items: [{ k: "line", s: 4, p: [0, 0, 300, 300] }] };
const drawing = { key: "dWORK0001", url: "https://media/i/w", strokes, width: 1024, height: 768, bytes: 900, saved_at: "2026-11-12T10:01:00Z" };
const assignment = (status: string, own: boolean) => ({
  student_id: 1, student: "Ada Obi", class: "JSS2 A", own,
  assignments: [{
    id: 40, arm_id: 1, session_id: 1, class: "JSS2 A", class_subject_id: null, kind: "classwork", title: "Draw a plant cell", body: "Label five parts.",
    due_on: "", out_of: 10, posted_at: "2026-11-10T09:00:00Z", posted_by: "Mr Bello", posted_by_id: 9, subject: "Biology",
    submission: { status, body: "", comment: "", submitted_at: null, late: false, returned_at: null, score: null, files: [], drawings: [drawing] },
  }],
});

let mine: unknown[];
let sent: { url: string; method: string; body: Record<string, unknown> | undefined }[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://kings.danitex.org/api/v1", "");
    const method = init?.method ?? "GET";
    if (u === "/school/assignments/mine") return reply(mine);
    if (u.includes("/submission/drawings/")) {
      sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
      return method === "DELETE" ? reply(null, 204) : reply({ drawing, ignored: false });
    }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const show = () => render(
  <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } })}>
    <ToastHost><MyAssignments /></ToastHost>
  </QueryClientProvider></SafeAreaProvider>,
);

test("a student draws in their work, and takes a drawing off again", async () => {
  mine = [assignment("draft", true)];
  await show();
  expect(await screen.findByTestId("work-drawing-0", {}, slow)).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("work-drawing-add")); });
  await act(async () => { fireEvent(screen.getByTestId("draw-area"), "layout", { nativeEvent: { layout: { width: 400, height: 600 } } }); });
  const surface = screen.getByTestId("draw-surface");
  const ev = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y, touches: [{}] } });
  await act(async () => {
    fireEvent(surface, "responderGrant", ev(10, 10));
    fireEvent(surface, "responderMove", ev(80, 60));
    fireEvent(surface, "responderRelease", ev(80, 60));
  });
  await act(async () => { fireEvent.press(screen.getByTestId("draw-done")); });
  await waitFor(() => expect(sent).toHaveLength(1), slow);
  expect(sent[0].method).toBe("PUT");
  expect(sent[0].url).toMatch(/^\/school\/assignments\/40\/submission\/drawings\/d[A-Za-z0-9_-]+$/);
  expect(sent[0].body).toMatchObject({ image: "iVBORw0KGgo=", strokes: { v: 1 } });
  await act(async () => { fireEvent.press(screen.getByTestId("work-drawing-remove-0")); });
  await waitFor(() => expect(sent[1]).toMatchObject({ method: "DELETE", url: "/school/assignments/40/submission/drawings/dWORK0001" }), slow);
});

test("marked work, and a parent's view, show the drawings and change nothing", async () => {
  for (const [status, own] of [["marked", true], ["draft", false]] as const) {
    mine = [assignment(status, own)];
    const view = await show();
    expect(await screen.findByTestId("work-drawing-0", {}, slow)).toBeTruthy();
    expect(screen.queryByTestId("work-drawing-add")).toBeNull();
    expect(screen.queryByTestId("work-drawing-remove-0")).toBeNull();
    await view.unmount();
  }
});
