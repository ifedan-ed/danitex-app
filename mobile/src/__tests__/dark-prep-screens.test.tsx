// The Prep screens in dark: the result's score in the scheme's ok/warn/danger
// (pass and fail read on the dark page), the review's grid cells filled with
// the dark ok/danger and their numbers cut out in the card's colour, and a
// list screen's text on the dark palette. Light keeps its old values.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, fireEvent, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ResultScreen from "@/app/(app)/prep/result/[id]";
import ReviewScreen from "@/app/(app)/prep/review/[id]";
import Saved from "@/app/(app)/prep/saved";
import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { contrast, palettes, SchemeProvider, type Scheme } from "@/lib/theme";

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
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
const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const reveal = { correct_answer: "12", explanation: "Because 12.", key_points: [], option_explanations: {}, explanation_image_key: null, explanation_image_size: null, practical: null };
const question = (stem: string) => ({ type: "mcq", stem, options: ["10", "12", "13"], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null });
const sq = (id: number, stem: string, answer: string | null, correct: boolean | null) => ({ id, answer, correct, flagged: false, bookmarked: false, group: null, reveal, question: question(stem) });
const session = {
  id: 7, kind: "standard", mode: "practice", title: "Practice", groups: [], sections: [], position: null, finished_at: "2026-11-13T10:00:00Z", sat: null,
  questions: [sq(1, "What is 7 + 5?", "12", true), sq(2, "What is 6 + 6?", "10", false)],
};
let percent = 33;

beforeEach(() => {
  mockParams = { id: "7" };
  percent = 33;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/prep/sessions/7/result")) {
      return reply({ session_id: 7, title: "Practice", mode: "practice", percent, previous_percent: null, correct: 1, questions: 2, answered: 2,
        seconds: 60, time_used_seconds: 60, seconds_per_answer: 30, missed: [], cbt: null, topics: [], weakest: null });
    }
    if (u.endsWith("/prep/sessions/7")) return reply(session);
    if (u.includes("/prep/bookmarks")) return reply({ items: [{ question_id: 1, saved_at: "2026-11-01T09:00:00Z", question: question("Saved stem"), reveal }], total: 1 });
    if (u.includes("/qbank/subjects")) return reply([]);
    if (u.includes("/forums/questions/discussed")) return reply([]);
    return reply({});
  }) as typeof fetch;
});

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode, scheme: Scheme) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return (
    <SchemeProvider scheme={scheme}>
      <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>
    </SchemeProvider>
  );
};

describe("the result's score", () => {
  test.each(["light", "dark"] as const)("a fail is the %s danger, a pass the ok, and both read on the page", async (scheme) => {
    const p = palettes[scheme];
    await render(wrap(<ResultScreen />, scheme));
    expect(await screen.findByTestId("result-score", undefined, slow)).toHaveStyle({ color: p.danger });
    expect(contrast(p.danger, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(screen.getByText("Practice")).toHaveStyle({ color: p.text });
  });

  test("a pass in dark is dark's ok", async () => {
    percent = 80;
    await render(wrap(<ResultScreen />, "dark"));
    expect(await screen.findByTestId("result-score", undefined, slow)).toHaveStyle({ color: palettes.dark.ok });
    expect(contrast(palettes.dark.ok, palettes.dark.bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the review's grid", () => {
  test.each(["light", "dark"] as const)("in %s, a right cell is ok, a wrong one danger, each number readable on its fill", async (scheme) => {
    const p = palettes[scheme];
    await render(wrap(<ReviewScreen />, scheme));
    expect(await screen.findByText("What is 7 + 5?", undefined, slow)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("review-grid"));
    const right = await screen.findByTestId("review-cell-1");
    const wrong = screen.getByTestId("review-cell-2");
    expect(right).toHaveStyle({ backgroundColor: p.ok });
    expect(wrong).toHaveStyle({ backgroundColor: p.danger });
    // Light keeps its white number; dark's is the dark card on the lighter fills.
    expect(within(right).getByText("1")).toHaveStyle({ color: scheme === "light" ? "#ffffff" : p.card });
    for (const fill of [p.ok, p.danger]) expect(contrast(p.card, fill)).toBeGreaterThanOrEqual(4.5);
    // The footer bar is the scheme's card.
    expect(screen.getByText("1 / 2")).toHaveStyle({ color: p.text });
  });
});

describe("a list screen", () => {
  test("Saved questions' count is dark's muted text", async () => {
    await render(wrap(<Saved />, "dark"));
    expect(await screen.findByTestId("saved-count", undefined, slow)).toHaveStyle({ color: palettes.dark.muted });
  });
});
