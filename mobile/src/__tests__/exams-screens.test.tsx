// A school exam in the School app against a stand-in API: the list offers
// Start for an open exam and says why a Safe Exam Browser exam or one that
// uses the camera cannot run here; an exam is started with its PIN, sat with this phone's device key
// on every call, answers saved through the outbox, submitted, and the
// result shown.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { examKeys } from "@/features/exams/api";
import { forgetDeviceKey } from "@/features/exams/device";
import { ExamResultScreen } from "@/features/exams/ExamResultScreen";
import { SitExam } from "@/features/exams/SitExam";
import { Exams } from "@/features/school/Exams";

const slow = { timeout: 8000 };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };

jest.mock("expo-router", () => ({
  // Read when used: the mock is set up before `mockRouter` is.
  get router() { return mockRouter; },
  Redirect: ({ href }: { href: string }) => { mockRouter.replace(href); return null; },
  useLocalSearchParams: () => ({}),
}));
// The phone's network: a test tells the listeners when it comes back.
const mockNet = new Set<(s: { isConnected: boolean; isInternetReachable?: boolean | null }) => void>();
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: {
  addEventListener: (fn: (s: { isConnected: boolean; isInternetReachable?: boolean | null }) => void) => { mockNet.add(fn); return () => { mockNet.delete(fn); }; },
  fetch: async () => ({ isConnected: true }) } }));

const mine = [
  { id: 7, title: "JSS3 Basic Science: Mid-term Test", subject_name: "Basic Science", duration_minutes: 20, opens_at: "2026-11-12T09:00:00Z", closes_at: "2026-11-14T09:00:00Z",
    phase: "open", attempts_left: 1, attempt_status: null, pin_mode: "exam", proctoring: "hall", camera_required: false, snapshot_seconds: 45, consent_notice: "",
    instructions: "Answer every question.", result_policy: "immediately", seb_required: false, in_seb: false },
  { id: 8, title: "Computer lab test", subject_name: "Computer Studies", duration_minutes: 40, opens_at: "2026-11-12T09:00:00Z", closes_at: "2026-11-14T09:00:00Z",
    phase: "open", attempts_left: 1, attempt_status: null, pin_mode: "candidate", proctoring: "hall", camera_required: false, snapshot_seconds: 45, consent_notice: "",
    instructions: "", result_policy: "after_close", seb_required: true, in_seb: false },
  { id: 9, title: "First CA Test", subject_name: "Mathematics", duration_minutes: 30, opens_at: "2026-11-05T09:00:00Z", closes_at: "2026-11-05T12:00:00Z",
    phase: "closed", attempts_left: 0, attempt_status: "submitted", pin_mode: "candidate", proctoring: "hall", camera_required: false, snapshot_seconds: 45, consent_notice: "",
    instructions: "", result_policy: "after_close", seb_required: false, in_seb: false },
  { id: 10, title: "Quiz at Home", subject_name: "Mathematics", duration_minutes: 15, opens_at: "2026-11-12T09:00:00Z", closes_at: "2026-11-14T09:00:00Z",
    phase: "open", attempts_left: 1, attempt_status: null, pin_mode: "exam", proctoring: "remote", camera_required: false, snapshot_seconds: 30, consent_notice: "Your camera is on for this exam.",
    instructions: "Sat at home with your camera on.", result_policy: "immediately", seb_required: false, in_seb: false },
];
const question = (id: number, number: number, stem: string, options: string[] | null, type = "mcq") => ({
  question_id: id, number, marks: 1, answer: null, group: null,
  question: { stem, options, type, stem_image_key: null, stem_image_size: null, difficulty: null, practical: null, subject_id: 1, targets: null, topic_ids: null },
});
const paper = (status = "in_progress") => ({
  attempt_id: 31, attempt_no: 1, exam_id: 7, title: "JSS3 Basic Science: Mid-term Test", instructions: "", status, result_policy: "immediately",
  deadline: "2026-11-12T10:20:00Z", server_now: "2026-11-12T10:00:00Z", seconds_left: secondsLeft, started_at: "2026-11-12T10:00:00Z", submitted_at: null,
  resumed_on_new_device: false, groups: null, proctoring: { mode: "hall", camera_required: false, snapshot_seconds: 45 }, calculator,
  questions: [question(101, 1, "Which gas do plants take in?", ["Oxygen", "Carbon dioxide", "Nitrogen"]), question(102, 2, "Name the green pigment in leaves.", null, "fill_blank")],
  // In sections (docs/exams.md, "Sections"): Objective and Theory, one
  // question each, numbered within each.
  ...(inSections ? {
    sections: [{ title: "Objective", instructions: "Choose one option.", questions: 1 }, { title: "Theory", instructions: "", questions: 1 }],
    questions: [{ ...question(101, 1, "Which gas do plants take in?", ["Oxygen", "Carbon dioxide", "Nitrogen"]), section: 0 },
      { ...question(102, 1, "Name the green pigment in leaves.", null, "fill_blank"), section: 1 }],
  } : { sections: [] }),
});

type Sent = { url: string; method: string; body: unknown; device: string | undefined };
let sent: Sent[];
let started: boolean;
let remoteRunning: boolean;
// Exam 7 running on another device; `moveAllowed` once the invigilator
// pressed Allow device move.
let elsewhere: boolean;
let moveAllowed: boolean;
// Exam 7's paper is in sections.
let inSections: boolean;
// The time left on exam 7's paper, and whether the network is down (every
// call but the paper's read fails as a lost connection does).
let secondsLeft: number;
let down: boolean;
// The calculator the teacher allowed on exam 7.
let calculator: "none" | "basic" | "scientific" | "graphing";
// What the invigilator's side says to the player's light poll.
let live: { paused: { since: string; reason: string } | null; notices: { id: number; body: string; sent_at: string; student_id: null }[] };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const problem = (status: number, detail: string) => reply({ status, detail }, status);

beforeEach(() => {
  sent = [];
  started = false;
  remoteRunning = false;
  elsewhere = false;
  moveAllowed = false;
  inSections = false;
  calculator = "none";
  secondsLeft = 1200;
  down = false;
  live = { paused: null, notices: [] };
  forgetDeviceKey();
  mockRouter.push.mockClear(); mockRouter.replace.mockClear(); mockRouter.back.mockClear();
  configure({ origin: "https://demo.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://demo.danitex.org/api/v1", "");
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body, device: (init?.headers as Record<string, string> | undefined)?.["X-Exam-Device"] });
    if (u === "/exams/mine") return reply(mine);
    if (down && !(u === "/exams/7/attempt" && method === "GET")) throw new TypeError("Network request failed");
    const onOther = "This exam is running on another device. Ask the invigilator to let it continue here";
    if (elsewhere && (u === "/exams/7/attempt/submit" || u === "/exams/7/attempt/answers" || u.startsWith("/exams/7/attempt/live"))) {
      return reply({ status: 409, reason: "exam_on_another_device", detail: onOther }, 409);
    }
    if (elsewhere && u === "/exams/7/attempt" && method === "GET") return problem(409, onOther);
    if (elsewhere && u === "/exams/7/start") {
      if (!moveAllowed) return problem(409, onOther);
      elsewhere = false;
      started = true;
      return reply(paper());
    }
    if (u === "/exams/7/attempt" && method === "GET") return started ? reply(paper()) : problem(404, "You have not started this exam.");
    if (u === "/exams/7/start") {
      if (body.pin !== "4471") return problem(403, "That PIN is not right.");
      started = true;
      return reply(paper());
    }
    if (u === "/exams/7/attempt/answers") return reply({ saved: body.answers.length, ignored: 0, deadline: "2026-11-12T10:20:00Z", seconds_left: 1100 });
    if (u === "/exams/7/attempt/events") return reply({});
    if (u.startsWith("/exams/7/attempt/live")) {
      return reply({ status: "in_progress", deadline: "2026-11-12T10:20:00Z", server_now: "2026-11-12T10:00:00Z", seconds_left: secondsLeft,
        end_reason: "", poll_seconds: live.paused ? 5 : 20, ...live });
    }
    if (u === "/exams/7/attempt/submit?if_time_up=true") {
      return reply(secondsLeft > 0 || live.paused ? { ...paper(), paused: live.paused } : paper("submitted"));
    }
    if (u === "/exams/7/attempt/submit") return reply(paper("submitted"));
    if (u === "/exams/7/result" && elsewhere) return problem(409, "Finish your exam to see the result.");
    if (u === "/exams/7/result") return reply({ attempt_id: 31, attempt_no: 1, status: "submitted", submitted_at: "2026-11-12T10:05:00Z", score: 2, max: 2, percent: 100, answered: 2, pending: 0, pass_mark: 50, passed: true,
      ...(inSections ? { sections: [{ title: "Objective", score: 1, max: 1, percent: 100, answered: 1, pending: 0 }, { title: "Theory", score: 0.5, max: 1, percent: 50, answered: 1, pending: 0 }] } : {}) });
    if (u === "/exams/11/result") return problem(409, "Results will be released later.");
    if (u === "/exams/11/attempt") return reply({ ...paper("auto_submitted"), exam_id: 11, questions: [], receipt: { answered: 1, total: 4 } });
    if (u === "/exams/9/result") return problem(403, "Results are not shown for this exam.");
    if (u === "/exams/9/attempt") return reply({ ...paper("submitted"), exam_id: 9, questions: [], end_reason: "Hall closed early." });
    // The camera exam, never started on this phone; `remoteRunning` is one
    // an older start left running on this phone's key.
    if (u === "/exams/10/attempt" && method === "GET") {
      return remoteRunning ? reply({ ...paper(), attempt_id: 44, exam_id: 10, title: "Quiz at Home", proctoring: { mode: "remote", camera_required: false, snapshot_seconds: 30 } })
        : problem(404, "You have not started this exam.");
    }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });

test("the list groups a student's exams and offers what each allows", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><Exams /></QueryClientProvider>);
  expect(await screen.findByText("Open now (3)", {}, slow)).toBeTruthy();
  expect(screen.getByText("Done (1)")).toBeTruthy();
  // The open hall exam is started in the app.
  await fireEvent.press(screen.getByTestId("exam-7-open"));
  expect(mockRouter.push).toHaveBeenCalledWith("/school/exam/7");
  // The Safe Exam Browser exam says why it is not, and has no Start.
  expect(screen.getByTestId("exam-8-seb")).toBeTruthy();
  expect(screen.getByText("Not in this app: Safe Exam Browser only")).toBeTruthy();
  expect(screen.queryByTestId("exam-8-open")).toBeNull();
  // So does the exam that uses the camera: a browser on a computer.
  expect(screen.getByTestId("exam-10-camera")).toBeTruthy();
  expect(screen.getByText("Not in this app: sit it on a computer")).toBeTruthy();
  expect(screen.queryByTestId("exam-10-open")).toBeNull();
  // A sat exam offers its result.
  await fireEvent.press(screen.getByTestId("exam-9-open"));
  expect(mockRouter.push).toHaveBeenLastCalledWith("/school/exam/9/result");
  await view.unmount();
  c.clear();
});

test("reopening offline reads the same paper once on reconnect and never restarts it", async () => {
  const c = client();
  started = true;
  const get = globalThis.fetch;
  let lost = true;
  let reads = 0;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).endsWith("/exams/7/attempt") && (init?.method ?? "GET") === "GET") {
      reads++;
      if (lost) throw new TypeError("Network request failed");
    }
    return get(url, init);
  }) as typeof fetch;
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  try {
    expect(await screen.findByText("Try again", {}, slow)).toBeTruthy();
    await act(async () => { for (const fn of mockNet) fn({ isConnected: false }); });
    expect(reads).toBe(1);
    lost = false;
    await act(async () => {
      for (const fn of mockNet) { fn({ isConnected: true }); fn({ isConnected: true }); }
    });
    expect(await screen.findByTestId("exam-player", {}, slow)).toBeTruthy();
    expect(reads).toBe(2);
    expect(sent.some((s) => /\/(start|submit)$/.test(s.url))).toBe(false);
  } finally {
    await view.unmount();
    c.clear();
    globalThis.fetch = get;
  }
}, 20000);

test("a read that fails as the connection comes up is tried again once the internet is reached", async () => {
  const c = client();
  started = true;
  const get = globalThis.fetch;
  let lost = true;
  let reads = 0;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (String(url).endsWith("/exams/7/attempt") && (init?.method ?? "GET") === "GET") {
      reads++;
      if (lost) throw new TypeError("Network request failed");
    }
    return get(url, init);
  }) as typeof fetch;
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  try {
    expect(await screen.findByText("Try again", {}, slow)).toBeTruthy();
    await act(async () => { for (const fn of mockNet) { fn({ isConnected: false, isInternetReachable: false }); fn({ isConnected: true, isInternetReachable: null }); } });
    await waitFor(() => expect(reads).toBe(2), slow);
    expect(await screen.findByText("Try again", {}, slow)).toBeTruthy();
    lost = false;
    await act(async () => { for (const fn of mockNet) fn({ isConnected: true, isInternetReachable: true }); });
    expect(await screen.findByTestId("exam-player", {}, slow)).toBeTruthy();
    expect(reads).toBe(3);
  } finally {
    await view.unmount();
    c.clear();
    globalThis.fetch = get;
  }
}, 20000);

test("reconnection leaves a paper awaiting its PIN alone", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByTestId("exam-pin", {}, slow)).toBeTruthy();
  await act(async () => {
    for (const fn of mockNet) { fn({ isConnected: false }); fn({ isConnected: true }); }
  });
  expect(screen.getByTestId("exam-pin")).toBeTruthy();
  expect(sent.filter((s) => s.url === "/exams/7/attempt")).toHaveLength(1);
  expect(sent.some((s) => s.url === "/exams/7/start")).toBe(false);
  await view.unmount();
  c.clear();
});

test("an exam is started with its PIN, sat on this phone's key, saved and submitted", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  // Not started yet: the start form, with the hall PIN's box.
  expect(await screen.findByText("Hall PIN (on the board)", {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-go"));
  expect(screen.getByText("Type the hall PIN from the board.")).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("exam-pin"), "0000");
  await fireEvent.press(screen.getByTestId("exam-go"));
  expect(await screen.findByText("That PIN is not right.", {}, slow)).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("exam-pin"), "4471");
  await fireEvent.press(screen.getByTestId("exam-go"));

  // The paper: the server's clock, one question at a time.
  expect(await screen.findByText("Question 1 of 2 · 0 answered", {}, slow)).toBeTruthy();
  expect(screen.getByTestId("exam-clock").props.children).toMatch(/^(20:00|19:5\d)$/);
  // No calculator unless the teacher allowed one.
  expect(screen.queryByTestId("exam-calculator")).toBeNull();
  await fireEvent.press(screen.getByTestId("exam-option-1"));
  expect(await screen.findByText("Question 1 of 2 · 1 answered")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-flag"));
  expect(screen.getByText("Question 1 of 2 · 1 answered · 1 flagged")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-next"));
  await fireEvent.changeText(screen.getByTestId("exam-typed"), "Chlorophyll");
  // Finish asks first: the counts as tiles, and the warning.
  await fireEvent.press(screen.getByTestId("exam-submit"));
  expect(await screen.findByText("You can't change anything after you submit.", {}, slow)).toBeTruthy();
  expect(screen.getByText("Flagged")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-confirm"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/school/exam/7/result"), slow);

  // Every call after the list carried the same device key, made once.
  const withKey = sent.filter((s) => s.url.startsWith("/exams/7/"));
  const key = withKey[0]?.device;
  expect(key).toMatch(/^[0-9a-f]{48}$/);
  expect(withKey.every((s) => s.device === key)).toBe(true);
  expect(sent.find((s) => s.url === "/exams/7/start" && (s.body as { pin: string }).pin === "4471")?.body).toEqual({ pin: "4471" });
  // Both answers reached the server before the submit, stamped on its clock.
  const saved = sent.filter((s) => s.url === "/exams/7/attempt/answers").flatMap((s) => (s.body as { answers: { question_id: number; answer: string; saved_at: string }[] }).answers);
  expect(saved.map((a) => [a.question_id, a.answer])).toEqual(expect.arrayContaining([[101, "Carbon dioxide"], [102, "Chlorophyll"]]));
  expect(saved.every((a) => a.saved_at.startsWith("2026-11-12T10:0"))).toBe(true);
  const order = sent.map((s) => s.url);
  expect(order.lastIndexOf("/exams/7/attempt/answers")).toBeLessThan(order.indexOf("/exams/7/attempt/submit"));
  await act(async () => { await view.unmount(); });
  c.clear();
});

// Cloud test 2026-11-20: the PIN went in as typed ("fw7p"), and Return
// did nothing.
test("the PIN box writes capitals, and Return starts the exam", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByText("Hall PIN (on the board)", {}, slow);
  const box = screen.getByTestId("exam-pin");
  expect(box).toHaveProp("returnKeyType", "go");
  await fireEvent.changeText(box, "fw7p-c52a");
  expect(screen.getByTestId("exam-pin")).toHaveProp("value", "FW7P-C52A");
  await fireEvent.changeText(box, "4471");
  await fireEvent(screen.getByTestId("exam-pin"), "submitEditing");
  expect(await screen.findByTestId("exam-player", {}, slow)).toBeTruthy();
  expect(sent.find((s) => s.url === "/exams/7/start")?.body).toEqual({ pin: "4471" });
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("an exam running on another device is carried on here once the invigilator allows it", async () => {
  elsewhere = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText("This exam is running on another device", {}, slow)).toBeTruthy();
  // Not allowed yet: the same refusal, under the button.
  await fireEvent.press(screen.getByTestId("exam-continue-here"));
  expect(await screen.findByText("The move has not been allowed yet. Ask the invigilator, then press Continue here again.", {}, slow)).toBeTruthy();
  moveAllowed = true;
  await fireEvent.press(screen.getByTestId("exam-continue-here"));
  // The paper, as it was left (an earlier test's flag on the same attempt
  // may show beside the count).
  expect(await screen.findByText(/^Question 1 of 2 · 0 answered/, {}, slow)).toBeTruthy();
  // No PIN went with it: the invigilator's allowance lets this phone in.
  expect(sent.filter((x) => x.url === "/exams/7/start").map((x) => x.body)).toEqual([{ pin: "" }, { pin: "" }]);
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test.each(["poll", "save", "submit"])("a move in the middle of the exam closes the old phone on %s without claiming a submission", async (step) => {
  started = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByTestId("exam-player", {}, slow);
  await waitFor(() => expect(sent.some((s) => s.url.startsWith("/exams/7/attempt/live"))).toBe(true));
  elsewhere = true;
  if (step === "poll") {
    await act(async () => { for (const fn of mockNet) fn({ isConnected: false }); });
    await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
  } else if (step === "save") {
    await fireEvent.press(screen.getByTestId("exam-option-1"));
  } else {
    await fireEvent.press(screen.getByTestId("exam-next"));
    await fireEvent.press(screen.getByTestId("exam-submit"));
    await fireEvent.press(await screen.findByTestId("exam-confirm", {}, slow));
  }
  await screen.findByTestId("exam-other-device", {}, slow);
  expect(screen.queryByTestId("exam-player")).toBeNull();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(sent.filter((s) => s.url === "/exams/7/attempt/submit")).toHaveLength(step === "submit" ? 1 : 0);
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("the invigilator's message shows over the paper, and a pause covers it", async () => {
  started = true;
  live = { paused: null, notices: [{ id: 3, body: "Fifteen minutes left.", sent_at: "2026-11-12T10:05:00Z", student_id: null }] };
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText("Fifteen minutes left.", {}, slow)).toBeTruthy();
  // The question is still there under it.
  expect(screen.getByText("Which gas do plants take in?")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-notice-ok"));
  expect(screen.queryByTestId("exam-notice")).toBeNull();
  // The next ask sends the newest message it has, so it never shows twice.
  await act(async () => { await view.unmount(); });

  live = { paused: { since: "2026-11-12T10:06:00Z", reason: "Power cut" }, notices: [] };
  const again = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByTestId("exam-paused", {}, slow)).toBeTruthy();
  expect(screen.getByText("Reason: Power cut")).toBeTruthy();
  for (const id of ["exam-next", "exam-flag", "exam-option-0"]) {
    expect(screen.getByTestId(id, { includeHiddenElements: true })).toBeDisabled();
  }
  expect(screen.getByLabelText(/Show all the questions/)).toBeDisabled();
  expect(sent.some((s) => s.url === "/exams/7/attempt/live?after=0")).toBe(true);
  await act(async () => { await again.unmount(); });
  c.clear();
}, 20000);

test("a break and the next part keep unread messages without replaying the dismissed ones", async () => {
  started = true;
  inSections = true;
  const notice = (id: number, body: string) => ({ id, body, sent_at: "2026-11-12T10:05:00Z", student_id: null });
  live.notices = [notice(3, "Check the units."), notice(4, "Collect the handout.")];
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByText("Check the units.", {}, slow);
  await fireEvent.press(screen.getByTestId("exam-notice-ok"));
  const clock = { index: 0, break: true, ends: "2026-11-12T10:10:00Z", seconds_left: 300 };
  await act(async () => { c.setQueryData(examKeys.paper(7), { ...paper(), section_clock: clock, questions: [] }); });
  await screen.findByTestId("exam-break", {}, slow);
  expect(screen.queryByText("Check the units.")).toBeNull();
  expect(screen.getByText("Collect the handout.")).toBeTruthy();
  await waitFor(() => expect(sent.some((s) => s.url.endsWith("/live?after=4"))).toBe(true), slow);
  await fireEvent.press(screen.getByTestId("exam-notice-ok"));
  live.notices.push(notice(5, "Start the second part."));
  await act(async () => {
    c.setQueryData(examKeys.paper(7), { ...paper(), section_clock: { ...clock, index: 1, break: false } });
  });
  await screen.findByText("Start the second part.", {}, slow);
  await fireEvent.press(screen.getByTestId("exam-notice-ok"));
  expect(screen.queryByTestId("exam-notice")).toBeNull();
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

// Answers go about two seconds after the last change, not in batches.
test("an answer is saved about two seconds after the last tap, one save for a run of taps", async () => {
  started = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText("Which gas do plants take in?", {}, slow)).toBeTruthy();
  // The player's first send (of what an earlier visit left) is done first.
  await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  const mark = sent.length;
  const answers = () => sent.slice(mark).filter((x) => x.url === "/exams/7/attempt/answers")
    .flatMap((x) => (x.body as { answers: { question_id: number; answer: string }[] }).answers);
  await fireEvent.press(screen.getByTestId("exam-option-0"));
  await fireEvent.press(screen.getByTestId("exam-option-2"));
  await act(async () => { await new Promise((r) => setTimeout(r, 1200)); });
  expect(answers()).toEqual([]);
  await waitFor(() => expect(answers().map((a) => [a.question_id, a.answer])).toEqual([[101, "Nitrogen"]]), { timeout: 3000 });
  expect(sent.slice(mark).filter((x) => x.url === "/exams/7/attempt/answers")).toHaveLength(1);
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

// At 0:00 with no connection the paper closes and says only that; when the
// connection is back what the phone holds goes, then the hand-in.
test("time up offline closes the paper until the connection is back, then sends the answers and hands in", async () => {
  started = true;
  secondsLeft = 3;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText("Which gas do plants take in?", {}, slow)).toBeTruthy();
  down = true;
  const mark = sent.length;
  await fireEvent.press(screen.getByTestId("exam-option-0"));
  expect(await screen.findByTestId("exam-time-up", {}, slow)).toBeTruthy();
  expect(screen.getByText("Time is up. Reconnect to hand in.")).toBeTruthy();
  expect(screen.queryByText(/Keep going/)).toBeNull();
  // The paper is under it, hidden from touch and screen readers, and a
  // press that still reached it takes nothing.
  expect(screen.queryByTestId("exam-option-1")).toBeNull();
  await fireEvent.press(screen.getByTestId("exam-option-1", { includeHiddenElements: true }));
  expect(mockRouter.replace).not.toHaveBeenCalled();

  secondsLeft = 0;
  down = false;
  await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/school/exam/7/result"), slow);
  const after = sent.slice(mark).filter((x) => x.url === "/exams/7/attempt/answers" || x.url === "/exams/7/attempt/submit?if_time_up=true");
  const saved = after.filter((x) => x.url.endsWith("/answers")).flatMap((x) => (x.body as { answers: { question_id: number; answer: string }[] }).answers);
  expect(saved.map((a) => [a.question_id, a.answer])).toContainEqual([101, "Oxygen"]);
  expect(saved.some((a) => a.answer === "Carbon dioxide")).toBe(false);
  const urls = sent.map((x) => x.url);
  expect(urls.lastIndexOf("/exams/7/attempt/answers")).toBeLessThan(urls.lastIndexOf("/exams/7/attempt/submit?if_time_up=true"));
  expect(urls).not.toContain("/exams/7/attempt/submit");
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("the phone waits for a failed answer at zero even if hand-in is reachable", async () => {
  started = true;
  secondsLeft = 2;
  let blocked = true;
  const normal = globalThis.fetch;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (blocked && String(url).endsWith("/answers")) throw new TypeError("Network request failed");
    return normal(url, init);
  }) as typeof fetch;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByText("Which gas do plants take in?", {}, slow);
  await fireEvent.press(screen.getByTestId("exam-option-0"));
  secondsLeft = 0;
  await screen.findByTestId("exam-time-up", {}, { timeout: 5000 });
  expect(sent.some((x) => x.url.includes("/submit"))).toBe(false);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  blocked = false;
  await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/school/exam/7/result"), slow);
  const handedIn = sent.filter((x) => x.url.endsWith("/answers") || x.url.includes("/submit"));
  expect(handedIn.map((x) => x.url)).toEqual(["/exams/7/attempt/answers", "/exams/7/attempt/submit?if_time_up=true"]);
  expect(handedIn[0]?.body).toMatchObject({ answers: [{ question_id: 101, answer: "Oxygen" }] });
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("the clock expires while a manual hand-in waits for the last typed answer", async () => {
  started = true;
  secondsLeft = 3;
  const normal = globalThis.fetch;
  let blocked = true;
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  let saving = false;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (blocked && String(url).endsWith("/answers")) {
      saving = true;
      await held;
      throw new TypeError("Network request failed");
    }
    return normal(url, init);
  }) as typeof fetch;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  try {
    await screen.findByTestId("exam-player", {}, slow);
    await fireEvent.press(screen.getByTestId("exam-next"));
    await fireEvent.changeText(screen.getByTestId("exam-typed"), "Chlorophyll");
    await fireEvent.press(screen.getByTestId("exam-submit"));
    await fireEvent.press(await screen.findByTestId("exam-confirm", {}, slow));
    await waitFor(() => expect(saving).toBe(true));
    secondsLeft = 0;
    await waitFor(() => expect(screen.getByTestId("exam-clock", { includeHiddenElements: true }).props.children).toBe("0:00"), slow);
    await act(async () => { release(); });
    await screen.findByTestId("exam-time-up", {}, { timeout: 2500 });
    expect(sent.some((x) => x.url.includes("/submit"))).toBe(false);
    blocked = false;
    await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/school/exam/7/result"), slow);
    const handedIn = sent.filter((x) => x.url.endsWith("/answers") || x.url.includes("/submit"));
    expect(handedIn.map((x) => x.url)).toEqual(["/exams/7/attempt/answers", "/exams/7/attempt/submit?if_time_up=true"]);
    expect(handedIn[0]?.body).toMatchObject({ answers: [{ question_id: 102, answer: "Chlorophyll" }] });
  } finally {
    release();
    await act(async () => { await view.unmount(); });
    c.clear();
  }
}, 20000);

test("the clock reached zero offline but the invigilator granted more time", async () => {
  started = true;
  secondsLeft = 2;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByText("Which gas do plants take in?", {}, slow);
  down = true;
  await fireEvent.press(screen.getByTestId("exam-option-0"));
  await screen.findByTestId("exam-time-up", {}, slow);
  secondsLeft = 180;
  down = false;
  await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
  await waitFor(() => expect(screen.queryByTestId("exam-time-up")).toBeNull(), slow);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(sent.map((s) => s.url)).toContain("/exams/7/attempt/submit?if_time_up=true");
  expect(sent.map((s) => s.url)).not.toContain("/exams/7/attempt/submit");
  expect(screen.getByTestId("exam-next")).toBeEnabled();
  await fireEvent.press(screen.getByTestId("exam-next"));
  expect(await screen.findByText("Name the green pigment in leaves.", {}, slow)).toBeTruthy();
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("a pause discovered by automatic hand-in switches to the short poll straight away", async () => {
  started = true;
  secondsLeft = 2;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByText("Which gas do plants take in?", {}, slow);
  down = true;
  await screen.findByTestId("exam-time-up", {}, slow);
  secondsLeft = 50;
  live.paused = { since: "2026-11-12T10:06:00Z", reason: "Power cut" };
  down = false;
  const mark = sent.length;
  // The phone discovers the pause through the automatic hand-in. NetInfo
  // may only report a working connection, with no preceding offline event.
  await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
  expect(await screen.findByTestId("exam-paused", {}, slow)).toBeTruthy();
  const at = sent.findIndex((s, i) => i >= mark && s.url === "/exams/7/attempt/submit?if_time_up=true");
  expect(at).toBeGreaterThanOrEqual(mark);
  await waitFor(() => expect(sent.slice(at + 1).some((s) => s.url.startsWith("/exams/7/attempt/live"))).toBe(true));
  live.paused = null;
  await waitFor(() => expect(screen.queryByTestId("exam-paused")).toBeNull(), slow);
  expect(screen.getByTestId("exam-next")).toBeEnabled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  await act(async () => { await view.unmount(); });
  c.clear();
}, 25000);

test("reconnecting while there is time requests the invigilator's latest instructions", async () => {
  started = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  await screen.findByText("Which gas do plants take in?", {}, slow);
  await act(async () => { for (const fn of mockNet) fn({ isConnected: false }); });
  live.notices = [{ id: 8, body: "Bring your answer sheet.", sent_at: "2026-11-12T10:05:00Z", student_id: null }];
  const mark = sent.length;
  await act(async () => { for (const fn of mockNet) fn({ isConnected: true }); });
  expect(await screen.findByText("Bring your answer sheet.", {}, slow)).toBeTruthy();
  expect(sent.slice(mark).filter((s) => s.url.startsWith("/exams/7/attempt/live"))).toHaveLength(1);
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);

test("an exam that uses the camera is refused: no PIN box, no start, no paper", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={10} /></QueryClientProvider>);
  expect(await screen.findByTestId("exam-camera", {}, slow)).toBeTruthy();
  expect(screen.getByText("Quiz at Home")).toBeTruthy();
  expect(screen.getByText("This exam uses your camera, so it has to be sat in a web browser on a computer. Sign in to your school's danitex there to sit it.")).toBeTruthy();
  expect(screen.queryByTestId("exam-pin")).toBeNull();
  expect(screen.queryByTestId("exam-go")).toBeNull();
  expect(sent.some((s) => s.url === "/exams/10/start")).toBe(false);
  await act(async () => { await view.unmount(); });
  c.clear();
});

test("a camera exam left running on this phone is not carried on in the app", async () => {
  remoteRunning = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={10} /></QueryClientProvider>);
  expect(await screen.findByTestId("exam-camera", {}, slow)).toBeTruthy();
  expect(screen.queryByTestId("exam-player")).toBeNull();
  expect(sent.some((s) => /\/exams\/10\/attempt\/(answers|events|snapshots)/.test(s.url))).toBe(false);
  await act(async () => { await view.unmount(); });
  c.clear();
});

test("the receipt says how many questions reached the school before time ran out, even with marks held", async () => {
  const c = client();
  const view = await render(<QueryClientProvider client={c}><ExamResultScreen id={11} /></QueryClientProvider>);
  expect(await screen.findByText("Answers received for 1 of 4 questions.", {}, slow)).toBeTruthy();
  expect(screen.getByText(/Time ran out/)).toBeTruthy();
  expect(screen.getByText("Exam submitted")).toBeTruthy();
  expect(screen.getByText("Results will be released later.")).toBeTruthy();
  expect(screen.queryByText("Score")).toBeNull();
  await view.unmount();
  c.clear();
});

test("the result screen cannot confirm a submission on a running paper", async () => {
  elsewhere = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><ExamResultScreen id={7} /></QueryClientProvider>);
  expect(await screen.findByText("Finish your exam to see the result.", {}, slow)).toBeTruthy();
  expect(screen.getByText("No result yet")).toBeTruthy();
  expect(screen.queryByText("Exam submitted")).toBeNull();
  await view.unmount();
  c.clear();
});

test("the result shows as the school allows", async () => {
  const c = client();
  const shown = await render(<QueryClientProvider client={c}><ExamResultScreen id={7} /></QueryClientProvider>);
  expect(await screen.findByText("100%", {}, slow)).toBeTruthy();
  expect(screen.getByText("Pass")).toBeTruthy();
  expect(screen.getByText("2 of 2")).toBeTruthy();
  await shown.unmount();
  const hidden = await render(<QueryClientProvider client={c}><ExamResultScreen id={9} /></QueryClientProvider>);
  expect(await screen.findByText("Your school does not show results for this exam here.", {}, slow)).toBeTruthy();
  expect(await screen.findByTestId("exam-ended", {}, slow)).toHaveTextContent("Ended by the invigilator. Hall closed early.");
  expect(screen.getByText("Exam submitted")).toBeTruthy();
  expect(screen.queryByText("100%")).toBeNull();
  await hidden.unmount();
  c.clear();
});

test("a paper in sections has a tab each, and the result each section's score", async () => {
  inSections = true;
  started = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  expect(await screen.findByText(/^Objective · 1 of 1 · 0 answered/, {}, slow)).toBeTruthy();
  expect(screen.getByTestId("exam-sections")).toBeTruthy();
  // The section's instructions open it.
  expect(screen.getByText("Choose one option.")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Theory, 0 of 1 answered"));
  expect(await screen.findByText(/^Theory · 1 of 1/, {}, slow)).toBeTruthy();
  expect(screen.getByText("Name the green pigment in leaves.")).toBeTruthy();
  await act(async () => { await view.unmount(); });
  const result = await render(<QueryClientProvider client={c}><ExamResultScreen id={7} /></QueryClientProvider>);
  expect(await screen.findByTestId("exam-result-sections", {}, slow)).toBeTruthy();
  expect(screen.getByText("0.5 / 1")).toBeTruthy();
  expect(screen.getByText("1 / 1")).toBeTruthy();
  await result.unmount();
  c.clear();
});

test("the calculator the teacher allowed opens over the paper, and keeps its sum", async () => {
  calculator = "graphing";
  started = true;
  const c = client();
  const view = await render(<QueryClientProvider client={c}><SitExam id={7} /></QueryClientProvider>);
  // (Flags from an earlier test may be kept on this phone's attempt.)
  expect(await screen.findByText(/^Question 1 of 2 · 0 answered/, {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("exam-calculator"));
  // The sheet loads the first time it opens (features/calc/lazy.tsx).
  expect(await screen.findByTestId("calculator")).toBeTruthy();
  // Graphing first, with the scientific and basic beside it.
  // A line typed in its maths field (components/mathfield): what its page would say.
  const line = within(screen.getByTestId("graph-line-0")).getByTestId("web-view");
  await fireEvent(line, "message", { nativeEvent: { data: JSON.stringify({ t: "input", latex: "y=x^2-4" }) } });
  expect(screen.getByTestId("graph")).toBeTruthy();
  await fireEvent.press(screen.getByText("Scientific"));
  for (const k of ["sin", "3", "0", ")", "+", "2", "sq", "="]) await fireEvent.press(screen.getByTestId(`calc-${k}`));
  expect(screen.getByTestId("calc-line").props.children).toBe("sin(30)+2²");
  expect(screen.getByTestId("calc-display").props.children).toBe("4.5");
  // Basic is there too, with its own sum.
  await fireEvent.press(screen.getByText("Basic"));
  expect(screen.queryByTestId("calc-sin")).toBeNull();
  expect(screen.getByTestId("calc-display").props.children).toBe("0");
  await fireEvent.press(screen.getByText("Scientific"));
  expect(screen.getByTestId("calc-display").props.children).toBe("4.5");
  await act(async () => { await view.unmount(); });
  c.clear();
}, 20000);
