// A lesson on the phone against a stand-in API: its topic and level shown,
// "Practise this topic" offering only the questions the topic has and
// starting that practice, the lessons before and after it in its level's
// scheme of work, and the sheet with the scheme (this lesson marked) and
// the lesson's contents.
// Its first video plays right there before the notes, the count leads to
// it, and the contents numbers never wrap.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import Lesson from "@/app/(app)/learn/lesson/[id]";
import { configure } from "@/api/client";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: "5" }),
}));
// The tutor's voice box comes with the reader's long press; it is not used here.
jest.mock("expo-audio", () => ({ RecordingPresets: {}, requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(), useAudioRecorder: () => ({}) }));

// The phone's player, standing in: the sources it is given and whether
// anything started it; VideoView drawn as a plain view carrying its props.
const mockSources: (string | null)[] = [];
const mockPlay = jest.fn();
jest.mock("expo-video", () => {
  const { View } = jest.requireActual("react-native");
  return {
    useVideoPlayer: (src: string | null, setup?: (p: object) => void) => {
      mockSources.push(src);
      const p = { playing: false, play: mockPlay, playbackRate: 1, timeUpdateEventInterval: 0, subtitleTrack: null, addListener: () => ({ remove: () => {} }) };
      setup?.(p);
      return p;
    },
    VideoView: (props: object) => <View testID="video-view" {...props} />,
  };
});
const mockNet = { type: "wifi" };
jest.mock("@react-native-community/netinfo", () => ({ fetch: async () => ({ type: mockNet.type }) }));

const summary = (id: number, week: number, title: string) => ({ id, title, summary: "", topic_id: 2, subject_id: 3, term: 1, week, sort_order: 0,
  status: "published", bank: "platform", slug: `l${id}`, target_ids: [8], updated_at: "" });
const lesson = { ...summary(5, 2, "Speed and velocity"), body: "## Speed\n\nHow fast.\n\n## Velocity\n\nWhich way.", images: {}, image_sizes: {},
  videos: [], worked_problems: [] };

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (data: unknown, status = 200) => ({ status, ok: status < 300, json: async () => data, text: async () => JSON.stringify(data) }) as Response;

beforeEach(() => {
  sent = [];
  (router.push as jest.Mock).mockClear();
  (router.replace as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    const method = init?.method ?? "GET";
    sent.push({ url: String(url), method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    switch (u.pathname) {
      case "/api/v1/readings/5": return reply(lesson);
      case "/api/v1/readings/subjects": return reply({ subjects: [{ id: 3, name: "Physics", slug: "physics", readings: 3, levels: [{ name: "JSS1", slug: "jss1", target_id: 8, readings: 3, scheduled: 3 }] }], can_edit: { platform: false, school: false, videos: false } });
      case "/api/v1/qbank/topics": return reply([{ id: 1, name: "Motion", parent_id: null }, { id: 2, name: "Kinematics", parent_id: 1 }]);
      case "/api/v1/qbank/targets": return reply([{ id: 7, kind: "exam", name: "WAEC", slug: "waec", sort_order: 0 }, { id: 8, kind: "level", name: "JSS1", slug: "jss1", sort_order: 1 }]);
      case "/api/v1/readings":
        // The level's lessons, asked for by its target.
        expect(u.searchParams.get("target_id")).toBe("8");
        return reply({ readings: [summary(9, 3, "Acceleration"), summary(5, 2, "Speed and velocity"), summary(4, 1, "Distance")], more: false, topic_videos: {}, can_edit: { platform: false, school: false, videos: false } });
      case "/api/v1/videos/31": return reply({ id: 31, title: "States of matter", topic_name: "Kinematics", duration_seconds: 372, playback: "hls",
        hls_url: "https://v.danitex.org/v/t/31/master.m3u8?t=1", hls_levels: [720, 360], player_url: "", caption_tracks: [] });
      case "/api/v1/prep/sessions/available": return reply({ available: 2 });
      case "/api/v1/prep/sessions": return reply({ id: 77 }, 201);
    }
    throw new Error(`unexpected ${method} ${String(url)}`);
  }) as typeof fetch;
});

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><Lesson /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByText("Speed and velocity", {}, slow);
  return async () => { await view.unmount(); client.clear(); };
}

test("shows the topic and level, offers only the questions there are, and starts them", async () => {
  const close = await open();
  expect(await screen.findByText("Motion › Kinematics", {}, slow)).toBeTruthy();
  expect(screen.getByText("JSS1")).toBeTruthy();
  expect(await screen.findByText("2 questions on Kinematics", {}, slow)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("practise-start"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/prep/session/77"), slow);
  const start = sent.find((s) => s.url.endsWith("/prep/sessions") && s.method === "POST");
  expect(start?.body).toEqual({ mode: "practice", subject_id: 3, topic_ids: [2], which: "all", count: 2 });
  await close();
});

test("the lessons before and after it, in week order, replace it", async () => {
  const close = await open();
  const prev = await screen.findByTestId("lesson-prev", {}, slow);
  expect(within(prev).getByText("Distance")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("lesson-next"));
  expect(router.replace).toHaveBeenCalledWith("/learn/lesson/9");
  await close();
});

test("the menu lists the level's scheme with this lesson marked, and its contents", async () => {
  const close = await open();
  await screen.findByTestId("lesson-prev", {}, slow);
  await fireEvent.press(screen.getByTestId("lesson-menu-open"));
  const sheet = await screen.findByTestId("lesson-menu", {}, slow);
  expect(within(sheet).getByText("JSS1 Physics")).toBeTruthy();
  expect(within(sheet).getByText("Term 1")).toBeTruthy();
  expect(within(sheet).getByText("Velocity")).toBeTruthy();
  const here = within(sheet).getByText("Week 2: Speed and velocity");
  expect(here).toBeTruthy();
  await fireEvent.press(within(sheet).getByText("Week 3: Acceleration"));
  expect(router.replace).toHaveBeenCalledWith("/learn/lesson/9");
  // The contents on the page are links to their headings.
  expect(screen.getByTestId("toc-0")).toBeTruthy();
  expect(screen.getByTestId("toc-1")).toBeTruthy();
  await close();
});

// The first video plays right in the lesson, before the notes, with the
// video screen's own player; any others are small cards under it (the owner,
// 2026-11-16: "just show the video").
describe("the lesson's videos", () => {
  const video = { id: 31, title: "States of matter", topic_name: "Kinematics", duration_seconds: 372, captions: ["English"], playback: "hls" };
  const second = { ...video, id: 32, title: "Changes of state", duration_seconds: 200 };
  const withVideos = (videos: object[] = [video]) => { Object.assign(lesson, { videos }); };
  afterEach(() => { Object.assign(lesson, { videos: [], body: "## Speed\n\nHow fast.\n\n## Velocity\n\nWhich way." }); mockNet.type = "wifi"; });

  test("the first is the player itself before the notes, nothing playing; the others are small cards", async () => {
    withVideos([video, second]);
    mockNet.type = "cellular";
    const close = await open();
    const inline = await screen.findByTestId("video-inline-31", {}, slow);
    // The video was asked for afresh (its signed links), and nothing else.
    expect(sent.filter((x) => x.url.includes("/api/v1/videos/")).map((x) => new URL(x.url).pathname)).toEqual(["/api/v1/videos/31"]);
    const view = await within(inline).findByTestId("video-view", {}, slow);
    expect(view.props.nativeControls).toBe(true);
    expect(view.props.fullscreenOptions).toMatchObject({ enable: true, orientation: "landscape" });
    expect(within(inline).getByTestId("video-mark-paused")).toBeTruthy();
    expect(within(inline).getByText("States of matter")).toBeTruthy();
    expect(within(inline).getByText("6:12")).toBeTruthy();
    // On mobile data at the smallest size, as the video screen starts.
    expect(mockSources[mockSources.length - 1]).toBe("https://v.danitex.org/v/t/31/master_360p.m3u8?t=1");
    expect(mockPlay).not.toHaveBeenCalled();
    // The settings rows are the video screen's, not the lesson's.
    expect(screen.queryByText("Quality")).toBeNull();
    expect(screen.queryByText("Watch first")).toBeNull();
    // Drawn before the body's first heading.
    const parts = screen.getByTestId("lesson-body").children.filter((k) => typeof k !== "string");
    const place = (has: (k: (typeof parts)[number]) => boolean) => parts.findIndex(has);
    const videosAt = place((k) => within(k).queryByTestId("lesson-videos") !== null);
    const notesAt = place((k) => within(k).queryByText("How fast.") !== null);
    expect(videosAt).toBeGreaterThan(-1);
    expect(videosAt).toBeLessThan(notesAt);
    // The first is not a card as well; the second is, and opens its screen.
    expect(screen.queryByTestId("video-31")).toBeNull();
    expect(within(screen.getByTestId("video-32")).getByText("3:20")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("video-32"));
    expect(router.push).toHaveBeenCalledWith("/learn/video/32");
    // The player sits just above the contents, so they have no Videos entry.
    expect(screen.queryByTestId("toc-videos")).toBeNull();
    await close();
  });

  test("the badge scrolls to them", async () => {
    withVideos();
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
    const close = await open();
    const badge = await screen.findByTestId("lesson-videos-badge", {}, slow);
    expect(within(badge).getByText("1 video")).toBeTruthy();
    // The body starts 60 down the page; the videos are 240 into it.
    await fireEvent(screen.getByTestId("lesson-body"), "layout", { nativeEvent: { layout: { x: 0, y: 60, width: 390, height: 4000 } } });
    await fireEvent(screen.getByTestId("lesson-videos-place"), "layout", { nativeEvent: { layout: { x: 0, y: 240, width: 358, height: 300 } } });
    await fireEvent.press(badge);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 292, animated: true });
    scrollTo.mockRestore();
    await close();
  });

  test("a lesson without videos has no badge, player or entry, and asks for none", async () => {
    const close = await open();
    await screen.findByTestId("toc-0", {}, slow);
    expect(sent.some((x) => x.url.includes("/api/v1/videos/"))).toBe(false);
    expect(screen.queryByTestId("lesson-videos")).toBeNull();
    expect(screen.queryByTestId("lesson-videos-badge")).toBeNull();
    expect(screen.queryByTestId("toc-videos")).toBeNull();
    await close();
  });
});

// "10" once wrapped into "1" over "0" in an 18-point column.
test("contents numbers of two digits never wrap", async () => {
  Object.assign(lesson, { body: Array.from({ length: 11 }, (_, i) => `## Part ${i + 1}\n\nText ${i + 1}.`).join("\n\n") });
  const close = await open();
  const ten = await screen.findByTestId("toc-n-9", {}, slow);
  expect(within(screen.getByTestId("toc-9")).getByText("10")).toBeTruthy();
  expect(ten.props.numberOfLines).toBe(1);
  const style = StyleSheet.flatten(ten.props.style);
  expect(style.flexShrink).toBe(0);
  expect(style.width).toBeUndefined();
  expect(style.minWidth).toBeGreaterThanOrEqual(26);
  Object.assign(lesson, { body: "## Speed\n\nHow fast.\n\n## Velocity\n\nWhich way." });
  await close();
});
