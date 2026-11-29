// The library on the phone against the website's (the parity audit of
// 2026-11-15): the shelf's rows, a title's facts and "Read it here", the
// cover page, and in a chapter its reading time, Contents, Previous to the
// cover, the website's 15-second skips and a tap on a sentence playing
// from it once listening.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactElement } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Library from "@/app/(app)/learn/library";
import Book from "@/app/(app)/learn/book/[slug]/index";
import BookCoverPage from "@/app/(app)/learn/book/[slug]/cover";
import ChapterPage from "@/app/(app)/learn/book/[slug]/[chapter]";
import { seekAt } from "@/features/learn/listen";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: "the-mole", chapter: "one" }),
}));
const mockAudio = { playing: false, currentTime: 0, duration: 14, isLoaded: true };
const mockPlayer = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(), setPlaybackRate: jest.fn() };
jest.mock("expo-audio", () => ({ useAudioPlayer: () => mockPlayer, useAudioPlayerStatus: () => mockAudio }));
jest.mock("@/features/shared/download", () => ({ downloadAndShare: jest.fn(async () => {}) }));

const reply = (data: unknown, status = 200) => ({ status, ok: status < 300, json: async () => data, text: async () => JSON.stringify(data) }) as Response;
const title = (extra: object = {}) => ({ id: 1, slug: "the-mole", title: "The Mole", author: "A. Writer", publisher: "danitex", imprint: "danitex", year: 2026,
  summary: "Counting particles.", subjects: ["Chemistry"], level: "SS1", language: "en", status: "published", may_read: true,
  formats: [{ kind: "epub", bytes: 2_000_000, isbn: "978-1-23" }], cover: { version: "v1", width: 600, height: 900 }, ...extra });
const chapters = [
  { index: 0, slug: "one", heading: "Where it came from", words: 900, audio_ms: 14000 },
  { index: 1, slug: "two", heading: "Moles and mass", words: 1800 },
];
const body = "Nobody invented the mole. It was built, piece by piece.";

let book: ReturnType<typeof title>;
let shelf: unknown[];
beforeEach(() => {
  book = title();
  shelf = [book];
  mockAudio.playing = false;
  mockAudio.currentTime = 0;
  for (const f of Object.values(mockPlayer)) f.mockClear();
  (router.push as jest.Mock).mockClear();
  (router.replace as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = new URL(String(url)).pathname;
    if (u === "/api/v1/library") return reply(shelf);
    if (u === "/api/v1/library/the-mole") return reply(book);
    if (u === "/api/v1/library/the-mole/contents") return reply(chapters);
    if (u === "/api/v1/library/the-mole/highlights") return reply([]);
    if (u === "/api/v1/library/the-mole/read/one") return reply({ index: 0, slug: "one", heading: "Where it came from", words: 900, body, blocks: [body], next_slug: "two", audio_ms: 14000 });
    if (u === "/api/v1/library/the-mole/listen/one") return reply({ duration_ms: 14000, voice: "nova", src: "/api/v1/library-audio/t", sentences: [
      { plain: "Nobody invented the mole.", start_ms: 0, end_ms: 2500 },
      { plain: "It was built, piece by piece.", start_ms: 3000, end_ms: 6000 },
    ] });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

async function show(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}>{ui}</QueryClientProvider></SafeAreaProvider>);
  return async () => { await view.unmount(); client.clear(); };
}

test("the shelf: a row per title with its publisher, summary and pills", async () => {
  shelf = [book, title({ slug: "locked", title: "Locked", may_read: false, subjects: [], level: null, summary: "" })];
  const close = await show(<Library />);
  const row = await screen.findByTestId("shelf-the-mole", {}, slow);
  expect(within(row).getByText("danitex · 2026")).toBeTruthy();
  expect(within(row).getByText("Counting particles.")).toBeTruthy();
  expect(within(row).getByText("Chemistry")).toBeTruthy();
  expect(within(row).getByText("SS1")).toBeTruthy();
  expect(within(screen.getByTestId("shelf-locked")).getByText("For subscribed schools")).toBeTruthy();
  await close();
});

test("a title: its facts, each chapter's time, and Read it here opening the cover", async () => {
  const close = await show(<Book />);
  const facts = await screen.findByTestId("book-facts", {}, slow);
  await waitFor(() => expect(within(facts).getByText("2 chapters")).toBeTruthy(), slow);
  expect(within(facts).getByText("15 min")).toBeTruthy(); // 2,700 words at 180 a minute
  expect(within(facts).getByText("English")).toBeTruthy();
  expect(within(facts).getByText("EPUB 978-1-23")).toBeTruthy();
  expect(within(facts).getByText("Chemistry")).toBeTruthy();
  expect(screen.getByText("about 5 minutes · 0:14 of listening")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("book-read")); });
  expect(router.push).toHaveBeenCalledWith("/learn/book/the-mole/cover");
  await close();
});

test("a book without cover art opens at its first chapter", async () => {
  book = title({ cover: null });
  const close = await show(<Book />);
  await act(async () => { fireEvent.press(await screen.findByTestId("book-read", {}, slow)); });
  expect(router.push).toHaveBeenCalledWith("/learn/book/the-mole/one");
  await close();
});

test("the cover page: full screen on a tap, and Start reading", async () => {
  const close = await show(<BookCoverPage />);
  await act(async () => { fireEvent.press(await screen.findByTestId("cover-zoom", {}, slow)); });
  // The zoom shows the cover again, full size, over the page.
  expect(screen.getAllByLabelText("Cover of The Mole")).toHaveLength(2);
  expect(screen.getByTestId("zoom-view")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("cover-start")); });
  expect(router.replace).toHaveBeenCalledWith("/learn/book/the-mole/one");
  await close();
});

test("a chapter: its time, Contents, and Previous to the cover", async () => {
  const close = await show(<ChapterPage />);
  expect(await screen.findByTestId("chapter-time", {}, slow)).toHaveTextContent(/^about 5 minutes · /);
  await act(async () => { fireEvent.press(screen.getByTestId("chapter-contents")); });
  const sheet = await screen.findByTestId("chapter-contents-sheet", {}, slow);
  await waitFor(() => expect(within(sheet).getByTestId("toc-cover")).toBeTruthy(), slow);
  expect(within(sheet).getByText("about 10 minutes")).toBeTruthy();
  await act(async () => { fireEvent.press(within(sheet).getByTestId("toc-two")); });
  expect(router.replace).toHaveBeenCalledWith("/learn/book/the-mole/two");
  await act(async () => { fireEvent.press(screen.getByTestId("chapter-prev")); });
  expect(router.replace).toHaveBeenCalledWith("/learn/book/the-mole/cover");
  await close();
});

test("listening: 15-second skips, and a tap on a sentence plays from it", async () => {
  const close = await show(<ChapterPage />);
  await screen.findByLabelText("Back 15 seconds", {}, slow);
  // Before listening starts, a tap on the text does nothing.
  await act(async () => { fireEvent.press(screen.getAllByText(/It was built/).at(-1)!); });
  expect(mockPlayer.seekTo).not.toHaveBeenCalled();
  mockAudio.playing = true;
  mockAudio.currentTime = 20;
  await act(async () => { fireEvent.press(screen.getByLabelText("Back 15 seconds")); });
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(5);
  await act(async () => { fireEvent.press(screen.getByLabelText("Forward 15 seconds")); });
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(35);
  // Started: every sentence now answers a tap, playing from its start.
  mockAudio.currentTime = 1;
  await act(async () => { fireEvent.press(screen.getByLabelText("Highlight")); });
  await act(async () => { fireEvent.press(screen.getAllByLabelText("Stop highlighting")[0]); });
  await waitFor(() => expect(screen.queryAllByTestId("said").length).toBeGreaterThan(0), slow);
  await act(async () => { fireEvent.press(screen.getAllByText(/It was built/).at(-1)!); });
  await waitFor(() => expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(3), slow);
  expect(mockPlayer.play).toHaveBeenCalled();
  await close();
});

test("the seek track: a finger's place is a time in the chapter, kept inside it", () => {
  expect(seekAt(150, 300, 14)).toBe(7);
  expect(seekAt(-20, 300, 14)).toBe(0);
  expect(seekAt(400, 300, 14)).toBe(14);
  expect(seekAt(10, 0, 14)).toBe(0); // not laid out yet
});

test("the seek track: time gone and left, dragged then seeking once, and moved by a screen reader", async () => {
  const close = await show(<ChapterPage />);
  const track = await screen.findByTestId("listen-seek", {}, slow);
  mockAudio.currentTime = 4;
  await act(async () => { fireEvent(track, "layout", { nativeEvent: { layout: { width: 280, height: 28, x: 0, y: 0 } } }); });
  await act(async () => { fireEvent.press(screen.getByLabelText("Highlight")); });
  expect(screen.getByText("0:04")).toBeTruthy();
  expect(screen.getByLabelText("0:10 left")).toBeTruthy();
  expect(track.props.accessibilityValue).toEqual({ min: 0, max: 14, now: 4, text: "0:04 of 0:14" });
  // A drag shows where the finger is and seeks only when it lifts.
  await act(async () => { fireEvent(track, "responderGrant", { nativeEvent: { locationX: 40 } }); });
  await act(async () => { fireEvent(track, "responderMove", { nativeEvent: { locationX: 140 } }); });
  expect(screen.getByText("0:07")).toBeTruthy();
  expect(mockPlayer.seekTo).not.toHaveBeenCalled();
  await act(async () => { fireEvent(track, "responderRelease", { nativeEvent: { locationX: 200 } }); });
  expect(mockPlayer.seekTo).toHaveBeenCalledTimes(1);
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(10);
  // A screen reader's swipe moves 15 seconds, kept inside the chapter.
  await act(async () => { fireEvent(track, "accessibilityAction", { nativeEvent: { actionName: "increment" } }); });
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(14);
  await act(async () => { fireEvent(track, "accessibilityAction", { nativeEvent: { actionName: "decrement" } }); });
  expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(0);
  await close();
});
