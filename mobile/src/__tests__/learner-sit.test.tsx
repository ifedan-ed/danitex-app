// Sitting a scholarship paper on the phone against a stand-in API: the
// reference from Your applications is filled in, the PIN typed, the paper
// opens on the server's clock (its deadline, by its own "now"), an answer is
// chosen, and the submit sends every answer with the reference, the PIN and
// the sitting key the paper was opened with, then says it is in.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Sit from "@/app/(app)/scholarships/sit";
import { configure } from "@/api/client";
import { remove } from "@/lib/storage";

const slow = { timeout: 8000 };
const DAY = 24 * 3600_000;

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ reference: "SCH-ABCD2345" }),
}));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(async () => {
  sent = [];
  // No paper is half sat on this phone: each test starts without a kept key.
  await remove("sitting-key.SCH-ABCD2345");
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    sent.push({ url: u, method: init?.method ?? "GET", body });
    // The server's clock is a day ahead of this phone's: the countdown is
    // to its deadline by its own now, so the paper still has its half hour.
    if (u.endsWith("/scholarships/sit/start")) return reply({ name: "JAMB Scholars 2027", minutes: 30, started_at: new Date(Date.now() + DAY).toISOString(),
      deadline: new Date(Date.now() + DAY + 30 * 60_000).toISOString(), now: new Date(Date.now() + DAY).toISOString(), sitting_key: "key-1", answers: {},
      questions: [{ id: 11, stem: "What is $2 + 2$?", options: ["3", "4"], type: "mcq" }, { id: 12, stem: "Name the capital of Nigeria.", options: null, type: "fill_blank" }] }, 201);
    if (u.endsWith("/scholarships/sit/answers")) return reply({ saved: true });
    if (u.endsWith("/scholarships/sit/submit")) return reply({ submitted: true });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

test("opens the paper with the reference and PIN, and hands every answer in", async () => {
  // The mutations' cache is let go at once, so no timer outlives the test.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const view = await render(<QueryClientProvider client={client}><Sit /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId("sit-pin"), "123456");
  await fireEvent.press(screen.getByTestId("sit-start"));
  expect(await screen.findByText("Question 1 of 2 · 0 answered", {}, slow)).toBeTruthy();
  // Half an hour left by the server's clock, whatever this phone's says.
  expect(screen.getByText(/^(30:00|29:5\d)$/)).toBeTruthy();
  expect(sent[0]?.body).toEqual({ reference: "SCH-ABCD2345", pin: "123456" });
  await fireEvent.press(screen.getByTestId("sit-option-1"));
  expect(screen.getByText("Question 1 of 2 · 1 answered")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("sit-next"));
  await fireEvent.changeText(screen.getByLabelText("Your answer"), "Abuja");
  await fireEvent.press(screen.getByTestId("sit-submit"));
  expect(screen.getByText(/answered every question/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("sit-confirm"));
  expect(await screen.findByText("Your paper has been submitted", {}, slow)).toBeTruthy();
  const submit = sent.find((s) => s.url.endsWith("/sit/submit"));
  await waitFor(() => expect(submit?.body).toEqual({ reference: "SCH-ABCD2345", pin: "123456", sitting_key: "key-1", answers: { 11: "4", 12: "Abuja" } }));
  await view.unmount();
  client.clear();
});

test("a paper opened again after the app was closed sends the sitting key it kept", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  // Open a paper and leave it, as an app closed in the middle of one does.
  let view = await render(<QueryClientProvider client={client}><Sit /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId("sit-pin"), "123456");
  await fireEvent.press(screen.getByTestId("sit-start"));
  expect(await screen.findByText("Question 1 of 2 · 0 answered", {}, slow)).toBeTruthy();
  expect(sent[0]?.body).toEqual({ reference: "SCH-ABCD2345", pin: "123456" });
  await view.unmount();

  sent = [];
  view = await render(<QueryClientProvider client={client}><Sit /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId("sit-pin"), "123456");
  await fireEvent.press(screen.getByTestId("sit-start"));
  expect(await screen.findByText("Question 1 of 2 · 0 answered", {}, slow)).toBeTruthy();
  expect(sent[0]?.body).toEqual({ reference: "SCH-ABCD2345", pin: "123456", sitting_key: "key-1" });
  await view.unmount();
  client.clear();
});
