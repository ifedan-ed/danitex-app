// The question player against the website's CbtPlayer, SatPlayer and
// SessionPlayerPage (2026-11-15 parity pass): a CBT's Clear answer, subject
// tabs with their counts, numbering within a subject, a palette per subject
// with its key, the save state and clock badge, submitting always asked
// with what each subject has answered; an SAT module's confirmation in its
// own words, its grid-in box (cleaned as typed, a preview), Graph and
// Desmos; answers sent on coming back online; a passage saying what it is
// and which questions are on it; and a practice's practical marked and
// self-marked straight after Check.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";

import { configure } from "@/api/client";
import type { Session } from "@/api/prep";
import { ToastHost } from "@/components/ui";
import { Player } from "@/features/prep/Player";
import { givenFrom, withWaiting } from "@/features/prep/player";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));
jest.setTimeout(30_000);

const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const q = (id: number, type = "mcq", extra: Record<string, unknown> = {}) => ({
  id, answer: null, correct: null, flagged: false, bookmarked: false, group: null, reveal: null, ...extra,
  question: { type, stem: `Question ${id} stem`, options: type === "mcq" ? ["4", "5", "6", "7"] : [], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null },
});
const clock = { ends_at: null, heartbeat_seconds: 30, left_seconds: 1920, pausable: true, pauses_left: 3, running: true, server_now: new Date().toISOString(), used_seconds: 0 };
const base = { mode: "mock", groups: [], position: null, finished_at: null, created_at: "", ends_at: null, server_now: new Date().toISOString(),
  time_limit_seconds: 1920, filters: null, blueprint_id: null, pack_id: null, pack_version: null, sat: null, clock };
// A CBT paper: Use of English (questions 1–3) and Biology (4–5).
const cbt = (qs = [q(1), q(2), q(3), q(4), q(5)]) => ({
  ...base, id: 41, kind: "cbt", title: "JAMB UTME practice", questions: qs,
  sections: [{ name: "Use of English", subject_id: 9, want: 3, question_ids: [1, 2, 3] }, { name: "Biology", subject_id: 2, want: 2, question_ids: [4, 5] }],
}) as unknown as Session;
const satModule = (section: "rw" | "math", qs = [q(1), q(2)], module = 1) => ({
  ...base, id: 31, kind: "sat", title: "SAT", questions: qs, sections: [], sat: { section, module, mock_id: 4 }, clock: { ...clock, pausable: false },
}) as unknown as Session;

let posted: { answers: { question_id: number; answer: string }[] }[];
let fetchFails: boolean;
beforeEach(async () => {
  await AsyncStorage.clear();
  posted = [];
  fetchFails = false;
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/clock")) return reply({ ...clock, left_seconds: 1900, used_seconds: 20 });
    if (u.endsWith("/answers")) {
      if (fetchFails) throw new TypeError("Network request failed");
      const body = JSON.parse(String(init?.body ?? "{}"));
      posted.push(body);
      return reply((body.answers ?? []).map((a: { question_id: number }) => ({ question_id: a.question_id, correct: null, reveal: null })));
    }
    if (u.includes("/self-marks")) {
      return reply({ question_id: 7, correct: true, reveal: { correct_answer: "", explanation: null, practical: practicalReveal([2]) } });
    }
    // Lists asked for beside an explanation (its videos, its discussions).
    return reply((init?.method ?? "GET") === "GET" ? [] : {});
  }) as typeof fetch;
});

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

describe("a CBT paper", () => {
  test.each(["exit", "submit"])("%s refreshes the counts and result in Papers you sat", async (action) => {
    const root = wrap(<Player session={cbt()} />);
    const client = clients[clients.length - 1];
    const attempts = ["prep", "cbt", "attempts"] as const;
    client.setQueryData(attempts, [{ id: 41, answered: 0 }]);
    const view = await render(root);
    try {
      await fireEvent.press(screen.getByTestId("option-0"));
      if (action === "exit") {
        await fireEvent.press(screen.getByLabelText("Exit and carry on later"));
      } else {
        await fireEvent.press(screen.getByTestId("open-grid"));
        await fireEvent.press(screen.getByTestId("grid-finish"));
        await fireEvent.press(await screen.findByTestId("confirm-finish"));
      }
      await waitFor(() => expect(client.getQueryState(attempts)?.isInvalidated).toBe(true));
      expect(posted.flatMap((p) => p.answers)).toContainEqual(expect.objectContaining({ question_id: 1, answer: "4" }));
    } finally {
      await view.unmount();
    }
  });

  test("numbers within the subject and counts each subject's answers on its tab", async () => {
    await render(wrap(<Player session={cbt()} />));
    expect(screen.getByText("Use of English · Question 1 of 3")).toBeTruthy();
    // The subject strip must not take half the phone's height from the question.
    expect(screen.getByTestId("subject-tabs")).toHaveStyle({ flexGrow: 0, flexShrink: 0 });
    expect(within(screen.getByTestId("section-0")).getByText("0/3")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("option-0"));
    await waitFor(() => expect(within(screen.getByTestId("section-0")).getByText("1/3")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("section-1"));
    expect(screen.getByText("Biology · Question 1 of 2")).toBeTruthy();
    expect(within(screen.getByTestId("section-1")).getByText("0/2")).toBeTruthy();
  });

  test("Clear answer takes the answer back, on the phone and to the server", async () => {
    await render(wrap(<Player session={cbt()} />));
    expect(screen.queryByTestId("clear-answer")).toBeNull();
    await fireEvent.press(screen.getByTestId("option-2"));
    await fireEvent.press(await screen.findByTestId("clear-answer"));
    await waitFor(() => expect(screen.queryByTestId("clear-answer")).toBeNull());
    expect(within(screen.getByTestId("section-0")).getByText("0/3")).toBeTruthy();
    expect(await within(screen.getByTestId("save-state")).findByText("On this phone")).toBeTruthy();
    // On submitting, the empty answer is what goes: the server clears it.
    await fireEvent.press(screen.getByTestId("open-grid"));
    await fireEvent.press(screen.getByTestId("grid-finish"));
    await fireEvent.press(await screen.findByTestId("confirm-finish"));
    await waitFor(() => expect(posted.flatMap((p) => p.answers)).toContainEqual(expect.objectContaining({ question_id: 1, answer: "" })));
  });

  test("submitting is always asked, with what each subject has answered", async () => {
    const all = [1, 2, 3, 4, 5].map((id) => q(id, "mcq", { answer: "4" }));
    await render(wrap(<Player session={cbt(all)} />));
    await fireEvent.press(screen.getByTestId("open-grid"));
    await fireEvent.press(screen.getByTestId("grid-finish"));
    const dialog = await screen.findByTestId("confirm");
    expect(within(dialog).getByText("Submit your paper?")).toBeTruthy();
    const table = within(dialog).getByTestId("confirm-table");
    expect(within(table).getByText("3 of 3")).toBeTruthy();
    expect(within(table).getByText("2 of 2")).toBeTruthy();
    expect(within(dialog).getByText("Every question is answered. You can't change anything after you submit.")).toBeTruthy();
    expect(within(dialog).getByText("Yes, submit")).toBeTruthy();
    await fireEvent.press(within(dialog).getByTestId("confirm-back"));
    await waitFor(() => expect(screen.queryByTestId("confirm")).toBeNull());
  });

  test("the palette is one subject at a time, numbered within it, with its key", async () => {
    await render(wrap(<Player session={cbt([q(1, "mcq", { answer: "4" }), q(2), q(3), q(4), q(5)])} />));
    await fireEvent.press(screen.getByTestId("open-grid"));
    const palette = screen.getByTestId("palette");
    expect(within(palette).getByText("1 of 3 answered")).toBeTruthy();
    expect(within(palette).getByText("Flagged")).toBeTruthy();
    expect(within(palette).getByLabelText("Question 1, answered")).toBeTruthy();
    expect(within(palette).queryByTestId("palette-3")).toBeNull();
    await fireEvent.press(within(palette).getByTestId("palette-section-1"));
    expect(within(palette).getByText("0 of 2 answered")).toBeTruthy();
    // Biology's first is the paper's fourth question, numbered 1 here.
    await fireEvent.press(within(palette).getByTestId("palette-3"));
    expect(await screen.findByText("Biology · Question 1 of 2")).toBeTruthy();
  });

  test("says the clock is practice and the answers saved; Flag for review", async () => {
    await render(wrap(<Player session={cbt()} />));
    expect(screen.getByText("Practice")).toBeTruthy();
    expect(within(screen.getByTestId("save-state")).getByText("Saved")).toBeTruthy();
    expect(within(screen.getByTestId("flag")).getByText("Flag for review")).toBeTruthy();
  });
});

describe("an SAT module", () => {
  test("Submit module N? in the SAT's words, always asked", async () => {
    await render(wrap(<Player session={satModule("rw")} onDone={() => {}} />));
    expect(screen.getByText("Real test clock")).toBeTruthy();
    expect(within(screen.getByTestId("flag")).getByText("Mark for review")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("next"));
    await fireEvent.press(screen.getByTestId("finish"));
    const dialog = await screen.findByTestId("confirm");
    expect(within(dialog).getByText("Submit module 1?")).toBeTruthy();
    expect(within(dialog).getByText("Module 2 starts once this one is marked. You cannot come back to this module.")).toBeTruthy();
    expect(within(dialog).getByText("2 questions are not answered. A wrong answer costs nothing, so answer every one.")).toBeTruthy();
    // Never the practice's "count as wrong".
    expect(within(dialog).queryByText(/count as wrong/)).toBeNull();
  });

  test("the grid-in box takes what the SAT's takes, previews it, and clears", async () => {
    await render(wrap(<Player session={satModule("math", [q(1, "fill_blank")])} onDone={() => {}} />));
    const box = screen.getByTestId("grid-in");
    await fireEvent.changeText(box, "7a/2");
    await waitFor(() => expect(screen.getByTestId("grid-in").props.value).toBe("7/2"));
    expect(screen.getByTestId("grid-in-preview")).toBeTruthy();
    expect(screen.getByTestId("grid-in").props.maxLength).toBe(5);
    await fireEvent.press(screen.getByTestId("clear-answer"));
    await waitFor(() => expect(screen.getByTestId("grid-in").props.value).toBe(""));
    expect(screen.queryByTestId("grid-in-preview")).toBeNull();
  });

  test("a Math module has Graph (the calculator on its graph) and Desmos", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    await render(wrap(<Player session={satModule("math")} onDone={() => {}} />));
    await fireEvent.press(screen.getByTestId("open-desmos"));
    expect(open).toHaveBeenCalledWith("https://www.desmos.com/calculator");
    await fireEvent.press(screen.getByTestId("open-graph"));
    await waitFor(() => expect(screen.getByTestId("open-graph").props.accessibilityState.selected).toBe(true));
    open.mockRestore();
  });
});

test("answers waiting on the phone go as soon as it is back online", async () => {
  let listener: ((s: { isConnected: boolean }) => void) | null = null;
  (NetInfo.addEventListener as jest.Mock).mockImplementation((fn) => { listener = fn; return () => {}; });
  await render(wrap(<Player session={cbt()} />));
  await act(async () => { listener?.({ isConnected: false }); });
  expect(within(screen.getByTestId("save-state")).getByText("Offline")).toBeTruthy();
  fetchFails = true;
  await fireEvent.press(screen.getByTestId("option-1"));
  const before = posted.length;
  fetchFails = false;
  await act(async () => { listener?.({ isConnected: true }); });
  await waitFor(() => expect(posted.length).toBeGreaterThan(before));
  expect(posted.flatMap((p) => p.answers)).toContainEqual(expect.objectContaining({ question_id: 1, answer: "5" }));
  (NetInfo.addEventListener as jest.Mock).mockReturnValue(jest.fn());
});

test("a passage says what it is and which questions are on it", async () => {
  const qs = [q(1, "mcq", { group: { id: 5, position: 1 } }), q(2, "mcq", { group: { id: 5, position: 2 } }), q(3)];
  const s = { ...cbt(qs), kind: "practice", mode: "practice", sections: [],
    groups: [{ id: 5, type: "comprehension", title: "The harmattan", content: "Dry winds.", image_key: null, question_ids: [1, 2] }] } as unknown as Session;
  await render(wrap(<Player session={s} />));
  expect(screen.getByTestId("passage-about").props.children).toBe("Comprehension passage · Questions 1–2 are on this passage");
});

test("a waiting CBT answer is newer than the server's, and an empty one is cleared", () => {
  const given = givenFrom({ questions: [q(1, "mcq", { answer: "4" }), q(2, "mcq", { answer: "" })] } as never);
  expect(given.has(2)).toBe(false);
  const latest = withWaiting(given, [{ question_id: 1, answer: "" }, { question_id: 3, answer: "6" }], true);
  expect(latest.has(1)).toBe(false);
  expect(latest.get(3)?.answer).toBe("6");
  // Elsewhere the first answer counts: a waiting one never replaces it.
  expect(withWaiting(given, [{ question_id: 1, answer: "7" }]).get(1)?.answer).toBe("4");
});

function practicalReveal(self: number[] | null) {
  return {
    score: self ? 3 : 1, max: 3, self_marks: self,
    check: { score: 1, marks: 1, parts: [] },
    practical: { model_answer: "Measure three times.", rubric: [{ criterion: "Precautions", marks: 2 }] },
  };
}

test("a practice's practical is marked and self-marked straight after Check", async () => {
  const s = { ...cbt([q(7, "mcq", { answer: "x", correct: false, reveal: { correct_answer: "", explanation: null, practical: practicalReveal(null) } })]),
    kind: "practice", mode: "practice", sections: [], time_limit_seconds: null } as unknown as Session;
  // The practical's own card is the other fork's; a question with no task
  // shows the marking box alone.
  await render(wrap(<Player session={s} />));
  const box = screen.getByTestId("practical-self-mark");
  expect(within(box).getByText("danitex marked 1 of 1")).toBeTruthy();
  expect(within(box).getByText("Measure three times.")).toBeTruthy();
  // Marking herself: the marks go, and the score the API returns replaces
  // the "danitex marked" line at once.
  await fireEvent.press(within(box).getByTestId("self-mark-0-2"));
  await fireEvent.press(within(box).getByTestId("self-marks-save"));
  expect(await screen.findByText("3 of 3 marks")).toBeTruthy();
  const sent = (globalThis.fetch as jest.Mock).mock.calls.find(([u]) => String(u).includes("/self-marks"));
  expect(String(sent?.[0])).toContain("/prep/sessions/41/answers/7/self-marks");
  expect(JSON.parse(String(sent?.[1]?.body))).toEqual({ marks: [2] });
});

describe("a timed mock", () => {
  // The line saying what waits on the phone is its own row above the foot
  // bar, never laid over the buttons (iPhone test, 2026-11-21: "1 answer
  // saved on this phone" across the grid and Next).
  test("says what is saved on the phone in a line of its own above the buttons", async () => {
    const mock = { ...base, id: 51, kind: "practice", title: "Mathematics mock exam", questions: [q(1), q(2), q(3)], sections: [] } as unknown as Session;
    await render(wrap(<Player session={mock} />));
    await fireEvent.press(screen.getByTestId("option-1"));
    const save = screen.queryByTestId("save-answer");
    if (save) await fireEvent.press(save);
    const line = await screen.findByTestId("waiting-line");
    expect(line.props.children).toBe("1 answer saved on this phone");
    const style = Object.assign({}, ...[line.props.style].flat(5).filter(Boolean));
    expect(style.position).toBeUndefined();
    expect(style.bottom).toBeUndefined();
  });
});
