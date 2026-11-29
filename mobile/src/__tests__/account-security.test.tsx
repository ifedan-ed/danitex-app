// Security changes in the app, against a stand-in API (docs/signin.md,
// "Confirming it's you in the apps"): a change the API answers "reauth"
// opens Confirm it's you; once the person confirms, the phone takes the
// recent access token the API gives and the change goes again. Closing
// the sheet changes nothing. Deleting the account works here too.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

import Password from "@/app/(app)/account/password";
import DeleteAccount from "@/app/(app)/account/delete";
import { ApiError, configure } from "@/api/client";
import { SessionProvider } from "@/lib/session";
import { codesGoTo, isReauth, recheckChoices, recheckWords } from "@/features/shared/recheck";

const slow = { timeout: 8000 };

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}), dropKeptPushToken: jest.fn(async () => {}), appRouteFor: () => "/" }));

type Sent = { url: string; method: string; body: unknown; auth: string };
let sent: Sent[];
let saved: { access: string; refresh: string }[];
const reply = (body: unknown, status = 200) => ({ status, ok: status < 300, json: async () => body, text: async () => (body === undefined ? "" : JSON.stringify(body)) }) as Response;
const reauth = () => reply({ status: 403, detail: "For your safety, sign in again before changing this.", reason: "reauth" }, 403);

const overview = { email: "08030000000@nomail.danitex.org", email_code: false, email_verified: true, has_mailbox: false, passkeys: [], passkeys_here: true,
  password: false, password_min_length: 6, phone: "+2348030000000", phone_codes: true, recent_sign_in: false, recovery_codes: false, sms_code: true, totp: false, two_step_forced: false };

function stand(routes: (u: string, method: string, auth: string) => Response | undefined) {
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    const auth = (init?.headers as Record<string, string> | undefined)?.Authorization ?? "";
    sent.push({ url: u, method, body: init?.body ? JSON.parse(String(init.body)) : undefined, auth });
    const r = routes(u, method, auth);
    if (r) return r;
    throw new Error(`unexpected ${method} ${u}`);
  }) as typeof fetch;
}

beforeEach(() => { sent = []; saved = []; });

function signedIn() {
  configure({ origin: "https://app.danitex.org", tokens: { access: "plain", refresh: "r1" }, save: (t) => saved.push(t), signedOut: () => {} });
}

function wrap(ui: React.ReactElement) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SessionProvider>{ui}</SessionProvider></QueryClientProvider>;
}

test("a first password asks the person to confirm it's them, then is saved", async () => {
  stand((u, method, auth) => {
    if (u.endsWith("/auth/me/signin")) return reply(overview);
    if (u.endsWith("/auth/me/password")) return auth === "Bearer recent" ? reply({ status: "changed" }) : reauth();
    if (u.endsWith("/auth/me/recheck") && method === "GET") return reply({ ways: ["password", "sms_code"], phone: "+234 803 *** 0000" });
    if (u.endsWith("/auth/me/recheck") && method === "POST") return reply({ way: "password" });
    if (u.endsWith("/auth/me/recheck/finish")) return reply({ access_token: "recent", token_type: "bearer", expires_in: 1800 });
    return undefined;
  });
  await render(wrap(<Password />));
  signedIn();
  await screen.findByText("Add a password", {}, slow);
  await fireEvent.changeText(screen.getByTestId("password-new"), "secret6");
  await fireEvent.changeText(screen.getByTestId("password-repeat"), "secret6");
  await fireEvent.press(screen.getByTestId("password-save"));
  // Confirm it's you opens with the password box ready (nothing to send first).
  await fireEvent.changeText(await screen.findByTestId("recheck-password", {}, slow), "old-secret");
  expect(screen.getByText("Text me a code")).toBeTruthy();
  expect(screen.getByText("Codes go to +234 803 *** 0000.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("recheck-confirm"));
  await waitFor(() => expect(sent.filter((s) => s.url.endsWith("/auth/me/password")).length).toBe(2), slow);
  const finish = sent.find((s) => s.url.endsWith("/recheck/finish"));
  expect(finish?.body).toEqual({ way: "password", password: "old-secret" });
  // The recent token is this phone's now, and the refresh token unchanged.
  expect(saved).toContainEqual({ access: "recent", refresh: "r1" });
  expect(sent.filter((s) => s.url.endsWith("/auth/me/password")).map((s) => s.auth)).toEqual(["Bearer plain", "Bearer recent"]);
});

test("closing Confirm it's you changes nothing", async () => {
  stand((u, method) => {
    if (u.endsWith("/auth/me/signin")) return reply(overview);
    if (u.endsWith("/auth/me/password")) return reauth();
    if (u.endsWith("/auth/me/recheck") && method === "GET") return reply({ ways: ["sms_code"], phone: "+234 803 *** 0000" });
    return undefined;
  });
  await render(wrap(<Password />));
  signedIn();
  await screen.findByText("Add a password", {}, slow);
  await fireEvent.changeText(screen.getByTestId("password-new"), "secret6");
  await fireEvent.changeText(screen.getByTestId("password-repeat"), "secret6");
  await fireEvent.press(screen.getByTestId("password-save"));
  await screen.findByTestId("recheck-sms_code", {}, slow);
  // Nothing is sent before the person chooses a way.
  expect(sent.some((s) => s.url.endsWith("/auth/me/recheck") && s.method === "POST")).toBe(false);
  await fireEvent.press(screen.getByLabelText("Close"));
  expect(await screen.findByText("Nothing was changed: you didn't confirm it's you.", {}, slow)).toBeTruthy();
  expect(sent.filter((s) => s.url.endsWith("/auth/me/password")).length).toBe(1);
});

test("deleting the account in the app, then signed out here", async () => {
  stand((u, method) => {
    if (u.endsWith("/auth/me/delete") && method === "GET") return reply({ blocked: [], recent_sign_in: false, grace_days: 7, pending: false });
    if (u.endsWith("/auth/me/delete") && method === "POST") return reply({ status: "scheduled", due_at: new Date().toISOString() });
    if (u.endsWith("/auth/logout")) return reply(undefined, 204);
    return undefined;
  });
  await render(wrap(<DeleteAccount />));
  signedIn();
  await fireEvent.changeText(await screen.findByTestId("delete-confirm", {}, slow), "DELETE");
  await fireEvent.press(screen.getByTestId("delete-go"));
  await waitFor(() => expect(sent.some((s) => s.url.endsWith("/auth/logout"))).toBe(true), slow);
  expect(sent.find((s) => s.url.endsWith("/auth/me/delete") && s.method === "POST")?.body).toEqual({ confirm: "DELETE" });
});

test("the ways to confirm, and what is a reauth", () => {
  expect(recheckChoices(["passkey", "password", "email_code", "whatsapp_code", "other"], false)).toEqual(["password", "email_code", "whatsapp_code"]);
  expect(recheckChoices(["passkey", "password"], true)).toEqual(["passkey", "password"]);
  expect(recheckWords("email_code")).toBe("Email me a code");
  expect(codesGoTo(["email_code", "sms_code"], { email: "ada@example.com", phone: "+234 803 *** 0000" })).toBe("Codes go to ada@example.com or +234 803 *** 0000.");
  expect(codesGoTo(["password"], { email: "ada@example.com" })).toBeNull();
  expect(isReauth(new ApiError(403, "x", "reauth"))).toBe(true);
  expect(isReauth(new ApiError(403, "x", "forbidden"))).toBe(false);
  expect(isReauth(new Error("x"))).toBe(false);
});
