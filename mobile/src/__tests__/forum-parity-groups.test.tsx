// The forums in the app against the website's (the 2026-11-15 parity
// check), part three: a group's threads sort and page as a board's; Study
// groups pages and shows a code's group before joining it; a private group
// takes a code; the forums' home has My profile, a ban's line and your
// groups.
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

test("a group's threads sort and page as a board's", async () => {
  mockParams = { id: "3" };
  routes["/forums/groups/3"] = { id: 3, name: "SS3 Science", description: "", visibility: "public", can_see: true, manage: false, moderate: false,
    my_role: "member", my_status: "active", members: 3, max_members: 20, threads: 41, goal_note: "", owner: { name: "Ada", handle: "ada", team: false },
    subjects: [], member_list: [] };
  routes["/forums/groups/3/threads"] = (u: string) => {
    const q = new URL(`https://x${u}`).searchParams;
    const page = Number(q.get("page") ?? 1);
    return { threads: [summary(page * 100, { title: `${q.get("sort")} page ${page}` })], page, page_size: 20, total: 41 };
  };
  await show(<GroupScreen />);
  await screen.findByText("active page 1", {}, slow);
  await act(async () => { fireEvent.press(screen.getByTestId("threads-older")); });
  await screen.findByText("active page 2", {}, slow);
  await act(async () => { fireEvent.press(screen.getByTestId("sort-top")); });
  // A new order starts again at the first page.
  await screen.findByText("top page 1", {}, slow);
  expect(sent.some((s) => s.url === "/forums/groups/3/threads?sort=top&page=1")).toBe(true);
});

test("a private group someone is not in takes the invite code, showing the group first", async () => {
  mockParams = { id: "4" };
  routes["/forums/groups/4"] = { id: 4, name: "Quiet Group", description: "", visibility: "private", can_see: false, manage: false, moderate: false,
    my_role: "", my_status: "", members: 5, max_members: 10, threads: 0, goal_note: "", owner: { name: "Ada", handle: "ada", team: false }, subjects: [], member_list: null };
  routes["/forums/invites/ABCDEFGHJK"] = { id: 4, name: "Quiet Group", members: 5, max_members: 10, my_status: "", visibility: "private",
    owner: { name: "Ada", handle: "ada", team: false }, subjects: [], description: "" };
  routes["POST /forums/groups/join-by-code"] = { group_id: 4, status: "active" };
  await show(<GroupScreen />);
  await screen.findByText("This group's threads are for its members.", {}, slow);
  // Join appears only once the group is looked up.
  expect(screen.queryByTestId("join-code-go")).toBeNull();
  await act(async () => { fireEvent.changeText(screen.getByTestId("join-code"), "abcde-fghjk"); });
  await screen.findByTestId("join-code-preview", {}, slow);
  expect(screen.getByText("5 of 10 members")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("join-code-go")); });
  await waitFor(() => expect(sent.find((s) => s.url === "/forums/groups/join-by-code")?.body).toEqual({ code: "ABCDEFGHJK" }), slow);
  expect(mockPush).toHaveBeenCalledWith("/forums/group/4");
});

test("Study groups pages, and a bad code says why and joins nothing", async () => {
  routes["/forums/groups"] = (u: string) => {
    const page = Number(new URL(`https://x${u}`).searchParams.get("page") ?? 1);
    return { groups: [{ id: page, name: `Group page ${page}`, description: "", visibility: "public", members: 2, max_members: 20, threads: 0,
      my_status: "active", my_role: "member", subjects: [] }], page, page_size: 20, total: 30 };
  };
  routes["/forums/invites/ZZZZZZZZZZ"] = { __status: 404, title: "Not Found", detail: "No group has that code." };
  await show(<Groups />);
  await screen.findByText("Group page 1", {}, slow);
  await act(async () => { fireEvent.press(screen.getByTestId("groups-more")); });
  await screen.findByText("Group page 2", {}, slow);
  await act(async () => { fireEvent.changeText(screen.getByTestId("join-code"), "ZZZZZ-ZZZZZ"); });
  await screen.findByText("No group has that code.", {}, slow);
  expect(screen.getByTestId("join-code-go").props.accessibilityState.disabled).toBe(true);
  expect(sent.some((s) => s.url === "/forums/groups/join-by-code")).toBe(false);
});

test("the forums' home: My profile, a ban's line and your study groups", async () => {
  routes["/forums/me"] = me({ ban: { until: "2026-12-14T12:00:00", reason: "Spam links" } });
  routes["/forums/boards"] = [];
  routes["/forums/groups"] = { groups: [1, 2, 3, 4, 5, 6].map((id) => ({ id, name: `G${id}`, visibility: id === 2 ? "private" : "public", members: id,
    max_members: 20, threads: 0, my_status: id === 3 ? "requested" : "active", my_role: "member", subjects: [] })), page: 1, page_size: 20, total: 6 };
  await show(<Forums />);
  await screen.findByText("You cannot post until 14 December: Spam links", {}, slow);
  // Five groups at most, as the website's side card.
  await screen.findByTestId("home-group-5", {}, slow);
  expect(screen.queryByTestId("home-group-6")).toBeNull();
  expect(screen.getByText("Asked to join")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("forum-profile")); });
  expect(mockPush).toHaveBeenCalledWith("/forums/person/ada");
});

test("Find a group opens Study groups on Find a group, not My groups", async () => {
  // The APK test, 2026-11-17: the button opened the My groups tab.
  routes["/forums/boards"] = [];
  routes["/forums/groups"] = (u: string) => (new URL(`https://x${u}`).searchParams.get("mine")
    ? { groups: [], page: 1, page_size: 20, total: 0 }
    : { groups: [{ id: 8, name: "Open physics group", description: "", visibility: "public", members: 3, max_members: 20, threads: 0, my_status: null, my_role: null, subjects: [] }], page: 1, page_size: 20, total: 1 });
  const home = await show(<Forums />);
  await act(async () => { fireEvent.press(await screen.findByTestId("forum-find-group", {}, slow)); });
  expect(mockPush).toHaveBeenCalledWith("/forums/groups?show=all");
  await home.unmount();
  sent = [];
  mockParams = { show: "all" };
  await show(<Groups />);
  expect(await screen.findByText("Open physics group", {}, slow)).toBeTruthy();
  expect(sent.filter((s) => s.url.startsWith("/forums/groups")).every((s) => !s.url.includes("mine"))).toBe(true);
});
