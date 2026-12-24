// A video's captions and speed on the phone: the WebVTT read and the line
// for each moment found, the speed set on the player and kept, the caption
// line drawn as the video plays. (The Videos screen's subject chips are
// prep-parity-screens.test.tsx's.)
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import type { ReactElement } from "react";

import { configure } from "@/api/client";
import { cueAt, languageName, languageOf, parseVtt, speedLabel, startLanguage, subtitleFor } from "@/features/learn/captions";

jest.setTimeout(30_000);
const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: "3" }),
}));
// The phone's player, standing in: the speed and subtitle track it is
// given, and its events (time, the subtitle tracks found in a source, the
// track its own CC menu chose), which the test sends.
type Track = { language: string; label: string };
const mockPlayer: { playbackRate: number; timeUpdateEventInterval: number; staysActiveInBackground: boolean; subtitleTrack: Track | null; currentTime: number; status: string } =
  { playbackRate: 1, timeUpdateEventInterval: 0, staysActiveInBackground: true, subtitleTrack: null, currentTime: 0, status: "loading" };
const mockEvents: Record<string, (e: never) => void> = {};
const send = <T,>(name: string, e: T) => (mockEvents[name] as ((e: T) => void) | undefined)?.(e);
jest.mock("expo-video", () => ({ useVideoPlayer: (_: unknown, setup?: (p: unknown) => void) => { setup?.(mockPlayer); return mockPlayer; }, VideoView: () => null }));
jest.mock("expo", () => ({ useEventListener: (_: unknown, name: string, fn: (e: never) => void) => { mockEvents[name] = fn; } }));
jest.mock("@react-native-community/netinfo", () => ({ fetch: async () => ({ type: "wifi" }) }));

const vtt = `WEBVTT

NOTE made by hand

1
00:00:01.000 --> 00:00:03.500 align:center
<v Teacher>Speed is <i>distance</i> over time.</v>

00:04.000 --> 00:06.000
Velocity &amp; direction.

00:07.000 --> 00:05.000
backwards, dropped
`;

test("WebVTT cues are read, markup taken out, the broken dropped", () => {
  const cues = parseVtt(vtt);
  expect(cues).toEqual([
    { start: 1, end: 3.5, text: "Speed is distance over time." },
    { start: 4, end: 6, text: "Velocity & direction." },
  ]);
  expect(cueAt(cues, 0.5)).toBeNull();
  expect(cueAt(cues, 2)?.text).toBe("Speed is distance over time.");
  expect(cueAt(cues, 3.7)).toBeNull();
  expect(cueAt(cues, 5.9)?.text).toBe("Velocity & direction.");
  expect(cueAt([], 1)).toBeNull();
});

test("speeds and languages are named as people say them", () => {
  expect(speedLabel(1)).toBe("Normal");
  expect(speedLabel(1.5)).toBe("1.5×");
  expect(languageName("yo")).toBe("Yoruba");
  expect(languageName("en")).toBe("English");
  expect(languageName("PCM")).toBe("Pidgin");
});

test("captions start in English, and a track is found by its language", () => {
  expect(startLanguage(["yo", "en"])).toBe("en");
  expect(startLanguage(["yo", "ha"])).toBe("yo");
  expect(startLanguage([])).toBe("");
  const tracks = [{ language: "en-US", label: "English" }, { language: "yo", label: "Yoruba" }];
  expect(subtitleFor(tracks, "en")?.label).toBe("English");
  expect(subtitleFor(tracks, "yo")?.label).toBe("Yoruba");
  expect(subtitleFor(tracks, "")).toBeNull();
  expect(subtitleFor(tracks, "ha")).toBeNull();
  expect(languageOf({ language: "en-US" }, ["en", "yo"])).toBe("en");
  expect(languageOf(null, ["en"])).toBe("");
});

type Sent = { url: string };
let sent: Sent[];
const reply = (data: unknown) => ({ status: 200, ok: true, json: async () => data, text: async () => (typeof data === "string" ? data : JSON.stringify(data)) }) as Response;
const video = { id: 3, title: "Speed", topic_name: "Kinematics", duration_seconds: 300, playback: "hls", hls_url: "https://v.danitex.org/v/t/u/r/master.m3u8",
  hls_levels: [720, 360], player_url: "", links_expire_at: new Date(Date.now() + 3_600_000).toISOString(),
  caption_tracks: [{ language: "en", url: "https://v.danitex.org/v/t/u/r/captions/en.vtt" }, { language: "yo", url: "https://v.danitex.org/v/t/u/r/captions/yo.vtt" }] };
// Still original only: a plain MP4, no tracks in it.
const original = { ...video, id: 5, playback: "original", hls_url: "", hls_levels: [], original_url: "https://v.danitex.org/v/t/u/original/video.mp4",
  caption_tracks: [{ language: "en", url: "https://v.danitex.org/v/t/u/original/captions/en.vtt" }] };
let shown: typeof video = video;
const hit = (id: number, subject_id: number, subject_name: string) => ({ ...video, id, subject_id, subject_name, title: `V${id}` });

beforeEach(() => {
  sent = [];
  shown = video;
  mockPlayer.playbackRate = 1;
  mockPlayer.subtitleTrack = null;
  mockPlayer.currentTime = 0;
  mockPlayer.status = "loading";
  for (const k of Object.keys(mockEvents)) delete mockEvents[k];
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = new URL(String(url));
    sent.push({ url: String(url) });
    if (u.pathname === "/api/v1/videos/3") return reply(shown);
    if (u.pathname.endsWith("/captions/en.vtt")) return reply(vtt);
    if (u.pathname === "/api/v1/videos/search") {
      const s = Number(u.searchParams.get("subject_id") ?? 0);
      const all = [hit(1, 2, "Physics"), hit(2, 1, "Biology"), hit(4, 2, "Physics")];
      return reply(s ? all.filter((x) => x.subject_id === s) : all);
    }
    throw new Error(`unexpected ${String(url)}`);
  }) as typeof fetch;
});

async function show(page: ReactElement, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}>{page}</QueryClientProvider></SafeAreaProvider>);
  return async () => { await view.unmount(); client.clear(); };
}

test.each([true, false])("a failed native stream can be reopened in place (inline %s)", async (inline) => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { VideoPlayer } = require("@/features/learn/VideoPlayer");
  const close = await show(<VideoPlayer id={3} inline={inline} />);
  await screen.findByTestId("video-mark-paused", {}, slow);
  const reads = () => sent.filter((s) => s.url.endsWith("/api/v1/videos/3")).length;
  expect(reads()).toBe(1);
  await act(async () => { send("statusChange", { status: "error", error: { message: "private media address" } }); });
  expect(screen.getByText(/The video could not be loaded/)).toBeTruthy();
  expect(screen.queryByText(/private media address/)).toBeNull();
  expect(screen.queryByTestId("video-mark-paused")).toBeNull();
  await fireEvent.press(screen.getByText("Try again"));
  await screen.findByTestId("video-mark-paused", {}, slow);
  expect(reads()).toBe(2);
  expect(screen.queryByText(/The video could not be loaded/)).toBeNull();
  await close();
});

test("a ladder's captions are the stream's own tracks: English on at the start, the chips and the player's CC in step", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const VideoPage = require("@/app/(app)/learn/video/[id]").default;
  const close = await show(<VideoPage />);
  await fireEvent.press(await screen.findByTestId("speed-1.5", {}, slow));
  expect(mockPlayer.playbackRate).toBe(1.5);
  mockPlayer.playbackRate = 1;
  await act(async () => { send("sourceChange", {}); });
  expect(mockPlayer.playbackRate).toBe(1.5);
  expect(screen.getByTestId("captions-en").props.accessibilityState).toMatchObject({ selected: true });
  // The system's own pick as the source opens, before ours is on, is not
  // taken as the viewer's.
  await act(async () => { send("subtitleTrackChange", { subtitleTrack: null }); });
  expect(screen.getByTestId("captions-en").props.accessibilityState).toMatchObject({ selected: true });
  // The source is read: its tracks, and English is put on.
  const en = { language: "en", label: "English" };
  const yo = { language: "yo", label: "Yoruba" };
  await act(async () => { send("sourceLoad", { availableSubtitleTracks: [en, yo] }); });
  expect(mockPlayer.subtitleTrack).toBe(en);
  // The phone draws them: no file fetched, no line drawn, no clock asked.
  expect(sent.some((x) => x.url.endsWith(".vtt"))).toBe(false);
  expect(screen.queryByTestId("caption-line")).toBeNull();
  expect(mockPlayer.timeUpdateEventInterval).toBe(0);

  await fireEvent.press(screen.getByTestId("captions-off"));
  expect(mockPlayer.subtitleTrack).toBeNull();
  await fireEvent.press(screen.getByTestId("captions-yo"));
  expect(mockPlayer.subtitleTrack).toBe(yo);
  // The viewer turns them off with the player's own CC button (full screen):
  // the chips follow, and nothing turns them back on.
  mockPlayer.subtitleTrack = null;
  await act(async () => { send("subtitleTrackChange", { subtitleTrack: null }); });
  expect(screen.getByTestId("captions-off").props.accessibilityState).toMatchObject({ selected: true });
  expect(mockPlayer.subtitleTrack).toBeNull();
  // And English from there.
  mockPlayer.subtitleTrack = en;
  await act(async () => { send("subtitleTrackChange", { subtitleTrack: en }); });
  expect(screen.getByTestId("captions-en").props.accessibilityState).toMatchObject({ selected: true });
  expect(mockPlayer.subtitleTrack).toBe(en);
  await close();
});

test("a video still original only has its caption line drawn, in English from the start", async () => {
  shown = original as typeof video;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const VideoPage = require("@/app/(app)/learn/video/[id]").default;
  const close = await show(<VideoPage />);
  await waitFor(() => expect(mockPlayer.timeUpdateEventInterval).toBe(0.25), slow);
  expect(sent.some((x) => x.url.endsWith("/original/captions/en.vtt"))).toBe(true);
  await act(async () => { send("timeUpdate", { currentTime: 2 }); });
  expect(screen.getByTestId("caption-line").props.children).toBe("Speed is distance over time.");
  expect(screen.getByTestId("caption-strip")).toBeTruthy();
  await act(async () => { send("timeUpdate", { currentTime: 3.8 }); });
  expect(screen.queryByTestId("caption-line")).toBeNull();
  expect(screen.getByTestId("caption-strip")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("captions-off"));
  expect(screen.queryByTestId("caption-strip")).toBeNull();
  await waitFor(() => expect(mockPlayer.timeUpdateEventInterval).toBe(0), slow);
  expect(mockPlayer.subtitleTrack).toBeNull();
  await close();
});

test("a play or pause mark follows the player: shown while paused, for a moment after it starts", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const VideoPage = require("@/app/(app)/learn/video/[id]").default;
  const close = await show(<VideoPage />);
  // Paused at the start: the play mark, which lets every touch through.
  const paused = await screen.findByTestId("video-mark-paused", {}, slow);
  expect(paused.props.pointerEvents).toBe("none");
  jest.useFakeTimers();
  try {
    // Playing, whatever started it: the mark for a moment, then gone.
    await act(async () => { send("playingChange", { isPlaying: true }); });
    expect(screen.getByTestId("video-mark-playing")).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(1300); });
    expect(screen.queryByTestId("video-mark-playing")).toBeNull();
    // Paused again: the mark comes back and stays.
    await act(async () => { send("playingChange", { isPlaying: false }); });
    expect(screen.getByTestId("video-mark-paused")).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(1300); });
    expect(screen.getByTestId("video-mark-paused")).toBeTruthy();
  } finally {
    jest.useRealTimers();
    await close();
  }
});

test("a video with a kept place says nothing about it", async () => {
  shown = { ...video, position: { position_seconds: 252, duration_seconds: 300, watched: false } } as typeof video;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const VideoPage = require("@/app/(app)/learn/video/[id]").default;
  const close = await show(<VideoPage />);
  await screen.findByTestId("video-mark-paused", {}, slow);
  expect(screen.queryByText(/Resumed/)).toBeNull();
  expect(screen.queryByText("Start over")).toBeNull();
  await close();
});

test("a reopened video starts at the fresh kept place, never a copy kept from before", async () => {
  // The APK test, 2026-11-17: the copy from the first visit (no place yet)
  // was played at once, before the answer with the kept 116 s arrived.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["videos", "one", 3], { ...video, position: undefined });
  shown = { ...video, position: { position_seconds: 116, duration_seconds: 300, watched: false, client_at: new Date().toISOString() } } as typeof video;
  mockPlayer.status = "readyToPlay";
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const VideoPage = require("@/app/(app)/learn/video/[id]").default;
  const close = await show(<VideoPage />, client);
  await screen.findByTestId("video-mark-paused", {}, slow);
  expect(mockPlayer.currentTime).toBe(116);
  await close();
});
