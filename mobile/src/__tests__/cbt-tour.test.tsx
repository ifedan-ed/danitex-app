// "How the CBT works" in the app (features/prep/CbtTour.tsx, cbtTour.ts;
// web/src/prep/cbt/CbtTour.tsx): before a phone's first paper the tour
// comes up instead of the paper, ends in starting it, and is kept as seen;
// the next paper starts straight away; the help button opens it to read
// at any time without starting anything.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import Cbt from "@/app/(app)/prep/cbt";
import { TOUR_SEEN_KEY, tourClockLine, tourSeen, tourSteps as stepsFor } from "@/features/prep/cbtTour";

// The steps' titles do not change with the clock; the default clock's.
const tourSteps = stepsFor("pause");

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));

let started: unknown[];
const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const setup = {
  english: { id: 1, name: "Use of English", available: 80, full: 60, short: 20 },
  subjects: [{ id: 2, name: "Chemistry", available: 80, full: 40, short: 15 }],
  years: [],
  shape: { full_questions: 180, minutes: 120 },
};

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

beforeEach(async () => {
  await AsyncStorage.clear();
  started = [];
  mockPush.mockReset();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url).replace("https://app.danitex.org", "").split("?")[0];
    if (path === "/api/v1/prep/cbt/setup") return reply(setup);
    if (path === "/api/v1/prep/cbt/attempts") return reply([]);
    if (path === "/api/v1/prep/cbt" && init?.method === "POST") { started.push(JSON.parse(String(init.body))); return reply({ id: 77 }); }
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
});

const slow = { timeout: 8000 };

// One subject, so the paper can start with a single tap.
async function choose() {
  await render(wrap(<Cbt />));
  await fireEvent.press(await screen.findByText("One subject", {}, slow));
  await fireEvent.press(screen.getByTestId("cbt-subject-2"));
}

test("a phone's first paper: the tour first, kept as seen, ending in the paper", async () => {
  await choose();
  await fireEvent.press(screen.getByTestId("cbt-start"));
  await screen.findByText(tourSteps[0]!.title, {}, slow);
  expect(screen.getByText("Answered")).toBeTruthy();
  expect(started).toHaveLength(0);
  await waitFor(async () => expect(await AsyncStorage.getItem(TOUR_SEEN_KEY)).toBe("1"));
  for (let i = 1; i < tourSteps.length; i++) {
    await fireEvent.press(screen.getByTestId("cbt-tour-next"));
    expect(screen.getByText(tourSteps[i]!.title)).toBeTruthy();
  }
  expect(screen.getByText(/not JAMB's score and predicts nothing/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("cbt-tour-start"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/prep/session/77"), slow);
  expect(started).toEqual([{ subject_ids: [2] }]);
});

test("the tour can be skipped from its first step, starting the paper", async () => {
  await choose();
  await fireEvent.press(screen.getByTestId("cbt-start"));
  await fireEvent.press(await screen.findByTestId("cbt-tour-skip", {}, slow));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/prep/session/77"), slow);
});

test("once seen, a paper starts straight away", async () => {
  await AsyncStorage.setItem(TOUR_SEEN_KEY, "1");
  await choose();
  await fireEvent.press(screen.getByTestId("cbt-start"));
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith("/prep/session/77"), slow);
  expect(screen.queryByText(tourSteps[0]!.title)).toBeNull();
});

test("the help button opens the tour to read, and starts nothing", async () => {
  await AsyncStorage.setItem(TOUR_SEEN_KEY, "1");
  await render(wrap(<Cbt />));
  await fireEvent.press(await screen.findByTestId("cbt-tour-open", {}, slow));
  await screen.findByText(tourSteps[0]!.title);
  expect(screen.queryByTestId("cbt-tour-skip")).toBeNull();
  for (let i = 1; i < tourSteps.length; i++) await fireEvent.press(screen.getByTestId("cbt-tour-next"));
  await fireEvent.press(screen.getByTestId("cbt-tour-done"));
  await waitFor(() => expect(screen.queryByTestId("cbt-tour")).toBeNull());
  expect(started).toHaveLength(0);
});

test("the clock step says what the chosen clock does: stops by default, runs on only when chosen", async () => {
  await AsyncStorage.setItem(TOUR_SEEN_KEY, "1");
  await render(wrap(<Cbt />));
  await fireEvent.press(await screen.findByTestId("cbt-tour-open", {}, slow));
  await fireEvent.press(await screen.findByTestId("cbt-tour-next"));
  expect(screen.getByText(tourClockLine("pause"))).toBeTruthy();
  expect(screen.getByText(/the clock stops until you come back/)).toBeTruthy();
  expect(screen.queryByText(/keeps running/)).toBeNull();
  await fireEvent.press(screen.getByTestId("cbt-tour-next"));
  await fireEvent.press(screen.getByTestId("cbt-tour-done"));
  await waitFor(() => expect(screen.queryByTestId("cbt-tour")).toBeNull());
  // The real clock chosen: the same step says it runs on.
  await fireEvent.press(screen.getByText("Runs on, as JAMB's"));
  await fireEvent.press(screen.getByTestId("cbt-tour-open"));
  await fireEvent.press(await screen.findByTestId("cbt-tour-next"));
  expect(screen.getByText(tourClockLine("real"))).toBeTruthy();
  expect(screen.queryByText(/the clock stops until you come back/)).toBeNull();
});

test("a phone whose storage fails is shown the tour again", async () => {
  const spy = jest.spyOn(AsyncStorage, "getItem").mockRejectedValueOnce(new Error("no storage"));
  expect(await tourSeen()).toBe(false);
  spy.mockRestore();
});
