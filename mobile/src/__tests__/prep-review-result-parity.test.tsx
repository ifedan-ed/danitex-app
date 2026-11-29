// The review and the result as the website's (2026-11-15 parity pass):
// - the review's question grid (right, wrong, flagged) jumps to any
//   question; a CBT paper's subjects narrow what Previous and Next step
//   through; ?show= opens a filter; Flagged is a badge; the last kept
//   question's Next is Done, back to the result;
// - the result's Practise again, My sessions and My Prep, and Build another
//   with nothing missed; a CBT result's time allowed, each subject's
//   "answered · the bank had x of y", Sit another and Saved questions.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import ResultScreen from "@/app/(app)/prep/result/[id]";
import ReviewScreen from "@/app/(app)/prep/review/[id]";
import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { resultPathOf, sectionLine } from "@/features/prep/result";

let mockParams: Record<string, string> = {};
let mockCanGoBack = true;
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => mockCanGoBack },
  useLocalSearchParams: () => mockParams,
}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));
jest.setTimeout(30_000);

const slow = { timeout: 8000 };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const reveal = (right: string) => ({ correct_answer: right, explanation: `Because ${right}.`, key_points: [], option_explanations: {}, explanation_image_key: null, explanation_image_size: null, practical: null });
const sq = (id: number, stem: string, answer: string | null, correct: boolean | null, flagged = false) => ({
  id, answer, correct, flagged, bookmarked: false, group: null, reveal: reveal("12"),
  question: { type: "mcq", stem, options: ["10", "12", "13"], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null },
});
const practice = {
  id: 7, kind: "standard", mode: "practice", title: "Practice", groups: [], sections: [], position: null, finished_at: "2026-11-13T10:00:00Z", sat: null,
  questions: [sq(1, "What is 7 + 5?", "12", true), sq(2, "What is 6 + 6?", "10", false, true), sq(3, "What is 9 + 3?", null, null)],
};
// A CBT paper: English (questions 1 and 2), then Physics (3 and 4).
const cbt = {
  ...practice, id: 9, kind: "cbt", title: "JAMB CBT",
  questions: [sq(11, "English one", "12", true), sq(12, "English two", "10", false), sq(13, "Physics one", "10", false), sq(14, "Physics two", "12", true)],
  sections: [{ name: "Use of English", subject_id: 6, want: 2, question_ids: [11, 12] }, { name: "Physics", subject_id: 5, want: 4, question_ids: [13, 14] }],
};
const result = {
  session_id: 7, title: "Practice", mode: "practice", percent: 33, previous_percent: null, correct: 1, questions: 3, answered: 2,
  seconds: 60, time_used_seconds: 60, seconds_per_answer: 30, missed: [2, 3], cbt: null, topics: [], weakest: null,
};
const cbtResult = {
  ...result, session_id: 9, missed: [], correct: 2, questions: 4, answered: 4,
  cbt: { score: 200, max: 400, seconds_used: 600, seconds_allowed: 7200, time_up: false, sections: [
    { name: "Use of English", subject_id: 6, score: 50, correct: 1, questions: 2, answered: 2, want: 2, topics: [], weak: [] },
    { name: "Physics", subject_id: 5, score: 50, correct: 1, questions: 2, answered: 2, want: 4, topics: [], weak: [] },
  ] },
};
let resultNow: unknown = result;

beforeEach(() => {
  mockParams = {};
  mockCanGoBack = true;
  for (const f of ["push", "replace", "back"] as const) (router[f] as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/prep/sessions/7/result") || u.endsWith("/prep/sessions/9/result")) return reply(resultNow);
    if (u.endsWith("/prep/sessions/7")) return reply(practice);
    if (u.endsWith("/prep/sessions/9")) return reply(cbt);
    if (u.includes("/forums/questions/discussed")) return reply([]);
    return reply({});
  }) as typeof fetch;
});

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

describe("the review", () => {
  test("the grid jumps to any question, and shows which were right, wrong and flagged", async () => {
    mockParams = { id: "7" };
    await render(wrap(<ReviewScreen />));
    expect(await screen.findByText("What is 7 + 5?", undefined, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("review-grid"));
    const sheet = await screen.findByTestId("review-grid-sheet");
    expect(within(sheet).getByLabelText("Question 1, right")).toBeTruthy();
    expect(within(sheet).getByLabelText("Question 2, wrong, flagged")).toBeTruthy();
    expect(within(sheet).getByLabelText("Question 3, not answered")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("review-cell-3"));
    expect(await screen.findByText("What is 9 + 3?")).toBeTruthy();
    expect(screen.getAllByText("Not answered").length).toBe(2); // the chip and the verdict
  });

  test("Flagged is a badge, and ?show= opens a filter at its first question", async () => {
    mockParams = { id: "7", show: "flagged" };
    await render(wrap(<ReviewScreen />));
    expect(await screen.findByText("What is 6 + 6?", undefined, slow)).toBeTruthy();
    expect(screen.getAllByText("Flagged").length).toBeGreaterThanOrEqual(2); // the chip and the badge
    expect(screen.getAllByText("Wrong").length).toBe(2);
    // The only flagged one: Next is Done, back to the result it came from.
    expect(screen.queryByTestId("review-next")).toBeNull();
    await fireEvent.press(screen.getByTestId("review-done"));
    expect(router.back).toHaveBeenCalled();
  });

  test("Done from a link with nothing behind it opens the result", async () => {
    mockParams = { id: "7", q: "3" };
    mockCanGoBack = false;
    await render(wrap(<ReviewScreen />));
    expect(await screen.findByText("What is 9 + 3?", undefined, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("review-done"));
    expect(router.replace).toHaveBeenCalledWith("/prep/result/7");
  });

  test("a CBT paper: numbered by subject, and a subject narrows the stepping", async () => {
    mockParams = { id: "9" };
    await render(wrap(<ReviewScreen />));
    expect(await screen.findByText("English one", undefined, slow)).toBeTruthy();
    expect(screen.getByText("Use of English · Question 1 of 2")).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId("review-subjects")).getByText("Physics"));
    expect(await screen.findByText("Physics one")).toBeTruthy();
    expect(screen.getByText("Physics · Question 1 of 2")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("review-next"));
    expect(await screen.findByText("Physics two")).toBeTruthy();
    // The subject's last: Done, not on into another subject.
    expect(screen.getByTestId("review-done")).toBeTruthy();
    // Counts follow the subject: one wrong in Physics.
    await fireEvent.press(screen.getByTestId("review-filter-wrong"));
    expect(await screen.findByText("Physics one")).toBeTruthy();
    expect(screen.getByText("1 / 1")).toBeTruthy();
  });

  test("where Done leads", () => {
    expect(resultPathOf({ id: 7, kind: "standard", sat: null as never })).toBe("/prep/result/7");
    expect(resultPathOf({ id: 9, kind: "cbt", sat: null as never })).toBe("/prep/result/9");
    expect(resultPathOf({ id: 4, kind: "sat", sat: { sat_mock_id: 31 } as never })).toBe("/prep/sat/31/result");
  });
});

describe("the result", () => {
  test("Practise again, My sessions, My Prep", async () => {
    mockParams = { id: "7" };
    resultNow = result;
    await render(wrap(<ResultScreen />));
    await fireEvent.press(await screen.findByTestId("practise-again", undefined, slow));
    expect(router.push).toHaveBeenCalledWith("/prep/start");
    await fireEvent.press(screen.getByTestId("my-sessions"));
    expect(router.push).toHaveBeenCalledWith("/prep/history");
    await fireEvent.press(screen.getByTestId("my-prep"));
    expect(router.replace).toHaveBeenCalledWith("/");
    expect(screen.queryByTestId("sit-another")).toBeNull();
  });

  // A practical waiting on the learner's own marks (the API's to_mark) is
  // neither right nor missed: no 0% in red, no "Missed", a way to mark it.
  test("everything waiting on her marking shows no score, and links to the marking", async () => {
    mockParams = { id: "7" };
    resultNow = { ...result, correct: 0, percent: 0, previous_percent: 100, missed: [], to_mark: [1, 2, 3], answered: 3 };
    await render(wrap(<ResultScreen />));
    expect(await screen.findByTestId("result-waiting", undefined, slow)).toBeTruthy();
    expect(screen.getByText("Waiting for your marking")).toBeTruthy();
    expect(screen.queryByTestId("result-score")).toBeNull();
    expect(screen.queryByText(/Missed questions/)).toBeNull();
    expect(screen.queryByText(/last time/)).toBeNull();
    await fireEvent.press(screen.getByTestId("mark-2"));
    expect(router.push).toHaveBeenCalledWith("/prep/review/7?q=2");
  });

  test("one practical to mark among marked questions: the score stays, the practical is to mark, not missed", async () => {
    mockParams = { id: "7" };
    resultNow = { ...result, missed: [2], to_mark: [3] };
    await render(wrap(<ResultScreen />));
    expect(await screen.findByTestId("result-score", undefined, slow)).toBeTruthy();
    expect(screen.getByText("To mark · 1")).toBeTruthy();
    expect(screen.getByText("Missed questions · 1")).toBeTruthy();
    expect(screen.queryByTestId("missed-3")).toBeNull();
    expect(screen.getByText("Mark question 3")).toBeTruthy();
  });

  test("nothing missed offers Build another", async () => {
    mockParams = { id: "7" };
    resultNow = { ...result, missed: [], correct: 3, percent: 100 };
    await render(wrap(<ResultScreen />));
    await fireEvent.press(await screen.findByTestId("build-another", undefined, slow));
    expect(router.push).toHaveBeenCalledWith("/prep/start");
  });

  test("a CBT result: right, time allowed, each subject's line, Sit another and Saved questions", async () => {
    mockParams = { id: "9" };
    resultNow = cbtResult;
    await render(wrap(<ResultScreen />));
    const stats = await screen.findByTestId("cbt-stats", undefined, slow);
    expect(within(stats).getByText("Time allowed")).toBeTruthy();
    expect(within(stats).getByText("2:00:00")).toBeTruthy();
    expect(within(stats).getByText("2/4")).toBeTruthy();
    expect(screen.getByText("1 of 2 right · 2 answered")).toBeTruthy();
    expect(screen.getByText("1 of 2 right · 2 answered · the bank had 2 of 4")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("sit-another"));
    expect(router.push).toHaveBeenCalledWith("/prep/cbt");
    await fireEvent.press(screen.getByTestId("saved"));
    expect(router.push).toHaveBeenCalledWith("/prep/saved");
    expect(screen.queryByTestId("practise-again")).toBeNull();
  });

  test("a subject's line says what the bank could not fill", () => {
    expect(sectionLine({ correct: 30, questions: 40, answered: 38, want: 40 })).toBe("30 of 40 right · 38 answered");
    expect(sectionLine({ correct: 5, questions: 10, answered: 10, want: 40 })).toBe("5 of 10 right · 10 answered · the bank had 10 of 40");
  });
});
