// A thread in the app, as on the website: opened from a notification on the
// page of its post; the asker accepts and unaccepts an answer; Quote sends
// the reply quoting the post; a muted writer's post is folded away; a
// writer's name opens their profile; an edited post's earlier versions; and
// the forums' notifications, opened and marked read.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Thread from "@/app/(app)/forums/thread/[id]";
import Notifications from "@/app/(app)/forums/notifications";

const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: (to: unknown) => mockPush(to), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.mock("expo-image-picker", () => ({}));
// A loaded server draws slowly; each screen gets the time it needs.
jest.setTimeout(30_000);

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const person = (name: string, handle: string) => ({ name, handle, team: false });
const post = (id: number, over: Record<string, unknown> = {}) => ({
  id, author: person("Ben Ade", "ben"), body: `Post ${id}`, accepted: false, can_delete: false, can_edit: false, created_at: "2026-11-12T10:00:00Z",
  edited_at: null, mine: false, muted: "", opening: false, quote: null, score: 1, state: "visible", voted: false, ...over,
});
let accepted = 0;
const thread = () => ({
  id: 5, title: "Moles and mass", author: person("Ben Ade", "ben"), created_at: "2026-11-12T09:00:00Z", is_question: true, answered: accepted > 0, locked: false, pinned: false, hidden: false,
  board: { name: "Chemistry", slug: "chemistry" }, group: null, page: 2, page_size: 20, total: 25, replies: 24, score: 3,
  can: { accept: true, moderate: false, pin_lock: false, reply: true, reply_note: "" },
  images: {}, questions: {}, readings: {}, videos: {},
  posts: [
    post(70, { opening: false, author: person("Ada Obi", "ada"), accepted: accepted === 70, edited_at: "2026-11-12T11:00:00Z", mine: true, can_edit: true }),
    post(77, { accepted: accepted === 77 }),
    post(78, { muted: "mute", author: person("Loud Lou", "lou"), body: "Shouting" }),
  ],
});

beforeEach(() => {
  sent = [];
  accepted = 0;
  mockPush.mockReset();
  mockParams = { id: "5", post: "77" };
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "");
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    if (u.startsWith("/forums/threads/5/accept")) {
      accepted = method === "POST" ? Number(new URL(`https://x${u}`).searchParams.get("post_id")) : 0;
      return reply({ ok: true });
    }
    if (u.startsWith("/forums/threads/5/posts")) return reply({ held: false, hidden: false, flagged: false, page: 2, post_id: 79, thread_id: 5 });
    if (u.startsWith("/forums/threads/5")) return reply(thread());
    if (u === "/forums/me") return reply({ handle: "ada", display_name: "Ada Obi", limits: { post_max_chars: 5000, images_on: true, gif_search: false, image_max_upload_bytes: 5 << 20 } });
    if (u === "/forums/posts/70/history") return reply([{ version: 1, at: "2026-11-12T10:00:00Z", title: null, body: "My first try" }]);
    if (u.startsWith("/forums/notifications/read")) return reply({ ok: true });
    if (u.startsWith("/forums/notifications")) {
      return reply([
        { id: 9, kind: "reply", actor: "Ben Ade", actor_handle: "ben", thread_id: 5, thread_title: "Moles and mass", post_id: 77, group_id: null, group_name: "", read_at: null, created_at: "2026-11-12T10:00:00Z" },
        { id: 8, kind: "group_request", actor: "Lou", actor_handle: "lou", thread_id: null, thread_title: "", post_id: null, group_id: 3, group_name: "SS3 Physics", read_at: "2026-11-12T10:00:00Z", created_at: "2026-11-11T10:00:00Z" },
      ]);
    }
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (el: React.ReactElement) => render(
  <SafeAreaProvider initialMetrics={metrics}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>
  </SafeAreaProvider>);

test("opened from a notification it asks for the page holding the post", async () => {
  await show(<Thread />);
  await screen.findByText("Moles and mass", {}, { timeout: 8000 });
  expect(sent.some((s) => s.url === "/forums/threads/5?post=77")).toBe(true);
  expect(screen.getByText("2 of 2")).toBeTruthy();
});

test("the asker accepts an answer, then takes it back", async () => {
  await show(<Thread />);
  await fireEvent.press(await screen.findByTestId("post-accept-77", {}, { timeout: 8000 }));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url === "/forums/threads/5/accept?post_id=77")).toBe(true));
  await waitFor(() => expect(screen.getByText("Unaccept")).toBeTruthy(), { timeout: 8000 });
  await fireEvent.press(screen.getByTestId("post-accept-77"));
  await waitFor(() => expect(sent.some((s) => s.method === "DELETE" && s.url === "/forums/threads/5/accept")).toBe(true));
});

test("Quote puts the post over the box and the reply is sent quoting it", async () => {
  await show(<Thread />);
  await fireEvent.press(await screen.findByTestId("post-quote-77", {}, { timeout: 8000 }));
  expect(screen.getByTestId("quoting")).toBeTruthy();
  const box = screen.getByLabelText("Your reply");
  await fireEvent.changeText(box, "Agreed, and @");
  await fireEvent(box, "selectionChange", { nativeEvent: { selection: { start: 13, end: 13 } } });
  // The thread's writers are offered for the @.
  expect(await screen.findByTestId("mention-ben")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("mention-ben"));
  await fireEvent.press(screen.getByTestId("reply-send"));
  await waitFor(() => expect(sent.find((s) => s.method === "POST" && s.url === "/forums/threads/5/posts")?.body).toEqual({ body: "Agreed, and @ben", quote_post_id: 77 }));
  await waitFor(() => expect(screen.queryByTestId("quoting")).toBeNull());
});

test("a muted writer's post is folded away; a name opens the profile; earlier versions", async () => {
  await show(<Thread />);
  await screen.findByTestId("post-muted-78", {}, { timeout: 8000 });
  expect(screen.queryByText("Shouting")).toBeNull();
  await fireEvent.press(screen.getByText("Show this post"));
  expect(screen.getByText("Shouting")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("post-author-77"));
  expect(mockPush).toHaveBeenCalledWith("/forums/person/ben");
  await fireEvent.press(screen.getByTestId("post-more-70"));
  await fireEvent.press(screen.getByTestId("post-history-70"));
  expect(await screen.findByText("My first try", {}, { timeout: 8000 })).toBeTruthy();
  // Somebody else's post has no earlier versions to offer.
  expect(screen.queryByTestId("post-history-77")).toBeNull();
});

test("notifications open their thread or group and are marked read", async () => {
  await show(<Notifications />);
  await fireEvent.press(await screen.findByTestId("forum-note-9", {}, { timeout: 8000 }));
  expect(mockPush).toHaveBeenCalledWith("/forums/thread/5?post=77");
  await waitFor(() => expect(sent.find((s) => s.url === "/forums/notifications/read")?.body).toEqual({ ids: [9] }));
  await fireEvent.press(screen.getByTestId("forum-note-8"));
  expect(mockPush).toHaveBeenCalledWith("/forums/group/3");
  // The read one is not marked again.
  expect(sent.filter((s) => s.url === "/forums/notifications/read")).toHaveLength(1);
  await fireEvent.press(screen.getByTestId("forum-notes-all"));
  await waitFor(() => expect(sent.some((s) => s.url === "/forums/notifications/read" && JSON.stringify(s.body) === '{"all":true}')).toBe(true));
});
