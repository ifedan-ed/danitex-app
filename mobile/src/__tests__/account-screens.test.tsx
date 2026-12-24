// The shared account screens against a stand-in API: the account shows how
// this person signs in and opens the app's own screen for each change
// (never the website); the Inbox lists notices and marks one read when it is opened.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";

import Account from "@/app/(app)/account";
import Inbox from "@/app/(app)/inbox";
import { configure } from "@/api/client";
import { SessionProvider } from "@/lib/session";
import { securityLines, sortSessions } from "@/features/shared/account";
import { VARIANT } from "@/lib/config";

// Generous waits: the suite runs beside other work on a shared machine, and
// the default second has run out there.
const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(async () => ({})) }));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}), appRouteFor: () => "/results" }));

type Sent = { url: string; method: string };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => (body === undefined ? "" : JSON.stringify(body)) }) as Response;

const overview = { email: "ada@example.com", email_code: true, email_verified: true, has_mailbox: true, passkeys: [{ id: "p1", name: "iPhone", state: "active" }],
  passkeys_here: true, password: true, password_min_length: 6, phone: "", phone_codes: false, recent_sign_in: false, recovery_codes: false, sms_code: false, totp: false, two_step_forced: false };

beforeEach(() => {
  sent = [];
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, method: init?.method ?? "GET" });
    if (u.endsWith("/auth/me")) return reply({ id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234" });
    if (u.endsWith("/auth/me/teacher-offer")) return reply({ offer: null });
    if (u.endsWith("/auth/me/signin")) return reply(overview);
    if (u.endsWith("/auth/me/schools")) return reply({ account: { id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234", emails: [] }, schools: [], children: [], records: [], requests: [], staff_requests: [] });
    if (u.includes("/me/inbox?")) return reply({ unread: 1, more: false, notices: [
      { id: 9, kind: "results", title: "Your Second Term report card is ready.", body: "", link: "/results", created_at: new Date().toISOString() },
      { id: 8, kind: "announcement", title: "Sports day", body: "Friday", link: "/", created_at: new Date().toISOString(), read_at: new Date().toISOString() },
    ] });
    if (u.endsWith("/me/inbox/9/read")) return reply(undefined, 204);
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SessionProvider>{ui}</SessionProvider></QueryClientProvider>;
}

test("the account shows how this person signs in, and changes it in the app", async () => {
  await render(wrap(<Account />));
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  expect(await screen.findByText("Ada Obi", {}, slow)).toBeTruthy();
  expect(await screen.findByText("1 passkey", {}, slow)).toBeTruthy();
  expect(screen.getByText("Two-step on")).toBeTruthy();
  expect(screen.queryByText("Change them on the website")).toBeNull();
  await fireEvent.press(screen.getByText("Passkeys"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/account/passkeys"), slow);
  await fireEvent.press(screen.getByText("Delete my account"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/account/delete"), slow);
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});

test("the inbox lists notices and marks one read when opened", async () => {
  await render(wrap(<Inbox />));
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  const n = await screen.findByText("Your Second Term report card is ready.", {}, slow);
  expect(screen.getByText("Mark all read")).toBeTruthy();
  await fireEvent.press(n);
  await waitFor(() => expect(sent.some((s) => s.url.endsWith("/me/inbox/9/read") && s.method === "POST")).toBe(true), slow);
});

test("an empty inbox names what this app's inbox holds: no report cards in Prep", async () => {
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL) => {
    const u = String(url);
    if (u.includes("/me/inbox?")) return reply({ unread: 0, more: false, notices: [] });
    if (u.endsWith("/auth/me")) return reply({ id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234" });
    throw new Error(`unexpected ${u}`);
  });
  await render(wrap(<Inbox />));
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  expect(await screen.findByText("Nothing here yet", {}, slow)).toBeTruthy();
  // Run under both variants (npm test, npm run test:school).
  if (VARIANT === "prep") {
    expect(screen.getByText("Messages and notices from danitex show here.")).toBeTruthy();
    expect(screen.queryByText(/report card|Results/i)).toBeNull();
  } else {
    expect(screen.getByText("Results, notices, messages and work from your school show here.")).toBeTruthy();
  }
});

test("security lines and the devices' order", () => {
  const lines = securityLines(overview as never);
  expect(lines.find((l) => l.key === "password")).toMatchObject({ value: "Set", path: "/account/password" });
  expect(lines.find((l) => l.key === "totp")).toMatchObject({ value: "Off", path: "/account/authenticator" });
  const s = (family: string, current: boolean, last: string) => ({ family, current, last_used_at: last, kind: "app", label: null, started_at: last, last_ip: null }) as never;
  expect(sortSessions([s("a", false, "2026-01-01"), s("b", true, "2025-01-01"), s("c", false, "2026-02-01")]).map((x: { family: string }) => x.family)).toEqual(["b", "c", "a"]);
});
