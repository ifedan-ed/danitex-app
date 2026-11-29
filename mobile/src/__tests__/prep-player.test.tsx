// The question player against a stand-in API: a practice answer is sent at
// once and its explanation shown; a mock keeps the answer until the end and
// shows no right or wrong; and finishing opens the result.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import type { Session } from "@/api/prep";
import { ToastHost } from "@/components/ui";
import { Player } from "@/features/prep/Player";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
// The tutor's voice and attachments (behind "Ask about this"), as plain stand-ins.
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const question = (id: number, stem: string) => ({
  id, answer: null, correct: null, flagged: false, bookmarked: false, group: null, reveal: null,
  question: { type: "mcq", stem, options: ["10", "12", "13"], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null as never, targets: [], topic_ids: [], practical: null as never },
});

function session(mode: "practice" | "mock"): Session {
  return {
    id: 7, kind: "standard", mode, title: mode === "mock" ? "Mock exam" : "Practice", questions: [question(1, "What is 7 + 5?"), question(2, "What is $3^2$?")] as never,
    groups: [], sections: [], position: null, finished_at: null, created_at: "", ends_at: null, server_now: new Date().toISOString(),
    time_limit_seconds: mode === "mock" ? 600 : null, filters: null, blueprint_id: null, pack_id: null, pack_version: null, sat: null as never,
    clock: { ends_at: null, heartbeat_seconds: 30, left_seconds: mode === "mock" ? 600 : null, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 0 },
  } as Session;
}

// Whether the clock's replies are a timed session's.
let timed = false;

beforeEach(() => {
  sent = [];
  timed = false;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    sent.push({ url: u, method: init?.method ?? "GET", body });
    // The server's reading: a timed session's time left, an untimed one's none.
    if (u.endsWith("/clock")) return reply({ ends_at: null, heartbeat_seconds: 30, left_seconds: timed ? 590 : null, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 4 });
    if (u.endsWith("/answers")) return reply((body.answers as { question_id: number; answer: string }[]).map((a) => ({
      question_id: a.question_id, correct: a.answer === "12",
      reveal: { correct_answer: "12", explanation: "Seven and five make twelve.", key_points: [], option_explanations: {}, explanation_image_key: null, explanation_image_size: null, practical: null },
    })));
    if (u.endsWith("/finish")) return reply({ session_id: 7, percent: 50 });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

// The question's Report sheet reads the phone's safe area, as every sheet does.
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
function wrap(ui: React.ReactElement) {
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider></SafeAreaProvider>;
}

test("practice marks an answer at once and explains it", async () => {
  await render(wrap(<Player session={session("practice")} />));
  expect(screen.getByText("What is 7 + 5?")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("option-0"));
  expect(await screen.findByText("Seven and five make twelve.")).toBeTruthy();
  expect(screen.getByText("Not quite")).toBeTruthy();
  const ans = sent.find((s) => s.url.endsWith("/answers"));
  expect(ans?.body).toMatchObject({ answers: [{ question_id: 1, answer: "10" }] });
});

test("practice has the calculator on every question, scientific first", async () => {
  await render(wrap(<Player session={session("practice")} />));
  await fireEvent.press(screen.getByTestId("open-calculator"));
  // The sheet loads the first time it opens (features/calc/lazy.tsx).
  await screen.findByTestId("calculator");
  for (const k of ["2", "0", "sin", "6", "0", "="]) await fireEvent.press(screen.getByTestId(`calc-${k}`));
  expect(screen.getByTestId("calc-line").props.children).toBe("20sin(60");
  expect(screen.getByTestId("calc-display").props.children).toBe("17.3205080757");
});

test("a mock keeps the answer, shows no marking, and finishes to the result", async () => {
  await render(wrap(<Player session={session("mock")} />));
  await fireEvent.press(screen.getByTestId("option-1"));
  await fireEvent.press(screen.getByTestId("save-answer"));
  // Saved and moved on: the second question, nothing marked, nothing sent yet (batches of five).
  expect(await screen.findByText("Question 2 of 2 · 1 answered")).toBeTruthy();
  expect(screen.queryByText("Seven and five make twelve.")).toBeNull();
  expect(sent.some((s) => s.url.endsWith("/answers"))).toBe(false);
  await fireEvent.press(screen.getByTestId("finish"));
  await fireEvent.press(await screen.findByTestId("confirm-finish"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/prep/result/7"));
  // The waiting answer went before the finish.
  const urls = sent.map((s) => s.url.split("/").pop());
  expect(urls.indexOf("answers")).toBeLessThan(urls.indexOf("finish"));
});

test("a mock's chosen option is not lost by tapping Next without Save answer", async () => {
  // The APK test, 2026-11-17: the choice was silently dropped.
  await AsyncStorage.clear();
  await render(wrap(<Player session={session("mock")} />));
  await fireEvent.press(screen.getByTestId("option-1"));
  await fireEvent.press(screen.getByTestId("next"));
  expect(await screen.findByText("Question 2 of 2 · 1 answered")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("finish"));
  await fireEvent.press(await screen.findByTestId("confirm-finish"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/prep/result/7"));
  const ans = sent.find((x) => x.url.endsWith("/answers"));
  expect(ans?.body).toMatchObject({ answers: [{ question_id: 1, answer: "12" }] });
});

test("a mock's chosen option saves itself two seconds after the last change, without moving on", async () => {
  await AsyncStorage.clear();
  await render(wrap(<Player session={session("mock")} />));
  // A change of mind within the pause: only the last choice is kept.
  await fireEvent.press(screen.getByTestId("option-0"));
  await fireEvent.press(screen.getByTestId("option-2"));
  expect(screen.queryByText("Saved. Your first answer counts.")).toBeNull();
  expect(await screen.findByText("Saved. Your first answer counts.", {}, { timeout: 4000 })).toBeTruthy();
  expect(screen.getByText("Question 1 of 2 · 1 answered")).toBeTruthy();
  expect(screen.getByTestId("option-2").props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByTestId("next"));
  await fireEvent.press(screen.getByTestId("finish"));
  await fireEvent.press(await screen.findByTestId("confirm-finish"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/prep/result/7"));
  const ans = sent.filter((x) => x.url.endsWith("/answers")).flatMap((x) => (x.body as { answers: unknown[] }).answers);
  expect(ans).toEqual([expect.objectContaining({ question_id: 1, answer: "13" })]);
});

test("a one-question session is just the question: no counter, bar, Previous, grid or number", async () => {
  const one = { ...session("practice"), title: "", questions: [question(1, "What is 7 + 5?")] } as never as Session;
  await render(wrap(<Player session={one} />));
  expect(screen.getByText("What is 7 + 5?")).toBeTruthy();
  expect(screen.queryByTestId("counter")).toBeNull();
  expect(screen.queryByTestId("open-grid")).toBeNull();
  expect(screen.queryByLabelText("Previous question")).toBeNull();
  expect(screen.queryByText("Question 1")).toBeNull();
  expect(screen.getByTestId("finish")).toBeTruthy();
});

test("a session with no title of its own has the counter on the title's line", async () => {
  await render(wrap(<Player session={{ ...session("practice"), title: "Practice" } as Session} />));
  expect(screen.getByTestId("counter")).toBeTruthy();
  expect(screen.queryByText("Practice")).toBeNull();
});

// Leaving (Exit): ordinary practice says nothing about a clock (227d7998);
// a timed mock says its clock is paused until the learner comes back.
test("Exit says nothing about a clock in untimed practice, and names it in a timed mock", async () => {
  for (const mode of ["practice", "mock"] as const) {
    timed = mode === "mock";
    (router.back as jest.Mock).mockClear();
    const view = await render(<ToastHost>{wrap(<Player session={session(mode)} />)}</ToastHost>);
    await waitFor(() => expect(sent.some((s) => s.url.endsWith("/clock") && (s.body as { state: string }).state === "running")).toBe(true));
    await fireEvent.press(screen.getByLabelText("Exit and carry on later"));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    const last = sent.filter((s) => s.url.endsWith("/clock")).at(-1);
    expect(last?.body).toMatchObject({ state: "paused" });
    if (mode === "practice") expect(screen.queryByText(/clock/i)).toBeNull();
    else expect(await screen.findByText("Saved. Your clock is paused until you come back.")).toBeTruthy();
    await view.unmount();
  }
});

// Coming back to a session reads the cached one (Carry on, or the app opened
// again from its kept cache): leaving keeps the question on screen in it,
// so the player opens where the learner was, as the server's position says.
test("leaving keeps the question on screen in the cached session, and coming back opens on it", async () => {
  const qc = new QueryClient();
  const s = session("practice");
  qc.setQueryData(["prep", "session", 7], s);
  const tree = (x: Session) => <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={qc}><Player session={x} /></QueryClientProvider></SafeAreaProvider>;
  const first = await render(tree(s));
  await fireEvent.press(screen.getByTestId("next"));
  expect(await screen.findByText("Question 2 of 2 · 0 answered")).toBeTruthy();
  await first.unmount();
  const kept = qc.getQueryData<Session>(["prep", "session", 7]);
  expect(kept?.position).toBe(1);
  await render(tree(kept!));
  expect(await screen.findByText("Question 2 of 2 · 0 answered")).toBeTruthy();
});

// The phone walkthrough of 2026-11-22: every box of a practical filled, but
// Check my practical not pressed, and See result said "1 question is not
// answered". A practical filled in is sent as it stands when the session
// finishes; only a practical left blank is unanswered.
test("finishing sends a practical filled in but not yet checked, without calling it unanswered", async () => {
  const practical = { aim: "", apparatus: [], procedure: [], steps: [{ prompt: "(a) Measure $|AB|$.", kind: "number", unit: "cm" }] };
  const one = { ...session("practice"), title: "A practical", questions: [{ ...question(5, "Measure it."), question: { ...question(5, "Measure it.").question, type: "practical", practical } }] } as never;
  await render(wrap(<Player session={one} />));
  await fireEvent.changeText(screen.getByTestId("practical-step-0"), "5.1");
  await fireEvent.press(screen.getByTestId("finish"));
  expect(screen.queryByTestId("confirm")).toBeNull();
  await waitFor(() => expect(sent.map((s) => s.url.split("/").pop())).toContain("finish"));
  expect(screen.queryByTestId("confirm")).toBeNull();
  const urls = sent.map((s) => s.url.split("/").pop());
  expect(urls.indexOf("answers")).toBeLessThan(urls.indexOf("finish"));
  const ans = sent.find((s) => s.url.endsWith("/answers"));
  expect(JSON.stringify(ans?.body)).toContain("5.1");
});
