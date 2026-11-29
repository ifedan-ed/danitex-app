// Mentoring on the phone against a stand-in API: a mentor books a meeting
// (the day and time from the phone's own pickers, sent as Nigerian wall
// time, with its meeting link; an http:// link cannot be sent), edits one
// (the whole meeting sent again, the link with it), and the meeting screen
// shows Join, opening the link outside the app, only for a meeting still
// booked, not over, with a link. There is no call in the app.
import { existsSync } from "node:fs";
import { join } from "node:path";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Linking from "expo-linking";
import { SafeAreaProvider } from "react-native-safe-area-context";

import BookMeeting from "@/app/(app)/mentoring/[id]/book";
import MeetingScreen from "@/app/(app)/mentoring/meeting/[mid]/index";
import EditMeeting from "@/app/(app)/mentoring/meeting/[mid]/edit";
import { configure } from "@/api/client";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);

const mockBack = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: () => mockBack(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: "3", mid: "9" }),
}));
jest.mock("expo-linking", () => ({ openURL: jest.fn(async () => true) }));
// The calendar file is shared through the phone's own sheet: not pressed here.
jest.mock("@/features/shared/download", () => ({ downloadAndShare: jest.fn() }));

// The phone's own calendar and clock are native views: stood in for by a
// button that answers as the picker does when a day or a time is chosen.
jest.mock("@react-native-community/datetimepicker", () => {
  const { Pressable: P } = jest.requireActual("react-native");
  return {
    __esModule: true,
    DateTimePickerAndroid: { open: jest.fn() },
    default: ({ mode, onChange }: { mode: string; onChange: (e: unknown, d: Date) => void }) => (
      <P testID={`picker-${mode}`} onPress={() => onChange({ type: "set" }, mode === "date" ? new Date(2030, 0, 15, 12) : new Date(2030, 0, 15, 9, 35))} />
    ),
  };
});

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const now = Date.now();
const link = "https://meet.google.com/abc-defg-hij";
const meeting = {
  id: 9, assignment_id: 3, topic: "Choosing a course", agenda: "", minutes: 45, status: "scheduled", over: false, link,
  starts_at: new Date(now + 5 * 60_000).toISOString(), ends_at: new Date(now + 50 * 60_000).toISOString(),
  when: "Fri 20 Nov 2026, 4:00 pm to 4:45 pm (Nigerian time)", cancel_reason: "", google_calendar_url: "", has_notes: false,
};
type One = { meeting: typeof meeting & { manager?: { id: number; name: string } }; side: string; can_edit: boolean; [k: string]: unknown };
let one: One;
const scholarView = (m: Partial<typeof meeting> = {}): One => ({ meeting: { ...meeting, ...m }, side: "scholar", scholar: "Tolu Adeyemi", mentor: { id: 5, name: "Dr Ngozi Eze" },
  organisation: { slug: "danitex", name: "danitex" }, can_edit: false, can_notes: false });

beforeEach(() => {
  sent = [];
  one = scholarView();
  mockBack.mockClear();
  mockPush.mockClear();
  (Linking.openURL as jest.Mock).mockClear();
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (u.endsWith("/mentoring/3") && method === "GET") return reply({ id: 3, side: "mentor", active: true, can: { book: true, message: true, edit_pathway: true, tick_steps: false },
      managers: [{ id: 7, name: "Mrs Bola Ade" }], meetings: [] });
    if (u.endsWith("/mentoring/3/meetings") && method === "POST") return reply({ ...meeting, id: 10 }, 201);
    if (u.endsWith("/mentoring-meetings/9") && method === "GET") return reply(one);
    if (u.endsWith("/mentoring-meetings/9") && method === "PATCH") return reply(one.meeting);
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

async function show(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { gcTime: 0 } } });
  const view = await render((
    // The frame the app's root gives every screen (its sheets read the insets).
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </SafeAreaProvider>
  ));
  return async () => { await view.unmount(); client.clear(); };
}

test("a mentor books a meeting: the picked day and time, the topic and the meeting link", async () => {
  const done = await show(<BookMeeting />);
  const save = await screen.findByTestId("meeting-save", {}, slow);
  // Nothing to send until there is a day and a topic.
  expect(save.props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId("meeting-day"));
  await fireEvent.press(screen.getByTestId("picker-date"));
  await fireEvent.press(screen.getByText("Done"));
  await fireEvent.press(screen.getByTestId("meeting-time"));
  await fireEvent.press(screen.getByTestId("picker-time"));
  await fireEvent.press(screen.getByText("Done"));
  expect(screen.getByText("9:35 am")).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId("meeting-topic"), " JAMB subjects ");
  const field = screen.getByTestId("meeting-link");
  expect(field.props).toMatchObject({ keyboardType: "url", autoCapitalize: "none", autoCorrect: false, maxLength: 500 });
  // An http:// link is refused at once, and the form cannot be sent.
  await fireEvent.changeText(field, "http://meet.google.com/abc-defg-hij");
  expect(screen.getByText("Use an https:// link.")).toBeTruthy();
  expect(screen.getByTestId("meeting-save").props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(field, ` ${link} `);
  expect(screen.queryByText("Use an https:// link.")).toBeNull();
  // No encryption choice any more: there is no call in the app.
  expect(screen.queryByText(/encrypt/i)).toBeNull();
  await fireEvent.press(screen.getByTestId("meeting-save"));
  await waitFor(() => expect(mockBack).toHaveBeenCalled(), slow);
  expect(sent.find((s) => s.method === "POST")?.body).toEqual({ date: "2030-01-15", time: "09:35", minutes: 45, topic: "JAMB subjects", agenda: "", link });
  await done();
});

test("editing a meeting sends it all again, the manager and an emptied link included", async () => {
  one = { ...scholarView({ topic: "Choosing a course" }), side: "mentor", can_edit: true };
  one.meeting.manager = { id: 7, name: "Mrs Bola Ade" };
  const done = await show(<EditMeeting />);
  const field = await screen.findByTestId("meeting-link", {}, slow);
  expect(screen.getByText("Edit the meeting")).toBeTruthy();
  expect(field.props.value).toBe(link);
  expect(screen.getByLabelText("A manager to join too: Mrs Bola Ade")).toBeTruthy();
  await fireEvent.changeText(field, "");
  await fireEvent.press(screen.getByTestId("meeting-save"));
  await waitFor(() => expect(mockBack).toHaveBeenCalled(), slow);
  const patch = sent.find((s) => s.method === "PATCH");
  expect(patch?.url).toMatch(/\/mentoring-meetings\/9$/);
  expect(patch?.body).toMatchObject({ minutes: 45, topic: "Choosing a course", agenda: "", link: "", manager_id: 7 });
  await done();
});

test("Join opens the meeting's link outside the app, and the link can be copied", async () => {
  const done = await show(<MeetingScreen />);
  await fireEvent.press(await screen.findByTestId("meeting-join", {}, slow));
  expect(Linking.openURL).toHaveBeenCalledWith(link);
  expect(screen.getByText("Meeting link")).toBeTruthy();
  expect(screen.getByTestId("meeting-link-text").props).toMatchObject({ selectable: true, children: link });
  expect(screen.queryByText("No meeting link yet.")).toBeNull();
  // Nothing of the old call is left.
  expect(screen.queryByText(/encrypt|the call is open|join opens|video calls/i)).toBeNull();
  await done();
});

test("no link yet: no Join, and a short line saying so", async () => {
  one = scholarView({ link: "" });
  const done = await show(<MeetingScreen />);
  expect(await screen.findByText("No meeting link yet.", {}, slow)).toBeTruthy();
  expect(screen.queryByTestId("meeting-join")).toBeNull();
  await done();
});

test("a meeting over or cancelled offers no Join, even with a link", async () => {
  for (const m of [{ over: true }, { status: "cancelled" }]) {
    one = scholarView(m);
    const done = await show(<MeetingScreen />);
    expect(await screen.findByText("Meeting link", {}, slow)).toBeTruthy();
    expect(screen.queryByTestId("meeting-join")).toBeNull();
    expect(screen.queryByText("No meeting link yet.")).toBeNull();
    await done();
  }
});

test("the mentor's Edit opens the edit screen; there is no call screen", async () => {
  one = { ...scholarView(), side: "mentor", can_edit: true };
  const done = await show(<MeetingScreen />);
  await fireEvent.press(await screen.findByTestId("meeting-edit", {}, slow));
  expect(mockPush).toHaveBeenCalledWith("/mentoring/meeting/9/edit");
  const app = join(__dirname, "..", "app");
  expect(existsSync(join(app, "(app)", "mentoring", "meeting", "[mid]", "call.tsx"))).toBe(false);
  expect(existsSync(join(app, "e2e-call.tsx"))).toBe(false);
  await done();
});
