// The forums in the app against the website's (the 2026-11-15 parity
// check), part one: the thread counts' words, a board only the team posts
// on, and a banned or new account starting a thread. Parts two and three:
// forum-parity-posts and forum-parity-groups (one screen family per file,
// so one family's leftover act() scopes never starve the next).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Board from "@/app/(app)/forums/board/[slug]";
import GroupScreen from "@/app/(app)/forums/group/[id]";
import Groups from "@/app/(app)/forums/groups";
import Forums from "@/app/(app)/forums/index";
import NewThread from "@/app/(app)/forums/new";
import ForumSearch from "@/app/(app)/forums/search";
import Thread from "@/app/(app)/forums/thread/[id]";
import { ForumComposer } from "@/features/learn/ForumComposer";
import { pagesOf, threadCount } from "@/features/learn/ForumThreads";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (to: unknown) => mockPush(to), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.setTimeout(30_000);
const slow = { timeout: 8000 };

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let routes: Record<string, unknown>;
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const me = (over: Record<string, unknown> = {}) => ({
  handle: "ada", display_name: "Ada Obi", unread: 0, moderator: false, open_reports: 0, ban: null,
  limits: { post_max_chars: 100, images_on: false, gif_search: false, image_max_upload_bytes: 0, new_account: false, max_links: 2 }, ...over,
});
const summary = (id: number, over: Record<string, unknown> = {}) => ({
  id, title: `Thread ${id}`, excerpt: "", author: { name: "Ben", handle: "ben", team: false }, replies: 1, score: 0, pinned: false, locked: false,
  is_question: false, answered: false, hidden: false, last_post_at: "2026-11-14T10:00:00Z", created_at: "2026-11-14T10:00:00Z", board_id: null, group_id: null, ...over,
});

beforeEach(() => {
  sent = [];
  routes = { "/forums/me": me() };
  mockPush.mockReset();
  mockParams = {};
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    const hit = routes[`${method} ${u}`] ?? routes[u] ?? routes[u.split("?")[0]];
    if (hit !== undefined) {
      const body = typeof hit === "function" ? (hit as (u: string) => unknown)(u) : hit;
      if (body && typeof body === "object" && "__status" in body) return reply(body, (body as { __status: number }).__status);
      return reply(body);
    }
    if (method !== "GET") return reply({ ok: true });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (el: React.ReactElement) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>
  </SafeAreaProvider>);

test("the counts and pages are the website's words", () => {
  expect(threadCount(1, "active")).toBe("1 thread");
  expect(threadCount(12, "top")).toBe("12 threads");
  expect(threadCount(3, "unanswered")).toBe("3 unanswered questions");
  expect(pagesOf(0, 20)).toBe(1);
  expect(pagesOf(41, 20)).toBe(3);
});

test("a board only the team posts on says so, with its thread count", async () => {
  mockParams = { slug: "news" };
  routes["/forums/boards/news"] = { board: { name: "News", slug: "news", description: "", posting: "staff" }, can_start: false,
    list: { threads: [summary(1)], page: 1, page_size: 20, total: 1 } };
  await show(<Board />);
  await screen.findByText("The danitex team posts here. You can reply to any thread.", {}, slow);
  expect(screen.getByTestId("thread-count").props.children).toBe("1 thread");
});

test("someone banned gets no form; a new account sees the note on posting", async () => {
  mockParams = { board: "physics" };
  routes["/forums/me"] = me({ ban: { until: "2026-12-14T12:00:00", reason: "Spam links" } });
  const banned = await show(<NewThread />);
  await screen.findByText("You cannot post for now. Spam links", {}, slow);
  expect(screen.queryByTestId("new-body")).toBeNull();
  banned.unmount();
  routes["/forums/me"] = me({ limits: { post_max_chars: 100, images_on: false, gif_search: false, image_max_upload_bytes: 0, new_account: true, max_links: 0 } });
  await show(<NewThread />);
  await screen.findByText("New accounts post a little slower for the first few days and cannot add links yet. It keeps spam out.", {}, slow);
});
