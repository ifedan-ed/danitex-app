// "Report a problem" beside a question (QuestionReport.tsx): the bank's
// reasons, as the website's (web/src/prep/questionMeta.ts), and words that
// "Something else" needs, sent to POST /qbank/questions/{id}/reports. (Ask
// the tutor is held by tutor-ask-sheet.test.tsx.)
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { QuestionReport } from "@/features/prep/QuestionReport";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

type Sent = { url: string; method: string; body: Record<string, unknown> | undefined };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

beforeEach(() => {
  sent = [];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url), method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    sent.push({ url: u, method, body });
    const path = u.replace("https://app.danitex.org", "").split("?")[0];
    if (path === "/api/v1/qbank/questions/7/reports") return reply({ id: 1 });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const slow = { timeout: 8000 };

test("Report a problem sends the bank's reason and the words", async () => {
  await render(wrap(<QuestionReport questionId={7} />));
  await fireEvent.press(screen.getByTestId("report-question-7"));
  const send = await screen.findByTestId("report-send");
  // "Something else" needs words before it goes.
  await fireEvent.press(screen.getByTestId("report-other"));
  expect(send.props.accessibilityState?.disabled ?? send.props.disabled).toBeTruthy();
  await fireEvent.press(screen.getByTestId("report-wrong_answer"));
  await fireEvent.changeText(screen.getByTestId("report-note"), "Option C is right");
  await fireEvent.press(screen.getByTestId("report-send"));
  await waitFor(() => expect(sent.find((s) => s.url.endsWith("/qbank/questions/7/reports"))?.body).toEqual({ reason: "wrong_answer", details: "Option C is right" }), slow);
});
