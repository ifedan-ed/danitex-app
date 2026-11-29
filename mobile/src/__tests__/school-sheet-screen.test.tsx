// The mark sheet on the phone against a stand-in API: the pad types a mark,
// Next moves to the next empty box (nothing moves by itself), and the marks
// save by themselves a moment later with only what changed; a locked sheet
// has no pad; a sheet opened again shows the marks saved before.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { configure } from "@/api/client";
import { pendingKey } from "@/features/school/sheet";
import { keyHeight, SheetScreen } from "@/features/school/SheetScreen";

jest.mock("@react-native-community/netinfo", () => ({ __esModule: true, default: { addEventListener: jest.fn(() => () => {}) } }));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));

type Sent = { method: string; url: string; body: unknown };
let sent: Sent[];
let status = "draft";
// Who is signed in: unsent marks are kept under their id.
let me = 41;
// What the stand-in school has: the PUTs land here, as on the server.
let held: Record<number, Record<string, number | null>>;
// With no signal, every request fails as fetch does offline.
let offline = false;

const sheet = () => ({
  class_subject: { id: 7, arm_id: 1, session_id: 1, subject_code: "MTH", subject_id: 1, subject_name: "Mathematics", teacher_id: 3 },
  term_id: 2, status,
  components: [{ name: "CA1", weight: 10 }, { name: "Exam", weight: 70 }],
  rows: [
    { student_id: 1, name: "Okafor Adaeze", admission_no: "DSS/1", scores: { ...held[1] } },
    { student_id: 2, name: "Bello Musa", admission_no: "DSS/2", scores: { ...held[2] } },
  ],
});

function reply(body: unknown, code = 200) {
  return { status: code, ok: code < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } } as unknown as Response;
}

beforeEach(async () => {
  sent = [];
  status = "draft";
  me = 41;
  offline = false;
  held = { 1: { CA1: null, Exam: null }, 2: { CA1: 9, Exam: 60 } };
  await AsyncStorage.clear();
  configure({ origin: "https://demo.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    if (offline) throw new TypeError("Network request failed");
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    sent.push({ method: init?.method ?? "GET", url: u, body });
    if (u.includes("/sheet") && (init?.method ?? "GET") === "GET") return reply(sheet());
    if (u.includes("/sheet") && init?.method === "PUT") {
      for (const r of body.rows as { student_id: number; scores: Record<string, number | null> }[]) Object.assign(held[r.student_id], r.scores);
      return reply({ ok: true });
    }
    if (u.includes("/auth/me")) return reply({ id: me, name: "A Teacher", email: "t@example.com" });
    if (u.includes("/my-roles")) return reply({ roles: ["teacher"], views: ["staff"], view: "", platform_admin: false, two_factor_needed: false });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

// One cache per screen shown, all let go after the test: a query kept past
// its test holds a timer, and the run then waits minutes for it.
let clients: QueryClient[] = [];
afterEach(() => { for (const c of clients) c.clear(); clients = []; });
const newClient = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return client;
};
const wrap = (client = newClient()) => {
  return (
    <QueryClientProvider client={client}>
      <SheetScreen classSubjectId={7} termId={2} />
    </QueryClientProvider>
  );
};

test("opens on the first student with a gap, types marks, Next moves on, and saves them", async () => {
  await render(wrap());
  expect(await screen.findByTestId("student-name")).toHaveTextContent("Okafor Adaeze");
  // 7 out of 10 stays in its box: a point and a 5 may follow.
  await fireEvent.press(screen.getByTestId("key-7"));
  expect(screen.getByTestId("box-CA1")).toBeSelected();
  await fireEvent.press(screen.getByTestId("key-."));
  await fireEvent.press(screen.getByTestId("key-5"));
  await fireEvent.press(screen.getByTestId("key-next"));
  expect(screen.getByTestId("box-Exam")).toBeSelected();
  await fireEvent.press(screen.getByTestId("key-5"));
  await fireEvent.press(screen.getByTestId("key-5"));
  expect(screen.getByTestId("row-total")).toHaveTextContent("62.5 / 80");
  // Every later box has a mark: Next goes on to the next student.
  await fireEvent.press(screen.getByTestId("key-next"));
  expect(screen.getByTestId("student-name")).toHaveTextContent("Bello Musa");
  await waitFor(() => expect(sent.some((s) => s.method === "PUT")).toBe(true), { timeout: 3000 });
  const put = sent.find((s) => s.method === "PUT")!;
  expect(put.url).toBe("https://demo.danitex.org/api/v1/results/class-subjects/7/sheet");
  expect(put.body).toEqual({ term_id: 2, rows: [{ student_id: 1, scores: { CA1: 7.5, Exam: 55 } }] });
  await waitFor(() => expect(screen.getByTestId("save-state")).toHaveTextContent("All saved"));
});

// Cloud test 2026-11-20: "8, Next, 7" put the 7 a box too far, as the 8
// had already moved the pad on by itself.
test("a mark then Next then a mark fills two boxes side by side", async () => {
  await render(wrap());
  await screen.findByTestId("student-name");
  await fireEvent.press(screen.getByTestId("key-8"));
  await fireEvent.press(screen.getByTestId("key-next"));
  await fireEvent.press(screen.getByTestId("key-7"));
  expect(screen.getByTestId("box-CA1")).toHaveProp("accessibilityLabel", "CA1 out of 10: 8");
  expect(screen.getByTestId("box-Exam")).toHaveProp("accessibilityLabel", "Exam out of 70: 7");
  expect(screen.getByTestId("student-name")).toHaveTextContent("Okafor Adaeze");
});

// Cloud test 2026-11-20: a subject teacher's saved marks were gone when the
// sheet was opened again, even after a restart: it opened from the copy
// cached on the phone, the sheet as first opened.
test("a sheet opened again shows the marks saved on it", async () => {
  const client = newClient();
  const first = await render(wrap(client));
  await screen.findByTestId("student-name");
  await fireEvent.press(screen.getByTestId("key-8"));
  await waitFor(() => expect(screen.getByTestId("save-state")).toHaveTextContent("All saved"), { timeout: 3000 });
  expect(held[1].CA1).toBe(8);
  await first.unmount();

  // Opened again: read afresh, and the mark is in its box.
  const gets = sent.filter((x) => x.method === "GET" && x.url.includes("/sheet")).length;
  const again = await render(wrap(client));
  await waitFor(() => expect(sent.filter((x) => x.method === "GET" && x.url.includes("/sheet")).length).toBe(gets + 1));
  expect(await screen.findByLabelText("CA1 out of 10: 8")).toBeTruthy();
  await again.unmount();

  // With no signal it opens from the phone's copy, which has the mark too.
  offline = true;
  await render(wrap(client));
  expect(await screen.findByLabelText("CA1 out of 10: 8")).toBeTruthy();
  expect(screen.queryByText(/Try again/)).toBeNull();
});

test("someone else's marks saved meanwhile come in when the sheet is opened again", async () => {
  const client = newClient();
  const first = await render(wrap(client));
  await screen.findByTestId("student-name");
  await first.unmount();
  held[1].CA1 = 6; // the office, on the website
  await render(wrap(client));
  expect(await screen.findByLabelText("CA1 out of 10: 6")).toBeTruthy();
  // The pad starts on the first gap of what the school has.
  expect(screen.getByTestId("box-Exam")).toBeSelected();
});

test("the pad's keys shrink to the room under the boxes, within bounds", () => {
  expect(keyHeight(null, 5)).toBe(56);
  expect(keyHeight(1000, 5)).toBe(56);
  expect(keyHeight(5 * 48 + 4 * 8, 5)).toBe(48);
  expect(keyHeight(100, 5)).toBe(40);
});

test("by column: each box has the bar with Done over the keyboard, not React Native's floating key", async () => {
  await render(wrap());
  await screen.findByTestId("student-name");
  await fireEvent.press(screen.getByText("By column"));
  expect(screen.getByTestId("col-1")).toHaveProp("inputAccessoryViewID", "mark-sheet-column-bar");
  expect(screen.getByTestId("column-done")).toBeTruthy();
  // Typing a mark and saving work as before.
  await fireEvent.changeText(screen.getByTestId("col-1"), "4");
  await waitFor(() => expect(sent.find((x) => x.method === "PUT")?.body).toEqual({ term_id: 2, rows: [{ student_id: 1, scores: { CA1: 4 } }] }), { timeout: 3000 });
});

test("a released sheet is read only, with no pad", async () => {
  status = "released";
  await render(wrap());
  expect(await screen.findByText(/Only a school admin may change them now/)).toBeTruthy();
  expect(screen.queryByTestId("key-7")).toBeNull();
});

// Second review 2026-11-12: marks one teacher left unsent were kept under
// the sheet alone, so the next person to open that sheet on the phone had
// them put into it and sent under their own name.
test("marks left unsent by one person are not put into another's sheet", async () => {
  const left = [{ student_id: 1, scores: { CA1: 3 } }];
  await AsyncStorage.setItem(pendingKey("https://demo.danitex.org", 41, 7, 2), JSON.stringify(left));
  me = 52;
  const other = await render(wrap());
  expect(await screen.findByTestId("student-name")).toHaveTextContent("Okafor Adaeze");
  expect(screen.queryByText(/typed earlier on this phone/)).toBeNull();
  await new Promise((r) => setTimeout(r, 1200));
  expect(sent.filter((x) => x.method === "PUT")).toEqual([]);
  await other.unmount();

  // The person who typed them finds them, and they are sent.
  me = 41;
  await render(wrap());
  expect(await screen.findByText(/1 mark typed earlier on this phone is being sent/)).toBeTruthy();
  await waitFor(() => expect(sent.find((x) => x.method === "PUT")?.body).toEqual({ term_id: 2, rows: left }), { timeout: 4000 });
  await waitFor(() => expect(screen.getByTestId("save-state")).toHaveTextContent("All saved"));
});
