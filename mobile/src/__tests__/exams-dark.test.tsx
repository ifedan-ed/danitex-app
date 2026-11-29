// Dark mode on the exam screens and the scholarship forms: rendered under a
// dark scheme, their surfaces and text take the dark palette's tokens, and a
// text field's ground is the dark field ground, not the light card.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ExamQuestion } from "@/features/exams/ExamQuestion";
import { ExamResultScreen } from "@/features/exams/ExamResultScreen";
import { SitExam } from "@/features/exams/SitExam";
import { Mine } from "@/features/scholarships/Application";
import { ChoiceField, Field, Tick } from "@/features/scholarships/parts";
import type { MyApplication } from "@/features/scholarships/rules";
import { forgetDeviceKey } from "@/features/exams/device";
import { palettes, SchemeProvider } from "@/lib/theme";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: {
  addEventListener: () => () => {}, fetch: async () => ({ isConnected: true }) } }));

const dark = palettes.dark;
const slow = { timeout: 8000 };
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const exam = { id: 7, title: "JSS3 Basic Science: Mid-term Test", subject_name: "Basic Science", duration_minutes: 20, opens_at: "2026-11-12T09:00:00Z",
  closes_at: "2026-11-14T09:00:00Z", phase: "open", attempts_left: 1, attempt_status: null, pin_mode: "exam", proctoring: "hall", camera_required: false,
  snapshot_seconds: 45, consent_notice: "", instructions: "Answer every question.", result_policy: "immediately", seb_required: false, in_seb: false };

beforeEach(() => {
  forgetDeviceKey();
  configure({ origin: "https://demo.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url).replace("https://demo.danitex.org/api/v1", "");
    if (u === "/exams/mine") return reply([exam]);
    if (u === "/exams/7/attempt") return reply({ status: 404, detail: "You have not started this exam." }, 404);
    if (u === "/exams/7/result") return reply({ attempt_id: 31, attempt_no: 1, status: "submitted", submitted_at: "2026-11-12T10:05:00Z", score: 2, max: 2,
      percent: 100, answered: 2, pending: 0, pass_mark: 50, passed: true });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const inDark = (node: ReactNode, c = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => (
  <SchemeProvider scheme="dark"><QueryClientProvider client={c}>{node}</QueryClientProvider></SchemeProvider>
);

test("the result's score is in the dark palette's pass colour", async () => {
  const view = await render(inDark(<ExamResultScreen id={7} />));
  expect(await screen.findByText("100%", {}, slow)).toHaveStyle({ color: dark.ok });
  await view.unmount();
});

test("the start form's PIN box sits on the dark field ground", async () => {
  const view = await render(inDark(<SitExam id={7} />));
  expect(await screen.findByText("Hall PIN (on the board)", {}, slow)).toBeTruthy();
  expect(screen.getByTestId("exam-pin")).toHaveStyle({ backgroundColor: dark.input, color: dark.text });
  await view.unmount();
});

test("a typed answer's box and the question read in dark", async () => {
  const item = { question_id: 102, number: 2, marks: 1, answer: null, group: null,
    question: { stem: "Name the green pigment in leaves.", options: null, type: "fill_blank", stem_image_key: null, stem_image_size: null,
      difficulty: null, practical: null, subject_id: 1, targets: null, topic_ids: null } };
  const view = await render(inDark(<ExamQuestion item={item as never} answer="" onAnswer={() => {}} disabled={false} />));
  const box = screen.getByTestId("exam-typed");
  expect(box).toHaveStyle({ backgroundColor: dark.input, color: dark.text, borderColor: dark.borderStrong });
  expect(box.props.placeholderTextColor).toBe(dark.subtle);
  await view.unmount();
});

test("the scholarship form's fields, choices and ticks follow the dark palette", async () => {
  const view = await render(
    <SchemeProvider scheme="dark"><SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <Field label="Full name" testID="name" error="Write your name." />
      <ChoiceField label="State" value="" options={[{ value: "la", label: "Lagos" }]} onChange={() => {}} testID="state" />
      <Tick label="I agree" on={false} onChange={() => {}} />
    </SafeAreaProvider></SchemeProvider>,
  );
  expect(screen.getByTestId("name")).toHaveStyle({ backgroundColor: dark.input, color: dark.text, borderColor: dark.danger });
  expect(screen.getByText("Write your name.")).toHaveStyle({ color: dark.dangerFg });
  expect(screen.getByText("Choose…")).toHaveStyle({ color: dark.subtle });
  expect(screen.getByText("I agree")).toHaveStyle({ color: dark.text });
  await view.unmount();
});

test("an application's sent-back document reads in dark", async () => {
  const m = { stage: "applied", standing: "Your application is in.", reference: "SCH-1", programme: "Bright Minds", mode: "paper",
    may_sit: false, selection: false, submitted: false, winner: false, renewals: [],
    wanted: [{ name: "Birth certificate", required: true, status: "sent_back", note: "The photo is blurred." }] } as unknown as MyApplication;
  const view = await render(inDark(<Mine m={m} org="o" programme="p" upload={async () => m} onChange={() => {}} />));
  expect(screen.getByText("Birth certificate")).toHaveStyle({ color: dark.text });
  expect(screen.getByText("Sent back: The photo is blurred.")).toHaveStyle({ color: dark.dangerFg });
  await view.unmount();
});
