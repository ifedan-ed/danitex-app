// Ike in the app has no robot check (the owner, 2026-11-12: no
// Turnstile anywhere in the phone apps). Whatever /help/status says, the
// app draws no web view, asks for no site key and no pass, and sends none.
// A demo session is told Ike is not part of the demo in the app.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Ask from "@/app/(app)/help/ask";

let mockDemo = false;
jest.mock("@/lib/session", () => ({ useSession: () => ({ demo: mockDemo, signedIn: true }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("react-native-webview", () => {
  const { View } = jest.requireActual("react-native");
  return { WebView: (props: Record<string, unknown>) => <View testID="webview" {...props} /> };
});
jest.mock("@/features/shared/useLiveChat", () => ({ useLiveChat: () => ({ chat: null, start: jest.fn(), say: jest.fn(), leave: jest.fn(), emailInstead: jest.fn() }) }));

type Sent = { url: string; method: string; body: Record<string, unknown> | undefined };
let sent: Sent[];
let status: { assistant: boolean; live: boolean; needs_pass: boolean };
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  mockDemo = false;
  status = { assistant: true, live: false, needs_pass: true };
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    sent.push({ url: u, method: init?.method ?? "GET", body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    if (u === "/help/status") return reply(status);
    if (u === "/auth/me") return reply({ id: 1, name: "Ada", email: "ada@example.com" });
    if (u === "/help/ask") return reply({ answer: "Open Classes.", cited: [], offer_person: false, handover: false, status: "answered", summary: "" });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = () => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Ask /></QueryClientProvider>
  </SafeAreaProvider>);

test("asks straight away: no check, no site key, no pass", async () => {
  await show();
  const box = await screen.findByLabelText("Your question", {}, { timeout: 8000 });
  expect(screen.queryByTestId("webview")).toBeNull();
  expect(screen.queryByTestId("ask-turnstile")).toBeNull();
  await fireEvent.changeText(box, "How do I enter marks?");
  // Send is enabled once the typed question is in the box.
  await waitFor(() => expect(screen.getByLabelText("Send")).toBeEnabled());
  await fireEvent.press(screen.getByLabelText("Send"));
  // The question went with nothing but itself: no pass.
  await waitFor(() => expect(sent.some((s) => s.url === "/help/ask")).toBe(true), { timeout: 8000 });
  const asked = sent.find((s) => s.url === "/help/ask");
  expect(asked?.body).toEqual({ question: "How do I enter marks?", history: [], person: false, page: "app" });
  expect(sent.some((s) => s.url === "/site" || s.url === "/help/pass")).toBe(false);
});

test("a demo session is told Ike is not part of the demo in the app", async () => {
  mockDemo = true;
  status = { assistant: false, live: false, needs_pass: false };
  await show();
  await waitFor(() => expect(screen.getByText("Ike is not part of the demo in the app")).toBeTruthy(), { timeout: 8000 });
  expect(screen.queryByLabelText("Your question")).toBeNull();
  expect(screen.queryByTestId("webview")).toBeNull();
});
