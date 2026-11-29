// The sign-in screen against a stand-in API: the address, then the
// password, then signed in, with the app's refresh token kept in the
// phone's secure store.
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as SecureStore from "expo-secure-store";

import SignIn from "@/app/signin";
import { VARIANT } from "@/lib/config";
import { SessionProvider } from "@/lib/session";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock("@/lib/push", () => ({ registerPushDevice: jest.fn(async () => {}), forgetPushDevice: jest.fn(async () => {}) }));

type Sent = { url: string; body: Record<string, unknown> | null };
let sent: Sent[];

function reply(body: unknown, status = 200) {
  return { status, ok: status < 300, json: async () => body, text: async () => JSON.stringify(body) } as Response;
}

// danitex School signs in at the chosen school's address: the test run for
// that app starts with Kings chosen, as the school finder would leave it.
const ORIGIN = VARIANT === "prep" ? "https://app.danitex.org" : "https://kings.danitex.org";

beforeEach(async () => {
  if (VARIANT === "school") {
    await SecureStore.setItemAsync("school", JSON.stringify({ name: "Kings College", slug: "kings", address: "kings.danitex.org", motto: "", primary_colour: "#1d4ed8" }));
  }
  sent = [];
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {} });
    // Kings is not the demo school: no "Try the demo" (lib/demo.ts).
    if (u.endsWith("/auth/demo")) return reply({ status: 404, detail: "Not found" }, 404);
    if (u.endsWith("/auth/signin/config")) return reply({ mode: "own", join: "open", methods: ["password", "email_code"], phone: false, password_min_length: 6 });
    if (u.endsWith("/auth/signin/start")) return reply({ status: "started", flow: "F1", methods: ["password", "email_code"] });
    if (u.endsWith("/auth/signin/password")) {
      return (sent.at(-1)!.body as { password: string }).password === "right"
        ? reply({ status: "signed_in", token: { access_token: "A1", refresh_token: "R1", expires_in: 900, token_type: "Bearer" } })
        : reply({ status: 422, detail: "That email and password don't match. Try again, or use an emailed code.", reason: "wrong_password" }, 422);
    }
    throw new Error(`unexpected ${u}`);
  }) as typeof fetch;
});

test("email, password, signed in and kept", async () => {
  await render(<SessionProvider><SignIn /></SessionProvider>);
  await fireEvent.changeText(await screen.findByTestId("signin-email"), "ada@example.com");
  await fireEvent.press(screen.getByTestId("signin-continue"));
  const pw = await screen.findByTestId("signin-password");
  // The app asks for a refresh token and names this phone.
  expect(sent.find((s) => s.url.endsWith("/start"))?.body).toMatchObject({ email: "ada@example.com", app: true });
  expect(screen.getByText("Email me a code instead")).toBeTruthy();

  await fireEvent.changeText(pw, "wrong");
  await fireEvent.press(screen.getByTestId("signin-submit"));
  expect(await screen.findByText(/don't match/)).toBeTruthy();

  await fireEvent.changeText(pw, "right");
  await fireEvent.press(screen.getByTestId("signin-submit"));
  await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalledWith("refresh", "R1"));
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith("access", "A1");
  // Prep signs in at danitex's own app address, School at the school's.
  expect(sent.map((x) => x.url)).toContain(`${ORIGIN}/api/v1/auth/signin/config`);
});

test("an account with no password is emailed its code at once, never shown a Password box", async () => {
  // The server lists a password only when the account has one
  // (internal/signin emailMethods): this one was made with codes alone.
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {} });
    if (u.endsWith("/auth/demo")) return reply({ status: 404, detail: "Not found" }, 404);
    if (u.endsWith("/config")) return reply({ mode: "own", join: "open", methods: ["password", "email_code"], phone: false, password_min_length: 6 });
    if (u.endsWith("/auth/signin/start")) return reply({ status: "started", flow: "F9", methods: ["email_code"] });
    if (u.endsWith("/auth/signin/code/send")) return reply({ status: "code_sent", flow: "F9", expires_in_seconds: 600 });
    throw new Error(`unexpected ${u}`);
  });
  await render(<SessionProvider><SignIn /></SessionProvider>);
  await fireEvent.changeText(await screen.findByTestId("signin-email"), "ada@example.com");
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("We've sent a code to ada@example.com.")).toBeTruthy();
  expect(screen.queryByTestId("signin-password")).toBeNull();
  expect(screen.queryByText("Use your password instead")).toBeNull();
  expect(sent.find((s) => s.url.endsWith("/code/send"))?.body).toMatchObject({ flow: "F9" });
});

test("an address with no account is offered a new one where anybody may join", async () => {
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {} });
    // Kings is not the demo school: no "Try the demo" (lib/demo.ts).
    if (u.endsWith("/auth/demo")) return reply({ status: 404, detail: "Not found" }, 404);
    if (u.endsWith("/config")) return reply({ mode: "own", join: "open", methods: ["password", "email_code"], phone: false, password_min_length: 6 });
    if (u.endsWith("/auth/signin/join")) return reply({ status: "code_sent", flow: "J1", expires_in_seconds: 600 });
    return reply({ status: 404, detail: "There's no account with that email.", reason: "no_account" }, 404);
  });
  await render(<SessionProvider><SignIn /></SessionProvider>);
  await fireEvent.changeText(await screen.findByTestId("signin-email"), "new@example.com");
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("There's no account with that email.")).toBeTruthy();
  // The tap both chooses to join and starts: it makes the account, not a
  // second sign-in that is refused the same way.
  await fireEvent.press(screen.getByTestId("signin-join-account"));
  expect(await screen.findByText("We've sent a code to new@example.com.")).toBeTruthy();
  expect(sent.filter((s) => s.url.endsWith("/auth/signin/start"))).toHaveLength(1);
  expect(sent.find((s) => s.url.endsWith("/auth/signin/join"))?.body).toMatchObject({ email: "new@example.com", app: true });
});

test("at a school that adds its own people, an address with no account may still make the account it was invited to", async () => {
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {} });
    if (u.endsWith("/auth/demo")) return reply({ status: 404, detail: "Not found" }, 404);
    if (u.endsWith("/config")) return reply({ mode: "own", join: "invited", methods: ["password", "email_code"], phone: false, password_min_length: 6 });
    if (u.endsWith("/auth/signin/join")) return reply({ status: "code_sent", flow: "J2", expires_in_seconds: 600 });
    return reply({ status: 404, detail: "There's no account with that email.", reason: "no_account" }, 404);
  });
  await render(<SessionProvider><SignIn /></SessionProvider>);
  await fireEvent.changeText(await screen.findByTestId("signin-email"), "parent@example.com");
  // No open sign-up link at such a school...
  expect(screen.queryByTestId("signin-join")).toBeNull();
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("There's no account with that email.")).toBeTruthy();
  // ...but the address the school added makes its account here.
  await fireEvent.press(screen.getByTestId("signin-join-account"));
  expect(await screen.findByText("We've sent a code to parent@example.com.")).toBeTruthy();
  expect(sent.find((s) => s.url.endsWith("/auth/signin/join"))?.body).toMatchObject({ email: "parent@example.com", app: true });
});

// A number's ways, as the API lists them: by default a text message first,
// WhatsApp second (offered only on the code screen); channels are the
// address's phone_channels (["whatsapp"]: WhatsApp alone).
function phoneWorld(flow: string, sendReply: Record<string, unknown>, methods = ["sms_code", "whatsapp_code"], channels = ["sms", "whatsapp"],
  sendStatus = 200) {
  (globalThis.fetch as jest.Mock).mockImplementation(async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    sent.push({ url: u, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (u.endsWith("/api/v1/school")) return reply({ name: "Kings College", branding: {} });
    // Kings is not the demo school: no "Try the demo" (lib/demo.ts).
    if (u.endsWith("/auth/demo")) return reply({ status: 404, detail: "Not found" }, 404);
    // As the API answers: the phone ways are not among the address's
    // methods; `phone` and `phone_channels` say codes go to phones, and how.
    if (u.endsWith("/config")) return reply({ mode: "own", join: "open", methods: ["password", "email_code", "passkey"], phone: true, phone_channels: channels, password_min_length: 6 });
    if (u.endsWith("/start")) return reply({ status: "started", flow, methods });
    if (u.endsWith("/phone/send")) return reply(sendStatus === 200 ? { status: "code_sent", flow, expires_in_seconds: 600, ...sendReply } : sendReply, sendStatus);
    if (u.endsWith("/join")) return reply({ status: "code_sent", flow, expires_in_seconds: 600, ...sendReply });
    throw new Error(`unexpected ${u}`);
  });
}

async function enterNumber() {
  await render(<SessionProvider><SignIn /></SessionProvider>);
  await fireEvent.press(await screen.findByText("Phone"));
  await fireEvent.changeText(await screen.findByTestId("signin-phone"), "0803 000 0123");
}

test("a number is offered a text message only; the code screen offers WhatsApp instead, the same code", async () => {
  phoneWorld("F2", { channel: "sms" }, ["sms_code", "whatsapp_code", "password"]);
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("We'll send you a code to sign in.")).toBeTruthy();
  expect(screen.getByText("Text me a code")).toBeTruthy();
  expect(screen.queryByText(/WhatsApp/)).toBeNull();
  expect(screen.getByText("Use your password instead")).toBeTruthy();
  // Nothing is sent until the person asks.
  expect(sent.some((s) => s.url.endsWith("/phone/send"))).toBe(false);

  await fireEvent.press(screen.getByTestId("signin-sms_code"));
  expect(await screen.findByText("We've sent a code to +2348030000123 by text message.")).toBeTruthy();
  expect(sent.find((s) => s.url.endsWith("/phone/send"))?.body).toEqual({ flow: "F2", channel: "sms" });
  expect(screen.getByText("Get it on WhatsApp instead")).toBeTruthy();
});

test("Get it on WhatsApp instead sends the code by WhatsApp, with a text message offered back", async () => {
  phoneWorld("F3", { channel: "sms" });
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-continue"));
  await fireEvent.press(await screen.findByTestId("signin-sms_code"));
  phoneWorld("F3", { channel: "whatsapp" });
  await fireEvent.press(await screen.findByText("Get it on WhatsApp instead"));
  expect(await screen.findByText("We sent a code to your WhatsApp, +2348030000123.")).toBeTruthy();
  expect(sent.filter((s) => s.url.endsWith("/phone/send")).map((s) => s.body)).toEqual([{ flow: "F3", channel: "sms" }, { flow: "F3", channel: "whatsapp" }]);
  expect(screen.getByText("Get it by text message instead")).toBeTruthy();
});

test("a new account by number gets a text message first, and WhatsApp instead on the code screen", async () => {
  phoneWorld("J2", { channel: "sms" });
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-join"));
  // One button replaces Continue: a text message.
  expect(screen.queryByTestId("signin-continue")).toBeNull();
  expect(screen.queryByText(/WhatsApp/)).toBeNull();
  await fireEvent.press(await screen.findByTestId("signin-join-sms_code"));
  expect(await screen.findByText("We've sent a code to +2348030000123 by text message.")).toBeTruthy();
  expect(sent.find((s) => s.url.endsWith("/join"))?.body).toMatchObject({ email: "+2348030000123", channel: "sms" });
  expect(screen.getByText("Get it on WhatsApp instead")).toBeTruthy();
});

// WhatsApp alone (SIGNIN_PHONE_CHANNELS=whatsapp, 2026-11-15): no text
// message is offered anywhere.
test("with WhatsApp alone and nothing else to choose, the code goes to WhatsApp at once, and again by WhatsApp", async () => {
  phoneWorld("W1", { channel: "whatsapp" }, ["whatsapp_code"], ["whatsapp"]);
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("We sent a code to your WhatsApp, +2348030000123.")).toBeTruthy();
  expect(screen.queryByText(/text message|Text me/)).toBeNull();
  await fireEvent.press(screen.getByText("Send the code again"));
  await waitFor(() => expect(sent.filter((s) => s.url.endsWith("/phone/send")).map((s) => s.body))
    .toEqual([{ flow: "W1", channel: "whatsapp" }, { flow: "W1", channel: "whatsapp" }]));
});

test("with WhatsApp alone and a password, WhatsApp is the one code button", async () => {
  phoneWorld("W2", { channel: "whatsapp" }, ["whatsapp_code", "password"], ["whatsapp"]);
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("Send a code to my WhatsApp")).toBeTruthy();
  expect(screen.getByText("Use your password instead")).toBeTruthy();
  expect(screen.queryByText(/text message|Text me/)).toBeNull();
  expect(sent.some((s) => s.url.endsWith("/phone/send"))).toBe(false);
  await fireEvent.press(screen.getByTestId("signin-whatsapp_code"));
  expect(await screen.findByText("We sent a code to your WhatsApp, +2348030000123.")).toBeTruthy();
  expect(screen.queryByText(/instead/)).toBeTruthy(); // Use your password instead, and nothing about texts
  expect(screen.queryByText(/text message/)).toBeNull();
});

test("with WhatsApp alone, a new account by number gets its code by WhatsApp", async () => {
  phoneWorld("W3", { channel: "whatsapp" }, ["whatsapp_code"], ["whatsapp"]);
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-join"));
  expect(screen.queryByText(/Text me/)).toBeNull();
  await fireEvent.press(await screen.findByTestId("signin-join-whatsapp_code"));
  expect(await screen.findByText("We sent a code to your WhatsApp, +2348030000123.")).toBeTruthy();
  expect(sent.find((s) => s.url.endsWith("/join"))?.body).toMatchObject({ email: "+2348030000123", channel: "whatsapp" });
  expect(screen.queryByText(/text message/)).toBeNull();
});

test("with WhatsApp alone, a code WhatsApp cannot take says to use the email", async () => {
  // danitex's own problem+json (its $schema), so a 503's words are shown.
  phoneWorld("W4", { $schema: `${ORIGIN}/schemas/ErrorModel.json`, status: 503, reason: "phone_code_failed", detail: "Codes go by WhatsApp. Use your email instead." }, ["whatsapp_code"], ["whatsapp"], 503);
  await enterNumber();
  await fireEvent.press(screen.getByTestId("signin-continue"));
  expect(await screen.findByText("Codes go by WhatsApp. Use your email instead.")).toBeTruthy();
});
