// The JAMB CBT setup against the website's CbtSetupPage (2026-11-15 parity
// pass): the last full paper's subjects come chosen; each subject numbered
// in the order chosen, closed at three or when the bank has none, and
// saying what the bank has for the paper; the set texts of the subjects on
// the paper offered and sent; the time as the API works it out (rounded
// up); and the past papers with each subject's score.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import Cbt from "@/app/(app)/prep/cbt";
import { TOUR_SEEN_KEY } from "@/features/prep/cbtTour";
import { cbtPlan, hours, noCbtChoice, subjectLine } from "@/features/prep/cbt";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.setTimeout(30_000);

const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const novel = { id: 70, subject_id: 1, name: "English: The Life Changer", description: "", general_practice: false, questions: 12, group: "", group_sort: 0 };
const setupBody = {
  english: { id: 1, name: "Use of English", slug: "english", available: 80, full: 60, short: 15, set_texts: [novel] },
  subjects: [
    { id: 2, name: "Chemistry", slug: "chemistry", available: 80, full: 40, short: 10, set_texts: null },
    { id: 3, name: "Physics", slug: "physics", available: 30, full: 40, short: 10, set_texts: null },
    { id: 4, name: "Biology", slug: "biology", available: 50, full: 40, short: 10, set_texts: null },
    { id: 5, name: "Economics", slug: "economics", available: 0, full: 40, short: 10, set_texts: null },
    { id: 6, name: "Government", slug: "government", available: 45, full: 40, short: 10, set_texts: null },
  ],
  years: [], last: [4, 2, 99, 3],
  shape: { full_questions: 180, minutes: 120 },
};

let started: Record<string, unknown>[];
let setupAsked: string[];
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
  // The tour has been seen: Start goes straight to the paper.
  await AsyncStorage.setItem(TOUR_SEEN_KEY, "1");
  started = [];
  setupAsked = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const full = String(url).replace("https://app.danitex.org", "");
    const path = full.split("?")[0];
    if (path === "/api/v1/prep/cbt/setup") { setupAsked.push(full); return reply(setupBody); }
    if (path === "/api/v1/prep/cbt/attempts") {
      return reply([{ id: 9, title: "JAMB UTME practice", created_at: "2026-11-01T10:00:00Z", finished_at: "2026-11-01T12:00:00Z", questions: 180, answered: 170,
        score: 250, max: 400, sections: [{ name: "Use of English", score: 70 }, { name: "Biology", score: 60 }] }]);
    }
    if (path === "/api/v1/prep/cbt" && init?.method === "POST") { started.push(JSON.parse(String(init.body))); return reply({ id: 77 }); }
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
});

test("the last full paper's subjects come chosen, numbered in the order chosen", async () => {
  await render(wrap(<Cbt />));
  // 99 is no longer in the bank: dropped; three at most.
  await waitFor(() => expect(screen.getByTestId("cbt-chosen").props.children).toBe("3 of 3 chosen"));
  expect(within(screen.getByTestId("cbt-subject-4")).getByText("1")).toBeTruthy();
  expect(within(screen.getByTestId("cbt-subject-2")).getByText("2")).toBeTruthy();
  expect(within(screen.getByTestId("cbt-subject-3")).getByText("3")).toBeTruthy();
  // A fourth is closed while three are chosen; one with no questions always.
  expect(screen.getByTestId("cbt-subject-6").props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId("cbt-subject-5").props.accessibilityState.disabled).toBe(true);
  expect(within(screen.getByTestId("cbt-subject-5")).getByText("No questions yet")).toBeTruthy();
  expect(within(screen.getByTestId("cbt-subject-3")).getByText("30 of 40 in the bank")).toBeTruthy();
  // Dropping one opens the others again.
  await fireEvent.press(screen.getByTestId("cbt-subject-2"));
  expect(screen.getByTestId("cbt-subject-6").props.accessibilityState.disabled).toBe(false);
  expect(within(screen.getByTestId("cbt-subject-3")).getByText("2")).toBeTruthy();
});

test("a paper the bank is short for starts with what there is", async () => {
  await render(wrap(<Cbt />));
  const start = await screen.findByText("Start with 170 questions");
  expect(screen.getByText("Physics has 30 of the 40 it needs. Sit what there is, with the time cut to match, or choose another subject.")).toBeTruthy();
  await fireEvent.press(start);
  await waitFor(() => expect(started).toHaveLength(1));
  expect(started[0]).toEqual({ subject_ids: [4, 2, 3], allow_fewer: true });
});

test("the set texts of the subjects on the paper are offered, counted in and sent", async () => {
  await render(wrap(<Cbt />));
  // None added until chosen, in the book picker's sheet.
  expect(await screen.findByLabelText("Set texts: None")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("pick-books"));
  await fireEvent.press(await screen.findByTestId("book-70"));
  await fireEvent.press(screen.getByTestId("books-done"));
  // The setup is asked again with the book, so its counts include it.
  await waitFor(() => expect(setupAsked.some((u) => u.includes("include_set_ids=70"))).toBe(true));
  await fireEvent.press(screen.getByTestId("cbt-start"));
  await waitFor(() => expect(started).toHaveLength(1));
  expect(started[0]).toMatchObject({ subject_ids: [4, 2, 3], include_set_ids: [70] });
});

test("past papers show each subject's score", async () => {
  await render(wrap(<Cbt />));
  expect(await screen.findByText(/Use of English 70 · Biology 60/)).toBeTruthy();
});

test("the plan: time rounded up as the API does, scored out of 100 a subject", () => {
  const setup = { ...setupBody, last: [] } as never;
  const one = cbtPlan(setup, { ...noCbtChoice, mode: "single", single: 2, length: "short" });
  // 10 of 180 questions of 120 minutes is 6.67: the API gives 7.
  expect(one.minutes).toBe(7);
  expect(one.ready).toBe(true);
  expect(cbtPlan(setup, { ...noCbtChoice, mode: "single", single: 5 }).missing).toBe("The bank has no JAMB Economics questions yet.");
  expect(hours(120)).toBe("2 hours");
  expect(hours(135)).toBe("2 hours 15 min");
  expect(hours(1)).toBe("1 minute");
  expect(hours(45)).toBe("45 minutes");
  expect(subjectLine({ available: 1234, full: 40, short: 10 }, "full")).toEqual({ text: "1,234 questions", short: false });
});
