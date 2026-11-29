// The School app's Android cloud test of 2026-11-21: Back asks before it
// throws typed words away on Post work, a student's answer and a message
// (one guard, lib/confirmLeave); the office's attendance opens on the last
// school day at a weekend; Scores' list is read again on leaving a sheet
// that saved; the Camera button is not cut short; no blank strip between a
// bar and the keyboard.
import { Keyboard } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { ArmAssignments, MyAssignments } from "@/features/school/Assignments";
import { isWeekend, latestSchoolDay } from "@/features/school/calendar";
import { MessageThread } from "@/features/school/Messages";
import { Registers } from "@/features/school/Registers";
import { SheetScreen } from "@/features/school/SheetScreen";
import { useKeyboardShown } from "@/lib/bottomRoom";

const mockNav = { dispatch: jest.fn() };
const mockHold: { on: boolean } = { on: false };
jest.mock("expo-router", () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useNavigation: () => mockNav,
  useLocalSearchParams: () => ({}),
}));
jest.mock("expo-router/react-navigation", () => ({
  usePreventRemove: (on: boolean) => { mockHold.on = on; },
}));
jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => () => {}) } }));
jest.setTimeout(20_000);

const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;
const submission = { status: "draft", body: "", comment: "", submitted_at: null, late: false, returned_at: null, score: null, files: [], drawings: [] };
const work = {
  id: 40, arm_id: 1, session_id: 1, class: "JSS2 A", class_subject_id: null, kind: "classwork", title: "Plant cells", body: "", due_on: "", out_of: 10,
  posted_at: "2026-11-10T09:00:00Z", posted_by: "Mr Bello", posted_by_id: 9, subject: "Biology", submission,
};
let sent: { method: string; url: string }[];
let clients: QueryClient[] = [];
const wrap = (el: React.ReactElement, c = new QueryClient({ defaultOptions: { queries: { retry: false } } })) => {
  clients.push(c);
  return <QueryClientProvider client={c}><ToastHost>{el}</ToastHost></QueryClientProvider>;
};

beforeEach(() => {
  mockHold.on = false;
  sent = [];
  configure({ origin: "https://demo.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace("https://demo.danitex.org/api/v1", "");
    sent.push({ method: init?.method ?? "GET", url: u });
    if (u === "/school/assignments/mine") return reply([{ student_id: 1, student: "Ada Obi", class: "JSS2 A", own: true, assignments: [work] }]);
    if (u.startsWith("/school/arms/1/assignments")) return reply({ class: "JSS2 A", can_post: true, assignments: [] });
    if (u.startsWith("/school/messages/students/11")) return reply({ student_id: 11, student: "Okafor Ada", class: "JSS1 A", form_teacher: "Mr Ibrahim", from_school: false, messages: [] });
    if (u.startsWith("/schools/attendance")) return reply({ date: new URL(String(url)).searchParams.get("date"), session_id: 1, session: "2026/2027", arms: [{ arm_id: 1, class: "JSS1 A", form_teacher: "Mr Obi", roll: 25, marked: 0, present: 0, late: 0, absent: 0, excused: 0 }], away: [] });
    if (u.includes("/sheet") && (init?.method ?? "GET") === "GET") {
      return reply({ class_subject: { id: 7, arm_id: 1, session_id: 1, subject_code: "MTH", subject_id: 1, subject_name: "Mathematics", teacher_id: 3 }, term_id: 2, status: "draft",
        components: [{ name: "CA1", weight: 10 }], rows: [{ student_id: 1, name: "Okafor Adaeze", admission_no: "DSS/1", scores: { CA1: null } }] });
    }
    if (u.includes("/sheet")) return reply({ ok: true });
    if (u.includes("/auth/me")) return reply({ id: 41, name: "A Teacher" });
    if (u.includes("/my-roles")) return reply({ roles: ["teacher"], views: ["staff"], view: "", platform_admin: false, two_factor_needed: false });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});
afterEach(() => { for (const c of clients) c.clear(); clients = []; });

describe("Back asks before typed words are lost", () => {
  test("Post work", async () => {
    await render(wrap(<ArmAssignments armId={1} sessionId={1} />));
    await fireEvent.press(await screen.findByText("Post work"));
    expect(mockHold.on).toBe(false);
    await fireEvent.changeText(screen.getByLabelText("Title"), "Exercise 4B");
    expect(mockHold.on).toBe(true);
    // Cancel drops it on purpose: nothing held.
    await fireEvent.press(screen.getByText("Cancel"));
    expect(mockHold.on).toBe(false);
  });

  test("a student's answer", async () => {
    await render(wrap(<MyAssignments />));
    const box = await screen.findByLabelText("Your answer");
    expect(mockHold.on).toBe(false);
    await fireEvent.changeText(box, "The nucleus");
    await waitFor(() => expect(mockHold.on).toBe(true));
    await fireEvent.changeText(box, "");
    await waitFor(() => expect(mockHold.on).toBe(false));
  });

  test("a parent's message", async () => {
    await render(wrap(<MessageThread studentId={11} name="Okafor Ada" />));
    const box = await screen.findByLabelText("Message");
    await fireEvent.changeText(box, "Good morning");
    expect(mockHold.on).toBe(true);
  });
});

test("Camera, Photos and PDF are each as wide as their words, wrapping when they must", async () => {
  await render(wrap(<MyAssignments />));
  const camera = await screen.findByTestId("add-camera");
  const flat = [camera.props.style].flat(Infinity).reduce((o: object, x: object) => ({ ...o, ...x }), {});
  expect(flat).toMatchObject({ flexGrow: 1 });
  expect(flat).not.toHaveProperty("flex", 1);
});

describe("the office's attendance at a weekend", () => {
  test("a weekend's latest school day is the Friday before", () => {
    expect(isWeekend("2026-11-21")).toBe(true);
    expect(isWeekend("2026-11-20")).toBe(false);
    expect(latestSchoolDay("2026-11-21")).toBe("2026-11-20");
    expect(latestSchoolDay("2026-11-22")).toBe("2026-11-20");
    expect(latestSchoolDay("2026-11-23")).toBe("2026-11-23");
  });

  test("opens on a school day: no class is 'Not taken' on a Saturday", async () => {
    jest.useFakeTimers({ now: new Date("2026-11-21T10:00:00+01:00"), doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      await render(wrap(<Registers />));
      expect(await screen.findByText("Friday 20 November")).toBeTruthy();
      expect(sent.find((s) => s.url.startsWith("/schools/attendance"))?.url).toBe("/schools/attendance?date=2026-11-20");
    } finally {
      jest.useRealTimers();
    }
  });
});

test("leaving a sheet that saved reads Scores' list again; one that did not, does not", async () => {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spy = jest.spyOn(c, "invalidateQueries");
  const view = await render(wrap(<SheetScreen classSubjectId={7} termId={2} />, c));
  await screen.findByTestId("student-name");
  await view.unmount();
  expect(spy.mock.calls.some(([f]) => JSON.stringify(f?.queryKey) === JSON.stringify(["school", "my-classes"]))).toBe(false);

  const again = await render(wrap(<SheetScreen classSubjectId={7} termId={2} />, c));
  await screen.findByTestId("student-name");
  await fireEvent.press(screen.getByTestId("key-8"));
  await waitFor(() => expect(screen.getByTestId("save-state")).toHaveTextContent("All saved"), { timeout: 3000 });
  await again.unmount();
  expect(spy.mock.calls.some(([f]) => JSON.stringify(f?.queryKey) === JSON.stringify(["school", "my-classes"]))).toBe(true);
});

test("a bar at the foot keeps only its own padding while the keyboard is up", async () => {
  const listeners: Record<string, () => void> = {};
  const add = jest.spyOn(Keyboard, "addListener").mockImplementation(((name: string, fn: () => void) => {
    listeners[name] = fn;
    return { remove: () => {} };
  }) as typeof Keyboard.addListener);
  const { result } = await renderHook(() => useKeyboardShown());
  expect(result.current).toBe(false);
  await act(async () => listeners.keyboardWillShow());
  expect(result.current).toBe(true);
  await act(async () => listeners.keyboardWillHide());
  expect(result.current).toBe(false);
  add.mockRestore();
});
