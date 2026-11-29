// The forums in the app against the website's (the 2026-11-15 parity
// check), part two: a thread says it is pinned or hidden and who started
// it; search results say where each is; the writing box shows a bank
// question or links a lesson; the reply bar counts once a reply nears its
// limit.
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

test("a thread says it is pinned and hidden, and who started it", async () => {
  mockParams = { id: "5" };
  routes["/forums/threads/5"] = {
    id: 5, title: "Moles", is_question: false, answered: false, locked: false, pinned: true, hidden: true, created_at: "2026-11-14T09:00:00Z",
    author: { name: "Ben Ade", handle: "ben", team: false }, board: { name: "Chemistry", slug: "chemistry" }, group: null, page: 1, page_size: 20, total: 3, replies: 2, score: 0,
    can: { accept: false, moderate: false, pin_lock: false, reply: false, reply_note: "" }, images: {}, questions: {}, readings: {}, videos: {},
    posts: [{ id: 70, author: { name: "Ben Ade", handle: "ben", team: false }, body: "Hi", accepted: false, can_delete: false, can_edit: false, created_at: "2026-11-14T09:00:00Z",
      edited_at: null, mine: false, muted: "", opening: true, quote: null, score: 0, state: "held", voted: false, hidden_reason: "Our spam check asked." }],
  };
  await show(<Thread />);
  await screen.findByText("Pinned", {}, slow);
  expect(screen.getByText("Hidden")).toBeTruthy();
  expect(screen.getByTestId("thread-started").props.children).toMatch(/^Started by Ben Ade · .+ · 2 replies$/);
  expect(screen.getByText("Waiting for a moderator. Our spam check asked. Only its author and the moderators can see this thread.")).toBeTruthy();
});

test("search results say which board or group each is in", async () => {
  routes["/forums/search"] = { threads: [summary(1, { board_id: 7 }), summary(2, { group_id: 3 })], boards: { 7: "Physics" }, groups: { 3: "SS3 Science" }, page: 1, page_size: 20, total: 2 };
  await show(<ForumSearch />);
  await act(async () => { fireEvent.changeText(screen.getByTestId("forum-search-box"), "moles"); });
  await screen.findByText(/^Ben in Physics · /, {}, slow);
  expect(screen.getByText(/^Ben in SS3 Science · /)).toBeTruthy();
});

test("the reply bar counts only once a reply nears its limit", async () => {
  // The forum's limits as the forum screens have already read them.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(["forums", "me"], me());
  const Bar = ({ v }: { v: string }) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}><ForumComposer compact value={v} onChange={() => {}} testID="reply" /></QueryClientProvider>
    </SafeAreaProvider>);
  const view = await render(<Bar v="short" />);
  await screen.findByTestId("reply", {}, slow);
  expect(screen.queryByTestId("compose-count")).toBeNull();
  view.rerender(<Bar v={"x".repeat(95)} />);
  await screen.findByTestId("compose-count", {}, slow);
  expect(screen.getByTestId("compose-count").props.children).toBe("95 / 100");
});

// Last: the pickers' sheets (Modals) leave act() scopes open, which would
// starve a screen tested after them.
test("the writing box shows a bank question or links a lesson", async () => {
  routes["/readings"] = { readings: [{ id: 42, title: "Fractions", summary: "", subject_id: 1 }] };
  let text = "";
  const Box = () => <ForumComposer value={text} onChange={(v) => { text = v; }} testID="box" />;
  const view = await show(<Box />);
  await act(async () => { fireEvent.press(screen.getByTestId("media-question")); });
  await act(async () => { fireEvent.changeText(screen.getByTestId("link-id"), "#1234"); });
  await act(async () => { fireEvent.press(screen.getByTestId("link-add")); });
  expect(text).toContain("{{question 1234}}");
  view.rerender(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Box /></QueryClientProvider>
    </SafeAreaProvider>);
  await act(async () => { fireEvent.press(screen.getByTestId("media-reading")); });
  await act(async () => { fireEvent.changeText(screen.getByTestId("link-search"), "fractions"); });
  await act(async () => { fireEvent.press(await screen.findByTestId("pick-reading-42", {}, slow)); });
  expect(text).toContain("{{reading 42}}");
});
