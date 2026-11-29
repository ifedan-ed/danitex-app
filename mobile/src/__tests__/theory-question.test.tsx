// Prep theory's question screen, from the owner's testing on an iPhone
// (2026-11-14):
// - coming back to the app (a screenshot, another app) keeps the question
//   and the answer typed under it, where it used to deal a new question;
// - a stem's GFM table is drawn as a table, not as pipes, as are tables in
//   the key points and the model answer;
// - a stem's CRLF and runs of empty lines show as one paragraph break.
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import { configure } from "@/api/client";
import TheoryQuestion from "@/app/(app)/prep/theory/[subject]";
import { keptOnResume, refreshOnResume } from "@/lib/queryMeta";

jest.mock("@/features/drawing/picture", () => ({ pictureOf: jest.fn(async () => "iVBORw0KGgo=") }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ subject: "4", name: "Mathematics" }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
jest.setTimeout(30_000);
const slow = { timeout: 8000 };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const TABLE = "| x | −2.0 | −1.0 | 0 |\n| --- | :---: | :---: | :---: |\n| y | 4 | 1 | 0 |";
// As stored: CRLF line ends and a run of empty lines, some holding a space.
const BIOLOGY = "(d) What is meant by the following terms?\r\n\r\n\r\n \r\n\r\n\r\n(i) Osmosis";

let dealt: number;
let stems: string[];
let marked: unknown;

// Whether the server marks theory answers (GET /prep/theory's on).
let theoryOn = true;

beforeEach(() => {
  theoryOn = true;
  dealt = 0;
  stems = ["Copy and complete the table.\n\n" + TABLE, "Solve 2x + 1 = 7."];
  marked = null;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    // Each request deals another question, as the server's random pick does.
    if (u === "/prep/theory") return reply({ on: theoryOn, subjects: [] });
    if (u.startsWith("/prep/theory/4/next")) {
      const stem = stems[dealt % stems.length];
      dealt++;
      return reply({ id: 100 + dealt, stem, points: 2, stem_image_key: null, drawing_marked: false });
    }
    if (u.startsWith("/prep/theory/questions/") && marked) return reply(marked);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const open = async (client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => {
  await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><TheoryQuestion /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByTestId("theory-answer", {}, slow);
  return client;
};

describe("coming back to the app", () => {
  test("keeps the question and the answer typed under it", async () => {
    const client = await open();
    expect(screen.getByText("Copy and complete the table.")).toBeTruthy();
    await act(async () => { fireEvent.changeText(screen.getByTestId("theory-answer"), "When x = −2.0, y = 4."); });
    // What _layout.tsx does on AppState "active", twice for good measure.
    await act(async () => { await refreshOnResume(client); });
    await act(async () => { await refreshOnResume(client); });
    expect(dealt).toBe(1);
    expect(screen.getByText("Copy and complete the table.")).toBeTruthy();
    expect(screen.queryByText("Solve 2x + 1 = 7.")).toBeNull();
    expect(screen.getByTestId("theory-answer").props.value).toBe("When x = −2.0, y = 4.");
    // The box stops at the one answer limit, counted as it is typed.
    expect(screen.getByTestId("theory-answer").props.maxLength).toBe(6000);
    expect(screen.getByTestId("theory-count").props.children).toBe("7 words · 21 / 6,000");
  });

  test("still reads other screens again", async () => {
    // The flag is not a blanket "never refresh": an ordinary query is read
    // again on coming back, a dealt or sitting one is not.
    expect(keptOnResume({ dealt: true })).toBe(true);
    expect(keptOnResume({ sitting: true })).toBe(true);
    expect(keptOnResume({ noPersist: true })).toBe(false);
    expect(keptOnResume(undefined)).toBe(false);
    let reads = 0;
    const Probe = () => {
      const q = useQuery({ queryKey: ["probe"], queryFn: async () => ++reads });
      return <Text>{`read ${q.data ?? 0}`}</Text>;
    };
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await render(<QueryClientProvider client={client}><Probe /></QueryClientProvider>);
    await screen.findByText("read 1", {}, slow);
    await act(async () => { await refreshOnResume(client); });
    await screen.findByText("read 2", {}, slow);
  });
});

describe("tables and blank lines", () => {
  test("a stem's table is a table, not pipes", async () => {
    await open();
    // The shared table (components/Markdown.tsx), as the practice player
    // draws it: fitted, or scrolled sideways in its box when too wide.
    await waitFor(() => expect(screen.queryByTestId("md-table") ?? screen.queryByTestId("md-table-wide")).toBeTruthy(), slow);
    expect(screen.queryByText(/\|\s*---/)).toBeNull();
    expect(screen.queryByText(/\|\s*x\s*\|/)).toBeNull();
  });

  test("key points and the model answer draw their tables too", async () => {
    marked = { points: [{ text: "Completes the table:\n\n" + TABLE, made: true, p: 0.9, drawing_p: null, by: "text" }, { text: "Plots the points", made: false, p: 0.1, drawing_p: null, by: "none" }],
      made: 1, total: 2, says_wrong: false, wrong_p: 0.1, model_answer: "The table is:\n\n" + TABLE,
      drawing: { status: "not_marked", reason: "not_asked", asked: 0, says_wrong: false, doubtful: 0 } };
    await open();
    await act(async () => { fireEvent.changeText(screen.getByTestId("theory-answer"), "y = x squared"); });
    await act(async () => { fireEvent.press(screen.getByTestId("theory-mark")); });
    await screen.findByText("You made 1 of 2 points", {}, slow);
    const tables = [...screen.queryAllByTestId("md-table"), ...screen.queryAllByTestId("md-table-wide")];
    expect(tables).toHaveLength(3); // the stem, the key point, the model answer
    expect(screen.queryByText(/\|\s*---/)).toBeNull();
  });

  test("a stem's CRLF and run of empty lines are one paragraph break", async () => {
    stems = [BIOLOGY];
    await open();
    // Two paragraphs, each its own text, with no empty lines or CR in them.
    const first = await screen.findByText("(d) What is meant by the following terms?", {}, slow);
    const second = screen.getByText("(i) Osmosis");
    expect(first).not.toBe(second);
    expect(screen.queryByText(/\r|\n\s*\n/)).toBeNull();
  });
});

describe("Skip", () => {
  // the owner (2026-11-15): "in essays the app has no Skip like the web, to
  // skip to the next question". As the website's: the next question, with
  // the answer typed and the drawings cleared, asked for after this one.
  test("deals the next question after this one and clears the answer", async () => {
    const asked: string[] = [];
    const deal = globalThis.fetch as jest.Mock;
    const inner = deal.getMockImplementation()!;
    deal.mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => { asked.push(String(url)); return inner(url, init); });
    const client = await open();
    expect(screen.getByText("Copy and complete the table.")).toBeTruthy();
    await act(async () => { fireEvent.changeText(screen.getByTestId("theory-answer"), "a half-written answer"); });
    await act(async () => { fireEvent.press(screen.getByTestId("theory-skip")); });
    await screen.findByText("Solve 2x + 1 = 7.", {}, slow);
    expect(screen.getByTestId("theory-answer").props.value).toBe("");
    // One deal for the first question, one for the next: never a wasted
    // refetch of the skipped one, and the next is asked for after it.
    expect(dealt).toBe(2);
    expect(asked.filter((u) => u.includes("/prep/theory/4/next"))[1]).toContain("after=101");
    // The new question sits on its own dealt key, kept on coming back.
    const key = client.getQueryCache().find({ queryKey: ["prep", "theory", 4, 101] });
    expect(key?.meta).toEqual({ dealt: true });
    await act(async () => { await refreshOnResume(client); });
    expect(dealt).toBe(2);
  });

  test("is offered only before marking; Next question follows a marked answer", async () => {
    marked = { points: [{ text: "x = 3", made: true, p: 0.9, drawing_p: null, by: "text" }], made: 1, total: 1, says_wrong: false, wrong_p: 0.1,
      model_answer: "x = 3", drawing: { status: "not_marked", reason: "not_asked", asked: 0, says_wrong: false, doubtful: 0 } };
    await open();
    expect(screen.getByTestId("theory-skip")).toBeTruthy();
    await act(async () => { fireEvent.changeText(screen.getByTestId("theory-answer"), "x = 3"); });
    await act(async () => { fireEvent.press(screen.getByTestId("theory-mark")); });
    await screen.findByText("You made 1 of 1 points", {}, slow);
    expect(screen.queryByTestId("theory-skip")).toBeNull();
  });
});

describe("when theory is not open, or a subject has none", () => {
  test("says it is coming soon, with Build a session, and deals nothing to mark", async () => {
    theoryOn = false;
    await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TheoryQuestion /></QueryClientProvider></SafeAreaProvider>);
    await screen.findByText("Theory practice is coming soon", {}, slow);
    expect(screen.getByTestId("theory-build")).toBeTruthy();
    expect(screen.queryByTestId("theory-answer")).toBeNull();
  });

  test("a 404 is no questions yet, not 'every question seen'", async () => {
    const inner = (globalThis.fetch as jest.Mock).getMockImplementation()!;
    (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) =>
      String(url).includes("/prep/theory/4/next") ? reply({ title: "Not Found", status: 404, detail: "No theory questions to practise in this subject yet" }, 404) : inner(url, init));
    await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TheoryQuestion /></QueryClientProvider></SafeAreaProvider>);
    await screen.findByText("No theory questions yet", {}, slow);
    expect(screen.queryByText("That's every question")).toBeNull();
  });

  test("the answer box holds what the server marks, 6000 characters", async () => {
    await open();
    expect(screen.getByTestId("theory-answer").props.maxLength).toBe(6000);
  });
});
