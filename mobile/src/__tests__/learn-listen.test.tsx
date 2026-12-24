// Listening to a library chapter: the speed going round the website's
// speeds and kept, and the place kept per chapter, the recording starting
// there next time (not in its last seconds), and cleared at the end.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import ChapterPage from "@/app/(app)/learn/book/[slug]/[chapter]";
import { configure } from "@/api/client";
import { clock, nextSpeed, placeKey, placeMoved, rateKey, readRate, resumeFrom } from "@/features/learn/listen";

jest.setTimeout(30_000);
const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ slug: "the-mole", chapter: "one" }),
}));
const mockPlayer = { play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(), setPlaybackRate: jest.fn() };
const mockStatus = { playing: false, currentTime: 0, isLoaded: true, duration: 14, didJustFinish: false };
jest.mock("expo-audio", () => ({ useAudioPlayer: () => mockPlayer, useAudioPlayerStatus: () => mockStatus }));

test("speeds go round, and a kept one is read back", () => {
  expect([0.75, 1, 1.25, 1.5].map(nextSpeed)).toEqual([1, 1.25, 1.5, 0.75]);
  expect(readRate("1.25")).toBe(1.25);
  expect(readRate("3")).toBe(1);
  expect(readRate(null)).toBe(1);
});

test("a kept place is resumed, except near the end", () => {
  expect(resumeFrom("62", 300)).toBe(62);
  expect(resumeFrom("298", 300)).toBe(0);
  expect(resumeFrom(null, 300)).toBe(0);
  expect(resumeFrom("x", 300)).toBe(0);
  expect(placeMoved(10, 14)).toBe(false);
  expect(placeMoved(10, 15)).toBe(true);
  expect(clock(65)).toBe("1:05");
  expect(clock(3725)).toBe("1:02:05");
  expect(placeKey("the-mole", "one")).toBe("dx:listen:the-mole:one");
});

const reply = (data: unknown) => ({ status: 200, ok: true, json: async () => data, text: async () => JSON.stringify(data) }) as Response;

beforeEach(async () => {
  await AsyncStorage.clear();
  Object.values(mockPlayer).forEach((f) => f.mockClear());
  Object.assign(mockStatus, { playing: false, currentTime: 0, didJustFinish: false });
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/library/the-mole")) return reply({ slug: "the-mole", title: "The mole", may_read: true });
    if (u.endsWith("/library/the-mole/contents")) return reply([{ index: 0, slug: "one", heading: "Where", words: 30 }]);
    if (u.endsWith("/library/the-mole/read/one")) return reply({ index: 0, slug: "one", heading: "Where", words: 30, body: "Nobody invented the mole.", blocks: ["Nobody invented the mole."], audio_ms: 14000 });
    if (u.endsWith("/library/the-mole/listen/one")) return reply({ duration_ms: 14000, voice: "nova", src: "/api/v1/library-audio/t0k3n", sentences: [{ plain: "Nobody invented the mole.", start_ms: 0, end_ms: 3000 }] });
    if (u.endsWith("/library/the-mole/highlights")) return reply([]);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

async function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ChapterPage /></QueryClientProvider></SafeAreaProvider>);
  await screen.findByTestId("listen-speed", {}, slow);
  return async () => { await view.unmount(); client.clear(); };
}

test("the chapter starts where the reader left off, at the speed kept", async () => {
  await AsyncStorage.setItem(placeKey("the-mole", "one"), "6");
  await AsyncStorage.setItem(rateKey, "1.25");
  const close = await open();
  await waitFor(() => expect(mockPlayer.seekTo).toHaveBeenCalledWith(6), slow);
  await waitFor(() => expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(1.25), slow);
  await fireEvent.press(screen.getByTestId("listen-speed"));
  await waitFor(() => expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(1.5), slow);
  expect(await AsyncStorage.getItem(rateKey)).toBe("1.5");
  expect(screen.getByText("1.5×")).toBeTruthy();
  await close();
});

test("the place is kept as it plays and cleared at the end", async () => {
  const close = await open();
  expect(mockPlayer.seekTo).not.toHaveBeenCalled();
  Object.assign(mockStatus, { playing: true, currentTime: 7 });
  await fireEvent.press(screen.getByTestId("listen-speed"));
  await waitFor(async () => expect(await AsyncStorage.getItem(placeKey("the-mole", "one"))).toBe("7"), slow);
  Object.assign(mockStatus, { playing: false, currentTime: 14, didJustFinish: true });
  await fireEvent.press(screen.getByTestId("listen-speed"));
  await waitFor(async () => expect(await AsyncStorage.getItem(placeKey("the-mole", "one"))).toBeNull(), slow);
  await close();
});
