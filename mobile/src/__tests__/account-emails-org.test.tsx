// The account against a stand-in API: the danitex ID copies; every email
// is listed with who added it; the schools asking and the records show
// (features/shared/MySchools.tsx); and an organisation's page lists its
// programmes, each opening its own page.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";

import Account from "@/app/(app)/account";
import Emails from "@/app/(app)/account/emails";
import OrganisationPage from "@/app/(app)/scholarships/[org]";
import { configure } from "@/api/client";
import { SessionProvider } from "@/lib/session";
import { addedByWords, ownEmails } from "@/features/shared/account";
import { orgProgrammeLine } from "@/features/scholarships/rules";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({ org: "acme" }) }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(async () => ({})) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}), appRouteFor: () => "/results" }));

type Sent = { url: string; method: string };
let sent: Sent[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => (body === undefined ? "" : JSON.stringify(body)) }) as Response;

const overview = { email: "ada@example.com", email_code: true, email_verified: true, has_mailbox: true, passkeys: [], passkeys_here: true, password: true,
  password_min_length: 6, phone: "", phone_codes: false, recent_sign_in: false, recovery_codes: false, sms_code: false, totp: false, two_step_forced: false };
const email = (e: string, main: boolean, added_by = "", vouched = false, used = false) => ({ email: e, main, added_by, vouched, used, added_at: "2026-01-01T00:00:00Z" });
const request = { id: 7, school: "Kings College", address: "kings.danitex.org", role: "student", student: "Ada Obi", requested_by: "Mrs Bello", requested_at: new Date().toISOString() };
const mine = (requests: unknown[]) => ({
  account: { id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-7K3M-9QPA",
    emails: [email("old@school.ng", false, "Kings College", true, true), email("ada@example.com", true), email("p1@nomail.danitex.org", false)] },
  schools: [{ school_id: 2, name: "Queens School", address: "queens.danitex.org", roles: ["student"] }],
  children: [],
  records: [{ school_id: 2, school: "Queens School", address: "queens.danitex.org", admission_no: "Q/2024/11", status: "graduated", since: "2024-09-01T00:00:00Z" }],
  requests,
  staff_requests: [],
});
let waiting: unknown[];

beforeEach(() => {
  sent = [];
  waiting = [request];
  (router.push as jest.Mock).mockClear();
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    sent.push({ url: u, method });
    if (u.endsWith("/auth/me")) return reply({ id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-7K3M-9QPA" });
    if (u.endsWith("/auth/me/teacher-offer")) return reply({ offer: null });
    if (u.endsWith("/auth/me/signin")) return reply(overview);
    if (u.endsWith("/auth/me/schools")) return reply(mine(waiting));
    if (u.endsWith("/auth/me/link-requests/7/accept") && method === "POST") { waiting = []; return reply(mine([])); }
    if (u.endsWith("/auth/me/link-requests/7") && method === "DELETE") { waiting = []; return reply(undefined, 204); }
    if (u.endsWith("/s/acme")) return reply({ organisation: { slug: "acme", name: "Acme Foundation", tagline: "For bright minds", logo_url: "", primary_colour: "", secondary_colour: "", website: "" },
      programmes: [{ slug: "stem-2027", name: "STEM 2027", status: "open", registration_closes_at: null, winners_published: false },
        { slug: "arts-2026", name: "Arts 2026", status: "closed", registration_closes_at: null, winners_published: true }] });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

function wrap(ui: React.ReactElement) {
  configure({ origin: "https://app.danitex.org", tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SessionProvider>{ui}</SessionProvider></QueryClientProvider>;
}

test("the account copies the ID, counts the emails, and lists the schools asking and the records", async () => {
  await render(wrap(<Account />));
  await fireEvent.press(await screen.findByTestId("account-copy-id", {}, slow));
  await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith("DX-7K3M-9QPA"), slow);
  // Two real emails (the stand-in address is not one): "Emails", with the other counted.
  expect(await screen.findByText("ada@example.com and 1 more", {}, slow)).toBeTruthy();
  // The schools part is MySchools (prep-parity-screens.test.tsx holds its answers).
  expect(await screen.findByText("Kings College", { exact: false }, slow)).toBeTruthy();
  expect(screen.getByText("Q/2024/11", { exact: false })).toBeTruthy();
});

test("every email is listed, the main one first, with who added it", async () => {
  await render(wrap(<Emails />));
  expect(await screen.findByText("ada@example.com", {}, slow)).toBeTruthy();
  expect(screen.getByText("Main")).toBeTruthy();
  expect(screen.getByText("Added by Kings College; signed in with it")).toBeTruthy();
  expect(screen.queryByText("p1@nomail.danitex.org")).toBeNull();
});

test("an organisation's page lists its programmes", async () => {
  await render(wrap(<OrganisationPage />));
  expect(await screen.findByText("For bright minds", {}, slow)).toBeTruthy();
  expect(screen.getByText("Registering now")).toBeTruthy();
  expect(screen.getByText("Registration closed · winners announced")).toBeTruthy();
  await fireEvent.press(screen.getByText("STEM 2027"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/scholarships/acme/stem-2027"), slow);
});

test("the emails' words and order, and an organisation's programme line", () => {
  expect(addedByWords({ added_by: "", vouched: false, used: false })).toBe("Added by you");
  expect(addedByWords({ added_by: "Kings", vouched: true, used: false })).toMatch(/not signed in with yet/);
  expect(ownEmails([email("b@x.ng", false), email("a@x.ng", true)]).map((e) => e.email)).toEqual(["a@x.ng", "b@x.ng"]);
  const closed = new Date("2026-01-01T00:00:00Z").toISOString();
  expect(orgProgrammeLine({ status: "open", registration_closes_at: closed, winners_published: false }, new Date("2026-02-01"))).toBe("Registration closed");
});
