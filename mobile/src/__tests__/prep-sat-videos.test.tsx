// The SAT screen's videos (app/(app)/prep/sat/index.tsx): the videos marked
// as made for the SAT (GET /videos/for-exam/sat), titled without the "SAT: "
// the screen already says, each opening the app's own player; no section
// at all while there are none.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import SatHome from "@/app/(app)/prep/sat/index";
import { satVideoTitle } from "@/features/prep/sat";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));

const slow = { timeout: 8000 };
const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const setup = {
  sections: [{ section: "math", name: "Math", full_questions: 22, short_questions: 6, minutes: 35 }],
  domains: [], break_minutes: 10,
};
const video = (id: number, title: string) => ({ id, title, question_id: null, topic_id: 40, duration_seconds: 412, captions: [],
  player_url: "", playback: "hls", require_signed: false, status: "ready", updated_at: "2026-11-10T10:00:00Z" });
let videos: unknown[];
let asked: string[];

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

beforeEach(() => {
  mockPush.mockReset();
  asked = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const path = String(url).replace("https://app.danitex.org", "").split("?")[0]!;
    asked.push(path);
    if (path === "/api/v1/prep/sat/setup") return reply(setup);
    if (path === "/api/v1/prep/sat/mocks") return reply([]);
    if (path === "/api/v1/videos/for-exam/sat") return reply(videos);
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
});

test("the title loses the SAT the screen already says, and nothing else", () => {
  expect(satVideoTitle("SAT: Circles and arcs")).toBe("Circles and arcs");
  expect(satVideoTitle("Completing the square")).toBe("Completing the square");
});

test("lists the SAT videos by their mark; a card opens the app's player", async () => {
  videos = [video(300, "SAT: Linear equations in one variable"), video(301, "SAT: Systems of two linear equations")];
  await render(wrap(<SatHome />));
  expect(await screen.findByText("SAT videos", {}, slow)).toBeTruthy();
  expect(screen.getByText("Linear equations in one variable")).toBeTruthy();
  expect(screen.queryByText("SAT: Linear equations in one variable")).toBeNull();
  expect(asked).toContain("/api/v1/videos/for-exam/sat");
  await fireEvent.press(screen.getByTestId("video-301"));
  expect(mockPush).toHaveBeenCalledWith("/learn/video/301");
});

test("no SAT videos section while there are none", async () => {
  videos = [];
  await render(wrap(<SatHome />));
  await screen.findByText("Practise by domain", {}, slow);
  expect(screen.queryByTestId("sat-videos")).toBeNull();
});
