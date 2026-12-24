// The hostel's leave in the School app, carried through (the owner,
// 2026-11-21: "I don't see how a student is marked as returned"): the gate
// and the office record a student gone and back from the leave list, the
// gate's record says whose leave it moved, a parent withdraws what they
// asked, and a day school (boarding off) sees none of the boarding side.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import { ToastHost } from "@/components/ui";
import { tilesFor, websiteSub } from "@/features/school/dashboard";
import { Gate, RollCall } from "@/features/school/Gate";
import { gateTimes, Leave } from "@/features/school/Leave";
import { rolesFrom, ROLES_KEY } from "@/lib/roles";

jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), VARIANT: "school" }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let roles: string[];
let boarding: boolean;
let leave: Record<string, unknown>;
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) }) as Response;

const signed = {
  id: 5, student_id: 7, student: "Okafor Ada", admission_no: "KC/001", house: "Blue House", house_id: 1, reason: "A wedding",
  leaving_on: "2026-11-21", returning_on: "2026-11-23", status: "signed", approved_by: "Mr Bello", signed_by: "Mrs Obi",
  left_at: null, back_at: null, note: "", asked_at: "2026-11-20T09:00:00Z", asked_by: "Mr Nwosu", asked_as: "parent",
  by_staff: false, asked_by_you: false, can: ["out", "refuse"], late: false,
};

beforeEach(() => {
  sent = [];
  roles = ["gateman"];
  boarding = true;
  leave = { ...signed };
  configure({ origin: "https://kings.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {}, boarding });
    if (u.endsWith("/school/messages")) return reply({ can_write_about: [], threads: [] });
    if (u.endsWith("/school/my-roles")) return reply({ roles, platform_admin: false, view: "", views: [] });
    if (method === "POST" && u.endsWith("/school/exeats/5/out")) {
      leave = { ...leave, status: "out", left_at: "2026-11-21T15:05:00Z", can: ["back"] };
      return reply(leave);
    }
    if (method === "POST" && u.endsWith("/school/exeats/5/back")) {
      leave = { ...leave, status: "returned", back_at: "2026-11-23T10:00:00Z", can: [] };
      return reply(leave);
    }
    if (method === "POST" && u.endsWith("/school/exeats/mine/5/withdraw")) return reply({ ...leave, status: "cancelled" });
    if (u.includes("/school/exeats/mine")) return reply([leave]);
    if (u.includes("/school/exeats")) return reply([leave]);
    if (method === "POST" && u.endsWith("/school/gate")) return reply({ on: "2026-11-21", in: 0, out: 2, records: [], left: ["Okafor Ada"], no_leave: ["Adeyemi Bayo"] }, 201);
    if (u.endsWith("/school/gate")) return reply({ on: "2026-11-21", in: 0, out: 0, records: [] });
    if (u.includes("/school/gate/roster")) {
      return reply([{ id: 7, admission_no: "KC/001", name: "Okafor Ada", boarder: true, leave_today: true },
        { id: 8, admission_no: "KC/002", name: "Adeyemi Bayo", boarder: true, leave_today: false },
        { id: 9, admission_no: "KC/003", name: "Eze Chidi", boarder: false, leave_today: false }]);
    }
    if (u.endsWith("/schools/arms")) return reply([{ id: 3, name: "A", level_name: "JSS1" }]);
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastHost>{ui}</ToastHost></QueryClientProvider>;
}

test("the gate records a student gone and back from the leave list", async () => {
  await render(wrap(<Leave />));
  await waitFor(() => expect(screen.getByTestId("leave-out-5")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByTestId("leave-out-5"));
  await waitFor(() => expect(screen.getByTestId("leave-back-5")).toBeTruthy(), slow);
  expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/school/exeats/5/out"))).toBe(true);
  expect(screen.getByText(/^Out 21 Nov/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("leave-back-5"));
  await waitFor(() => expect(screen.getByText("Back")).toBeTruthy(), slow);
  expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/school/exeats/5/back"))).toBe(true);
  expect(screen.queryByTestId("leave-back-5")).toBeNull();
});

test("late leave is flagged, and the times read out and back", async () => {
  leave = { ...signed, status: "out", left_at: "2026-11-21T15:05:00Z", can: ["back"], late: true };
  await render(wrap(<Leave />));
  await waitFor(() => expect(screen.getByText("Late")).toBeTruthy(), slow);
  expect(gateTimes({ left_at: "2026-11-21T15:05:00Z", back_at: null })).toBe("Out 21 Nov, 4:05 pm");
  expect(gateTimes({ left_at: null, back_at: null })).toBe("");
});

test("a parent withdraws leave they asked while it is only asked for", async () => {
  roles = ["parent"];
  leave = { ...signed, status: "requested", asked_by_you: true, can: [] };
  await render(wrap(<Leave />));
  await waitFor(() => expect(screen.getByTestId("leave-withdraw-5")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByTestId("leave-withdraw-5"));
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url.endsWith("/school/exeats/mine/5/withdraw"))).toBe(true), slow);
});

test("the gate's record says whose leave it took and who went with none", async () => {
  await render(wrap(<Gate />));
  await waitFor(() => expect(screen.getByText("JSS1 A")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByText("Going out"));
  await fireEvent.press(screen.getByText("JSS1 A"));
  await waitFor(() => expect(screen.getByText("Leave today")).toBeTruthy(), slow);
  // Bayo boards with no leave; Chidi, a day student, is not marked.
  expect(screen.getAllByText("No leave")).toHaveLength(1);
  await fireEvent.press(screen.getByText("Okafor Ada"));
  await fireEvent.press(screen.getByText("Adeyemi Bayo"));
  await waitFor(() => expect(screen.getByText("Record 2 out")).toBeTruthy(), slow);
  await fireEvent.press(screen.getByText("Record 2 out"));
  await waitFor(() => expect(screen.getByText(/On leave: Okafor Ada.*No leave: Adeyemi Bayo/)).toBeTruthy(), slow);
});

test("a day school sees no leave, roll call or On leave at the gate", async () => {
  boarding = false;
  await render(wrap(<Gate />));
  await waitFor(() => expect(screen.getByText("In today")).toBeTruthy(), slow);
  await waitFor(() => expect(screen.queryByText("On leave")).toBeNull(), slow);
  expect(sent.some((s) => s.url.includes("/school/exeats"))).toBe(false);
});

test("a day school's leave and roll call screens say boarding is off", async () => {
  boarding = false;
  await render(wrap(<Leave />));
  await waitFor(() => expect(screen.getByText("Boarding is off")).toBeTruthy(), slow);
  await screen.unmount();
  await render(wrap(<RollCall />));
  await waitFor(() => expect(screen.getByText("Boarding is off")).toBeTruthy(), slow);
  expect(sent.some((s) => s.url.includes("/school/houses") || s.url.includes("/school/exeats"))).toBe(false);
});

test("Home's tiles leave out roll call and leave for a day school", () => {
  const keys = (r: string[], b: boolean) => tilesFor(rolesFrom(r), { boarding: b }).map((t) => t.key);
  expect(keys(["house_master"], true)).toEqual(expect.arrayContaining(["rollcall", "leave"]));
  expect(keys(["house_master"], false)).not.toEqual(expect.arrayContaining(["rollcall"]));
  expect(keys(["gateman"], false)).not.toContain("leave");
  expect(keys(["parent"], false)).not.toContain("leave");
  expect(keys(["student"], true)).toContain("leave");
  expect(websiteSub(rolesFrom(["gateman"]), false)).toBe("Houses and the gate");
  void ROLES_KEY;
});
