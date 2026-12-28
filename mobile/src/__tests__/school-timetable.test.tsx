// The weekly timetable in the School app (docs/timetable.md): a day at a
// time from today, the day's own times, a parent's child by child, and a
// teacher's own week by class.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { Timetable } from "@/features/school/Timetable";
import { appRouteForLink } from "@/lib/links";
import { ROLES_KEY } from "@/lib/roles";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
let asked: string[];
let table: Record<string, unknown>;
const reply = (body: unknown) => ({ status: 200, ok: true, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const lesson = (day: number, period_id: number, subject: string, more = {}) =>
  ({ day, period_id, class_subject_id: day * 100 + period_id, arm_id: 4, class: "JSS1 A", subject, code: "X", teacher: "Mr Obi", room: "", ...more });
const week = { days: [1, 2, 5], periods: [
  { id: 1, name: "First", break: false, starts: "08:00", ends: "08:40", other: [{ day: 5, held: true, starts: "08:30", ends: "09:00" }] },
  { id: 2, name: "Short break", break: true, starts: "08:40", ends: "09:00", other: [{ day: 5, held: false, starts: "", ends: "" }] },
  { id: 3, name: "Second", break: false, starts: "09:00", ends: "09:40", other: [] },
] };

beforeEach(() => {
  asked = [];
  table = { session: "2026/2027", today: 1, week, show: "class-4", choices: [{ key: "class-4", kind: "class", name: "JSS1 A" }],
    lessons: [lesson(1, 1, "Mathematics", { room: "Hall" }), lesson(1, 3, "English", { teacher: "" }), lesson(5, 1, "Biology")] };
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    const u = new URL(String(url));
    asked.push(u.pathname + u.search);
    if (u.pathname === "/api/v1/school/timetable") return reply({ ...table, show: u.searchParams.get("show") ?? table.show });
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

function show(role: string, view: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
  client.setQueryData(ROLES_KEY, { roles: [role], platform_admin: false, view, views: [view] });
  return render(<QueryClientProvider client={client}><Timetable /></QueryClientProvider>);
}

test("a student sees today's lessons, then another day at its own times", async () => {
  await show("student", "student");
  expect(await screen.findByText("Today, Monday", {}, slow)).toBeTruthy();
  expect(screen.getByText("Mathematics")).toBeTruthy();
  expect(screen.getByText("Mr Obi · Hall")).toBeTruthy();
  expect(screen.getByText("Short break")).toBeTruthy();
  expect(screen.queryByText("Biology")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Fri" }));
  expect(await screen.findByText("Biology", {}, slow)).toBeTruthy();
  expect(screen.getByText("08:30")).toBeTruthy();
  // Not held on Friday: left out; held with nothing in it: said.
  expect(screen.queryByText("Short break")).toBeNull();
  expect(screen.getByText("Second: no lesson")).toBeTruthy();
});

test("a parent chooses the child", async () => {
  table = { ...table, show: "child-1", choices: [{ key: "child-1", kind: "child", name: "Eze Ada (JSS1 A)" }, { key: "child-2", kind: "child", name: "Eze Obi (JSS2 B)" }] };
  await show("parent", "parent");
  await fireEvent.press(await screen.findByRole("button", { name: "Eze Obi (JSS2 B)" }, slow));
  await waitFor(() => expect(asked.at(-1)).toMatch(/view=parent&show=child-2/), slow);
});

test("a teacher's own week names the class", async () => {
  table = { ...table, show: "mine", choices: [{ key: "mine", kind: "mine", name: "My lessons" }] };
  await show("teacher", "staff");
  expect(await screen.findByText("JSS1 A · Hall", {}, slow)).toBeTruthy();
  expect(screen.queryByText(/Mr Obi/)).toBeNull();
});

test("nothing yet is said, and a link to the page opens the screen", async () => {
  table = { ...table, lessons: [] };
  await show("student", "student");
  expect(await screen.findByText("No lessons yet", {}, slow)).toBeTruthy();
  expect(appRouteForLink("/timetable", "https://kings.danitex.org", "school")).toEqual({ kind: "app", route: "/school/timetable" });
});
