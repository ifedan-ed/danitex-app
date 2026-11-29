// The API client: the token goes with each request, a 401 is answered by
// one refresh and the request tried again, only the server's own refusal of
// a refresh signs the phone out, and problem+json becomes the words people see.
import { Platform } from "react-native";

import { api, ApiError, configure, PLAIN, refusal, secondsLeft, sendFailure, setFaultReporter } from "@/api/client";

type Call = { url: string; init: RequestInit };

function jwt(expSecondsFromNow: number): string {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "");
  return `${b64({ alg: "none" })}.${b64({ exp: Math.floor(Date.now() / 1000) + expSecondsFromNow })}.sig`;
}

function respond(status: number, body?: unknown): Response {
  return { status, ok: status >= 200 && status < 300, text: async () => (body === undefined ? "" : JSON.stringify(body)), json: async () => body } as Response;
}

let calls: Call[];
let answers: Response[];
let saved: { access: string; refresh: string }[];
let signedOut: number;

beforeEach(() => {
  calls = [];
  answers = [];
  saved = [];
  signedOut = 0;
  globalThis.fetch = jest.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init || {} });
    const next = answers.shift();
    if (!next) throw new Error("no answer queued");
    return next;
  }) as typeof fetch;
});

// The client lets go of a finished refresh on the next turn of the event
// loop (so callers waiting on it all read the same answer); each test
// starts after that.
afterEach(() => new Promise((resolve) => setTimeout(resolve, 5)));

function signIn(access: string, refresh = "r1") {
  configure({ origin: "https://kings.danitex.org", tokens: { access, refresh }, save: (t) => saved.push(t), signedOut: () => { signedOut++; } });
}

test("sends the token to the address signed in to", async () => {
  const token = jwt(600);
  signIn(token);
  answers.push(respond(200, { roles: ["teacher"] }));
  const r = await api.get("/api/v1/school/my-roles");
  expect(r.roles).toEqual(["teacher"]);
  expect(calls[0].url).toBe("https://kings.danitex.org/api/v1/school/my-roles");
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBe(`Bearer ${token}`);
});

test("fills path parts and the query", async () => {
  signIn(jwt(600));
  answers.push(respond(200, {}));
  await api.get("/api/v1/results/class-subjects/{id}/sheet", { params: { id: 42 } });
  answers.push(respond(200, []));
  await api.get("/api/v1/directory/schools", { query: { q: "king's" } });
  expect(calls[0].url).toBe("https://kings.danitex.org/api/v1/results/class-subjects/42/sheet");
  expect(calls[1].url).toBe("https://kings.danitex.org/api/v1/directory/schools?q=king's");
});

test("a 401 refreshes once and tries again with the new token", async () => {
  signIn(jwt(600), "r1");
  answers.push(respond(401, { detail: "expired" }), respond(200, { access_token: "A2", refresh_token: "r2" }), respond(200, { roles: [] }));
  await api.get("/api/v1/school/my-roles");
  expect(calls[1].url).toBe("https://kings.danitex.org/api/v1/auth/refresh");
  expect(JSON.parse(String(calls[1].init.body))).toEqual({ refresh_token: "r1" });
  expect((calls[2].init.headers as Record<string, string>).Authorization).toBe("Bearer A2");
  expect(saved).toEqual([{ access: "A2", refresh: "r2" }]);
  expect(signedOut).toBe(0);
});

test("only the server refusing the refresh signs out", async () => {
  signIn(jwt(600), "r1");
  answers.push(respond(401), respond(401));
  await expect(api.get("/api/v1/school/my-roles")).rejects.toMatchObject({ status: 401 });
  expect(signedOut).toBe(1);
});

test("a refresh that cannot get through keeps the sign-in", async () => {
  jest.useFakeTimers();
  signIn(jwt(600), "r1");
  answers.push(respond(401), respond(503), respond(503));
  const p = api.get("/api/v1/school/my-roles");
  const settled = expect(p).rejects.toMatchObject({ status: 0 });
  await jest.advanceTimersByTimeAsync(3500);
  await settled;
  jest.useRealTimers();
  expect(signedOut).toBe(0);
  expect(saved).toEqual([]);
});

test("a token about to run out is renewed before the request", async () => {
  signIn(jwt(20), "r1");
  answers.push(respond(200, { access_token: "A2", refresh_token: "r2" }), respond(200, { roles: [] }));
  await api.get("/api/v1/school/my-roles");
  expect(calls[0].url).toContain("/auth/refresh");
  expect((calls[1].init.headers as Record<string, string>).Authorization).toBe("Bearer A2");
});

test("problem+json becomes the person's words and the reason", async () => {
  signIn(jwt(600));
  answers.push(respond(409, { title: "Conflict", detail: "This session is finished.", reason: "finished" }));
  const e = await api.post("/api/v1/prep/sessions/{id}/finish", undefined, { params: { id: 3 } }).catch((x) => x);
  expect(e).toBeInstanceOf(ApiError);
  expect(e.message).toBe("This session is finished.");
  expect(e.reason).toBe("finished");
});

test("refusal words for busy and broken servers", () => {
  expect(refusal(null, 429).message).toMatch(/Too many/);
  expect(refusal(null, 502).message).toMatch(/problem/);
  expect(refusal({ errors: [{ message: "name is required" }] }, 422).message).toBe("name is required");
});

test("secondsLeft reads the token's exp", () => {
  expect(Math.round(secondsLeft(jwt(100)))).toBeGreaterThan(95);
  expect(secondsLeft("not a token")).toBe(Infinity);
});

test("a sign-in with nothing to renew it ends at the server's 401 (a demo session run out)", async () => {
  signIn(jwt(600), "");
  answers.push(respond(401, { detail: "Could not validate credentials" }));
  await expect(api.get("/api/v1/auth/me")).rejects.toMatchObject({ status: 401 });
  expect(signedOut).toBe(1);
  expect(calls).toHaveLength(1);
});

// A reference-and-PIN call (sitting a scholarship paper) is not the account's:
// it goes without the token, and a wrong PIN's 401 neither renews nor signs
// anyone out (2026-11-15: a mistyped PIN signed a demo session out).
test("a public call carries no token, and its 401 is only the PIN refused", async () => {
  signIn(jwt(600), "");
  answers.push(respond(401, { detail: "That reference and PIN do not go together. Check them and try again." }));
  await expect(api.post("/api/v1/scholarships/sit/result", { reference: "SCH-ABCD2345", pin: "000000" }, { public: true }))
    .rejects.toMatchObject({ status: 401, message: "That reference and PIN do not go together. Check them and try again." });
  expect((calls[0].init.headers as Record<string, string>).Authorization).toBeUndefined();
  expect(signedOut).toBe(0);
  signIn(jwt(600), "r1");
  answers.push(respond(401, { detail: "That reference and PIN do not go together. Check them and try again." }));
  await expect(api.post("/api/v1/scholarships/sit/result", { reference: "SCH-ABCD2345", pin: "000000" }, { public: true })).rejects.toMatchObject({ status: 401 });
  // No refresh was tried: one call only.
  expect(calls).toHaveLength(2);
  expect(saved).toHaveLength(0);
});

// ── When fetch throws ────────────────────────────────────────────────────
// "No connection" only when the network failed; a request the app could
// not build (the tutor's photo, 2026-11-27: Expo's encoder refusing the
// form) is the app's fault, reported, and said as such.

describe("a fetch that throws", () => {
  let reported: { e: unknown; context: Record<string, string> }[];
  let logged: jest.SpyInstance;
  beforeEach(() => {
    reported = [];
    setFaultReporter((e, context) => reported.push({ e, context }));
    logged = jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => { setFaultReporter(null); logged.mockRestore(); });

  function throwing(e: unknown) {
    globalThis.fetch = jest.fn(async () => { throw e; }) as typeof fetch;
  }

  test("expo/fetch's own network failure is no connection, and not reported", async () => {
    signIn(jwt(600));
    // As expo/fetch wraps a native request that failed (FetchErrors.ts).
    throwing(new Error("fetch failed: The Internet connection appears to be offline."));
    await expect(api.get("/api/v1/school/my-roles")).rejects.toMatchObject({ status: 0, message: PLAIN.offline });
    expect(reported).toEqual([]);
  });

  test("React Native's own fetch's failure is no connection", () => {
    expect(sendFailure(new TypeError("Network request failed"), { method: "GET", path: "/x" }).message).toBe(PLAIN.offline);
  });

  test("a browser's TypeError is no connection on the web build only", () => {
    const restore = jest.replaceProperty(Platform, "OS", "web");
    try {
      expect(sendFailure(new TypeError("Failed to fetch"), { method: "GET", path: "/x" }).message).toBe(PLAIN.offline);
    } finally { restore.restore(); }
    // On the phone the same error is Hermes's for a bug.
    expect(sendFailure(new TypeError("undefined is not a function"), { method: "GET", path: "/x" }).message).toBe(PLAIN.app);
  });

  test("a form the encoder refuses is 'Couldn't send the file', logged and reported", async () => {
    signIn(jwt(600));
    const fault = new Error("Unsupported FormDataPart implementation");
    throwing(fault);
    const form = new FormData();
    form.append("file", "x");
    const p = api.upload("/api/v1/tutor/transcribe", form);
    await expect(p).rejects.toBeInstanceOf(ApiError);
    await expect(p).rejects.toMatchObject({ status: 0, message: PLAIN.file, reason: "not-sent" });
    expect(reported).toEqual([{ e: fault, context: { method: "POST", path: "/api/v1/tutor/transcribe" } }]);
    expect(logged).toHaveBeenCalledWith("danitex: request not sent", { method: "POST", path: "/api/v1/tutor/transcribe" }, fault);
  });

  test("a fault in a request without a file is 'Something went wrong', with the path only (no query)", async () => {
    signIn(jwt(600));
    throwing(new RangeError("Invalid string length"));
    await expect(api.get("/api/v1/directory/schools", { query: { q: "king's" } })).rejects.toMatchObject({ message: PLAIN.app });
    expect(reported[0].context).toEqual({ method: "GET", path: "/api/v1/directory/schools" });
  });

  test("a reporter that throws does not change what the screen says", () => {
    setFaultReporter(() => { throw new Error("reporter down"); });
    expect(sendFailure(new Error("boom"), { method: "POST", path: "/x", file: true }).message).toBe(PLAIN.file);
  });
});
