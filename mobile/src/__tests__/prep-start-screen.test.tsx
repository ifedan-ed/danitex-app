// The session builder (app/(app)/prep/start.tsx) against a stand-in API
// that counts and deals from a small bank with the server's rules: a search
// at the top finds a topic in any subject; the subject comes from a
// searchable sheet, topics from a tree (a branch
// with what is under it), exams and years from their own sheet, and every
// option the website's builder has reaches POST /prep/sessions as the
// website sends it: difficulty, which questions, the count (never above
// what there is), a mock with or without a time limit, and the real clock.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import StartScreen from "@/app/(app)/prep/start";
import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));

type Sent = { url: string; method: string; body: Record<string, unknown> | undefined };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const subjects = [{ id: 1, name: "Biology" }, { id: 2, name: "Physics" }, { id: 3, name: "Latin" }];
const targets = [{ id: 10, slug: "waec", name: "WAEC", kind: "exam" }, { id: 11, slug: "jamb", name: "JAMB", kind: "exam" },
  { id: 12, slug: "bece", name: "BECE", kind: "exam" }, { id: 14, slug: "jss1", name: "JSS1", kind: "level" },
  { id: 15, slug: "jss2", name: "JSS2", kind: "level" }, { id: 6, slug: "ss1", name: "SS1", kind: "level" }];
const topics = [
  { id: 20, subject_id: 2, name: "Mechanics", parent_id: null, sort_order: 1 },
  { id: 21, subject_id: 2, name: "Motion graphs", parent_id: 20, sort_order: 1 },
  { id: 22, subject_id: 2, name: "Forces", parent_id: 20, sort_order: 2 },
  { id: 30, subject_id: 2, name: "Waves", parent_id: null, sort_order: 2 },
  { id: 40, subject_id: 1, name: "Photosynthesis", parent_id: null, sort_order: 1 },
];
// A small bank the stand-in API counts and deals from with the server's
// rules (POST /prep/sessions/available, /facets): a topic with everything
// under it, a difficulty, an exam with its years. Every count the screen
// shows must be what /available says for that choice.
// A junior question also has its class (level), beside its BECE exam.
type Q = { id: number; subject: number; topics: number[]; difficulty: string; exam?: [string, number]; level?: string };
const bank: Q[] = [];
const addQs = (k: number, q: Omit<Q, "id">) => { for (let i = 0; i < k; i++) bank.push({ id: bank.length + 1, ...q }); };
addQs(30, { subject: 2, topics: [21], difficulty: "easy", exam: ["waec", 2019] });
addQs(20, { subject: 2, topics: [22], difficulty: "medium", exam: ["waec", 2020] });
addQs(30, { subject: 2, topics: [22], difficulty: "easy" });
addQs(40, { subject: 2, topics: [30], difficulty: "hard", exam: ["jamb", 2019] });
addQs(40, { subject: 1, topics: [40], difficulty: "medium", exam: ["waec", 2019] });
const examId: Record<string, string> = { waec: "10", jamb: "11", bece: "12", jss1: "14", jss2: "15" };
// Its targets, as the server reads question_targets: the exam and the class.
const aims = (q: Q) => [...(q.exam ? [q.exam[0]] : []), ...(q.level ? [q.level] : [])];
type Body = { subject_id?: number; topic_ids?: number[]; difficulty?: string; targets?: string[]; years?: number[]; types?: string[]; which?: string };
const matches = (q: Q, b: Body, skip?: string) =>
  (skip === "subject" || !b.subject_id || q.subject === b.subject_id)
  && (skip === "topic" || !b.topic_ids?.length || q.topics.some((t) => b.topic_ids!.includes(t)))
  && (skip === "difficulty" || !b.difficulty || q.difficulty === b.difficulty)
  && (skip === "target" || !b.targets?.length || (b.targets.some((t) => aims(q).includes(t)) && (skip === "year" || !b.years?.length || (!!q.exam && b.years.includes(q.exam[1])))));
const availableOf = (b: Body) => (b.types?.includes("practical") && b.types.length === 1 ? 0 : bank.filter((q) => matches(q, b)).length);
const under = (id: number): number[] => [id, ...topics.filter((t) => t.parent_id === id).flatMap((t) => under(t.id))];
const facetsOf = (b: Body) => {
  const tally = (list: [string, number][]) => {
    const m = new Map<string, number>();
    for (const [v, k] of list) m.set(v, (m.get(v) ?? 0) + k);
    return [...m].map(([value, count]) => ({ value, count }));
  };
  const subject = tally(bank.filter((q) => matches(q, b, "subject")).map((q) => [String(q.subject), 1]));
  const topic = topics.filter((t) => !b.subject_id || t.subject_id === b.subject_id)
    .map((t) => ({ value: String(t.id), count: bank.filter((q) => matches(q, b, "topic") && q.topics.some((x) => under(t.id).includes(x))).length }))
    .filter((f) => f.count > 0);
  const difficulty = tally(bank.filter((q) => matches(q, b, "difficulty")).map((q) => [q.difficulty, 1]));
  const target = tally(bank.filter((q) => matches(q, b, "target") && (!b.years?.length || (!!q.exam && b.years.includes(q.exam[1]))))
    .flatMap((q) => aims(q).map((t) => [examId[t], 1] as [string, number])));
  const year = tally(bank.filter((q) => matches({ ...q }, { ...b, years: [] }) && q.exam && (!b.targets?.length || b.targets.includes(q.exam[0]))).map((q) => [String(q.exam![1]), 1]));
  return { subject, topic, difficulty, target, year };
};

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  // A phone-wide frame with no insets: the bar at the foot reads the bottom inset.
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

beforeEach(() => {
  sent = [];
  mockParams = {};
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url), method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    sent.push({ url: u, method, body });
    const path = u.replace("https://app.danitex.org", "").split("?")[0];
    switch (path) {
      case "/api/v1/qbank/subjects": return reply(subjects);
      case "/api/v1/qbank/targets": return reply(targets);
      case "/api/v1/site": return reply({ limits: { prep_default_questions: 20, prep_default_mock_minutes: 45 } });
      case "/api/v1/prep/schools": return reply([]);
      case "/api/v1/prep/sessions/facets": return reply(facetsOf(body ?? {}));
      case "/api/v1/qbank/topics": return reply(u.includes("subject_id=0") ? topics : topics.filter((t) => u.includes(`subject_id=${t.subject_id}`)));
      case "/api/v1/qbank/sets": return reply([]);
      case "/api/v1/prep/set-texts": return reply([]);
      // Practicals: none here, so the Kinds choice stays away.
      case "/api/v1/prep/sessions/available": return reply({ available: availableOf(body ?? {}) });
      // Deals what there is, up to the count asked: as the server does.
      case "/api/v1/prep/sessions": return reply({ id: 99, questions: bank.filter((q) => matches(q, body ?? {})).slice(0, Number(body?.count)) });
    }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const slow = { timeout: 8000 };
// Start waits for the count to settle (so its number is what is dealt).
const pressStart = async () => {
  await waitFor(() => expect(screen.getByTestId("start").props.accessibilityState?.disabled).toBe(false), slow);
  await fireEvent.press(screen.getByTestId("start"));
};
const started = () => sent.filter((s) => s.method === "POST" && s.url.endsWith("/api/v1/prep/sessions")).map((s) => s.body);

test("a subject is chosen from a searchable sheet, and the bar sums up the session", async () => {
  await render(wrap(<StartScreen />));
  expect(await screen.findByText("Choose a subject", {}, slow)).toBeTruthy();
  // Only subjects with questions are offered (Latin has none).
  await fireEvent.press(screen.getByTestId("pick-subject"));
  expect(screen.queryByTestId("subject-3")).toBeNull();
  await fireEvent.changeText(screen.getByTestId("subject-search"), "phy");
  expect(screen.queryByTestId("subject-1")).toBeNull();
  await fireEvent.press(screen.getByTestId("subject-2"));
  expect(await screen.findByText("120 to draw from", {}, slow)).toBeTruthy();
  expect(await screen.findByText("Start practice · 20 questions", {}, slow)).toBeTruthy();
  await pressStart();
  await waitFor(() => expect(started()).toEqual([{ mode: "practice", subject_id: 2, count: 20, which: "all" }]), slow);
}, 15000);

test("a topic brings everything under it; search shows the path to a topic", async () => {
  mockParams = { subject: "2" };
  await render(wrap(<StartScreen />));
  await fireEvent.press(await screen.findByTestId("pick-topics", {}, slow));
  await screen.findByTestId("topic-20", {}, slow);
  await fireEvent.press(screen.getByTestId("topic-20"));
  await fireEvent.press(screen.getByTestId("open-topic-20"));
  expect(screen.getByTestId("topic-21")).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("topic-search"), "forc");
  // Only Forces matches, with the path to it under its name.
  expect(screen.queryByTestId("hit-21")).toBeNull();
  expect(within(screen.getByTestId("hit-22")).getByText("Mechanics")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("topics-done"));
  await pressStart();
  await waitFor(() => expect(started()[0]).toMatchObject({ subject_id: 2, topic_ids: [20, 21, 22] }), slow);
}, 15000);

test("a mock sends difficulty, which, exams and years, the time and the real clock", async () => {
  mockParams = { mode: "mock", subject: "2" };
  await render(wrap(<StartScreen />));
  // The deployment's own mock time (GET /site) is the starting time.
  expect(await screen.findByText("Start mock · 20 questions · 45 min", {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("difficulty-easy"));
  await fireEvent.press(screen.getByText("Got wrong"));
  await fireEvent.press(screen.getByTestId("pick-exams"));
  await fireEvent.press(await screen.findByTestId("exam-waec", {}, slow));
  await fireEvent.press(await screen.findByTestId("year-2019", {}, slow));
  await fireEvent.press(screen.getByTestId("exams-done"));
  await fireEvent.changeText(screen.getByTestId("count"), "40");
  await fireEvent(screen.getByTestId("real-clock"), "valueChange", true);
  // 40 asked for; easy WAEC 2019 physics has 30, so the session is the 30.
  expect(await screen.findByText("Start mock · 30 questions · 45 min", {}, slow)).toBeTruthy();
  await pressStart();
  await waitFor(() => expect(started()[0]).toEqual({
    mode: "mock", subject_id: 2, count: 30, which: "missed", difficulty: "easy", targets: ["waec"], years: [2019], time_limit_minutes: 45, pause_on_leave: false,
  }), slow);
}, 15000);

test("a mock with no time limit sends none, and the count never passes what there is", async () => {
  mockParams = { mode: "mock", subject: "2", count: "200" };
  await render(wrap(<StartScreen />));
  // 200 asked for, 120 there: the session is the 120.
  expect(await screen.findByText("Start mock · 120 questions · 45 min", {}, slow)).toBeTruthy();
  await fireEvent(screen.getByTestId("timed"), "valueChange", false);
  expect(screen.getByText("Start mock · 120 questions · untimed")).toBeTruthy();
  expect(screen.queryByTestId("real-clock")).toBeNull();
  await pressStart();
  await waitFor(() => expect(started()[0]).toEqual({ mode: "mock", subject_id: 2, count: 120, which: "all" }), slow);
}, 15000);

const countIn = (testID: string) => {
  const t = within(screen.getByTestId(testID)).queryAllByText(/^\d[\d,]*$/);
  return t.length ? Number(String(t[t.length - 1].props.children).replace(/,/g, "")) : null;
};

test("the search at the top finds a topic in any subject, with its count, and chooses it", async () => {
  await render(wrap(<StartScreen />));
  await screen.findByText("Choose a subject", {}, slow);
  await fireEvent.changeText(screen.getByTestId("find"), "photo");
  const hit = await screen.findByTestId("find-topic-40", {}, slow);
  expect(within(hit).getByText("Biology")).toBeTruthy();
  expect(countIn("find-topic-40")).toBe(40);
  await fireEvent.changeText(screen.getByTestId("find"), "mech");
  // Mechanics counts what is under it (Motion graphs 30, Forces 50).
  expect(await screen.findByTestId("find-topic-20", {}, slow)).toBeTruthy();
  expect(countIn("find-topic-20")).toBe(80);
  await fireEvent.press(screen.getByTestId("find-topic-20"));
  // Chosen: its subject and the topic, shown in the rows; the search closes.
  expect(screen.queryByTestId("find-topic-20")).toBeNull();
  expect(within(screen.getByTestId("pick-subject")).getByText("Physics")).toBeTruthy();
  expect(await within(screen.getByTestId("pick-topics")).findByText("Mechanics", {}, slow)).toBeTruthy();
  expect(await screen.findByText("Start practice · 20 questions", {}, slow)).toBeTruthy();
  await pressStart();
  await waitFor(() => expect(started()[0]).toMatchObject({ subject_id: 2, topic_ids: [20, 21, 22] }), slow);
}, 20000);

test("every count beside a choice is what a session would draw from with it, and follows the other choices", async () => {
  mockParams = { subject: "2" };
  await render(wrap(<StartScreen />));
  await screen.findByText("120 to draw from", {}, slow);
  // Difficulty chips, with no topic: easy 60, medium 20, hard 40.
  await waitFor(() => expect(countIn("difficulty-easy")).toBe(availableOf({ subject_id: 2, difficulty: "easy" })), slow);
  expect(countIn("difficulty-medium")).toBe(availableOf({ subject_id: 2, difficulty: "medium" }));
  expect(countIn("difficulty-hard")).toBe(40);
  // The topic sheet: each topic with everything under it.
  await fireEvent.press(screen.getByTestId("pick-topics"));
  await screen.findByTestId("topic-20", {}, slow);
  for (const id of [20, 30]) expect(countIn(`topic-${id}`)).toBe(availableOf({ subject_id: 2, topic_ids: under(id) }));
  // Forces chosen: the difficulty counts are Forces' own (easy 30, medium 20, no hard).
  await fireEvent.press(screen.getByTestId("open-topic-20"));
  await fireEvent.press(screen.getByTestId("topic-22"));
  await fireEvent.press(screen.getByTestId("topics-done"));
  await waitFor(() => expect(countIn("difficulty-easy")).toBe(30), slow);
  expect(countIn("difficulty-medium")).toBe(20);
  expect(countIn("difficulty-hard")).toBe(0);
  // Easy chosen: the topics' counts are the easy questions under each.
  await fireEvent.press(screen.getByTestId("difficulty-easy"));
  await fireEvent.press(screen.getByTestId("pick-topics"));
  await waitFor(() => expect(countIn("topic-20")).toBe(availableOf({ subject_id: 2, difficulty: "easy", topic_ids: under(20) })), slow);
  expect(screen.queryByTestId("topic-30")).toBeNull(); // Waves has no easy question
  await fireEvent.press(screen.getByTestId("topics-done"));
  // The subject sheet: what choosing each would give (its topics start
  // afresh; easy is kept). Biology has no easy question, so no count.
  await fireEvent.press(screen.getByTestId("pick-subject"));
  await waitFor(() => expect(countIn("subject-2")).toBe(availableOf({ subject_id: 2, difficulty: "easy" })), slow);
  expect(countIn("subject-1")).toBeNull();
}, 25000);

test("the number on Start is the number of questions the session deals", async () => {
  mockParams = { subject: "2", count: "50", topic: "22" };
  await render(wrap(<StartScreen />));
  // Forces has 50: the button says 50, the request asks 50, the session has 50.
  const label = await screen.findByText(/^Start practice · \d+ questions$/, {}, slow);
  const shown = Number(String(label.props.children).match(/· (\d+)/)![1]);
  expect(shown).toBe(availableOf({ subject_id: 2, topic_ids: [22] }));
  await pressStart();
  await waitFor(() => expect(started()[0]).toMatchObject({ count: shown }), slow);
  const dealt = bank.filter((q) => matches(q, started()[0] as Body)).slice(0, shown);
  expect(dealt).toHaveLength(shown);
}, 20000);

describe("the topic and year sheets, as the website's (2026-11-15)", () => {
  test("chosen topics show as chips, each taken off with a tap; a search with no match says so", async () => {
    mockParams = { subject: "2" };
    await render(wrap(<StartScreen />));
    await fireEvent.press(await screen.findByTestId("pick-topics", {}, slow));
    await screen.findByTestId("topic-20", {}, slow);
    expect(screen.queryByTestId("chosen-topics")).toBeNull();
    await fireEvent.press(screen.getByTestId("topic-20"));
    await fireEvent.press(screen.getByTestId("topic-30"));
    // Mechanics wholly chosen is one chip; taking it off takes its branch.
    expect(within(screen.getByTestId("chosen-topics")).getByText("Mechanics")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("chosen-20"));
    expect(screen.queryByTestId("chosen-20")).toBeNull();
    expect(screen.getByTestId("chosen-30")).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId("topic-search"), "zzz");
    expect(screen.getByText("No topic has “zzz” in its name.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("topics-done"));
    await pressStart();
    await waitFor(() => expect(started()[0]).toMatchObject({ subject_id: 2, topic_ids: [30] }), slow);
  }, 20000);

  test("years wait for a subject, and say when no question is dated", async () => {
    await render(wrap(<StartScreen />));
    await fireEvent.press(await screen.findByTestId("pick-exams", {}, slow));
    await fireEvent.press(await screen.findByTestId("exam-waec", {}, slow));
    expect(screen.getByText("Choose a subject to see its years.")).toBeTruthy();
  }, 15000);
});

// Junior questions carry BECE and their class (docs/question-bank.md,
// "Junior questions"). A class is offered only where questions are filed
// under one, and takes the place of an exam: the API deals any of the
// targets it is sent, so JSS1 with BECE would be the whole of BECE.
test("a class is offered where questions have one, in place of an exam", async () => {
  const before = bank.length;
  addQs(12, { subject: 2, topics: [21], difficulty: "easy", exam: ["bece", 0], level: "jss1" });
  addQs(5, { subject: 2, topics: [22], difficulty: "medium", exam: ["bece", 0], level: "jss2" });
  try {
    mockParams = { subject: "2" };
    await render(wrap(<StartScreen />));
    await fireEvent.press(await screen.findByTestId("class-jss2", {}, slow));
    // SS1 has no questions, so it is not offered.
    expect(screen.queryByTestId("class-ss1")).toBeNull();
    expect(await screen.findByText("Start practice · 5 questions", {}, slow)).toBeTruthy();
    // An exam takes the class's place.
    await fireEvent.press(screen.getByTestId("pick-exams"));
    expect(screen.queryByTestId("exam-jss1")).toBeNull();
    await fireEvent.press(await screen.findByTestId("exam-bece", {}, slow));
    await fireEvent.press(screen.getByTestId("exams-done"));
    expect(await screen.findByText("Start practice · 17 questions", {}, slow)).toBeTruthy();
    // And a class the exam's.
    await fireEvent.press(screen.getByTestId("class-jss1"));
    expect(await screen.findByText("Start practice · 12 questions", {}, slow)).toBeTruthy();
    await pressStart();
    await waitFor(() => expect(started()[0]).toEqual({ mode: "practice", subject_id: 2, count: 12, which: "all", targets: ["jss1"] }), slow);
  } finally {
    bank.splice(before);
  }
}, 20000);
