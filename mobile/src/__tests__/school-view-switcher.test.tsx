// The School app's view switcher, the website's copy (docs/mobile-apps.md,
// "Several roles: the view switcher"): the person's views listed with the
// website's names and order, the default, the choice remembered (by the API,
// in the phone's cached my-roles), and Home, the tabs, More and the screens
// following it; one view shows no switcher and nothing changes.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { tabsFor, tilesFor } from "@/features/school/dashboard";
import { SchoolHome } from "@/features/school/Home";
import { threadsInView } from "@/features/school/Messages";
import { SchoolMore } from "@/features/school/More";
import { viewSub } from "@/features/school/ViewSwitcher";
import { chosenView, inView, ROLES_KEY, schoolRolesFrom, viewLabel, viewsFor } from "@/lib/roles";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
// useFocusEffect as a plain effect: the screen is in front while mounted.
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useFocusEffect: (cb: () => void | (() => void)) => jest.requireActual<typeof import("react")>("react").useEffect(cb, [cb]) }));
jest.mock("@/lib/session", () => ({
  useSession: () => ({ school: { name: "Kings College", address: "kings.danitex.org", motto: "" }, demo: false, signOut: jest.fn(), chooseSchool: jest.fn() }),
}));

const slow = { timeout: 8000 };
type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let myRoles: { roles: string[]; platform_admin: boolean; view: string; views: string[] };
let viewStatus: number;
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

beforeEach(() => {
  sent = [];
  viewStatus = 200;
  myRoles = { roles: ["admin", "parent"], platform_admin: false, view: "", views: ["office", "parent"] };
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    sent.push({ url: u, method, body });
    if (u.endsWith("/school/my-roles")) return reply(myRoles);
    if (u.endsWith("/school/my-view")) {
      if (viewStatus !== 200) return reply({ title: "Unprocessable", detail: "You have no parent role in this school", status: viewStatus }, viewStatus);
      myRoles = { ...myRoles, view: body.view };
      return reply({ view: body.view });
    }
    if (u.endsWith("/auth/me")) return reply({ name: "Mrs Ada Obi" });
    if (u.endsWith("/school")) return reply({ name: "Kings College", slug: "kings" });
    if (u.endsWith("/webmail")) return reply({ enabled: false });
    if (u.endsWith("/schools/sessions")) return reply([]);
    if (u.endsWith("/school/announcements")) return reply({ announcements: [] });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
  (router.navigate as jest.Mock).mockClear();
});

function wrap(ui: React.ReactElement, qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  // Inside a SafeAreaProvider, as in the app (Home reads the status bar's height).
  return { qc, ui: <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } }}><QueryClientProvider client={qc}><ToastHost>{ui}</ToastHost></QueryClientProvider></SafeAreaProvider> };
}

test("the views, their names and order are the website's; the default is the first", () => {
  // A proprietor who teaches, keeps the gate and has a child at the school.
  const all = ["student", "parent", "gateman", "teacher", "admin"];
  expect(viewsFor(all)).toEqual(["office", "staff", "parent", "student"]);
  expect(viewsFor(["bursar"])).toEqual(["office"]);
  expect(viewsFor(["parent"], true)).toEqual(["office", "parent"]);
  expect(viewLabel("office", ["admin"])).toBe("Principal");
  expect(viewLabel("office", ["bursar"])).toBe("Office");
  expect(viewLabel("office", [], true)).toBe("Principal");
  expect(["staff", "parent", "student"].map((v) => viewLabel(v as never, all))).toEqual(["Staff", "Parent", "Student"]);
  expect(chosenView(["office", "parent"], "")).toBe("office");
  expect(chosenView(["office", "parent"], "parent")).toBe("parent");
  // A view no longer held (the parent link removed) is ignored.
  expect(chosenView(["office"], "parent")).toBe("office");
  expect(chosenView([], "parent")).toBeUndefined();
  // A view sees only its own roles; the platform admin is the office's alone.
  expect(inView(["admin", "parent"], false, "parent")).toMatchObject({ office: false, parent: true });
  expect(inView(["parent"], true, "parent").office).toBe(false);
  expect(inView(["parent"], true, "office").office).toBe(true);
  // Under each name, the person's own roles in it.
  expect(viewSub("staff", ["teacher", "gateman", "parent"])).toBe("Teacher, Gateman");
});

test("what a view shows: tiles, tabs and messages, while held keeps every role", () => {
  const office = schoolRolesFrom({ roles: ["admin", "parent"], platform_admin: false, view: "" }, true);
  expect(office.view).toBe("office");
  expect(office.viewName).toBe("Principal");
  expect(office.names).toEqual({ office: "Principal", parent: "Parent" });
  expect(tilesFor(office).map((t) => t.key)).toEqual(["scores", "register", "post", "messages", "school-library", "leave"]);
  expect(tabsFor(office).map((t) => t.name)).toEqual(["index", "scores", "notices", "more"]);
  const parent = schoolRolesFrom({ roles: ["admin", "parent"], platform_admin: false, view: "parent" }, true);
  expect(tilesFor(parent).map((t) => t.key)).toEqual(["fees", "results", "timetable", "messages", "assignments", "leave"]);
  expect(tabsFor(parent).map((t) => t.name)).toEqual(["index", "results", "notices", "more"]);
  // What the person may do is every role's, in any view.
  expect(parent.held.office).toBe(true);
  // A teacher who is a parent: Staff's tabs, then Parent's.
  const teacher = schoolRolesFrom({ roles: ["teacher", "parent"], platform_admin: false, view: "staff" }, true);
  expect(tabsFor(teacher).map((t) => t.name)).toEqual(["index", "scores", "notices", "more"]);
  expect(tilesFor(teacher).map((t) => t.key)).not.toContain("fees");
  // Messages: a parent's view is their children's threads and writing to
  // the form teacher; the office's every thread, no writing.
  const data = {
    threads: [{ student_id: 1, student: "Chidi Obi" }, { student_id: 2, student: "Bayo Ade" }],
    can_write_about: [{ student_id: 1, student: "Chidi Obi" }, { student_id: 3, student: "Uche Obi" }],
  } as never;
  expect(threadsInView(data, true)).toMatchObject({ threads: [{ student_id: 1 }], fresh: [{ student_id: 3 }] });
  expect(threadsInView(data, false).threads).toHaveLength(2);
  expect(threadsInView(data, false).fresh).toEqual([]);
});

test("Home: the switcher lists the views, and switching to Parent shows Parent's Home and is remembered", async () => {
  const { qc, ui } = wrap(<SchoolHome />);
  await render(ui);
  await waitFor(() => expect(screen.getByTestId("tile-post")).toBeTruthy(), slow);
  expect(screen.getByLabelText("Viewing as: Principal. Change view")).toBeTruthy();
  expect(screen.queryByTestId("tile-fees")).toBeNull();
  await fireEvent.press(screen.getByTestId("view-switch"));
  await waitFor(() => expect(screen.getByTestId("view-parent")).toBeTruthy(), slow);
  expect(screen.getByTestId("view-office")).toBeTruthy();
  expect(screen.getByText("Your children")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("view-parent"));
  await waitFor(() => expect(screen.getByTestId("tile-fees")).toBeTruthy(), slow);
  expect(screen.queryByTestId("tile-post")).toBeNull();
  expect(router.navigate).toHaveBeenCalledWith("/");
  await waitFor(() => expect(sent.some((x) => x.method === "PUT" && x.url.endsWith("/api/v1/school/my-view"))).toBe(true), slow);
  expect(sent.find((x) => x.method === "PUT")?.body).toEqual({ view: "parent" });
  // The phone's cached my-roles (kept per person and school) says Parent.
  expect((qc.getQueryData(ROLES_KEY) as { view: string }).view).toBe("parent");
}, 20000);

test("a view chosen before (on the website or this phone) opens Home in it", async () => {
  myRoles.view = "parent";
  await render(wrap(<SchoolHome />).ui);
  await waitFor(() => expect(screen.getByTestId("tile-fees")).toBeTruthy(), slow);
  expect(screen.getByLabelText("Viewing as: Parent. Change view")).toBeTruthy();
  expect(screen.queryByTestId("tile-post")).toBeNull();
});

test("a switch the API refuses goes back, and says why", async () => {
  viewStatus = 422;
  const { qc, ui } = wrap(<SchoolHome />);
  await render(ui);
  await waitFor(() => expect(screen.getByTestId("view-switch")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByTestId("view-switch"));
  await waitFor(() => expect(screen.getByTestId("view-parent")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByTestId("view-parent"));
  await waitFor(() => expect(screen.getByText(/The view was not changed/)).toBeTruthy(), slow);
  expect(screen.getByTestId("tile-post")).toBeTruthy();
  expect((qc.getQueryData(ROLES_KEY) as { view: string }).view).toBe("");
}, 20000);

test("More: Viewing as at the top, and its rows follow the view", async () => {
  await render(wrap(<SchoolMore />).ui);
  await waitFor(() => expect(screen.getByTestId("view-rows")).toBeTruthy(), slow);
  expect(screen.getByTestId("more-post")).toBeTruthy();
  expect(screen.queryByTestId("more-fees")).toBeNull();
  await fireEvent.press(screen.getByTestId("view-parent"));
  await waitFor(() => expect(screen.getByTestId("more-fees")).toBeTruthy(), slow);
  expect(screen.queryByTestId("more-post")).toBeNull();
  expect(router.navigate).toHaveBeenCalledWith("/");
}, 20000);

test("one view: no switcher on Home or in More, and the same tiles as before", async () => {
  myRoles = { roles: ["teacher", "house_master"], platform_admin: false, view: "", views: ["staff"] };
  await render(wrap(<SchoolHome />).ui);
  await waitFor(() => expect(screen.getByTestId("tile-scores")).toBeTruthy(), slow);
  expect(screen.getByTestId("tile-rollcall")).toBeTruthy();
  expect(screen.queryByTestId("view-switch")).toBeNull();
  await screen.unmount();
  await render(wrap(<SchoolMore />).ui);
  await waitFor(() => expect(screen.getByTestId("more-rollcall")).toBeTruthy(), slow);
  expect(screen.queryByTestId("view-rows")).toBeNull();
  expect(screen.queryByText("Viewing as")).toBeNull();
}, 20000);

test("a teacher who looks after a house is its house master", () => {
  const head = schoolRolesFrom({ roles: ["teacher"], platform_admin: false, view: "", keeps_house: true }, true);
  expect(head.houseMaster).toBe(true);
  expect(head.views).toEqual(["staff"]);
  expect(tilesFor(head).map((t) => t.key)).toContain("leave");
  const plain = schoolRolesFrom({ roles: ["teacher"], platform_admin: false, view: "", keeps_house: false }, true);
  expect(plain.houseMaster).toBe(false);
});
