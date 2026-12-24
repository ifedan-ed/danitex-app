// Carrying on where you stopped, on the phone (features/learn/videoResume.ts):
// the player sent to the kept place once ready, the place saved every ten
// seconds while playing, on pause, when the app goes to the background and
// when the screen closes, never in the first seconds, a watched video's
// place at the end kept as the start too, and a new source (another
// quality) carrying on where it was.
import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { MIN_SECONDS, shouldSave, startOf, useVideoResume } from "@/features/learn/videoResume";
import { forgetPlaces, loadPlaces, notePlace, placeOf, STORE_KEY } from "@/features/learn/videoPlaces";

const mockPut = jest.fn((..._args: unknown[]) => Promise.resolve({}));
jest.mock("@/api/client", () => ({ api: { put: (...a: unknown[]) => mockPut(...a) } }));
// The latest listener for each event on each player, as expo's
// useEventListener keeps them; a test sends to the newest player.
const mockListeners = new Map<unknown, Record<string, (e: never) => void>>();
jest.mock("expo", () => ({
  useEventListener: (player: unknown, name: string, fn: (e: never) => void) => {
    const had = mockListeners.get(player) ?? {};
    mockListeners.delete(player);
    mockListeners.set(player, { ...had, [name]: fn });
  },
}));
const emit = <T,>(name: string, e: T) => {
  const newest = [...mockListeners.values()].at(-1);
  (newest?.[name] as ((e: T) => void) | undefined)?.(e);
};

let appState: ((s: string) => void) | null = null;
jest.spyOn(AppState, "addEventListener").mockImplementation((_t, fn) => {
  appState = fn as (s: string) => void;
  return { remove: () => { appState = null; } } as ReturnType<typeof AppState.addEventListener>;
});

type FakePlayer = { currentTime: number; duration: number; status: string };
const video = (at: number, watched = false) => ({ id: 41, title: "Ohm’s law", position: at ? { position_seconds: at, duration_seconds: 600, watched } : undefined }) as never;
const saved = () => mockPut.mock.calls.map((c) => (c[1] as { position_seconds: number }).position_seconds);

beforeEach(() => {
  jest.useFakeTimers();
  mockPut.mockClear();
  mockListeners.clear();
  forgetPlaces();
});
afterEach(() => jest.useRealTimers());

test("the start is the kept place, from five seconds on", () => {
  expect(startOf({ position: { position_seconds: 252, duration_seconds: 600, watched: false } })).toBe(252);
  expect(startOf({ position: { position_seconds: 3, duration_seconds: 600, watched: false } })).toBe(0);
  // Watched to the end: still the kept place, never sent back to the start.
  expect(startOf({ position: { position_seconds: 595, duration_seconds: 600, watched: true } })).toBe(595);
  expect(startOf({})).toBe(0);
  expect(shouldSave(60, -1, false)).toBe(false);
  expect(shouldSave(MIN_SECONDS - 1, -1, true)).toBe(false);
  expect(shouldSave(60.4, 60, true)).toBe(false);
  expect(shouldSave(61, 60, true)).toBe(true);
});

test("the start is the newer of the server's place and this phone's own", () => {
  const server = (at: number, when?: string) => ({ position: { position_seconds: at, duration_seconds: 600, watched: false, client_at: when } });
  const t = Date.parse("2026-11-17T10:00:00Z");
  // The phone sent 158 after the server's 120 was taken: 158.
  expect(startOf(server(120, "2026-11-17T10:00:00Z"), { pos: 158, at: t + 60_000 })).toBe(158);
  // The website moved on after this phone's last save: the server's.
  expect(startOf(server(300, "2026-11-17T10:05:00Z"), { pos: 158, at: t + 60_000 })).toBe(300);
  // Nothing on the server yet (its write still on the way): the phone's.
  expect(startOf({}, { pos: 116, at: t })).toBe(116);
  // A server place with no time loses to one this phone sent.
  expect(startOf(server(40), { pos: 69, at: t })).toBe(69);
  expect(startOf(server(40))).toBe(40);
  // Either way, the first seconds are the beginning.
  expect(startOf({}, { pos: 3, at: t })).toBe(0);
});

test("the places sent are kept on the phone, newest kept, forgotten on signing out", async () => {
  notePlace(41, 116, 1000);
  expect(placeOf(41)).toEqual({ pos: 116, at: 1000 });
  await Promise.resolve();
  expect(JSON.parse((await AsyncStorage.getItem(STORE_KEY))!)).toEqual([[41, { pos: 116, at: 1000 }]]);
  // A new app run: read back from storage.
  forgetPlaces();
  expect(placeOf(41)).toBeUndefined();
  await loadPlaces();
  expect(placeOf(41)).toEqual({ pos: 116, at: 1000 });
  await AsyncStorage.removeItem(STORE_KEY);
});

test("seeks to the kept place once ready, and saves while playing, on pause, in the background and on closing", async () => {
  const player: FakePlayer = { currentTime: 0, duration: 600, status: "loading" };
  const hook = await renderHook(() => useVideoResume(player as never, video(252)));
  expect(player.currentTime).toBe(0);
  await act(async () => { player.status = "readyToPlay"; emit("statusChange", { status: "readyToPlay" }); });
  expect(player.currentTime).toBe(252);
  // Only once: a later ready (the player buffering again) leaves it be.
  player.currentTime = 260;
  await act(async () => { emit("statusChange", { status: "readyToPlay" }); });
  expect(player.currentTime).toBe(260);

  await act(async () => { emit("playingChange", { isPlaying: true }); });
  expect(mockPut).not.toHaveBeenCalled();
  player.currentTime = 270;
  await act(async () => { jest.advanceTimersByTime(10_000); });
  expect(saved()).toEqual([270]);
  // Kept on the phone too, for a quick reopening.
  expect(placeOf(41)?.pos).toBe(270);
  expect(mockPut.mock.calls[0]![2]).toEqual({ params: { id: 41 } });
  expect(mockPut.mock.calls[0]![1]).toMatchObject({ duration_seconds: 600 });

  player.currentTime = 281;
  await act(async () => { emit("playingChange", { isPlaying: false }); });
  expect(saved()).toEqual([270, 281]);
  // Paused: no more timed saves.
  player.currentTime = 300;
  await act(async () => { jest.advanceTimersByTime(30_000); });
  expect(saved()).toEqual([270, 281]);

  await act(async () => { appState?.("background"); });
  expect(saved()).toEqual([270, 281, 300]);
  // Playing again, then the screen closes: the place at the last second.
  await act(async () => { emit("playingChange", { isPlaying: true }); });
  player.currentTime = 333;
  await act(async () => { jest.advanceTimersByTime(1_000); });
  await hook.unmount();
  expect(saved()).toEqual([270, 281, 300, 333]);
});

test("a watched video starts at its place at the end; the first seconds are not saved", async () => {
  const player: FakePlayer = { currentTime: 0, duration: 600, status: "readyToPlay" };
  const hook = await renderHook(() => useVideoResume(player as never, video(595, true)));
  expect(player.currentTime).toBe(595);
  // The player's own play button starts again from the beginning; the
  // first seconds of that are not saved.
  player.currentTime = 0;
  await act(async () => { emit("playingChange", { isPlaying: true }); });
  player.currentTime = 3;
  await act(async () => { emit("playingChange", { isPlaying: false }); });
  expect(saved()).toEqual([]);
  await hook.unmount();
});

test("nothing kept: starts at the beginning; another quality carries on where it was", async () => {
  // A new source is a new player (expo-video's useVideoPlayer makes one).
  let player: FakePlayer = { currentTime: 0, duration: 600, status: "readyToPlay" };
  const hook = await renderHook(() => useVideoResume(player as never, video(0)));
  expect(player.currentTime).toBe(0);
  await act(async () => { emit("playingChange", { isPlaying: true }); });
  player.currentTime = 95;
  await act(async () => { jest.advanceTimersByTime(1_000); });
  // 360p chosen: the new player loads from the start, and is sent to 1:35.
  player = { currentTime: 0, duration: 600, status: "loading" };
  await hook.rerender({});
  expect(player.currentTime).toBe(0);
  await act(async () => { player.status = "readyToPlay"; emit("statusChange", { status: "readyToPlay" }); });
  expect(player.currentTime).toBe(95);
  await hook.unmount();
});

test("a quality change keeps a paused seek even without a playing tick or another pause", async () => {
  let player: FakePlayer = { currentTime: 0, duration: 130, status: "readyToPlay" };
  const hook = await renderHook(() => useVideoResume(player as never, video(0)));
  await act(async () => { emit("playingChange", { isPlaying: true }); });
  player.currentTime = 1;
  await act(async () => { emit("playingChange", { isPlaying: false }); });
  player.currentTime = 56;
  hook.result.current();
  player = { currentTime: 0, duration: 0, status: "loading" };
  await hook.rerender({});
  // Another quality selected before this one finished loading.
  hook.result.current();
  player = { currentTime: 0, duration: 130, status: "readyToPlay" };
  await hook.rerender({});
  expect(player.currentTime).toBe(56);
  expect(saved()).toEqual([]);
  await hook.unmount();
});
