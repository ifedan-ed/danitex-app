// The forums, Help and the Inbox in dark mode: each screen's own surfaces
// and words take the dark palette (a text field's ground, a list row's
// title, a thread's composer, a help card's heading), and light keeps its
// values. Two headings ("Did this help?", "Pass this to a person") had no
// colour and took the system's black, unreadable on a dark card.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import { palettes, SchemeProvider, type Scheme } from "@/lib/theme";
import ForumName from "@/app/(app)/forums/settings";
import ForumNotifications from "@/app/(app)/forums/notifications";
import Thread from "@/app/(app)/forums/thread/[id]";
import Help from "@/app/(app)/help/index";
import Article from "@/app/(app)/help/article/[slug]";
import Ask from "@/app/(app)/help/ask";
import Inbox from "@/app/(app)/inbox";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useFocusEffect: () => {},
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({ RecordingPresets: {}, requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(), useAudioRecorder: () => ({}) }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ demo: false, signedIn: true }) }));
jest.mock("@/features/shared/useLiveChat", () => ({ useLiveChat: () => ({ chat: null, start: jest.fn(), say: jest.fn(), leave: jest.fn(), emailInstead: jest.fn(), forget: jest.fn() }) }));

const reply = (body: unknown, code = 200) => ({ status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
const me = { handle: "ada", display_name: "Ada Obi", limits: { post_max_chars: 5000, images_on: false, gif_search: false, image_max_upload_bytes: 0 } };
const post = (id: number) => ({
  id, author: { name: "Ben Ade", handle: "ben", team: false }, body: `Post ${id}`, accepted: false, can_delete: false, can_edit: false,
  created_at: "2026-11-12T10:00:00Z", edited_at: null, mine: false, muted: "", opening: id === 70, quote: null, score: 1, state: "visible", voted: false,
});
const routes: Record<string, unknown> = {
  "/forums/me": me,
  "/forums/notifications": [{ id: 9, kind: "reply", actor: "Ben Ade", actor_handle: "ben", thread_id: 5, thread_title: "Moles and mass", post_id: 77, group_id: null, group_name: "", read_at: null, created_at: "2026-11-12T10:00:00Z" }],
  "/forums/threads/5": {
    id: 5, title: "Moles and mass", author: { name: "Ben Ade", handle: "ben", team: false }, created_at: "2026-11-12T09:00:00Z", is_question: false, answered: false,
    locked: false, pinned: false, hidden: false, board: { name: "Chemistry", slug: "chemistry" }, group: null, page: 1, page_size: 20, total: 1, replies: 0, score: 1,
    can: { accept: false, moderate: false, pin_lock: false, reply: true, reply_note: "" }, images: {}, questions: {}, readings: {}, videos: {}, posts: [post(70)],
  },
  "/help/library": { collections: [{ slug: "fees", title: "Fees and payments", blurb: "", icon: "credit-card", articles: ["pay-fees"] }], articles: [] },
  "/help/articles/pay-fees": { slug: "pay-fees", title: "Paying fees", summary: "", collection: "fees", updated: "2026-11-01", pictures: [], related: [], body: "Pay with a card." },
  "/help/status": { assistant: true, live: false, needs_pass: false },
  "/auth/me": { id: 1, name: "Ada", email: "ada@example.com" },
  "/me/inbox": { unread: 1, more: false, notices: [{ id: 4, kind: "notice", title: "Fees are due", body: "By Friday.", link: "/inbox", read_at: null, created_at: "2026-11-12T10:00:00Z" }] },
};

beforeEach(async () => {
  await AsyncStorage.clear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url).replace("https://app.danitex.org/api/v1", "").split("?")[0];
    if (u in routes) return reply(routes[u]);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const show = (el: React.ReactElement, scheme: Scheme) => render(
  <SchemeProvider scheme={scheme}>
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{el}</QueryClientProvider>
    </SafeAreaProvider>
  </SchemeProvider>);

describe.each(["light", "dark"] as const)("in %s", (scheme) => {
  const c = palettes[scheme];

  test("your forum name: its fields on the field ground, the name in the text colour", async () => {
    await show(<ForumName />, scheme);
    const field = await screen.findByTestId("forum-name", {}, slow);
    expect(field).toHaveStyle({ backgroundColor: c.input, color: c.text, borderColor: c.borderStrong });
    expect(screen.getByText("Ada Obi")).toHaveStyle({ color: c.text });
  });

  test("forum notifications: an unread row's title and time", async () => {
    await show(<ForumNotifications />, scheme);
    const row = await screen.findByTestId("forum-note-9", {}, slow);
    expect(row).toBeTruthy();
    expect(screen.getByText(/Moles and mass/)).toHaveStyle({ color: c.text });
  });

  test("a thread: the writer's name, and the reply box's bar on the card", async () => {
    mockParams = { id: "5" };
    await show(<Thread />, scheme);
    expect(await screen.findByText("Ben Ade", {}, slow)).toHaveStyle({ color: c.text });
    expect(screen.getByTestId("post-70")).toBeTruthy();
    expect(screen.getByText("Quote")).toHaveStyle({ color: c.muted });
  });

  test("Help: the search box on the field ground", async () => {
    await show(<Help />, scheme);
    await screen.findByTestId("help-collection-fees", {}, slow);
    const box = screen.getByLabelText("Search the help articles");
    expect(box).toHaveStyle({ color: c.text });
    expect(box.parent).toHaveStyle({ backgroundColor: c.input, borderColor: c.border });
  });

  test("a help article: Did this help? reads on the card", async () => {
    mockParams = { slug: "pay-fees" };
    await show(<Article />, scheme);
    expect(await screen.findByText("Did this help?", {}, slow)).toHaveStyle({ color: c.text });
  });

  test("Ike: the question box", async () => {
    await show(<Ask />, scheme);
    expect(await screen.findByTestId("ask-box", {}, slow)).toHaveStyle({ color: c.text, backgroundColor: c.bg });
  });

  test("the Inbox: a notice's title, line and time", async () => {
    await show(<Inbox />, scheme);
    expect(await screen.findByText("Fees are due", {}, slow)).toHaveStyle({ color: c.text });
    expect(screen.getByText("By Friday.")).toHaveStyle({ color: c.muted });
  });
});

test("the dark field ground differs from the light one, so the tests above tell them apart", () => {
  expect(palettes.dark.input).not.toBe(palettes.light.input);
  expect(palettes.dark.text).not.toBe(palettes.light.text);
});
