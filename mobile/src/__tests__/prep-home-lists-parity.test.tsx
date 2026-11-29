// Prep's home and lists as the website's (2026-11-15 parity pass):
// - Home's four figures, Sessions finished among them; Theory on Home and
//   on the Practice tab only where answers are marked (GET /prep/theory on);
// - a session row's kind, date and score, with a bar of how far it got;
//   History's Build a session when there is none;
// - Saved questions: how many, each one's subject, Practise when empty;
// - Mock exams: the learner's own mocks, in progress (time left) and finished;
// - a question's picture opens large.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import { configure } from "@/api/client";
import type { SessionItem } from "@/api/prep";
import { ToastHost } from "@/components/ui";
import Practice from "@/app/(app)/(tabs)/practice";
import History from "@/app/(app)/prep/history";
import Mocks from "@/app/(app)/prep/mocks";
import Saved, { savedLabel } from "@/app/(app)/prep/saved";
import { PrepHome, homeTiles } from "@/features/prep/Home";
import { QuestionImage } from "@/features/prep/QuestionImage";
import { barShares, kindOf, leftLine, sessionLine } from "@/features/prep/SessionRow";

// Screen focus as the router gives it: each screen's focus callback, kept
// so a test can come back to Home (mockFocus).
const mockFocused: (() => void)[] = [];
const mockFocus = () => { for (const f of mockFocused) f(); };
jest.mock("expo-router", () => {
  const React = jest.requireActual("react");
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => ({}),
    useFocusEffect: (fn: () => void) => {
      React.useEffect(() => { mockFocused.push(fn); fn(); return () => { mockFocused.splice(mockFocused.indexOf(fn), 1); }; }, [fn]);
    },
  };
});
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));
jest.setTimeout(30_000);

const slow = { timeout: 8000 };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const item = (over: Partial<SessionItem>): SessionItem => ({
  id: 1, answered: 10, blueprint_id: null, correct: 8, created_at: "2026-11-10T09:00:00Z", finished_at: "2026-11-10T09:30:00Z",
  kind: "standard", mode: "practice", pack_id: null, questions: 10, subject_id: 2, title: "Physics practice", left_seconds: null, ...over,
});
let theoryOn = true;
let sessions: SessionItem[] = [];
// GET /prep/sessions?mode=mock&kind=standard&state=..., by state.
let mocks: Record<string, SessionItem[]> = { open: [], finished: [] };
// GET /prep/blueprints: the published mock papers (none until staff make some).
const physicsPaper = { id: 5, status: "published", title: "WAEC Physics paper 2", subject_id: 2, targets: ["waec"], questions: 50, time_limit_minutes: 90, description: null,
  topics: [{ topic_id: 21, name: "Mechanics", count: 30 }, { topic_id: 22, name: "Waves", count: 20 }] };
let papers: unknown[] = [];
let saved: { items: unknown[]; total: number } = { items: [], total: 0 };
const reveal = { correct_answer: "12", explanation: "Because.", key_points: [], option_explanations: {}, explanation_image_key: null, explanation_image_size: null, practical: null };
const question = { type: "mcq", stem: "What is 7 + 5?", options: ["10", "12"], subject_id: 2, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null };

beforeEach(() => {
  theoryOn = true;
  sessions = [];
  mocks = { open: [], finished: [] };
  papers = [];
  saved = { items: [], total: 0 };
  (router.push as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const path = String(url).replace("https://app.danitex.org", "").split("?")[0];
    switch (path) {
      case "/api/v1/auth/me": return reply({ name: "Ada Okafor" });
      case "/api/v1/prep/theory": return reply({ on: theoryOn, subjects: [] });
      case "/api/v1/prep/progress":
        return reply({ answered: 120, since: "2026-09-01T00:00:00Z", weakest: [], scores: [
          { session_id: 1, percent: 60, finished_at: "2026-11-01T00:00:00Z" }, { session_id: 2, percent: 70, finished_at: "2026-11-02T00:00:00Z" },
          { session_id: 3, percent: 80, finished_at: "2026-11-03T00:00:00Z" }] });
      case "/api/v1/prep/sessions": {
        const state = new URL(String(url)).searchParams.get("state");
        return reply(state ? mocks[state] : sessions);
      }
      case "/api/v1/qbank/subjects": return reply([{ id: 2, name: "Physics" }]);
      case "/api/v1/prep/bookmarks": return reply(saved);
      case "/api/v1/forums/questions/discussed": return reply([]);
      case "/api/v1/prep/blueprints": return reply(papers);
      case "/api/v1/prep/set-texts": return reply([]);
    }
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

describe("Home and the Practice tab", () => {
  test("four figures, Sessions finished among them", async () => {
    sessions = [item({})];
    await render(wrap(<PrepHome />));
    expect(await screen.findByText("Sessions finished", undefined, slow)).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("Answered")).toBeTruthy();
    expect(screen.getByText("Average")).toBeTruthy();
  });

  test("coming back to Home shows the Carry on card as it is now, not as first read", async () => {
    // The APK test, 2026-11-17: "0 of 20 answered" after four answers until
    // Home was pulled down.
    sessions = [item({ id: 9, finished_at: null, answered: 0, questions: 20, title: "Maths practice" })];
    await render(wrap(<PrepHome />));
    expect(await screen.findByText("0 of 20 answered", undefined, slow)).toBeTruthy();
    sessions = [item({ id: 9, finished_at: null, answered: 4, questions: 20, title: "Maths practice" })];
    await act(async () => { mockFocus(); });
    expect(await screen.findByText("4 of 20 answered", undefined, slow)).toBeTruthy();
  });

  test("Theory's tile only where answers are marked; Saved takes its place", async () => {
    expect(homeTiles(true).map((t) => t.title)).toContain("Theory");
    expect(homeTiles(false).map((t) => t.title)).toEqual(["JAMB CBT", "Mock exams", "SAT", "Practicals", "Saved", "Packs"]);
    theoryOn = false;
    await render(wrap(<PrepHome />));
    expect(await screen.findByText("Saved", undefined, slow)).toBeTruthy();
    expect(screen.queryByText("Theory")).toBeNull();
  });

  test("the Practice tab lists Theory only when it is on", async () => {
    theoryOn = false;
    const off = await render(wrap(<Practice />));
    await waitFor(() => expect((globalThis.fetch as jest.Mock).mock.calls.some(([u]) => String(u).includes("/prep/theory"))).toBe(true), slow);
    expect(screen.queryByText("Theory")).toBeNull();
    await off.unmount();
    theoryOn = true;
    await render(wrap(<Practice />));
    expect(await screen.findByText("Theory", undefined, slow)).toBeTruthy();
  });
});

describe("a session row and History", () => {
  test("the kind, the date and the score; the bar's shares", () => {
    expect(kindOf({ kind: "cbt", mode: "mock" })).toBe("CBT practice");
    expect(kindOf({ kind: "standard", mode: "mock" })).toBe("Mock exam");
    expect(sessionLine(item({}))).toBe("Practice · 10 Nov · 8 of 10 · 80%");
    // A title that is only the kind does not say it twice.
    expect(sessionLine(item({ title: "Practice" }))).toBe("10 Nov · 8 of 10 · 80%");
    expect(barShares({ questions: 10, answered: 6, correct: 4 })).toEqual({ right: 0.4, seen: expect.closeTo(0.2) });
    expect(barShares({ questions: 0, answered: 0, correct: null })).toEqual({ right: 0, seen: 0 });
  });

  test("History draws each with its bar, and offers Build a session when there is none", async () => {
    sessions = [item({ id: 4, finished_at: null, correct: 3, answered: 5 })];
    const one = await render(wrap(<History />));
    expect(await screen.findByTestId("session-bar-4", undefined, slow)).toBeTruthy();
    expect(screen.getByText("Carry on")).toBeTruthy();
    await one.unmount();
    sessions = [];
    await render(wrap(<History />));
    await fireEvent.press(await screen.findByTestId("history-build", undefined, slow));
    expect(router.push).toHaveBeenCalledWith("/prep/start");
  });
});

describe("Saved questions", () => {
  test("how many are saved, and each one's subject", async () => {
    saved = { total: 1, items: [{ question_id: 9, saved_at: "2026-11-12T09:00:00Z", question, reveal }] };
    await render(wrap(<Saved />));
    expect(await screen.findByText("1 saved", undefined, slow)).toBeTruthy();
    expect(await screen.findByText("Physics · Saved 12 Nov", undefined, slow)).toBeTruthy();
    expect(savedLabel("", "2026-11-12T09:00:00Z")).toBe("Saved 12 Nov");
  });

  test("none saved offers Practise", async () => {
    await render(wrap(<Saved />));
    await fireEvent.press(await screen.findByTestId("saved-practise", undefined, slow));
    expect(router.push).toHaveBeenCalledWith("/prep/start");
  });
});

describe("Mock exams", () => {
  test("the learner's own mocks: in progress with time left, finished with the score", async () => {
    mocks = {
      open: [item({ id: 7, mode: "mock", title: "Physics mock exam", finished_at: null, correct: null, answered: 3, questions: 10, left_seconds: 754 })],
      finished: [item({ id: 6, mode: "mock", title: "Physics mock exam", correct: 6 })],
    };
    await render(wrap(<Mocks />));
    expect(await screen.findByText("In progress", undefined, slow)).toBeTruthy();
    expect(screen.getByText("Mock exam · 10 Nov · 3 of 10 answered · 12:34 left")).toBeTruthy();
    expect(screen.getByText("Finished")).toBeTruthy();
    expect(screen.getByText("Mock exam · 10 Nov · 6 of 10 · 60%")).toBeTruthy();
    // Only the learner's mocks are asked for, never CBT papers; no mock
    // papers published, no Mock papers section.
    const asked = (globalThis.fetch as jest.Mock).mock.calls.map(([u]) => String(u));
    expect(asked.filter((u) => u.includes("/prep/sessions")).every((u) => u.includes("mode=mock") && u.includes("kind=standard"))).toBe(true);
    expect(screen.queryByText("Mock papers")).toBeNull();
    await fireEvent.press(screen.getByTestId("session-7"));
    expect(router.push).toHaveBeenCalledWith("/prep/session/7");
    await fireEvent.press(screen.getByTestId("mocks-build"));
    expect(router.push).toHaveBeenCalledWith("/prep/start?mode=mock");
  });

  test("none yet: Build your own mock and nothing else", async () => {
    await render(wrap(<Mocks />));
    expect(await screen.findByText("No mocks yet", undefined, slow)).toBeTruthy();
    expect(screen.queryByText("In progress")).toBeNull();
    expect(screen.getByTestId("mocks-build")).toBeTruthy();
  });

  test("published mock papers come first; What is on it opens a paper's topics", async () => {
    papers = [physicsPaper, { ...physicsPaper, id: 6, status: "draft", title: "Draft paper" }];
    mocks = { open: [], finished: [item({ id: 6, mode: "mock", title: "Physics mock exam", correct: 6 })] };
    await render(wrap(<Mocks />));
    const open = await screen.findByTestId("mock-topics-5", undefined, slow);
    expect(screen.getByText("Mock papers")).toBeTruthy();
    expect(screen.queryByText("Draft paper")).toBeNull();
    // The title names the paper; its exams are the staff's filter, not shown.
    expect(screen.queryByText("WAEC")).toBeNull();
    expect(await screen.findByText("Finished", undefined, slow)).toBeTruthy();
    expect(screen.queryByText("Mechanics")).toBeNull();
    await fireEvent.press(open);
    expect(screen.getByText("Mechanics")).toBeTruthy();
    expect(screen.getByText("30")).toBeTruthy();
    expect(screen.getByText("Start mock")).toBeTruthy();
  });

  test("time left, and time up in the grace before the server closes it", () => {
    expect(leftLine({ finished_at: null, left_seconds: 3725 })).toBe("1:02:05 left");
    expect(leftLine({ finished_at: null, left_seconds: 0 })).toBe("Time up");
    expect(leftLine({ finished_at: "2026-11-10T09:30:00Z", left_seconds: null })).toBe("");
    expect(leftLine({ finished_at: null, left_seconds: null })).toBe("");
  });
});

test("a question's picture opens large, and closes", async () => {
  await render(wrap(<QuestionImage imageKey="q/graph.png" size={{ width: 800, height: 600 }} alt="The question's picture" />));
  expect(screen.queryByTestId("zoom-view")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Open the question's picture"));
  const zoom = await screen.findByTestId("zoom-view");
  expect(within(zoom).getByLabelText("The question's picture")).toBeTruthy();
  await fireEvent.press(within(zoom).getByLabelText("Close"));
  await waitFor(() => expect(screen.queryByTestId("zoom-view")).toBeNull());
});
