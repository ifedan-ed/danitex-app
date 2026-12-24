// A practical in a school exam in the School app (docs/exams.md,
// "Practicals in exams"): drawn on Prep's practical card, never a box of
// typed text, and saved as the JSON the server marks (qbank.PracticalAnswer),
// changeable to the end. Sat in a paper of sections, read back when the
// candidate comes back to it, and across a timed break, where the last of
// the table reaches the server before the break, not after it. A refused
// answer is named, the rest of its batch saved; the result shows the
// practical section's score.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import { forgetDeviceKey } from "@/features/exams/device";
import { ExamResultScreen } from "@/features/exams/ExamResultScreen";
import { refusedNote } from "@/features/exams/sitting";
import { SitExam } from "@/features/exams/SitExam";
import { answerOf, emptyWorking, isBlank, workingFrom } from "@/features/prep/practical";
import type { Practical } from "@/api/prep";

const slow = { timeout: 8000 };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };

jest.mock("expo-router", () => ({
  get router() { return mockRouter; },
  Redirect: ({ href }: { href: string }) => { mockRouter.replace(href); return null; },
  useLocalSearchParams: () => ({}),
}));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: () => () => {}, fetch: async () => ({ isConnected: true }) } }));

// A WAEC-style practical: the mass is given in each row, the extension is
// the candidate's; a number to work out; precautions.
const practical = {
  aim: "To find the spring constant.", apparatus: [{ name: "Spring" }, { name: "Masses" }], procedure: ["Hang each mass.", "Read the extension."],
  asks_precautions: true, auto_marks: 4, hand_marks: 2, graph: null,
  table: { columns: [{ heading: "Mass", unit: "kg", kind: "number" }, { heading: "Extension", unit: "cm", kind: "number" }], rows: [["0.1", ""], ["0.2", ""]] },
  steps: [{ prompt: "Work out k.", kind: "number", unit: "N/m" }],
} as unknown as Practical;

const objective = (id: number, number: number, section?: number) => ({
  question_id: id, number, marks: 1, answer: null, group: null, ...(section === undefined ? {} : { section }),
  question: { stem: "Unit of force?", options: ["Joule", "Newton"], type: "mcq", stem_image_key: null, stem_image_size: null, difficulty: null, practical: null, subject_id: 1, targets: null, topic_ids: null },
});
const practicalQ = (number: number, answer: string | null, section?: number) => ({
  question_id: 202, number, marks: 6, answer, group: null, ...(section === undefined ? {} : { section }),
  question: { stem: "Hooke's law.", options: null, type: "practical", stem_image_key: null, stem_image_size: null, difficulty: null, practical, subject_id: 1, targets: null, topic_ids: null },
});

const base = {
  attempt_id: 31, attempt_no: 1, exam_id: 7, title: "SS2 Physics", instructions: "", status: "in_progress", result_policy: "immediately",
  deadline: "2026-11-12T11:00:00Z", server_now: "2026-11-12T10:00:00Z", seconds_left: 3600, started_at: "2026-11-12T10:00:00Z", submitted_at: null,
  resumed_on_new_device: false, groups: null, proctoring: { mode: "hall", camera_required: false, snapshot_seconds: 45 }, calculator: "none",
};

// One clock: Objective, then Practical; the practical already has a kept answer.
const sectioned = (kept: string | null) => ({
  ...base,
  sections: [{ title: "Objective", instructions: "", questions: 1 }, { title: "Practical", instructions: "Fill in the table.", questions: 1 }],
  questions: [objective(101, 1, 0), practicalQ(1, kept, 1)],
});

// Timed: the Practical section runs, a break follows, then Objective.
let stage: "practical" | "break" | "objective";
const timed = () => {
  const sections = [{ title: "Practical", instructions: "", questions: 1, minutes: 30, break_minutes: 10 }, { title: "Objective", instructions: "", questions: 1, minutes: 30 }];
  if (stage === "practical") return { ...base, sections, section_clock: { index: 0, break: false, ends: "2026-11-12T10:30:00Z", seconds_left: 1800 }, questions: [practicalQ(1, null, 0)] };
  if (stage === "break") return { ...base, sections, section_clock: { index: 0, break: true, ends: "2026-11-12T10:40:00Z", seconds_left: 600 }, questions: [] };
  return { ...base, sections, section_clock: { index: 1, break: false, ends: "2026-11-12T11:10:00Z", seconds_left: 1800 }, questions: [objective(101, 1, 1)] };
};

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let paperNow: () => unknown;
// Question ids the stand-in server refuses, with why.
let refuse: Record<number, string>;
// The app's AppState listeners: leaving the app hands the words on and
// sends everything waiting (ExamPlayer, watchApp), as a phone does.
let appListeners: ((s: string) => void)[];
// The test renderer's AppState may not start "active", so the app is
// brought to the front first, then left.
const leaveApp = async () => {
  await act(async () => { for (const f of [...appListeners]) f("active"); });
  await act(async () => { for (const f of [...appListeners]) f("background"); });
};
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

afterEach(() => jest.restoreAllMocks());

beforeEach(async () => {
  // Each test's attempt starts with an empty outbox and no flags.
  await AsyncStorage.clear();
  appListeners = [];
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e, f) => {
    appListeners.push(f as (s: string) => void);
    return { remove: () => { appListeners = appListeners.filter((x) => x !== f); } } as never;
  });
  sent = [];
  refuse = {};
  stage = "practical";
  paperNow = () => sectioned(null);
  forgetDeviceKey();
  mockRouter.replace.mockClear();
  configure({ origin: "https://demo.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://demo.danitex.org/api/v1", "");
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body });
    if (u === "/exams/mine" && method === "GET") return reply([]);
    if (u === "/exams/7/attempt" && method === "GET") return reply(paperNow());
    if (u === "/exams/7/attempt/answers") {
      const answers = body.answers as { question_id: number }[];
      const refused = answers.filter((a) => refuse[a.question_id]).map((a) => ({ question_id: a.question_id, reason: refuse[a.question_id] }));
      return reply({ saved: answers.length - refused.length, ignored: 0, closed: 0, refused, deadline: base.deadline, seconds_left: 3500 });
    }
    if (u === "/exams/7/attempt/events") return reply({});
    if (u.startsWith("/exams/7/attempt/live")) {
      return reply({ status: "in_progress", deadline: base.deadline, server_now: base.server_now, seconds_left: 3500, end_reason: "", poll_seconds: 20, paused: null, notices: [] });
    }
    if (u === "/exams/7/attempt/next-section") { stage = "break"; return reply(timed()); }
    if (u === "/exams/7/attempt/end-break") { stage = "objective"; return reply(timed()); }
    if (u === "/exams/7/result") {
      return reply({ attempt_id: 31, attempt_no: 1, status: "submitted", submitted_at: "2026-11-12T10:50:00Z", score: 5, max: 7, percent: 71, answered: 2, pending: 0, pass_mark: 50, passed: true,
        sections: [{ title: "Objective", score: 1, max: 1, percent: 100, answered: 1, pending: 0 }, { title: "Practical", score: 4, max: 6, percent: 67, answered: 1, pending: 0 }] });
    }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
const savedAnswers = () => sent.filter((s) => s.url === "/exams/7/attempt/answers")
  .flatMap((s) => (s.body as { answers: { question_id: number; answer: string }[] }).answers);
const lastSaved = (qid: number) => savedAnswers().filter((a) => a.question_id === qid).at(-1)?.answer;

test("the working is the JSON the server stores, read back as it was, blank when nothing is filled in", () => {
  const w = emptyWorking(practical);
  expect(isBlank(practical, w)).toBe(true);
  w.table[0][1] = " 2.0 ";
  w.steps[0] = "49";
  const json = answerOf(practical, w);
  // Given cells stay blank, text trimmed: what qbank.PracticalAnswer reads.
  expect(JSON.parse(json)).toEqual({ table: [["", "2.0"], ["", ""]], steps: ["49"] });
  expect(answerOf(practical, workingFrom(practical, json))).toBe(json);
  // Anything unreadable starts empty rather than breaking the screen.
  expect(isBlank(practical, workingFrom(practical, "f = 10"))).toBe(true);
});

test("a refused answer is named as the candidate numbers it", () => {
  const qs = sectioned(null).questions as never;
  expect(refusedNote([{ question_id: 202, reason: "A practical's answer must be its table, graph, steps and precautions as JSON." }], qs,
    [{ title: "Objective" }, { title: "Practical" }]))
    .toBe("Question 1 of Practical was not saved: A practical's answer must be its table, graph, steps and precautions as JSON. Your other answers are saved.");
  expect(refusedNote([], qs)).toBeNull();
});

test("in a paper of sections a practical is sat on its card, saved as JSON and read back", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText(/^Objective · 1 of 1 · 0 answered/, {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-option-1"));
  await fireEvent.press(screen.getByLabelText("Practical, 0 of 1 answered"));
  expect(await screen.findByText(/^Practical · 1 of 1/, {}, slow)).toBeTruthy();
  // The card, not a text box: the aim, the table to fill in, the step.
  expect(screen.queryByTestId("exam-typed")).toBeNull();
  expect(screen.getByText("Observations")).toBeTruthy();
  expect(screen.getByText("To find the spring constant.")).toBeTruthy();
  // No hand-in button and no "your first answer counts": it is saved as it is worked.
  expect(screen.queryByTestId("practical-submit")).toBeNull();
  await fireEvent.changeText(screen.getByLabelText("Extension, row 1"), "2.0");
  await fireEvent.changeText(screen.getByLabelText("Extension, row 2"), "4.1");
  await fireEvent.changeText(screen.getByLabelText("Step 1"), "49");
  // Leaving the app sends the working at once, without waiting for its pause.
  await leaveApp();
  await waitFor(() => expect(lastSaved(202)).toBeDefined(), slow);
  await act(async () => { await view.unmount(); });
  expect(JSON.parse(lastSaved(202)!)).toEqual({ table: [["", "2.0"], ["", "4.1"]], steps: ["49"] });
  expect(lastSaved(101)).toBe("Newton");

  // Opened again (a reload): the card shows the answer kept on the server.
  // A reload starts with an empty cache, so a fresh client: with the first
  // one, the paper as first fetched (staleTime Infinity, its practical
  // unanswered) was still cached unless its gcTime 0 timer had fired before
  // this render, so on some runs the old paper showed "0 of 1 answered".
  paperNow = () => sectioned(lastSaved(202)!);
  forgetDeviceKey();
  c.clear();
  const reloaded = client();
  const again = await render(<QueryClientProvider client={reloaded}><SitExam id={7} /></QueryClientProvider>);
  await fireEvent.press(await screen.findByLabelText("Practical, 1 of 1 answered", {}, slow));
  expect(screen.getByLabelText("Extension, row 2").props.value).toBe("4.1");
  expect(screen.getByLabelText("Step 1").props.value).toBe("49");
  // Reopening sends nothing new for it: only a change is an answer.
  const before = savedAnswers().filter((a) => a.question_id === 202).length;
  await act(async () => { await again.unmount(); });
  expect(savedAnswers().filter((a) => a.question_id === 202).length).toBe(before);
  reloaded.clear();
}, 30000);

test("a refused practical is said by its number, and the answers beside it are kept", async () => {
  refuse = { 202: "Too many steps" };
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText(/^Objective · 1 of 1/, {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-option-1"));
  await fireEvent.press(screen.getByLabelText("Practical, 0 of 1 answered"));
  await fireEvent.changeText(await screen.findByLabelText("Step 1", {}, slow), "49");
  // Sent; the refusal is said, never "All saved" over it.
  await leaveApp();
  expect(await screen.findByText("Question 1 of Practical was not saved: Too many steps. Your other answers are saved.", {}, slow)).toBeTruthy();
  expect(lastSaved(101)).toBe("Newton");
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("an older reply cannot undo an invigilator's pause after the app comes back", async () => {
  const ordinary = globalThis.fetch;
  let release!: () => void;
  const delayed = new Promise<void>((resolve) => { release = resolve; });
  let calls = 0;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (!String(url).includes("/attempt/live")) return ordinary(url, init);
    const first = ++calls === 1;
    if (first) await delayed;
    return reply({ status: "in_progress", deadline: base.deadline, server_now: base.server_now,
      seconds_left: 3500, end_reason: "", poll_seconds: 20, notices: [],
      paused: first ? null : { since: base.server_now, reason: "Power cut" } });
  }) as typeof fetch;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  try {
    await waitFor(() => expect(calls).toBe(1), slow);
    await act(async () => { for (const f of [...appListeners]) f("active"); });
    expect(await screen.findByTestId("exam-paused", {}, slow)).toBeTruthy();
    await act(async () => { release(); await delayed; });
    expect(screen.getByText("Reason: Power cut")).toBeTruthy();
    expect(calls).toBe(2);
  } finally {
    release();
    await view.unmount();
    c.clear();
    globalThis.fetch = ordinary;
  }
}, 20000);

test("a practical in a timed section reaches the server before the break, and the next section follows it", async () => {
  paperNow = timed;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText("Observations", {}, slow)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Extension, row 1"), "2.0");
  // Typed and moved on at once, within the pause before it is handed on.
  await fireEvent.changeText(screen.getByLabelText("Extension, row 2"), "4.1");
  await fireEvent.press(screen.getByTestId("exam-submit"));
  await fireEvent.press(await screen.findByTestId("exam-move-on", {}, slow));
  expect(await screen.findByTestId("exam-break", {}, slow)).toBeTruthy();
  // The whole table was saved before the section was left.
  const order = sent.map((s) => s.url);
  const lastSave = sent.map((s, i) => (s.url === "/exams/7/attempt/answers" && (s.body as { answers: { question_id: number }[] }).answers.some((a) => a.question_id === 202) ? i : -1))
    .filter((i) => i >= 0).at(-1)!;
  expect(lastSave).toBeLessThan(order.indexOf("/exams/7/attempt/next-section"));
  expect(JSON.parse(lastSaved(202)!)).toEqual({ table: [["", "2.0"], ["", "4.1"]] });
  // After the break, the next section's paper.
  await fireEvent.press(screen.getByTestId("exam-break-start"));
  expect(await screen.findByText("Unit of force?", {}, slow)).toBeTruthy();
  await act(async () => { await view.unmount(); });
  c.clear();
}, 30000);

test("the result shows the practical section's score", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><ExamResultScreen id={7} /></QueryClientProvider>);
  expect(await screen.findByTestId("exam-result-sections", {}, slow)).toBeTruthy();
  expect(screen.getByText("Practical")).toBeTruthy();
  expect(screen.getByText("4 / 6")).toBeTruthy();
  expect(screen.getByText("67%")).toBeTruthy();
  await act(async () => { await view.unmount(); });
  c.clear();
});

// A construction practical's drawing is kept with its answer, in an exam as
// in Prep (the website's practical.test.ts says the same of its own).
describe("a construction practical's drawing", () => {
  const sheet = { aim: "", apparatus: [], procedure: [], table: null, graph: null, asks_precautions: false, auto_marks: 1, hand_marks: 0,
    steps: [{ prompt: "Measure |QR|.", kind: "number", unit: "cm", marks: 1 }],
    lab: { kind: "construction", construction: { width_cm: 16, height_cm: 12, protractor: "measure" } } } as unknown as Practical;
  const figure = { items: [{ k: "l" as const, x: 30, y: 100, u: 100, v: 100 }] };

  it("goes with the answer, is read back, and is an answer by itself", () => {
    const w = { ...emptyWorking(sheet), figure };
    expect(isBlank(sheet, w)).toBe(false);
    expect(JSON.parse(answerOf(sheet, w))).toEqual({ figure });
    expect(workingFrom(sheet, answerOf(sheet, { ...w, steps: ["8.2"] }))).toMatchObject({ steps: ["8.2"], figure });
    expect(answerOf(sheet, emptyWorking(sheet))).toBe("{}");
    expect(answerOf(sheet, { ...emptyWorking(sheet), figure: { items: [] } })).toBe("{}");
  });

  it("is neither sent nor read for a practical with no drawing sheet", () => {
    const plain = { ...sheet, lab: undefined } as unknown as Practical;
    expect(JSON.parse(answerOf(plain, { ...emptyWorking(plain), steps: ["12"], figure }))).toEqual({ steps: ["12"] });
    expect(workingFrom(plain, JSON.stringify({ steps: ["12"], figure })).figure).toBeNull();
  });
});

