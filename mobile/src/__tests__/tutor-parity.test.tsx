// The tutor on the phone against the website's (the parity audit of
// 2026-11-15): the four starting points in an empty conversation, the
// character count near the limit, deleting a conversation (asked first),
// "What you asked", a lesson's picture the tutor showed, what the tutor
// made of an attachment, and "Go to Prep" while the tutor is off.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactElement } from "react";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import Tutor from "@/app/(app)/(tabs)/tutor";
import TutorThread from "@/app/(app)/tutor/[id]";
import { TutorChat } from "@/features/learn/TutorChat";
import { attachmentCaption, TutorPartView } from "@/features/learn/TutorParts";

jest.setTimeout(30_000);
const slow = { timeout: 8000 };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: "9" }),
}));
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
jest.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} }, useAudioRecorder: () => ({}),
  requestRecordingPermissionsAsync: jest.fn(), setAudioModeAsync: jest.fn(),
  useAudioPlayer: () => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn() }),
  useAudioPlayerStatus: () => ({ playing: false, currentTime: 0, duration: 0 }),
}));
jest.mock("expo-image-picker", () => ({}));

const reply = (body: unknown, status = 200) => ({
  status, ok: status < 300, headers: new Headers({ "content-type": "application/json" }),
  json: async () => body, text: async () => JSON.stringify(body),
}) as unknown as Response;
const msg = (id: number, role: string, content: string, parts: unknown[] = []) => ({ id, role, content, parts, created_at: "" });

let thread: unknown[];
let status: Record<string, unknown>;
let sent: { url: string; method: string }[];
beforeEach(() => {
  thread = [];
  status = { enabled: true, sitting_exam: false, max_message_chars: 100, used_today: 0, daily_tokens: 0 };
  sent = [];
  (router.back as jest.Mock).mockClear();
  (router.navigate as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(url));
    const method = init?.method ?? "GET";
    sent.push({ url: u.pathname, method });
    if (u.pathname === "/api/v1/tutor") return reply(status);
    if (u.pathname === "/api/v1/tutor/conversations/9" && method === "DELETE") return reply(null, 204);
    if (u.pathname === "/api/v1/tutor/conversations/9") return reply({ conversation: { id: 9, title: "Waves", subject_id: 3, targets: [], messages: thread.length, created_at: "", updated_at: "" }, messages: thread });
    if (u.pathname === "/api/v1/tutor/conversations") return reply([]);
    if (u.pathname === "/api/v1/site") return reply({ limits: { tutor_max_upload_bytes: 0 } });
    if (u.pathname.startsWith("/api/v1/qbank/")) return reply([]);
    throw new Error(`unexpected ${method} ${u.pathname}`);
  }) as typeof fetch;
});

async function show(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
  const view = await render(<SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}>{ui}</QueryClientProvider></SafeAreaProvider>);
  return async () => { await view.unmount(); client.clear(); };
}

test("an empty conversation offers the website's four starting points, each put in the box to finish", async () => {
  const close = await show(<TutorChat id={9} bottom={0} inline />);
  const chips = await screen.findAllByTestId("tutor-starter", {}, slow);
  expect(chips).toHaveLength(4);
  await act(async () => { fireEvent.press(screen.getByText("Quiz me on…")); });
  expect(screen.getByTestId("tutor-box").props.value).toBe("Quiz me on ");
  await close();
});

test("the box counts its characters only near the limit", async () => {
  const close = await show(<TutorChat id={9} bottom={0} inline />);
  await screen.findByTestId("tutor-box", {}, slow);
  await act(async () => { fireEvent.changeText(screen.getByTestId("tutor-box"), "x".repeat(80)); });
  expect(screen.queryByTestId("tutor-count")).toBeNull();
  await act(async () => { fireEvent.changeText(screen.getByTestId("tutor-box"), "x".repeat(81)); });
  expect(screen.getByTestId("tutor-count")).toHaveTextContent("81/100");
  await close();
});

test("Delete asks first, then deletes the conversation and goes back", async () => {
  thread = [msg(1, "user", "What is a wave?"), msg(2, "assistant", "A disturbance.")];
  const alert = jest.spyOn(Alert, "alert");
  const close = await show(<TutorThread />);
  await act(async () => { fireEvent.press(await screen.findByTestId("tutor-delete", {}, slow)); });
  expect(alert.mock.calls[0][0]).toBe("Delete this conversation for good?");
  const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
  expect(buttons.map((x) => x.text)).toEqual(["Keep it", "Yes, delete"]);
  expect(sent.some((s) => s.method === "DELETE")).toBe(false);
  await act(async () => { buttons[1].onPress?.(); });
  await waitFor(() => expect(router.back).toHaveBeenCalled(), slow);
  expect(sent.filter((s) => s.method === "DELETE").map((s) => s.url)).toEqual(["/api/v1/tutor/conversations/9"]);
  alert.mockRestore();
  await close();
});

test("What you asked lists the learner's own questions, from the second one", async () => {
  thread = [msg(1, "user", "What is a wave?")];
  let close = await show(<TutorThread />);
  await screen.findByText("What is a wave?", {}, slow);
  expect(screen.queryByTestId("tutor-contents")).toBeNull();
  await close();
  thread = [msg(1, "user", "What is a wave?"), msg(2, "assistant", "A disturbance."), msg(3, "user", "And   its\nspeed?"), msg(4, "assistant", "v = fλ")];
  close = await show(<TutorThread />);
  await act(async () => { fireEvent.press(await screen.findByTestId("tutor-contents", {}, slow)); });
  const sheet = await screen.findByTestId("tutor-contents-sheet", {}, slow);
  expect(within(sheet).getByTestId("tutor-turn-1")).toHaveTextContent(/1\s*What is a wave\?/);
  expect(within(sheet).getByTestId("tutor-turn-3")).toHaveTextContent(/2\s*And its speed\?/);
  expect(within(sheet).queryByText("A disturbance.")).toBeNull();
  await close();
});

test("the tutor off: Go to Prep", async () => {
  status = { enabled: false };
  const close = await show(<Tutor />);
  await act(async () => { fireEvent.press(await screen.findByTestId("tutor-go-prep", {}, slow)); });
  expect(router.navigate).toHaveBeenCalledWith("/");
  await close();
});

test("a lesson's picture the tutor showed: the picture, its words, and the lesson", async () => {
  const close = await show(<TutorPartView part={{ type: "picture", url: "https://cdn.example/p.png", alt: "A ray diagram", title: "Refraction", lesson_id: 12, width: 800, height: 600 }} />);
  expect(screen.getByTestId("tutor-picture")).toHaveTextContent(/A ray diagram · from the lesson Refraction/);
  await act(async () => { fireEvent.press(screen.getByText("Refraction")); });
  expect(router.push).toHaveBeenCalledWith("/learn/lesson/12");
  await close();
});

describe("what the tutor made of an attachment", () => {
  test("in the website's words", () => {
    expect(attachmentCaption({ kind: "image", bytes: 2048, read: "x = 2" })).toBe("Picture · 2 KB · the tutor read it");
    expect(attachmentCaption({ kind: "image", unread: true })).toBe("Picture · the tutor could not read it this time");
    expect(attachmentCaption({ kind: "image" })).toBe("Picture · the tutor cannot see pictures on this site");
    expect(attachmentCaption({ kind: "audio", read: "hello" })).toBe("Sound clip · the tutor listened to it");
    expect(attachmentCaption({ kind: "audio", unread: true })).toBe("Sound clip · the tutor could not listen to it this time");
    expect(attachmentCaption({ kind: "audio" })).toBe("Sound clip · the tutor cannot listen to clips on this site");
  });

  test("what it read is folded until asked for; a clip can be played", async () => {
    const close = await show(<TutorPartView part={{ type: "attachment", kind: "audio", attachment_id: 5, read: "Solve for x." }} />);
    expect(screen.getByTestId("tutor-clip-play")).toBeTruthy();
    expect(screen.queryByText("Solve for x.")).toBeNull();
    await act(async () => { fireEvent.press(screen.getByText("What the tutor heard")); });
    expect(screen.getByText("Solve for x.")).toBeTruthy();
    await close();
  });
});
