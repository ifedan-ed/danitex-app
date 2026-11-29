// Asking the tutor from a question's explanation, against a stand-in API:
// "Ask about this" opens the sheet with the box filled in, nothing is
// started until the learner sends, the first message carries the
// question's id (and a long-pressed paragraph), the conversation joins the
// Tutor tab's list and carries on there; and nothing is offered where the
// tutor is off or the learner is sitting an exam. A lesson's paragraph asks
// in the same way. The tutor is danitex Prep's alone (AskTutor.tsx): in
// danitex School the same screens offer nothing and never ask about it.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fetch as streamingFetch } from "expo/fetch";

import { configure } from "@/api/client";
import { VARIANT } from "@/lib/config";
import type { Reveal } from "@/api/prep";
import { aboutQuestion } from "@/features/learn/ask";
import { AskTutorProvider } from "@/features/learn/AskTutor";
import { ReadingView } from "@/features/learn/ReadingView";
import { RevealPanel } from "@/features/prep/QuestionView";

const slow = { timeout: 8000 };
// A loaded test server draws MathJax slowly; each test waits on several renders.
jest.setTimeout(40000);

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let tutor: { enabled: boolean; sitting_exam: boolean };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const sse = (...events: [string, unknown][]) => events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
const conversation = { id: 9, title: "Velocity graphs", subject_id: 3, targets: [], messages: 2, created_at: "", updated_at: "" };
const asked = { id: 1, role: "user", content: "x", parts: [], created_at: "" };
const answer = { id: 2, role: "assistant", content: "Think of the slope.", parts: [], created_at: "" };

const reveal: Reveal = {
  correct_answer: "B", option_explanations: { A: "A is the area, not the slope." }, key_points: [],
  explanation: "The gradient of a velocity–time graph is the acceleration.\n\nSo read the slope.",
  explanation_image_key: null, explanation_image_size: null as never, practical: null as never,
};
const about = aboutQuestion(12, { stem: "What does the slope give?", subject_id: 3 }, "A", "B");

beforeEach(() => {
  sent = [];
  tutor = { enabled: true, sitting_exam: false };
  (router.push as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.endsWith("/api/v1/tutor")) return reply({ ...tutor, illustrations: false, retrieval: false, daily_tokens: 1000, used_today: 0, messages_per_minute: 8, max_message_chars: 4000, hears_clips: false, reads_pictures: false });
    if (u.endsWith("/api/v1/tutor/conversations") && init?.method === "POST") return reply(conversation, 201);
    if (u.endsWith("/api/v1/tutor/conversations/9")) return reply({ conversation, messages: [asked, answer] });
    if (u.endsWith("/api/v1/site")) return reply({ limits: { tutor_max_upload_bytes: 0 } });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
  (streamingFetch as jest.Mock).mockImplementation(async (url: string, init: RequestInit) => {
    sent.push({ url, method: "POST", body: JSON.parse(String(init.body)) });
    return { status: 200, ok: true, body: null, text: async () => sse(["asked", asked], ["text", { text: "Think of the slope." }], ["done", { message: answer, used_today: 10 }]) };
  });
});

// The tutor's tests run in Prep; School's run is the one below them.
const prepTest = VARIANT === "prep" ? test : test.skip;

function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}><AskTutorProvider>{ui}</AskTutorProvider></QueryClientProvider>
    </SafeAreaProvider>
  );
}

prepTest("opens the tutor with the question in the box, and sends the question's id with the first message", async () => {
  await render(wrap(<RevealPanel reveal={reveal} correct={false} given="A" about={about} />));
  await fireEvent.press(await screen.findByTestId("ask-tutor", {}, slow));
  expect(await screen.findByTestId("ask-sheet")).toBeTruthy();
  expect(screen.getByTestId("tutor-box").props.value).toBe("Can you explain this question further? Walk me through why the answer is right and the others are wrong.");
  // The question stays a tap away: one line, opened to the whole of it.
  await fireEvent.press(screen.getByTestId("ask-question"));
  expect(screen.getByText("Your answer: A")).toBeTruthy();
  // Nothing is started until the learner sends.
  expect(sent.some((s) => s.method === "POST")).toBe(false);

  await fireEvent.press(screen.getByTestId("tutor-send"));
  await waitFor(() => expect(sent.find((s) => s.url.endsWith("/conversations/9/messages"))).toBeTruthy(), slow);
  expect(sent.find((s) => s.url.endsWith("/api/v1/tutor/conversations"))?.body).toEqual({ subject_id: 3, targets: [] });
  expect(sent.find((s) => s.url.endsWith("/conversations/9/messages"))?.body).toMatchObject({ question_id: 12 });
  expect(await screen.findByText("Think of the slope.", {}, slow)).toBeTruthy();

  // Carried on in the Tutor tab, where the conversation now is.
  await fireEvent.press(await screen.findByTestId("ask-open-tutor", {}, slow));
  expect(router.push).toHaveBeenCalledWith("/tutor/9");
});

prepTest("a long press on a paragraph of the explanation asks about that paragraph", async () => {
  await render(wrap(<RevealPanel reveal={reveal} correct={false} given="A" about={about} />));
  await screen.findByTestId("ask-tutor", {}, slow);
  // The learner's option's reason, then the explanation's two paragraphs.
  const paras = screen.getAllByTestId("askable");
  expect(paras).toHaveLength(3);
  await fireEvent(paras[2], "longPress");
  expect(screen.getByTestId("tutor-box").props.value).toBe("Can you explain this part of the explanation more simply: “So read the slope.”?");
  expect(screen.getByTestId("tutor-about")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("tutor-send"));
  await waitFor(() => expect(sent.find((s) => s.url.endsWith("/messages"))?.body).toMatchObject({ question_id: 12, quote: "So read the slope." }), slow);
});

prepTest("a lesson's paragraph asks the tutor about itself", async () => {
  await render(wrap(<ReadingView body={"Fractions are parts of a whole.\n\nA half is one of two equal parts."} ask={{ where: "the lesson “Fractions”", subjectId: 2 }} />));
  await waitFor(() => expect(screen.getAllByTestId("askable")).toHaveLength(2), slow);
  await fireEvent(screen.getAllByTestId("askable")[1], "longPress");
  expect(screen.getByTestId("tutor-box").props.value).toBe("Can you explain this in the lesson “Fractions” more simply: “A half is one of two equal parts.”?");
  await fireEvent.press(screen.getByTestId("tutor-send"));
  await waitFor(() => expect(sent.find((s) => s.url.endsWith("/messages"))?.body).toMatchObject({ quote: "A half is one of two equal parts." }), slow);
  expect(sent.find((s) => s.url.endsWith("/api/v1/tutor/conversations"))?.body).toEqual({ subject_id: 2, targets: [] });
});

prepTest("nothing is offered while the tutor is off or the learner sits an exam", async () => {
  for (const t of [{ enabled: false, sitting_exam: false }, { enabled: true, sitting_exam: true }]) {
    tutor = t;
    const view = await render(wrap(<RevealPanel reveal={reveal} correct={false} given="A" about={about} />));
    await waitFor(() => expect(sent.some((s) => s.url.endsWith("/api/v1/tutor"))).toBe(true));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("ask-tutor")).toBeNull();
    expect(screen.queryAllByTestId("askable")).toHaveLength(0);
    // The explanation is still there, drawn as before.
    expect(screen.getByText("So read the slope.", { exact: false })).toBeTruthy();
    await view.unmount();
    sent = [];
  }
});

(VARIANT === "school" ? test : test.skip)("danitex School has no tutor: nothing is offered and the tutor is never asked", async () => {
  const view = await render(wrap(<RevealPanel reveal={reveal} correct={false} given="A" about={about} />));
  expect(await screen.findByText("So read the slope.", { exact: false }, slow)).toBeTruthy();
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByTestId("ask-tutor")).toBeNull();
  expect(screen.queryAllByTestId("askable")).toHaveLength(0);
  await view.unmount();
  await render(wrap(<ReadingView body={"Fractions are parts of a whole.\n\nA half is one of two equal parts."} ask={{ where: "the lesson “Fractions”", subjectId: 2 }} />));
  expect(await screen.findByText("A half is one of two equal parts.", { exact: false }, slow)).toBeTruthy();
  expect(screen.queryAllByTestId("askable")).toHaveLength(0);
  expect(sent.some((s) => s.url.includes("/api/v1/tutor"))).toBe(false);
});
