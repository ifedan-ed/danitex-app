// Help in the app against the website's (the 2026-11-15 parity check):
// "Start a new conversation" during a live chat asks first and ends the
// chat (the website's EndChatFirst); once a person will answer by email the
// box writes to that request, each message "Sent to the team" (the
// website's AddToRequest), kept with the conversation; an article says
// when it was updated and Copy puts it on the clipboard as the website's.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";

import { configure } from "@/api/client";
import Ask from "@/app/(app)/help/ask";
import Article from "@/app/(app)/help/article/[slug]";
import { ASK_KEY, readAsk, writeAsk } from "@/features/shared/help";
import type { LiveChat } from "@/features/shared/help";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
jest.mock("@/lib/session", () => ({ useSession: () => ({ demo: false, signedIn: true }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({ slug: "sign-in" }) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({ RecordingPresets: {}, requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(), useAudioRecorder: () => ({}) }));
let mockChat: LiveChat | null = null;
const mockLeave = jest.fn(async () => {});
const mockForget = jest.fn();
jest.mock("@/features/shared/useLiveChat", () => ({
  useLiveChat: () => ({ chat: mockChat, start: jest.fn(), say: jest.fn(), leave: mockLeave, emailInstead: jest.fn(), forget: mockForget }),
}));

type Sent = { url: string; body: unknown; headers: Record<string, string> };
let sent: Sent[];
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(async () => {
  sent = [];
  mockChat = null;
  mockLeave.mockClear();
  mockForget.mockClear();
  await AsyncStorage.clear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : undefined, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    if (u === "/help/status") return reply({ assistant: true, live: true, needs_pass: false });
    if (u === "/auth/me") return reply({ id: 1, name: "Ada", email: "ada@example.com" });
    if (u.startsWith("/help/chats/HD-7/messages")) return reply({ status: "ended", messages: [] });
    if (u === "/help/articles/sign-in") {
      return reply({ slug: "sign-in", title: "Signing in", summary: "How to sign in.", collection: "", pictures: [], related: [],
        updated: new Date().toISOString().slice(0, 10), body: "See [codes](/schools/help/codes)." });
    }
    if (u === "/help/library") return reply({ collections: [], articles: [] });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (el: React.ReactElement) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>
  </SafeAreaProvider>);

const kept = (c: Parameters<typeof writeAsk>[0]) => AsyncStorage.setItem(ASK_KEY, writeAsk(c, Date.now())!);

test("a request to write to is kept with the conversation, and checked when read", () => {
  const c = { items: [{ kind: "you" as const, text: "Hi" }], handover: null, sent: "HD-7", to: { reference: "HD-7", key: "k1" }, added: ["More detail"] };
  expect(readAsk(writeAsk(c, 1000), 2000)).toEqual(c);
  // A broken request is dropped with what was added to it.
  const broken = JSON.parse(writeAsk(c, 1000)!);
  broken.to = { reference: 7 };
  expect(readAsk(JSON.stringify(broken), 2000)).toEqual({ items: c.items, handover: null, sent: "HD-7" });
});

test("starting again during a live chat asks first, then ends the chat", async () => {
  mockChat = { reference: "HD-9", key: "k9", status: "active", messages: [] };
  await kept({ items: [{ kind: "you", text: "Help" }], handover: null, sent: null });
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await show(<Ask />);
  await act(async () => { fireEvent.press(await screen.findByTestId("ask-restart", {}, slow)); });
  expect(alert).toHaveBeenCalledWith("Starting again ends your live chat with support.", undefined, expect.any(Array));
  const buttons = alert.mock.calls[0][2]!;
  expect(buttons.map((x) => x.text)).toEqual(["Keep the chat", "End the chat and start again"]);
  // Keep the chat changes nothing.
  expect(mockLeave).not.toHaveBeenCalled();
  await act(async () => { buttons[1].onPress!(); });
  await waitFor(() => expect(mockLeave).toHaveBeenCalled());
  expect(mockForget).toHaveBeenCalled();
  await screen.findByText("How can we help?", {}, slow);
  alert.mockRestore();
});

test("after the hand-off the box writes to the request, each message sent to the team", async () => {
  await kept({ items: [{ kind: "you", text: "My marks are wrong" }], handover: null, sent: "HD-7", to: { reference: "HD-7", key: "k7" }, added: [] });
  await show(<Ask />);
  await screen.findByText("Passed to our support team (reference HD-7). They will reply by email.", {}, slow);
  await act(async () => { fireEvent.changeText(screen.getByTestId("ask-box"), "It is Maths, term 1."); });
  await act(async () => { fireEvent.press(screen.getByTestId("ask-send")); });
  await screen.findByText("It is Maths, term 1.", {}, slow);
  expect(screen.getByText("Sent to the team")).toBeTruthy();
  const s = sent.find((x) => x.url.startsWith("/help/chats/HD-7/messages"))!;
  expect(s.body).toEqual({ body: "It is Maths, term 1.", after: 0 });
  expect(s.headers["x-chat-key"]).toBe("k7");
  // Kept, so it is there when Ike is opened again.
  await waitFor(async () => expect(readAsk(await AsyncStorage.getItem(ASK_KEY), Date.now()).added).toEqual(["It is Maths, term 1."]));
});

test("an article says when it was updated, and Copy puts the website's Markdown on the clipboard", async () => {
  await show(<Article />);
  await screen.findByText("Updated today", {}, slow);
  await act(async () => { fireEvent.press(screen.getByTestId("article-copy")); });
  await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalled());
  const md = (Clipboard.setStringAsync as jest.Mock).mock.calls[0][0] as string;
  expect(md.startsWith("# Signing in\n\nHow to sign in.\n\nSource: https://")).toBe(true);
  expect(md).toMatch(/\/schools\/help\/sign-in\n/);
  expect(md).toMatch(/\]\(https:\/\/[^)]+\/schools\/help\/codes\)/);
});
