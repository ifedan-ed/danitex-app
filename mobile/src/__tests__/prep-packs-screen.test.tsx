// Question packs (app/(app)/prep/packs.tsx) against a stand-in API: the
// filters reach GET /prep/packs as the website sends them (a year only with
// an exam), "Show more" pages by before_id, and a pack is practised or sat
// as a mock online at once; a pack whose answers went out with it is
// practice only. Downloading for offline use stays as it was.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { router } from "expo-router";

import Packs from "@/app/(app)/prep/packs";
import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { packQuery, packYears } from "@/features/prep/packs";

jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual<typeof import("react")>("react");
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
    useFocusEffect: (cb: () => void) => useEffect(cb, [cb]),
  };
});

const slow = { timeout: 8000 };
type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const pack = (id: number, title: string, offline = false) => ({
  id, title, description: "", status: "published", subject_id: 2, target: "waec", year: 2019, questions: 40, answers_offline: offline,
  bank: "platform", version: 1, published_at: null, updated_at: "",
});

beforeEach(() => {
  sent = [];
  (router.push as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    sent.push({ url: u, method: init?.method ?? "GET", body });
    if (u.endsWith("/qbank/subjects")) return reply([{ id: 1, name: "Biology" }, { id: 2, name: "Physics" }]);
    if (u.endsWith("/qbank/targets")) return reply([{ id: 10, slug: "waec", name: "WAEC", kind: "exam" }, { id: 11, slug: "ss3", name: "SS3", kind: "level" }]);
    if (u.includes("/prep/packs?") || u.endsWith("/prep/packs")) {
      if (u.includes("before_id=5")) return reply({ packs: [pack(4, "Older pack")] });
      return reply({ packs: [pack(6, "Physics WAEC 2019"), pack(5, "Practice only pack", true)], next_before_id: 5 });
    }
    if (u.endsWith("/prep/sessions") && init?.method === "POST") return reply({ id: 99, questions: [] });
    return reply({});
  }) as typeof fetch;
});

let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  clients.push(client);
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ToastHost>{node}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};
const packCalls = () => sent.filter((s) => s.url.includes("/prep/packs") && s.method === "GET").map((s) => s.url.split("?")[1] ?? "");

test("the query: a year only with an exam, a page by before_id; the years newest first", () => {
  expect(packQuery({})).toEqual({});
  expect(packQuery({ subjectId: 2, year: 2019 })).toEqual({ subject_id: 2 });
  expect(packQuery({ target: "waec", year: 2019 }, 5)).toEqual({ target: "waec", year: 2019, before_id: 5 });
  const ys = packYears(new Date("2026-06-01"));
  expect(ys[0]).toBe(2026);
  expect(ys[ys.length - 1]).toBe(1950);
});

test("filters by subject and exam, pages on, practises and sits a pack online", async () => {
  await render(wrap(<Packs />));
  expect(await screen.findByText("Physics WAEC 2019", undefined, slow)).toBeTruthy();
  // Only exams are offered as an exam, as on the website.
  await fireEvent.press(screen.getByTestId("filter-exam"));
  expect(screen.queryByTestId("exam-ss3")).toBeNull();
  await fireEvent.press(screen.getByTestId("exam-waec"));
  await fireEvent.press(await screen.findByTestId("filter-year"));
  await fireEvent.press(screen.getByTestId("year-2019"));
  await fireEvent.press(screen.getByTestId("filter-subject"));
  await fireEvent.press(screen.getByTestId("subject-2"));
  await waitFor(() => expect(packCalls()).toContain("subject_id=2&target=waec&year=2019"));

  // The pack whose answers went out with it can be practised but not sat.
  expect(await screen.findByTestId("practise-5")).toBeTruthy();
  expect(screen.queryByTestId("mock-5")).toBeNull();
  await fireEvent.press(screen.getByTestId("mock-6"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/prep/session/99"));
  expect(sent.find((s) => s.url.endsWith("/prep/sessions") && s.method === "POST")?.body).toEqual({ pack_id: 6, mode: "mock" });

  await fireEvent.press(screen.getByTestId("packs-more"));
  expect(await screen.findByText("Older pack")).toBeTruthy();
  expect(packCalls().some((q) => q.includes("before_id=5"))).toBe(true);
});
