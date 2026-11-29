// An Ike conversation is kept on the phone, as the website keeps it
// in the tab (web/src/help/help.ts): closing Ike and opening it
// again carries on, with the history sent back; "Start a new conversation"
// clears it; it is not written once nobody is signed in; and what is read
// back is checked (a week old, or broken, starts afresh).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import Ask from "@/app/(app)/help/ask";
import { ASK_KEPT_FOR, ASK_KEPT_ITEMS, ASK_KEY, emptyAsk, readAsk, writeAsk } from "@/features/shared/help";
import { PERSONAL } from "@/lib/wipe";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
let mockSignedIn = true;
jest.mock("@/lib/session", () => ({ useSession: () => ({ demo: false, signedIn: mockSignedIn }) }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("@/features/shared/useLiveChat", () => ({ useLiveChat: () => ({ chat: null, start: jest.fn(), say: jest.fn(), leave: jest.fn(), emailInstead: jest.fn(), forget: jest.fn() }) }));

let asked: Record<string, unknown>[];
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(async () => {
  asked = [];
  mockSignedIn = true;
  await AsyncStorage.clear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    if (u === "/help/status") return reply({ assistant: true, live: false, needs_pass: false });
    if (u === "/auth/me") return reply({ id: 1, name: "Ada", email: "ada@example.com" });
    if (u === "/help/ask") {
      asked.push(JSON.parse(String(init?.body)));
      return reply({ answer: "Open Classes.", cited: [], offer_person: false, handover: false, status: "answered", summary: "" });
    }
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = () => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Ask /></QueryClientProvider>
  </SafeAreaProvider>);

async function askOnce(q: string) {
  await fireEvent.changeText(await screen.findByLabelText("Your question", {}, slow), q);
  await waitFor(() => expect(screen.getByLabelText("Send")).toBeEnabled());
  await fireEvent.press(screen.getByLabelText("Send"));
  await screen.findByText("Open Classes.", {}, slow);
}

test("what is kept is read back; old, broken or empty starts afresh", () => {
  const now = Date.parse("2026-11-14T10:00:00Z");
  const c = { items: [{ kind: "you" as const, text: "Hi" }, { kind: "bot" as const, text: "Hello", cited: [] }], handover: null, sent: "HD-12" };
  expect(readAsk(writeAsk(c, now), now + 60_000)).toEqual(c);
  expect(readAsk(writeAsk(c, now), now + ASK_KEPT_FOR + 1)).toEqual(emptyAsk);
  expect(readAsk("{not json", now)).toEqual(emptyAsk);
  expect(readAsk(null, now)).toEqual(emptyAsk);
  // Odd items and an unknown reason are dropped, not trusted.
  expect(readAsk(JSON.stringify({ at: now, items: [{ kind: "you", text: "a" }, { kind: "x" }, 3], handover: { reason: "nope", summary: "s" } }), now))
    .toEqual({ items: [{ kind: "you", text: "a" }], handover: null, sent: null });
  // Nothing to keep is no key at all, and a long conversation keeps its end.
  expect(writeAsk(emptyAsk, now)).toBeNull();
  const long = { ...emptyAsk, items: Array.from({ length: ASK_KEPT_ITEMS + 5 }, (_, i) => ({ kind: "you" as const, text: String(i) })) };
  const back = readAsk(writeAsk(long, now), now);
  expect(back.items).toHaveLength(ASK_KEPT_ITEMS);
  expect(back.items[back.items.length - 1].text).toBe(String(ASK_KEPT_ITEMS + 4));
  // It is one person's: signing out removes it (lib/wipe.ts).
  expect(PERSONAL.some((p) => ASK_KEY.startsWith(p))).toBe(true);
});

test("closing Ike keeps the conversation, and the next question carries it", async () => {
  const first = await show();
  await askOnce("How do I enter marks?");
  await waitFor(async () => expect(await AsyncStorage.getItem(ASK_KEY)).toContain("Open Classes."), slow);
  await first.unmount();

  await show();
  expect(await screen.findByText("How do I enter marks?", {}, slow)).toBeTruthy();
  expect(screen.getByText("Open Classes.")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Your question"), "And for a test?");
  await waitFor(() => expect(screen.getByLabelText("Send")).toBeEnabled());
  await fireEvent.press(screen.getByLabelText("Send"));
  await waitFor(() => expect(asked).toHaveLength(2), slow);
  expect(asked[1].history).toEqual([{ role: "user", text: "How do I enter marks?" }, { role: "assistant", text: "Open Classes." }]);
});

test("Start a new conversation clears it, on screen and on the phone", async () => {
  await show();
  // No button before there is a conversation.
  await screen.findByLabelText("Your question", {}, slow);
  expect(screen.queryByTestId("ask-restart")).toBeNull();
  await askOnce("How do I enter marks?");
  await fireEvent.press(await screen.findByTestId("ask-restart", {}, slow));
  expect(screen.queryByText("How do I enter marks?")).toBeNull();
  await waitFor(async () => expect(await AsyncStorage.getItem(ASK_KEY)).toBeNull(), slow);
});

test("nothing is written once nobody is signed in", async () => {
  mockSignedIn = false;
  await show();
  await fireEvent.changeText(await screen.findByLabelText("Your question", {}, slow), "How do I enter marks?");
  await waitFor(() => expect(screen.getByLabelText("Send")).toBeEnabled());
  await fireEvent.press(screen.getByLabelText("Send"));
  await waitFor(() => expect(asked).toHaveLength(1), slow);
  await waitFor(() => expect(screen.getByLabelText("Send")).toBeTruthy());
  expect(await AsyncStorage.getItem(ASK_KEY)).toBeNull();
});
