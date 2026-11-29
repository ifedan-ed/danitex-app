// Dark mode in Prep: rendered under a dark scheme, Home, a question, a
// session's row and a practical's 0/1 cell take the dark palette's tokens,
// a text field sits on the dark field ground, and a question's picture
// stays on white paper, as the website's --paper keeps it.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import type { SessionItem } from "@/api/prep";
import { ToastHost } from "@/components/ui";
import { PrepHome } from "@/features/prep/Home";
import { BitCell } from "@/features/prep/PracticalParts";
import { QuestionImage } from "@/features/prep/QuestionImage";
import { QuestionView } from "@/features/prep/QuestionView";
import { SessionRow } from "@/features/prep/SessionRow";
import { BrandProvider } from "@/lib/brand";
import { brandFrom, palettes, SchemeProvider } from "@/lib/theme";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));
jest.setTimeout(30_000);

const dark = palettes.dark;
const slow = { timeout: 8000 };
const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

beforeEach(() => {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const path = String(url).replace("https://app.danitex.org", "").split("?")[0];
    switch (path) {
      case "/api/v1/auth/me": return reply({ name: "Ada Okafor" });
      case "/api/v1/prep/theory": return reply({ on: true, subjects: [] });
      case "/api/v1/prep/progress": return reply({ answered: 0, since: null, weakest: [], scores: [] });
      case "/api/v1/prep/sessions": return reply([]);
      case "/api/v1/qbank/subjects": return reply([]);
    }
    return reply({});
  }) as typeof fetch;
});

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const inDark = (node: ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return (
    <SchemeProvider scheme="dark"><BrandProvider>
      <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>
    </BrandProvider></SchemeProvider>
  );
};

test("Home: the page, the greeting and the Start practising arrow's ground are dark's", async () => {
  const view = await render(inDark(<PrepHome />));
  expect(await screen.findByText(/Ada/, {}, slow)).toHaveStyle({ color: dark.text });
  expect(screen.getByTestId("prep-home")).toHaveStyle({ backgroundColor: dark.bg });
  // The arrow's circle is the text colour on the brand, which in dark is
  // not white (the brand is lightened to read on the dark card).
  const onPrimary = brandFrom(null, "dark").onPrimary;
  expect(screen.getByTestId("start-practising")).toHaveStyle({ backgroundColor: brandFrom(null, "dark").primary });
  expect(screen.getByText("Start practising")).toHaveStyle({ color: onPrimary });
  await view.unmount();
});

const mcq = { type: "mcq", stem: "What is 7 + 5?", options: ["10", "12"], subject_id: 2, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null };

test("a question: its card and options are dark's, and a typed answer sits on the dark field ground", async () => {
  const view = await render(inDark(<QuestionView question={mcq as never} label="Question 1" given={null} correct={null} reveal={null} locked={false} testID="q" />));
  expect(screen.getByTestId("q")).toHaveStyle({ backgroundColor: dark.card });
  expect(screen.getByText("Question 1")).toHaveStyle({ color: dark.subtle });
  expect(screen.getByTestId("option-0")).toHaveStyle({ backgroundColor: dark.card, borderColor: dark.border });
  await view.unmount();

  const blank = { ...mcq, type: "fill_blank", options: null };
  const typed = await render(inDark(<QuestionView question={blank as never} label="Question 2" given={null} correct={null} reveal={null} locked={false} />));
  expect(screen.getByLabelText("Your answer")).toHaveStyle({ backgroundColor: dark.input, color: dark.text });
  await typed.unmount();
});

test("a question's picture stays on white paper in dark", async () => {
  const view = await render(inDark(<QuestionImage imageKey="q/graph.png" size={{ width: 800, height: 600 }} alt="The question's picture" />));
  expect(screen.getByLabelText("The question's picture")).toHaveStyle({ backgroundColor: dark.paper });
  expect(dark.paper).toBe("#ffffff");
  await view.unmount();
});

test("a session's row: its title and line are dark's text colours", async () => {
  const s: SessionItem = {
    id: 1, answered: 10, blueprint_id: null, correct: 8, created_at: "2026-11-10T09:00:00Z", finished_at: "2026-11-10T09:30:00Z",
    kind: "standard", mode: "practice", pack_id: null, questions: 10, subject_id: 2, title: "Physics practice", left_seconds: null,
  };
  const view = await render(inDark(<SessionRow s={s} />));
  expect(screen.getByText("Physics practice")).toHaveStyle({ color: dark.text });
  expect(screen.getByTestId("session-bar-1")).toHaveStyle({ backgroundColor: dark.well });
  await view.unmount();
});

test("a practical's 0/1 cell: the field ground when off, the brand's own text colour when on", async () => {
  const view = await render(inDark(<BitCell value="1" label="Q" onChange={() => {}} />));
  expect(screen.getByTestId("bit-Q-0")).toHaveStyle({ backgroundColor: dark.input });
  expect(screen.getByTestId("bit-Q-1")).toHaveStyle({ backgroundColor: dark.primary });
  expect(screen.getByText("1")).toHaveStyle({ color: dark.primaryFg });
  await view.unmount();
});
