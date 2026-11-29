// The SAT-style module's tools in the player (features/prep/Player.tsx), as
// the website's SatPlayer has them: options crossed out (and a choice takes
// its own cross off), kept on the phone for the module; the Math reference
// sheet in a Math module only; and the rules behind them (sat.ts).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import type { Session } from "@/api/prep";
import { ToastHost } from "@/components/ui";
import { Player } from "@/features/prep/Player";
import { parseStrikes, strikesKey, toggleStrike, unstrike } from "@/features/prep/sat";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
}));
jest.mock("expo-image-picker", () => ({}));

const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const q = (id: number, type = "mcq") => ({
  id, answer: null, correct: null, flagged: false, bookmarked: false, group: null, reveal: null,
  question: { type, stem: `Question ${id} stem`, options: type === "mcq" ? ["4", "5", "6", "7"] : [], subject_id: 1, difficulty: null, stem_image_key: null, stem_image_size: null, targets: [], topic_ids: [], practical: null },
});
const module = (section: "rw" | "math", qs = [q(1)]) => ({
  id: 31, kind: "sat", mode: "mock", title: "SAT", questions: qs, groups: [], sections: [], position: null, finished_at: null, created_at: "", ends_at: null,
  server_now: new Date().toISOString(), time_limit_seconds: 1920, filters: null, blueprint_id: null, pack_id: null, pack_version: null,
  sat: { section, module: 1, mock_id: 4 },
  clock: { ends_at: null, heartbeat_seconds: 30, left_seconds: 1920, pausable: false, pauses_left: 0, running: true, server_now: new Date().toISOString(), used_seconds: 0 },
}) as unknown as Session;

beforeEach(async () => {
  await AsyncStorage.clear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.endsWith("/clock")) return reply({ ends_at: null, heartbeat_seconds: 30, left_seconds: 1900, pausable: false, pauses_left: 0, running: true, server_now: new Date().toISOString(), used_seconds: 20 });
    if (u.endsWith("/answers")) return reply([]);
    return reply({});
  }) as typeof fetch;
});

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

test("crossing out: toggled per question, taken off by a choice, read back safely", () => {
  const s = toggleStrike({}, 1, "4");
  expect(s).toEqual({ 1: ["4"] });
  expect(toggleStrike(s, 1, "4")).toEqual({ 1: [] });
  expect(unstrike(s, 1, "4")).toEqual({ 1: [] });
  expect(unstrike(s, 1, "5")).toBe(s);
  expect(parseStrikes('{"1":["4",2]}')).toEqual({ 1: ["4"] });
  expect(parseStrikes("[1]")).toEqual({});
  expect(parseStrikes("not json")).toEqual({});
  expect(parseStrikes(null)).toEqual({});
});

test("a Math module crosses out options, keeps them, and has the reference sheet", async () => {
  await render(wrap(<Player session={module("math")} onDone={() => {}} />));
  expect(screen.queryByTestId("strike-0")).toBeNull();
  await fireEvent.press(screen.getByTestId("cross-out"));
  await fireEvent.press(screen.getByTestId("strike-1"));
  await waitFor(async () => expect(parseStrikes(await AsyncStorage.getItem(strikesKey(31)))).toEqual({ 1: ["5"] }));
  // Choosing the crossed-out option takes its cross off.
  await fireEvent.press(screen.getByTestId("option-1"));
  await waitFor(async () => expect(parseStrikes(await AsyncStorage.getItem(strikesKey(31)))).toEqual({ 1: [] }));

  await fireEvent.press(screen.getByTestId("open-reference"));
  expect(await screen.findByText("Special right triangles: 45°, 45°, 90°")).toBeTruthy();
});

test("a Reading and Writing module has no reference sheet; a typed answer has nothing to cross out", async () => {
  await render(wrap(<Player session={module("rw")} onDone={() => {}} />));
  expect(screen.getByTestId("cross-out")).toBeTruthy();
  expect(screen.queryByTestId("open-reference")).toBeNull();
  await screen.unmount();
  await render(wrap(<Player session={module("math", [q(2, "fill_blank")])} onDone={() => {}} />));
  expect(screen.queryByTestId("cross-out")).toBeNull();
  expect(screen.getByTestId("open-reference")).toBeTruthy();
});
