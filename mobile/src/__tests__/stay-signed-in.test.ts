// The apps are never signed out but by the person or the server (the owner,
// 2026-11-12: they "should never be signed out"): only the server's own 401
// to a refresh ends the sign-in. Whatever else a refresh meets (no
// connection, a busy or broken server, a captive portal's page, a proxy's
// 400) keeps the tokens for the next try.
import { adoptRecentAccess, api, configure, currentRefreshToken } from "@/api/client";

function jwt(expSecondsFromNow: number): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "");
  return `${b64({ alg: "none" })}.${b64({ exp: Math.floor(Date.now() / 1000) + expSecondsFromNow })}.sig`;
}

function respond(status: number, body?: unknown, raw?: string): Response {
  const text = raw ?? (body === undefined ? "" : JSON.stringify(body));
  return {
    status, ok: status >= 200 && status < 300, text: async () => text,
    json: async () => { if (raw !== undefined) throw new SyntaxError("not JSON"); return body; },
  } as Response;
}

type Answer = Response | "offline";
let answers: Answer[];
let urls: string[];
let saved: { access: string; refresh: string }[];
let signedOut: number;

beforeEach(() => {
  answers = [];
  urls = [];
  saved = [];
  signedOut = 0;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL) => {
    urls.push(String(url));
    const next = answers.shift();
    if (!next) throw new Error("no answer queued");
    if (next === "offline") throw new TypeError("Network request failed");
    return next;
  }) as typeof fetch;
});

afterEach(() => new Promise((resolve) => setTimeout(resolve, 5)));

function signIn(access: string, refresh = "r1") {
  configure({ origin: "https://app.danitex.org", tokens: { access, refresh }, save: (t) => saved.push(t), signedOut: () => { signedOut++; } });
}

/** A 401 to a request, then two refreshes (the first and its retry) that each meet `what`. */
async function refreshMeets(what: Answer) {
  jest.useFakeTimers();
  try {
    signIn(jwt(600));
    answers.push(respond(401, { detail: "expired" }), what, what);
    const p = api.get("/api/v1/auth/me");
    const settled = expect(p).rejects.toMatchObject({ status: 0 });
    await jest.advanceTimersByTimeAsync(3500);
    await settled;
  } finally {
    jest.useRealTimers();
  }
  expect(signedOut).toBe(0);
  expect(saved).toEqual([]);
  expect(currentRefreshToken()).toBe("r1");
}

test("no connection during a refresh keeps the sign-in", () => refreshMeets("offline"));
test("a 500 during a refresh keeps the sign-in", () => refreshMeets(respond(500, { detail: "boom" })));
test("a 502 from the proxy keeps the sign-in", () => refreshMeets(respond(502, undefined, "<html>Bad gateway</html>")));
test("a 429 keeps the sign-in", () => refreshMeets(respond(429, { detail: "Too many refresh attempts" })));
test("a 400 from something on the way keeps the sign-in", () => refreshMeets(respond(400, undefined, "<html>Bad Request</html>")));
test("a 403 from something on the way keeps the sign-in", () => refreshMeets(respond(403, undefined, "<html>Forbidden</html>")));
test("a captive portal's page (200, not JSON) keeps the sign-in", () => refreshMeets(respond(200, undefined, "<html>Log in to the Wi-Fi</html>")));

test("a renewal that fails before a request keeps the sign-in and sends the request", async () => {
  jest.useFakeTimers();
  try {
    signIn(jwt(20));
    answers.push("offline", "offline", respond(200, { name: "Ada" }));
    const p = api.get("/api/v1/auth/me");
    await jest.advanceTimersByTimeAsync(3500);
    await expect(p).resolves.toEqual({ name: "Ada" });
  } finally {
    jest.useRealTimers();
  }
  expect(signedOut).toBe(0);
  expect(urls[2]).toBe("https://app.danitex.org/api/v1/auth/me");
});

test("only the server's 401 to the refresh signs out", async () => {
  signIn(jwt(600));
  answers.push(respond(401, { detail: "expired" }), respond(401, { detail: "That sign-in has expired. Sign in again." }));
  await expect(api.get("/api/v1/auth/me")).rejects.toMatchObject({ status: 401 });
  expect(signedOut).toBe(1);
});

test("confirming it's you swaps the access token and keeps the refresh token", () => {
  signIn("old-access", "r9");
  adoptRecentAccess("recent-access");
  expect(saved).toEqual([{ access: "recent-access", refresh: "r9" }]);
  expect(currentRefreshToken()).toBe("r9");
});

// A sign-in the server ended (signed out elsewhere, a password reset, or
// 180 days unused) is a plain sign-out: one refusal, the tokens forgotten
// as the session does, and nothing tried again after (no loop of refreshes).
test("a sign-in the server ended is forgotten once, with no refresh after", async () => {
  let ended = 0;
  configure({ origin: "https://app.danitex.org", tokens: { access: jwt(600), refresh: "r1" }, save: (t) => saved.push(t), signedOut: () => {
    ended++;
    // What lib/session.tsx's forget does.
    configure({ origin: "https://app.danitex.org", tokens: { access: "", refresh: "" }, save: () => {}, signedOut: () => {} });
  } });
  answers.push(respond(401, { detail: "expired" }), respond(401, { detail: "That sign-in has expired. Sign in again." }));
  await expect(api.get("/api/v1/auth/me")).rejects.toMatchObject({ status: 401 });
  answers.push(respond(401, { detail: "Not signed in" }));
  await expect(api.get("/api/v1/auth/me")).rejects.toMatchObject({ status: 401 });
  expect(ended).toBe(1);
  expect(urls.filter((u) => u.endsWith("/auth/refresh")).length).toBe(1);
});
