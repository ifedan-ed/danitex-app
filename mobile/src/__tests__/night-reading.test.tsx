// Night reading (lib/night.tsx): the hours and the stored setting, the tint
// laid over the screen and over modals (and never in the way of a touch),
// Automatic turning itself on at 7 pm, the account screen's controls, and
// that every screen takes its Modal from components/Modal so none is left
// untinted.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement, ReactNode } from "react";
import { memo } from "react";
import { AppState, StyleSheet, Text, type AppStateStatus, type ViewStyle } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Account from "@/app/(app)/account";
import { Modal } from "@/components/Modal";
import { NightTint } from "@/components/NightTint";
import { BrandProvider } from "@/lib/brand";
import {
  isNightHour, NIGHT_DEFAULT, NIGHT_KEY, NightProvider, nextNightChange, nightShows, parseNight, tintFor, useNight, useNightLoaded,
  type Night,
} from "@/lib/night";
import { SessionProvider } from "@/lib/session";
import { SchemeProvider, type Scheme } from "@/lib/theme";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}), appRouteFor: () => "/results" }));

const at = (h: number, m = 0) => new Date(2026, 10, 20, h, m);
const on = (mode: Night["mode"], strength: Night["strength"] = "medium"): Night => ({ mode, strength });

beforeEach(async () => { await AsyncStorage.clear(); });

describe("the hours", () => {
  test("night is from 7 pm up to 6 am", () => {
    expect([18, 19, 23, 0, 5, 6, 12].map((h) => isNightHour(at(h)))).toEqual([false, true, true, true, true, false, false]);
    expect(isNightHour(at(18, 59))).toBe(false);
    expect(isNightHour(at(5, 59))).toBe(true);
  });

  test("On shows always, Automatic at night only, Off never", () => {
    expect(nightShows(on("on"), at(12))).toBe(true);
    expect(nightShows(on("off"), at(22))).toBe(false);
    expect(nightShows(on("auto"), at(22))).toBe(true);
    expect(nightShows(on("auto"), at(12))).toBe(false);
  });

  test("the next change is 6 am in the small hours, 7 pm by day, tomorrow's 6 am in the evening", () => {
    expect(nextNightChange(at(2, 15))).toEqual(at(6));
    expect(nextNightChange(at(6))).toEqual(at(19));
    expect(nextNightChange(at(20))).toEqual(new Date(2026, 10, 21, 6));
    expect(nextNightChange(new Date(2026, 11, 31, 23))).toEqual(new Date(2027, 0, 1, 6));
  });

  test("a stored value is read back field by field", () => {
    expect(parseNight(null)).toEqual(NIGHT_DEFAULT);
    expect(parseNight('{"mode":"auto","strength":"gentle"}')).toEqual(on("auto", "gentle"));
    expect(parseNight('{"mode":"auto","strength":"x"}')).toEqual(on("auto"));
    expect(parseNight("{oops")).toEqual(NIGHT_DEFAULT);
  });

  test("dark takes less of a deeper amber than light, stronger with each step", () => {
    expect(tintFor("light", "medium")).toBe("rgba(255,140,30,0.24)");
    expect(tintFor("dark", "medium")).toBe("rgba(200,90,0,0.13)");
    const alpha = (s: Scheme, n: Night["strength"]) => Number(/,([\d.]+)\)$/.exec(tintFor(s, n))?.[1]);
    for (const s of ["light", "dark"] as const) expect(alpha(s, "gentle") < alpha(s, "medium") && alpha(s, "medium") < alpha(s, "strong")).toBe(true);
    expect(alpha("dark", "strong")).toBeLessThan(alpha("light", "strong"));
  });
});

function wrap(ui: ReactElement, opts: { scheme?: Scheme; now?: () => Date } = {}): ReactElement {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const Wrap = ({ children }: { children: ReactNode }) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <SchemeProvider scheme={opts.scheme ?? "light"}>
        <NightProvider now={opts.now}>
          <BrandProvider colour={null}>
            <QueryClientProvider client={client}><SessionProvider>{children}</SessionProvider></QueryClientProvider>
          </BrandProvider>
          <NightTint />
        </NightProvider>
      </SchemeProvider>
    </SafeAreaProvider>
  );
  return <Wrap>{ui}</Wrap>;
}

// The layer is hidden from screen readers, so the queries must ask for
// hidden elements.
const hidden = { includeHiddenElements: true };
const tintStyle = () => StyleSheet.flatten(screen.getByTestId("night-tint", hidden).props.style as ViewStyle);

describe("the tint", () => {
  test("is not there while off", async () => {
    await render(wrap(<Text>Page</Text>));
    await screen.findByText("Page");
    expect(screen.queryByTestId("night-tint", hidden)).toBeNull();
  });

  test("covers the screen in the scheme's amber and lets every touch through", async () => {
    await AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(on("on", "strong")));
    await render(wrap(<Text>Page</Text>, { scheme: "dark" }));
    const tint = await screen.findByTestId("night-tint", hidden);
    expect(tint.props.pointerEvents).toBe("none");
    expect(tintStyle()).toMatchObject({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: tintFor("dark", "strong") });
  });

  test("Automatic comes on by itself at 7 pm", async () => {
    jest.useFakeTimers();
    try {
      let now = at(18, 58);
      await AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(on("auto")));
      await render(wrap(<Text>Page</Text>, { now: () => now }));
      await act(async () => { await jest.advanceTimersByTimeAsync(10); });
      expect(screen.queryByTestId("night-tint", hidden)).toBeNull();
      now = at(19);
      await act(async () => { await jest.advanceTimersByTimeAsync(2 * 60_000); });
      expect(screen.getByTestId("night-tint", hidden)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  test("a Modal lays its own tint over what it shows", async () => {
    await AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(on("on")));
    await render(wrap(<Modal visible><Text>In the sheet</Text></Modal>));
    await screen.findByText("In the sheet");
    // One at the root, one inside the modal.
    expect(screen.getAllByTestId("night-tint", hidden)).toHaveLength(2);
  });
});

describe("starting and changing", () => {
  test("is read back after the app is closed and opened again", async () => {
    await AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(on("on", "strong")));
    const first = await render(wrap(<Text>Page</Text>));
    expect(tintStyle()).toBeTruthy();
    await first.unmount();
    await render(wrap(<Text>Page</Text>));
    expect((await screen.findByTestId("night-tint", hidden)).props.style).toBeTruthy();
    expect(tintStyle().backgroundColor).toBe(tintFor("light", "strong"));
  });

  test("says when the stored setting is read, so the splash waits for it, even if storage fails", async () => {
    const seen: boolean[] = [];
    function Probe() { seen.push(useNightLoaded()); return null; }
    let release: (v: string | null) => void = () => {};
    // Once-only answers: AsyncStorage is jest's mock, whose own answers
    // must stay for the other tests.
    const get = jest.spyOn(AsyncStorage, "getItem").mockImplementationOnce(() => new Promise((r) => { release = r; }));
    await render(<NightProvider><Probe /></NightProvider>);
    expect(seen.at(-1)).toBe(false);
    await act(async () => { release(JSON.stringify(on("on"))); });
    expect(seen.at(-1)).toBe(true);
    get.mockImplementationOnce(() => Promise.reject(new Error("no storage")));
    seen.length = 0;
    await render(<NightProvider><Probe /></NightProvider>);
    await act(async () => {});
    expect(seen.at(-1)).toBe(true);
  });

  test("a stalled tint read releases the splash and a late setting can still take effect", async () => {
    jest.useFakeTimers();
    try {
      let release!: (v: string | null) => void;
      jest.spyOn(AsyncStorage, "getItem").mockImplementationOnce(() => new Promise((resolve) => { release = resolve; }));
      function Probe() {
        const [night] = useNight();
        return <Text>{useNightLoaded() ? night.mode : "waiting"}</Text>;
      }
      const view = await render(<NightProvider><Probe /></NightProvider>);
      expect(screen.getByText("waiting")).toBeTruthy();
      await act(async () => { await jest.advanceTimersByTimeAsync(2500); });
      expect(screen.getByText("off")).toBeTruthy();
      await act(async () => { release(JSON.stringify(on("on", "strong"))); });
      expect(screen.getByText("on")).toBeTruthy();
      await view.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  test("a choice made while the stored one is still being read wins", async () => {
    await AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(on("on", "strong")));
    let release: (v: string | null) => void = () => {};
    const get = jest.spyOn(AsyncStorage, "getItem").mockImplementationOnce(() => new Promise((r) => { release = r; }));
    let set: (n: Night) => void = () => {};
    function Probe() { const [night, s] = useNight(); set = s; return <Text>{night.mode}</Text>; }
    await render(<NightProvider><Probe /></NightProvider>);
    await act(async () => { set(on("off")); });
    await act(async () => { release(JSON.stringify(on("on", "strong"))); });
    expect(screen.getByText("off")).toBeTruthy();
    expect(get).toHaveBeenCalled();
  });

  test("changing it re-renders only the tint and its controls, never the screens", async () => {
    let screenRenders = 0;
    // A screen: below the provider, but reads nothing of night reading.
    const Screen = memo(function Screen() { screenRenders += 1; return <Text>Page</Text>; });
    let set: (n: Night) => void = () => {};
    function Control() { const [, s] = useNight(); set = s; return null; }
    await render(wrap(<><Screen /><Control /></>));
    await screen.findByText("Page");
    const before = screenRenders;
    for (const n of [on("on"), on("on", "strong"), on("auto"), on("off")]) await act(async () => { set(n); });
    expect(screenRenders).toBe(before);
  });

  test("Automatic sets one timer, re-renders nothing until the tint changes, and checks again on coming back to the front", async () => {
    jest.useFakeTimers();
    const listeners: ((s: AppStateStatus) => void)[] = [];
    const real = AppState.addEventListener;
    AppState.addEventListener = ((_type: string, l: (s: AppStateStatus) => void) => {
      listeners.push(l);
      return { remove: () => { listeners.splice(listeners.indexOf(l), 1); } };
    }) as typeof AppState.addEventListener;
    try {
      let now = at(12);
      let tintRenders = 0;
      function Counted() { useNight(); tintRenders += 1; return null; }
      await AsyncStorage.setItem(NIGHT_KEY, JSON.stringify(on("auto")));
      await render(wrap(<Counted />, { now: () => now }));
      await act(async () => { await jest.advanceTimersByTimeAsync(10); });
      // One timer of the provider's (and one AppState listener) at a time.
      expect(listeners).toHaveLength(1);
      const before = tintRenders;
      // Ten-minute checks through the afternoon change nothing shown.
      await act(async () => { await jest.advanceTimersByTimeAsync(60 * 60_000); });
      expect(tintRenders).toBe(before);
      expect(listeners).toHaveLength(1);
      // The phone was put away at noon and taken out at 9 pm.
      now = at(21);
      await act(async () => { listeners[0]("active"); });
      expect(screen.getByTestId("night-tint", hidden)).toBeTruthy();
    } finally {
      AppState.addEventListener = real;
      jest.useRealTimers();
    }
  });
});

describe("the account screen", () => {
  beforeEach(() => {
    configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
    const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;
    globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
      const p = new URL(String(url)).pathname;
      if (p.endsWith("/auth/me")) return reply({ id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234" });
      return reply({ status: 404, detail: "Not found" }, 404);
    }) as typeof fetch;
  });

  test("turns night reading on, then offers and keeps the strength", async () => {
    await render(wrap(<Account />));
    await screen.findByText("Night reading", {}, slow);
    expect(screen.queryByText("Strength")).toBeNull();
    await fireEvent.press(screen.getByText("On"));
    expect(screen.getByText("Strength")).toBeTruthy();
    expect(tintStyle().backgroundColor).toBe(tintFor("light", "medium"));
    await fireEvent.press(screen.getByText("Gentle"));
    expect(tintStyle().backgroundColor).toBe(tintFor("light", "gentle"));
    expect(JSON.parse((await AsyncStorage.getItem(NIGHT_KEY)) ?? "{}")).toEqual(on("on", "gentle"));
    await fireEvent.press(screen.getByText("Off"));
    expect(screen.queryByTestId("night-tint", hidden)).toBeNull();
  });
});

// Every file under src that imports React Native's Modal directly would
// open a window the tint does not reach.
test("every screen takes its Modal from components/Modal", () => {
  const root = resolve(__dirname, "..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { if (name !== "__tests__") walk(p); } else if (/\.tsx?$/.test(name)) files.push(p);
    }
  };
  walk(root);
  const direct = files.filter((f) => !f.endsWith(join("components", "Modal.tsx"))
    && /import\s*\{[^}]*\bModal\b[^}]*\}\s*from\s*"react-native"/.test(readFileSync(f, "utf8")));
  expect(direct).toEqual([]);
});
