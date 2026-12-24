// The Prep player's clock (useClock) between the server's readings: what
// the phone shows when the app goes to the background, and the time-up
// event when the server gives time back after the phone thought it gone.
// The server keeps the time (docs/prep.md, "Pause and exit"); these check
// the display and the event, with the network up or down.
import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";

import { configure } from "@/api/client";
import type { Session } from "@/api/prep";
import { useClock } from "@/features/prep/useClock";

type Reading = { left_seconds: number | null; pausable: boolean; running: boolean; used_seconds: number };
// The stand-in server: its next reading, or null when the network is down.
let server: Reading | null;
let appListeners: ((s: string) => void)[];

function session(clock: Reading): Session {
  return {
    id: 9, kind: "standard", mode: "mock", title: "Mock", questions: [], groups: [], sections: [], position: null, finished_at: null,
    created_at: "", ends_at: null, server_now: new Date().toISOString(), time_limit_seconds: 600, filters: null,
    blueprint_id: null, pack_id: null, pack_version: null, sat: null as never,
    clock: { ends_at: null, heartbeat_seconds: 15, pauses_left: 50, server_now: new Date().toISOString(), ...clock },
  } as Session;
}

const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  jest.useFakeTimers();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  server = null;
  globalThis.fetch = jest.fn(async () => {
    if (!server) throw new TypeError("Network request failed");
    return reply({ ends_at: null, heartbeat_seconds: 15, pauses_left: 50, server_now: new Date().toISOString(), ...server });
  }) as typeof fetch;
  appListeners = [];
  // On screen, so the heartbeat speaks (React Native's test AppState has
  // no state of its own).
  Object.defineProperty(AppState, "currentState", { value: "active", configurable: true, writable: true });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_e, f) => {
    appListeners.push(f as (s: string) => void);
    return { remove: () => { appListeners = appListeners.filter((x) => x !== f); } } as never;
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const seconds = async (n: number) => { await act(async () => { await jest.advanceTimersByTimeAsync(n * 1000); }); };
const app = async (state: string) => { await act(async () => { for (const f of [...appListeners]) f(state); }); };

test("a missing pause reply releases Exit and cancels the request", async () => {
  server = { left_seconds: 60, pausable: true, running: true, used_seconds: 0 };
  const mock = session(server);
  const { result } = await renderHook(() => useClock(mock, 0));
  const abort = jest.fn();
  (globalThis.fetch as jest.Mock).mockImplementationOnce((_url: string, init?: RequestInit) => {
    init?.signal?.addEventListener("abort", abort);
    return new Promise<Response>(() => {});
  });
  const left = result.current.leave();
  await seconds(3);
  expect(abort).not.toHaveBeenCalled();
  await seconds(1);
  expect(abort).toHaveBeenCalledTimes(1);
  expect(await left).toBe(false);
});

test("one update opens a Prep clock and one moves to the next question", async () => {
  server = { left_seconds: 60, pausable: true, running: true, used_seconds: 0 };
  const mock = session(server);
  const view = await renderHook((position: number) => useClock(mock, position), { initialProps: 0 });
  await view.rerender(1);
  const calls = (globalThis.fetch as jest.Mock).mock.calls;
  expect(calls.map((args) => JSON.parse(args[1].body))).toEqual([
    { state: "running", position: 0 }, { state: "running", position: 1 },
  ]);
  await view.unmount();
});

test("the clock's effect running again neither pauses the clock nor races a pause against running; leaving still pauses", async () => {
  server = { left_seconds: 60, pausable: true, running: true, used_seconds: 0 };
  const first = session(server);
  const view = await renderHook((s: Session) => useClock(s, 0), { initialProps: first });
  // The session's reading comes back with another heartbeat: the effect runs again.
  await view.rerender({ ...first, clock: { ...first.clock, heartbeat_seconds: 20 } });
  await seconds(1);
  const states = () => (globalThis.fetch as jest.Mock).mock.calls.map((args) => JSON.parse(args[1].body).state);
  expect(states()).toEqual(["running"]);
  expect(view.result.current.left).toBe(59);
  await view.unmount();
  await seconds(0);
  expect(states()).toEqual(["running", "paused"]);
});

test("a late pause cannot stop the countdown after returning to Prep", async () => {
  server = { left_seconds: 60, pausable: true, running: true, used_seconds: 0 };
  const mock = session(server);
  const view = await renderHook(() => useClock(mock, 0));
  let release!: () => void;
  const paused = new Promise<void>((resolve) => { release = resolve; });
  (globalThis.fetch as jest.Mock).mockImplementationOnce(async () => {
    await paused;
    return reply({ ...mock.clock, running: false });
  });
  await app("background");
  await app("active");
  await act(async () => { release(); });
  await seconds(3);
  expect(view.result.current.left).toBe(57);
  await view.unmount();
});

test("a clock that runs on (the real exam's) keeps counting when the app goes to the background offline", async () => {
  const runOn = { left_seconds: 300, pausable: false, running: true, used_seconds: 300 };
  const { result } = await renderHook(() => useClock(session(runOn), 0));
  await seconds(2);
  expect(result.current.left).toBe(298);
  await app("background");
  await seconds(60);
  // Back with no network to ask: the time away has gone from the clock, as
  // it has on the server.
  await app("active");
  await seconds(1);
  expect(result.current.left).toBe(237);
});

test("a pausable clock stands still in the background", async () => {
  const pausable = { left_seconds: 300, pausable: true, running: true, used_seconds: 300 };
  const { result } = await renderHook(() => useClock(session(pausable), 0));
  await seconds(2);
  await app("background");
  const at = result.current.left;
  await seconds(60);
  expect(result.current.left).toBe(at);
});

test("time up is said again when the server gives time back after the phone counted it out offline", async () => {
  const timeUp = jest.fn();
  // Opened with three seconds left on a paused clock, and no network.
  const { result } = await renderHook(() => useClock(session({ left_seconds: 3, pausable: true, running: false, used_seconds: 597 }), 0, timeUp));
  await seconds(4);
  expect(result.current.left).toBe(0);
  expect(timeUp).toHaveBeenCalledTimes(1);
  // The network back: the server says the clock stood still meanwhile and
  // there is a minute left (the finish the phone tried offline failed).
  const ends = Date.now() + 60_000;
  server = { left_seconds: 60, pausable: true, running: true, used_seconds: 540 };
  Object.defineProperty(server, "left_seconds", { enumerable: true, get: () => Math.max(0, Math.ceil((ends - Date.now()) / 1000)) });
  await seconds(15); // the next heartbeat
  expect(result.current.left).toBeGreaterThan(40);
  // Not before that minute is out...
  await seconds(40);
  expect(timeUp).toHaveBeenCalledTimes(1);
  // ...and then time up again, once, so the mock finishes.
  await seconds(20);
  expect(timeUp).toHaveBeenCalledTimes(2);
  await seconds(30);
  expect(timeUp).toHaveBeenCalledTimes(2);
});
