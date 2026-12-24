// The forums' other screens in the app, as on the website: a
// person's profile with mute, block and report; your forum name; running a
// study group (let in, roles, hand over, remove, a new code) and taking back
// a request to join; an invite opened from a link; a question's videos with
// Discuss this video; and the links that open these screens.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { appRouteForLink } from "@/lib/links";
import Person from "@/app/(app)/forums/person/[handle]";
import ForumName from "@/app/(app)/forums/settings";
import GroupScreen from "@/app/(app)/forums/group/[id]";
import Invite from "@/app/(app)/forums/invite/[code]";
import QuestionThreads from "@/app/(app)/forums/question/[id]";

const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (to: unknown) => mockPush(to), back: jest.fn(), replace: (to: unknown) => mockReplace(to), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.mock("expo-image-picker", () => ({}));
// A loaded server draws slowly; each screen gets the time it needs.
jest.setTimeout(30_000);
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let routes: Record<string, unknown>;
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  routes = {};
  mockPush.mockReset();
  mockReplace.mockReset();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    const hit = routes[`${method} ${u}`] ?? routes[u];
    if (hit !== undefined) return reply(typeof hit === "function" ? (hit as () => unknown)() : hit);
    if (method !== "GET") return reply({ ok: true });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (el: React.ReactElement) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } })}>{el}</QueryClientProvider>
  </SafeAreaProvider>);

const profile = (over: Record<string, unknown> = {}) => ({
  handle: "ben", name: "Ben Ade", joined_at: "2026-01-05T00:00:00Z", me: false, my_block: "", team: false,
  reputation: { score: 34, upvotes: 14, accepted: 2, posts: 9 },
  threads: [{ id: 5, title: "Moles", answered: true, is_question: true, in_group: false, replies: 3, score: 4, created_at: "2026-11-01T00:00:00Z" }],
  replies: [{ post_id: 77, thread_id: 5, thread_title: "Moles", excerpt: "Divide by **Mr**", accepted: true, score: 3, created_at: "2026-11-02T00:00:00Z" }],
  groups: [{ id: 3, name: "SS3 Science", role: "owner", visibility: "private" }], ...over,
});

test("a profile shows reputation and posts, and mutes, blocks and reports its owner", async () => {
  mockParams = { handle: "ben" };
  let block = "";
  routes["/forums/people/ben"] = () => profile({ my_block: block });
  routes["PUT /forums/people/ben/block"] = () => { block = "mute"; return { ok: true }; };
  await show(<Person />);
  expect(await screen.findByText("34", {}, { timeout: 8000 })).toBeTruthy();
  expect(screen.getByText("Accepted answers")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("person-reply-77"));
  expect(mockPush).toHaveBeenCalledWith("/forums/thread/5?post=77");
  await fireEvent.press(screen.getByTestId("person-more"));
  await fireEvent.press(screen.getByTestId("person-mute"));
  await waitFor(() => expect(sent.find((s) => s.method === "PUT" && s.url === "/forums/people/ben/block")?.body).toEqual({ kind: "mute" }));
  await waitFor(() => expect(screen.getByText("Muted")).toBeTruthy(), { timeout: 8000 });
  await fireEvent.press(screen.getByTestId("person-more"));
  await fireEvent.press(screen.getByTestId("person-undo"));
  await waitFor(() => expect(sent.some((s) => s.method === "DELETE" && s.url === "/forums/people/ben/block")).toBe(true));
  await fireEvent.press(screen.getByTestId("person-more"));
  await fireEvent.press(screen.getByTestId("person-report"));
  await fireEvent.press(screen.getByText("Spam or advertising"));
  await fireEvent.press(screen.getByTestId("report-send"));
  await waitFor(() => expect(sent.find((s) => s.url === "/forums/people/ben/report")?.body).toEqual({ reason: "spam" }));
});

test("your forum name is checked before it is saved", async () => {
  routes["/forums/me"] = { display_name: "Ada Obi", handle: "ada", limits: {} };
  await show(<ForumName />);
  const handle = await screen.findByTestId("forum-handle", {}, { timeout: 8000 });
  expect(screen.getByTestId("forum-name-save")).toBeDisabled();
  await fireEvent.changeText(handle, "A");
  expect(screen.getByText(/A handle is 3 to 30/)).toBeTruthy();
  await fireEvent.changeText(handle, "Ada_Obi");
  await fireEvent.press(screen.getByTestId("forum-name-save"));
  await waitFor(() => expect(sent.find((s) => s.method === "PUT" && s.url === "/forums/me")?.body).toEqual({ display_name: "Ada Obi", handle: "ada_obi" }));
});

test("an invite opened from a link shows the group, then joins it by its code", async () => {
  mockParams = { code: "abcde-fghjk" };
  routes["/forums/invites/ABCDEFGHJK"] = group({ manage: false, my_role: "", my_status: "", can_see: false, member_list: null });
  routes["POST /forums/groups/join-by-code"] = { group_id: 3, status: "active" };
  await show(<Invite />);
  expect(await screen.findByText("SS3 Science", {}, { timeout: 8000 })).toBeTruthy();
  await fireEvent.press(screen.getByTestId("invite-join"));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/forums/group/3"));
  await waitFor(() => expect(screen.getByTestId("invite-join")).toBeEnabled());
  expect(sent.find((s) => s.url === "/forums/groups/join-by-code")?.body).toEqual({ code: "ABCDEFGHJK" });
});

test("a question's videos come with Discuss this video", async () => {
  mockParams = { id: "12" };
  routes["/forums/questions/12/threads"] = { board: "physics", question: { id: 12, stem: "What is $v$?" }, threads: [] };
  routes["/videos/for-question/12"] = [{ id: 40, title: "Speed and velocity", duration_seconds: 125, topic_name: "Motion" }];
  await show(<QuestionThreads />);
  await fireEvent.press(await screen.findByTestId("discuss-video-40", {}, { timeout: 8000 }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/forums/new", params: { board: "physics", question: "12", video: "40" } });
});

test("links to these pages open the app's screens", () => {
  const o = "https://app.danitex.org";
  expect(appRouteForLink(`${o}/forums/search`, o, "prep")).toEqual({ kind: "app", route: "/forums/search" });
  expect(appRouteForLink(`${o}/forums/notifications`, o, "prep")).toEqual({ kind: "app", route: "/forums/notifications" });
  expect(appRouteForLink(`${o}/forums/people/ada_obi`, o, "prep")).toEqual({ kind: "app", route: "/forums/person/ada_obi" });
  expect(appRouteForLink(`${o}/forums/invites/ABCDE-FGHJK`, o, "prep")).toEqual({ kind: "app", route: "/forums/invite/ABCDE-FGHJK" });
});

// Last: the group screens' alerts and sheets leave React's test act()
// scopes overlapping, which would starve any screen tested after them.
const member = (user_id: number, name: string, handle: string, role: string, status = "active") => ({ user_id, name, handle, role, status, team: false, asked_at: "2026-11-01T00:00:00Z", joined_at: null });
const group = (over: Record<string, unknown> = {}) => ({
  id: 3, name: "SS3 Science", description: "", visibility: "private", can_see: true, manage: true, moderate: false, my_role: "owner", my_status: "active",
  members: 3, max_members: 20, threads: 0, goal_note: "", invite_code: "ABCDEFGHJK", exam_target_id: null, created_at: "2026-11-01T00:00:00Z",
  owner: { name: "Ada Obi", handle: "ada", team: false }, subjects: [],
  member_list: [member(1, "Ada Obi", "ada", "owner"), member(2, "Ben Ade", "ben", "member"), member(4, "Chi", "chi", "admin"), member(9, "Lou", "lou", "member", "requested")],
  ...over,
});

test("the owner runs the group: lets people in, makes admins, hands it over, makes a new code", async () => {
  mockParams = { id: "3" };
  const alert = jest.spyOn(Alert, "alert").mockImplementation((_t, _m, buttons) => {
    // Tapped a moment later, as a person would: never inside the press that opened it.
    setTimeout(() => buttons?.find((b) => b.style === "destructive")?.onPress?.(), 0);
  });
  routes["/forums/groups/3"] = group();
  routes["/forums/groups/3/threads?sort=active&page=1"] = { threads: [], page: 1, page_size: 20, total: 0 };
  await show(<GroupScreen />);
  expect(await screen.findByText("ABCDE-FGHJK", {}, { timeout: 8000 })).toBeTruthy();
  // No longer "stays on the website".
  expect(screen.queryByText(/website/)).toBeNull();
  await fireEvent.press(screen.getByTestId("approve-9"));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url === "/forums/groups/3/members/9/approve")).toBe(true));
  // The owner has no "…" for themself.
  expect(screen.queryByTestId("manage-1")).toBeNull();
  await fireEvent.press(screen.getByTestId("manage-2"));
  await fireEvent.press(screen.getByTestId("member-admin"));
  await waitFor(() => expect(sent.find((s) => s.url === "/forums/groups/3/members/2/role")?.body).toEqual({ role: "admin" }));
  await fireEvent.press(screen.getByTestId("manage-4"));
  await fireEvent.press(screen.getByTestId("member-owner"));
  await waitFor(() => expect(sent.filter((s) => s.url === "/forums/groups/3/members/4/role").map((s) => s.body)).toEqual([{ role: "owner" }]));
  await fireEvent.press(screen.getByTestId("group-new-code"));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url === "/forums/groups/3/invite-code")).toBe(true));
  alert.mockRestore();
});

test("an admin removes only plain members; a request to join can be withdrawn", async () => {
  mockParams = { id: "3" };
  routes["/forums/groups/3"] = group({ my_role: "admin" });
  routes["/forums/groups/3/threads?sort=active&page=1"] = { threads: [], page: 1, page_size: 20, total: 0 };
  const first = await show(<GroupScreen />);
  await screen.findByTestId("member-2", {}, { timeout: 8000 });
  expect(screen.getByTestId("manage-2")).toBeTruthy();
  expect(screen.queryByTestId("manage-4")).toBeNull();
  expect(screen.queryByTestId("group-close")).toBeNull();
  await first.unmount();

  routes["/forums/groups/3"] = group({ manage: false, my_role: "", my_status: "requested", can_see: false, member_list: null, invite_code: undefined });
  await show(<GroupScreen />);
  await fireEvent.press(await screen.findByTestId("group-withdraw", {}, { timeout: 8000 }));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url === "/forums/groups/3/leave")).toBe(true));
});
