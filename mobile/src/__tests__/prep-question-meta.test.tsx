// Saving and reporting a question, and the result's lesson and missed
// questions, against a stand-in API:
// - the rules (questionMeta.ts, result.ts) as the website has them;
// - the review saves a question and opens at ?q=n;
// - the result offers the weakest topic's lesson, lists the missed
//   questions with their explanations, and opens one in the review; a CBT
//   subject offers "Practise my weak topics";
// - the player offers Report on every question, a mock's too (the sheet
//   itself is QuestionReport's, held by prep-parity-ask.test.tsx).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import ResultScreen from "@/app/(app)/prep/result/[id]";
import ReviewScreen from "@/app/(app)/prep/review/[id]";
import { configure } from "@/api/client";
import type { Session } from "@/api/prep";
import { ToastHost } from "@/components/ui";
import { Player } from "@/features/prep/Player";
import { withBookmark } from "@/features/prep/questionMeta";
import { missedOf, weakStart } from "@/features/prep/result";

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
// The tutor's voice and attachments (behind "Ask about this"), as plain stand-ins.
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

const slow = { timeout: 8000 };
type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const reveal = (right: string) => ({ correct_answer: right, explanation: `Because ${right}.`, key_points: [], option_explanations: {}, explanation_image_key: null, explanation_image_size: null, practical: null });
const sq = (id: number, stem: string, answer: string | null, correct: boolean | null, bookmarked = false) => ({
  id, answer, correct, flagged: false, bookmarked, group: null, reveal: reveal("12"),
  question: { type: "mcq", stem, options: ["10", "12", "13"], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null },
});
const finished = {
  id: 7, kind: "standard", mode: "practice", title: "Practice", groups: [], sections: [], position: null, finished_at: "2026-11-13T10:00:00Z",
  questions: [sq(1, "What is 7 + 5?", "12", true), sq(2, "What is 6 + 6?", "10", false), sq(3, "What is 9 + 3?", null, null, true)],
};
const result = {
  session_id: 7, title: "Practice", mode: "practice", percent: 33, previous_percent: null, correct: 1, questions: 3, answered: 2,
  seconds: 60, time_used_seconds: 60, seconds_per_answer: 30, missed: [2, 3], cbt: null,
  topics: [{ topic_id: 40, name: "Addition", correct: 1, total: 3 }], weakest: { topic_id: 40, name: "Addition", correct: 1, total: 3 },
};
const cbtResult = {
  ...result, missed: [2], weakest: null, topics: [],
  cbt: { score: 180, max: 400, seconds_used: 600, seconds_allowed: 7200, time_up: false, sections: [
    { name: "Physics", subject_id: 5, score: 40, correct: 16, questions: 40, answered: 40, want: 40, topics: [], weak: [{ topic_id: 51, name: "Optics", correct: 1, total: 6 }, { topic_id: 52, name: "Waves", correct: 2, total: 6 }] },
    { name: "Use of English", subject_id: 6, score: 80, correct: 48, questions: 60, answered: 60, want: 60, topics: [], weak: [] },
  ] },
};
let resultNow: unknown = result;

beforeEach(() => {
  sent = [];
  mockParams = {};
  (router.push as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    sent.push({ url: u, method: init?.method ?? "GET", body });
    if (u.includes("/qbank/questions/") && u.endsWith("/reports")) return reply({ id: 1, status: "open" }, 201);
    if (u.includes("/prep/bookmarks/")) return reply(null, 204);
    if (u.endsWith("/prep/sessions/7/result")) return reply(resultNow);
    if (u.endsWith("/prep/sessions/7")) return reply(finished);
    if (u.includes("/readings/for-topic?topic_id=40")) return reply({ reading: { id: 88, title: "Adding numbers", bank: "platform" } });
    if (u.includes("/forums/questions/discussed")) return reply([]);
    if (u.endsWith("/clock")) return reply({ ends_at: null, heartbeat_seconds: 30, left_seconds: 600, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 4 });
    if (u.endsWith("/answers")) return reply([]);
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

test("a save is told to the cached session", () => {
  const s = { questions: [{ id: 1, bookmarked: false }, { id: 2, bookmarked: false }] };
  expect(withBookmark(s, 2, true)?.questions).toEqual([{ id: 1, bookmarked: false }, { id: 2, bookmarked: true }]);
  expect(withBookmark(undefined, 2, true)).toBeUndefined();
});

test("the result's rules: missed questions in order with their numbers, the weak-topics link", () => {
  const qs = finished.questions as never;
  expect(missedOf([3, 2], qs).map((m) => [m.q.id, m.n])).toEqual([[2, 2], [3, 3]]);
  expect(missedOf(null, qs)).toEqual([]);
  expect(weakStart(cbtResult.cbt.sections[0]!)).toBe("/prep/start?subject=5&topic=51,52&exam=jamb");
  expect(weakStart(cbtResult.cbt.sections[1]!)).toBeNull();
  expect(weakStart({ subject_id: null, weak: [{ topic_id: 1 }] as never })).toBeNull();
});

test("the review saves a question and opens at ?q=n", async () => {
  mockParams = { id: "7", q: "2" };
  await render(wrap(<ReviewScreen />));
  expect(await screen.findByText("What is 6 + 6?", undefined, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("save-2"));
  await waitFor(() => expect(sent.some((s) => s.url.endsWith("/prep/bookmarks/2") && s.method === "PUT")).toBe(true));
  expect(await screen.findByText("Saved")).toBeTruthy();
  expect(screen.getByTestId("report-question-2")).toBeTruthy();
});

test("the result: the weakest topic's lesson, the missed questions, open in the review", async () => {
  mockParams = { id: "7" };
  resultNow = result;
  await render(wrap(<ResultScreen />));
  const lesson = await screen.findByTestId("weak-lesson", undefined, slow);
  expect(screen.getByText("Read the lesson: Adding numbers")).toBeTruthy();
  await fireEvent.press(lesson);
  expect(router.push).toHaveBeenCalledWith("/learn/lesson/88");
  expect(await screen.findByText("Missed questions · 2")).toBeTruthy();
  expect(screen.getByTestId("missed-2")).toBeTruthy();
  expect(screen.getByTestId("missed-3")).toBeTruthy();
  expect(screen.queryByTestId("missed-1")).toBeNull();
  // A question already saved shows as saved; each can be reported.
  expect(within(screen.getByTestId("save-3")).getByText("Saved")).toBeTruthy();
  // A wrong answer is "Not quite"; one left unanswered just gives the answer.
  expect(within(screen.getByTestId("missed-2")).getByText("Not quite")).toBeTruthy();
  expect(within(screen.getByTestId("missed-3")).getByText("The answer")).toBeTruthy();
  expect(within(screen.getByTestId("missed-3")).queryByText("Not quite")).toBeNull();
  expect(screen.getByTestId("report-question-2")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("open-review-3"));
  expect(router.push).toHaveBeenCalledWith("/prep/review/7?q=3");
});

test("a CBT result names each subject's weakest topics and practises them", async () => {
  mockParams = { id: "7" };
  resultNow = cbtResult;
  await render(wrap(<ResultScreen />));
  expect(await screen.findByText("Weakest: Optics 1/6 · Waves 2/6", undefined, slow)).toBeTruthy();
  // Use of English had no weak topic: one button only.
  const go = screen.getAllByText("Practise my weak topics");
  expect(go).toHaveLength(1);
  await fireEvent.press(go[0]!);
  expect(router.push).toHaveBeenCalledWith("/prep/start?subject=5&topic=51,52&exam=jamb");
  expect(screen.queryByText(/Missed questions/)).toBeNull();
});

test("the player offers Report on a mock's question", async () => {
  const s = {
    ...finished, mode: "mock", finished_at: null, questions: [sq(1, "What is 7 + 5?", null, null)], created_at: "", ends_at: null, server_now: new Date().toISOString(),
    time_limit_seconds: 600, filters: null, blueprint_id: null, pack_id: null, pack_version: null, sat: null,
    clock: { ends_at: null, heartbeat_seconds: 30, left_seconds: 600, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 0 },
  } as unknown as Session;
  await render(wrap(<Player session={s} />));
  await fireEvent.press(screen.getByTestId("report-question-1"));
  await fireEvent.press(await screen.findByTestId("report-wrong_answer"));
  await fireEvent.press(screen.getByTestId("report-send"));
  await waitFor(() => expect(sent.find((x) => x.url.endsWith("/qbank/questions/1/reports"))?.body).toEqual({ reason: "wrong_answer" }));
});
