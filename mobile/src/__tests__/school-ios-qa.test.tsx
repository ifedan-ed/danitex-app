// The School app's cloud iOS test of 2026-11-20, the smaller faults: screens
// drawn afresh when the text size changes, Home's tiles one a row at the
// largest sizes, the register tile opening the register (Scores scrolled to
// the form classes for several), asking before Back throws typed words
// away, a notice's title going on to its body, and "Next term begins"
// rather than the current term "beginning" on the next term's first day.
import { useEffect } from "react";
import { Alert, Dimensions, Text } from "react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { NoticeNew, Notices } from "@/features/school/Notices";
import { RemarksScreen } from "@/features/school/RemarksScreen";
import { Scores } from "@/features/school/Scores";
import { isChanged } from "@/features/school/remarks";
import { FontScaleRemount, oneColumnAt } from "@/lib/fontScale";

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => true };
const mockNav = { dispatch: jest.fn() };
let mockParams: Record<string, string> = {};
// What usePreventRemove was last told: whether to hold the screen, and
// what to do when it is held.
const mockHold: { on: boolean; then: ((e: { data: { action: unknown } }) => void) | null } = { on: false, then: null };
jest.mock("expo-router", () => ({
  get router() { return mockRouter; },
  useNavigation: () => mockNav,
  useLocalSearchParams: () => mockParams,
}));
jest.mock("expo-router/react-navigation", () => ({
  usePreventRemove: (on: boolean, then: (e: { data: { action: unknown } }) => void) => { mockHold.on = on; mockHold.then = then; },
}));
let mockOffice = true;
jest.mock("@/lib/roles", () => ({
  useSchoolRoles: () => ({ ready: true, office: mockOffice, teaches: !mockOffice, held: { office: mockOffice }, view: mockOffice ? "office" : "staff" }),
}));

const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body), headers: { get: () => null } }) as unknown as Response;

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, bottom: 34, left: 0, right: 0 } };
let clients: QueryClient[] = [];
const wrap = (el: React.ReactElement) => {
  const c = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(c);
  return <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={c}><ToastHost>{el}</ToastHost></QueryClientProvider></SafeAreaProvider>;
};

beforeEach(() => {
  mockOffice = true;
  mockParams = {};
  mockHold.on = false; mockHold.then = null;
  jest.clearAllMocks();
  configure({ origin: "https://demo.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = String(url).replace("https://demo.danitex.org/api/v1", "");
    if (u.startsWith("/school/announcements")) {
      return reply({ announcements: [], resumption: { term: "Second Term", session: "2026/2027", resumes_on: "2027-01-18" } });
    }
    if (u === "/schools/sessions") return reply([{ id: 3, name: "2026/2027", starts_on: "2026-09-01", ends_on: "2027-07-31", is_current: true }]);
    if (u.startsWith("/schools/sessions/3/terms")) return reply([{ id: 5, number: 2, name: "Second Term", starts_on: "2026-10-05", ends_on: "2027-01-01", is_current: true }]);
    if (u.startsWith("/schools/my-classes")) {
      const subjects = Array.from({ length: 15 }, (_, i) => ({ id: 100 + i, arm_id: 1, level_name: "JSS2", arm_name: "A", subject_name: `Subject ${i}`, progress: null }));
      return reply({ subjects, sheets: [], form_arms: [{ id: 1, name: "A", level_name: "JSS2" }, { id: 2, name: "B", level_name: "JSS2" }] });
    }
    if (u.startsWith("/results/remarks")) return reply({ status: "draft", students: [{ student_id: 1, name: "Okafor Ada", first_name: "Ada", teacher_remark: "", principal_remark: "" }, { student_id: 2, name: "Bello Musa", teacher_remark: "", principal_remark: "" }] });
    if (u.startsWith("/results/ratings")) return reply({ domains: [], scale: [], students: [] });
    if (u.startsWith("/results/comments")) return reply({ teacher: ["{name} did well.", "Work harder."], principal: [], starter_teacher: [], starter_principal: [] });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});
afterEach(() => { for (const c of clients) c.clear(); clients = []; });

describe("text size", () => {
  test("a change of text size mounts what is on screen again, once", async () => {
    let mounts = 0;
    function Probe() { useEffect(() => { mounts++; }, []); return <Text>Attendance</Text>; }
    const window = Dimensions.get("window");
    await render(<FontScaleRemount><Probe /></FontScaleRemount>);
    expect(mounts).toBe(1);
    await act(async () => { Dimensions.set({ window: { ...window, fontScale: 2.2 }, screen: Dimensions.get("screen") }); });
    expect(mounts).toBe(2);
    await act(async () => { Dimensions.set({ window: { ...window, fontScale: 2.2 }, screen: Dimensions.get("screen") }); });
    expect(mounts).toBe(2);
    await act(async () => { Dimensions.set({ window, screen: Dimensions.get("screen") }); });
  });

  test("Home's tiles go one a row from the extra extra extra large size", () => {
    expect(oneColumnAt(1)).toBe(false);
    expect(oneColumnAt(1.235)).toBe(false);
    expect(oneColumnAt(1.353)).toBe(true);
    expect(oneColumnAt(3.571)).toBe(true);
  });
});

describe("leaving with words typed", () => {
  test("Post a notice asks before Back throws the words away, and the title's Return goes to the body", async () => {
    await render(wrap(<NoticeNew />));
    expect(mockHold.on).toBe(false);
    const title = screen.getByTestId("notice-title");
    expect(title).toHaveProp("returnKeyType", "next");
    await fireEvent.changeText(title, "PTA meeting");
    expect(mockHold.on).toBe(true);
    const ask = jest.spyOn(Alert, "alert");
    await act(async () => mockHold.then!({ data: { action: { type: "GO_BACK" } } }));
    expect(ask).toHaveBeenCalledWith("Discard what you typed?", undefined, expect.any(Array));
    const buttons = ask.mock.calls[0][2]!;
    // Keep editing stays; Discard goes back.
    expect(mockNav.dispatch).not.toHaveBeenCalled();
    await act(async () => buttons.find((b) => b.text === "Discard")!.onPress!());
    expect(mockNav.dispatch).toHaveBeenCalledWith({ type: "GO_BACK" });
    ask.mockRestore();
  });

  test("a remark typed and not saved holds the screen; moving to the next student asks too", async () => {
    await render(wrap(<RemarksScreen armId={1} termId={5} name="JSS2 A" />));
    const box = await screen.findByLabelText("Form teacher's remark");
    expect(mockHold.on).toBe(false);
    await fireEvent.changeText(box, "A steady term.");
    expect(mockHold.on).toBe(true);
    const ask = jest.spyOn(Alert, "alert");
    await fireEvent.press(screen.getByLabelText("Next student"));
    expect(ask).toHaveBeenCalled();
    expect(screen.getByText("Okafor Ada")).toBeTruthy();
    ask.mockRestore();
  });

  test("a ready-made comment goes into the box with the child's name, and may be edited", async () => {
    await render(wrap(<RemarksScreen armId={1} termId={5} name="JSS2 A" />));
    await fireEvent.press(await screen.findByLabelText("Ready-made comments for the form teacher's remark"));
    await fireEvent.press(await screen.findByText("Ada did well."));
    expect(screen.getByLabelText("Form teacher's remark")).toHaveProp("value", "Ada did well.");
    expect(mockHold.on).toBe(true);
    await fireEvent.press(screen.getByLabelText("Ready-made comments for the principal's remark"));
    expect(await screen.findByText(/Your school has none yet/)).toBeTruthy();
  });

  test("a remark changes only when a save would send something", () => {
    const d = { teacher: "Good", principal: "", ratings: { Affective: { Punctuality: 3 } } };
    expect(isChanged(d, { ...d, teacher: " Good " }, false)).toBe(false);
    expect(isChanged(d, { ...d, teacher: "Better" }, false)).toBe(true);
    expect(isChanged(d, { ...d, ratings: { Affective: { Punctuality: 4 } } }, false)).toBe(true);
    // The principal's remark is not the form teacher's to change.
    expect(isChanged(d, { ...d, principal: "x" }, false)).toBe(false);
  });
});

test("the notices say when the next term begins, not that the current one does", async () => {
  await render(wrap(<Notices />));
  expect(await screen.findByText("Next term begins 18 Jan 2027.")).toBeTruthy();
  expect(screen.queryByText(/Second Term, 2026\/2027, begins/)).toBeNull();
});

test("Scores opened from the register tile scrolls to the form classes, under every subject", async () => {
  mockOffice = false;
  mockParams = { show: "forms" };
  await render(wrap(<Scores />));
  const forms = await screen.findByTestId("form-classes");
  const scroller = screen.getByTestId("scores");
  // The list's scroller, once the form classes are laid out below the subjects.
  const scrollTo = jest.fn();
  const { ScrollView } = jest.requireActual("react-native");
  const spy = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(scrollTo);
  await act(async () => { fireEvent(forms, "layout", { nativeEvent: { layout: { x: 0, y: 900, width: 390, height: 300 } } }); });
  expect(scroller).toBeTruthy();
  expect(scrollTo).toHaveBeenCalledWith({ y: 892, animated: false });
  expect(mockRouter.setParams).toHaveBeenCalledWith({ show: undefined });
  spy.mockRestore();
});
