// Prep parity, smaller pieces: the SAT reference sheet (the website's own
// formulas), the search across every lesson on the Learn tab, and a CBT's
// full papers over time. (The listening speed is learn-listen.test.tsx's.)
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { TextInput } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import Learn from "@/app/(app)/(tabs)/learn";
import { SatReference } from "@/features/prep/SatReference";
import { describeTrend, trendOf, trendPoints } from "@/features/prep/cbt";
import { referenceRows } from "../../../web/src/prep/sat/reference";

const mockPush = jest.fn();
// The Learn tab's focus effect, kept so a test can leave the tab.
const mockFocus: (() => (() => void) | void)[] = [];
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (f: () => (() => void) | void) => { mockFocus.push(f); },
}));
// MathJax draws each formula; its SVG is not what is under test.
jest.mock("@/components/MathText", () => {
  const { Text } = jest.requireActual("react-native");
  return { MathText: ({ text }: { text: string }) => <Text>{text}</Text> };
});

let sent: string[];
const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

beforeEach(() => {
  sent = [];
  mockPush.mockReset();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    sent.push(u);
    const path = u.replace("https://app.danitex.org", "").split("?")[0];
    switch (path) {
      case "/api/v1/readings/subjects": return reply({ subjects: [{ id: 1, name: "Chemistry", readings: 12, levels: [] }] });
      case "/api/v1/videos/search": return reply([]);
      case "/api/v1/library": return reply([]);
      case "/api/v1/readings": return reply({ readings: [
        { id: 44, title: "The mole", subject_id: 1, summary: "Counting particles by weighing", topic_id: 3 },
        { id: 45, title: "Moles of gas", subject_id: 1, summary: "Gas volume", topic_id: 4 },
        { id: 46, title: "Molar mass", subject_id: 1, summary: "Mass per mole", topic_id: 5 },
      ], topic_videos: { 3: 2, 4: 1 }, more: false });
    }
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const slow = { timeout: 8000 };

test("the SAT reference sheet lists the website's formulas", async () => {
  await render(wrap(<SatReference open onClose={() => {}} />));
  for (const r of referenceRows) expect(screen.getByText(r.name)).toBeTruthy();
  expect(screen.getByText(/radians of arc in a circle/)).toBeTruthy();
});

test("the Learn tab searches every lesson once typing pauses", async () => {
  await render(wrap(<Learn />));
  await screen.findByTestId("subject-1", {}, slow);
  await fireEvent.changeText(screen.getByTestId("lessons-search"), "mole");
  // A lesson opened, the box gives up the keyboard first (an iPhone gave it
  // back on return, over the tab bar), and again whenever the tab is left.
  // The test renderer's TextInput: its methods are mocks shared by every box.
  const blur = (TextInput.prototype as unknown as { blur: jest.Mock }).blur;
  blur.mockClear();
  await fireEvent.press(await screen.findByTestId("lesson-hit-44", {}, slow));
  expect(mockPush).toHaveBeenCalledWith("/learn/lesson/44");
  expect(blur).toHaveBeenCalledTimes(1);
  (mockFocus[mockFocus.length - 1]!() as () => void)();
  expect(blur).toHaveBeenCalledTimes(2);
  expect(screen.getByText("Chemistry · Counting particles by weighing")).toBeTruthy();
  expect(within(screen.getByTestId("lesson-hit-44")).getByText("2 videos")).toBeTruthy();
  expect(within(screen.getByTestId("lesson-hit-45")).getByText("Video")).toBeTruthy();
  expect(within(screen.getByTestId("lesson-hit-46")).queryByText(/video/i)).toBeNull();
  expect(screen.getByTestId("lessons-search").props.maxLength).toBe(200);
  // The subjects give way to the results while searching.
  expect(screen.queryByTestId("subject-1")).toBeNull();
  const asked = sent.filter((u) => u.includes("/api/v1/readings?"));
  expect(asked).toHaveLength(1);
  expect(asked[0]).toContain("q=mole");
  await fireEvent.changeText(screen.getByTestId("lessons-search"), "");
  await waitFor(() => expect(screen.getByTestId("subject-1")).toBeTruthy(), slow);
});

test("a CBT's full papers over time: finished ones out of 400, oldest first, said in words", () => {
  const a = (id: number, score: number | null, max = 400, finished = true) =>
    ({ id, title: "Paper", score, max, finished_at: finished ? "2026-11-01T09:00:00Z" : null, created_at: "2026-11-01T08:00:00Z", questions: 180, answered: 180 }) as never;
  // Newest first, as the API lists them.
  const list = [a(4, 250), a(3, null, 400, false), a(2, 90, 100), a(1, 200)];
  const t = trendOf(list);
  expect(t.map((x: { id: number }) => x.id)).toEqual([1, 4]);
  expect(describeTrend(t)).toBe("Your last 2 full papers: latest 250 of 400, up 50 from your first (200); best 250.");
  expect(describeTrend([])).toBe("No full papers finished yet.");
  expect(trendPoints(t).map((p) => p.percent)).toEqual([50, 62.5]);
});
