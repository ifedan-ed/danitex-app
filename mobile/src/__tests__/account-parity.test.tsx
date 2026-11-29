// The account in the app against the website's (the 2026-11-15 parity
// check): an invitation to be a danitex teacher is answered on Account; a
// child's danitex ID is on their line; a computer's sign-in link
// (https://<address>/qr/<id>) opens the sign-in screen on that code, which
// shows the computer and signs it in only on the tap (security review
// 2026-11-16, item 1), and only for the address the phone is signed in to.
// Both apps have these (the website shows the invitation on every address),
// so the file runs in each: signed in to danitex in Prep, to a school's
// address in School, as each app's session keeps it.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import { configure } from "@/api/client";
import Account from "@/app/(app)/account";
import ApproveSignIn from "@/app/(app)/approve-signin";
import { VARIANT } from "@/lib/config";
import { appRouteForLink } from "@/lib/links";
import { SessionProvider } from "@/lib/session";
import { save } from "@/lib/storage";
import { ToastHost } from "@/components/ui";

const slow = { timeout: 8000 };
jest.setTimeout(30_000);
let mockParams: Record<string, string> = {};
const mockBack = jest.fn();
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: () => mockBack(), canGoBack: () => true }, useLocalSearchParams: () => mockParams }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(async () => ({})) }));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}), appRouteFor: () => "/" }));
jest.mock("expo-camera", () => ({ useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()], CameraView: () => null }));

type Sent = { url: string; method: string; body: unknown };
let sent: Sent[];
let offer: unknown;
// Where this app is signed in: School's session reads its school from the
// phone's store at start and talks to that address only.
const ORIGIN = VARIANT === "school" ? "https://kings.danitex.org" : "https://app.danitex.org";
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => (body === undefined ? "" : JSON.stringify(body)) }) as Response;

const overview = { email: "ada@example.com", email_code: true, email_verified: true, has_mailbox: true, passkeys: [], passkeys_here: true, password: true,
  password_min_length: 6, phone: "", phone_codes: false, recent_sign_in: false, recovery_codes: false, sms_code: false, totp: false, two_step_forced: false };

beforeEach(async () => {
  sent = [];
  await save("access", "A");
  if (VARIANT === "school") await save("school", JSON.stringify({ name: "Kings College", address: "kings.danitex.org" }));
  mockParams = {};
  offer = { offer: { invited_by: "Grace Eze", sent_at: "2026-11-14T10:00:00Z", subjects: [{ id: 1, name: "Physics" }, { id: 2, name: "Chemistry" }] } };
  configure({ origin: ORIGIN, tokens: { access: "A", refresh: "" }, save: () => {}, signedOut: () => {} });
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url).replace(`${ORIGIN}/api/v1`, "");
    const method = init?.method ?? "GET";
    sent.push({ url: u, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    if (u === "/auth/me") return reply({ id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234" });
    if (u === "/auth/me/signin") return reply(overview);
    if (u === "/auth/me/schools") {
      return reply({ account: { id: 1, name: "Ada Obi", email: "ada@example.com", danitex_id: "DX-1234", emails: [] }, schools: [], records: [], requests: [], staff_requests: [],
        children: [{ school_id: 4, student_id: 9, name: "Tobi Obi", school: "Kings College", address: "kings.danitex.org", admission_no: "KC/22/014", status: "active", danitex_id: "DX-5678" }] });
    }
    if (u === "/auth/me/teacher-offer" && method === "GET") return reply(offer);
    if (u === "/auth/me/teacher-offer/accept") { offer = { offer: null }; return reply({ offer: null }); }
    if (u === "/auth/signin/qr/details") {
      return reply({ device: "Chrome on Windows", browser: "Chrome", system: "Windows", created_at: "2026-11-16T18:02:00Z", expires_in_seconds: 100, same_network: false, place: "danitex" });
    }
    if (u === "/auth/signin/qr/approve") return reply({ status: "approved", place: "danitex" });
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
});

const wrap = (ui: React.ReactElement) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SessionProvider><ToastHost>{ui}</ToastHost></SessionProvider></QueryClientProvider>
);

test("an invitation to be a danitex teacher is accepted on Account", async () => {
  await render(wrap(<Account />));
  await screen.findByText("Be a danitex teacher?", {}, slow);
  expect(screen.getByText("Invited by Grace Eze")).toBeTruthy();
  expect(screen.getByText("Physics, Chemistry")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("teacher-accept")); });
  await waitFor(() => expect(sent.some((s) => s.method === "POST" && s.url === "/auth/me/teacher-offer/accept")).toBe(true), slow);
  await waitFor(() => expect(screen.queryByTestId("teacher-offer")).toBeNull(), slow);
});

test("a child's line carries their danitex ID", async () => {
  offer = { offer: null };
  await render(wrap(<Account />));
  await screen.findByText("Kings College · KC/22/014 · At the school · DX-5678", {}, slow);
});

test("a computer's sign-in link opens the approve screen on its code, for this address only", () => {
  const id = "abcdefghijklmnop1234";
  expect(appRouteForLink(`https://app.danitex.org/qr/${id}`, "https://app.danitex.org", "prep")).toEqual({ kind: "app", route: `/approve-signin?qr=${id}` });
  expect(appRouteForLink(`https://app.danitex.org/qr/${id}`, "https://app.danitex.org", "school")).toEqual({ kind: "app", route: `/approve-signin?qr=${id}` });
  // Another school's sign-in is not this account's to approve here.
  expect(appRouteForLink(`https://kings.danitex.org/qr/${id}`, "https://app.danitex.org", "school")).toEqual({ kind: "web", url: `https://kings.danitex.org/qr/${id}` });
  expect(appRouteForLink("https://app.danitex.org/qr/short", "https://app.danitex.org", "prep")).toEqual({ kind: "web", url: "https://app.danitex.org/qr/short" });
});

const qrSent = () => sent.filter((s) => s.url.startsWith("/auth/signin/qr/"));

test("opened with a link's code, the screen shows the computer and signs it in only on the tap", async () => {
  mockParams = { qr: "abcdefghijklmnop1234" };
  await render(wrap(<ApproveSignIn />));
  await screen.findByText("Sign in this computer?", {}, slow);
  expect(screen.getByText("Chrome on Windows")).toBeTruthy();
  expect(screen.getByText(/On another network/)).toBeTruthy();
  // Opening the link read the computer and approved nothing.
  expect(qrSent().map((s) => s.url)).toEqual(["/auth/signin/qr/details"]);
  await act(async () => { fireEvent.press(screen.getByTestId("qr-confirm-yes")); });
  await screen.findByText("The computer is signed in", {}, slow);
  expect(qrSent().map((s) => [s.url, s.body])).toEqual([
    ["/auth/signin/qr/details", { qr: "abcdefghijklmnop1234" }],
    ["/auth/signin/qr/approve", { qr: "abcdefghijklmnop1234", confirmed: true }],
  ]);
});

test("Cancel on a link's code leaves without signing anything in", async () => {
  mockParams = { qr: "abcdefghijklmnop1234" };
  mockBack.mockClear();
  await render(wrap(<ApproveSignIn />));
  await screen.findByText("Sign in this computer?", {}, slow);
  await act(async () => { fireEvent.press(screen.getByTestId("qr-confirm-cancel")); });
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(qrSent().some((s) => s.url.endsWith("/approve") || s.url.endsWith("/scan"))).toBe(false);
});

test("a link with a broken code says so plainly and asks the API nothing", async () => {
  mockParams = { qr: "short" };
  await render(wrap(<ApproveSignIn />));
  await screen.findByText("This sign-in code isn't valid or has expired.", {}, slow);
  expect(qrSent()).toEqual([]);
});

test("a code the API calls malformed gets the plain words, not the validator's", async () => {
  mockParams = { qr: "abcdefghijklmnop1234" };
  (globalThis.fetch as jest.Mock).mockImplementationOnce(async () =>
    reply({ status: 422, title: "Unprocessable Entity", detail: "qr: expected length >= 20" }, 422));
  await render(wrap(<ApproveSignIn />));
  await screen.findByText("This sign-in code isn't valid or has expired.", {}, slow);
  expect(screen.queryByText(/expected length/)).toBeNull();
});
