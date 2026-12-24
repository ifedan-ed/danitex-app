// The danitex API with this phone's sign-in. Every screen goes through here.
//
// An app sign-in is a refresh family of its own (docs/core.md, "App
// sessions"): an access token that lasts minutes, and a refresh token that
// lasts until the person signs out. POST /auth/refresh with the refresh
// token answers the next pair and spends the old one, so only one refresh
// runs at a time, and only the server's own 401 to a refresh ends
// the sign-in: a dropped connection, a busy server or a 5xx keeps the tokens
// and says "try again" (PedsHub lost good sign-ins to that before it learnt
// it; its lib/api.ts).
//
// The address matters: the API knows the school from the address a request
// goes to, as the website does. danitex Prep talks to app.danitex.org;
// danitex School to the school's own address chosen at sign-in. The origin
// is set with the tokens (configure) and nothing else changes it.
import { Platform } from "react-native";

import type { paths } from "./schema";
import { fillPath, queryString, type Answer, type BodyOf, type PathsWith, type Rest } from "./typed";

export class ApiError extends Error {
  constructor(public status: number, message: string, public reason = "") {
    super(message);
  }
}

export type Tokens = { access: string; refresh: string };

/** A refresh: done, over (the server ended this sign-in), or failed for now. */
type Refreshed = "ok" | "over" | "failed";

let origin = "";
let tokens: Tokens = { access: "", refresh: "" };
let saveTokens: ((t: Tokens) => void) | null = null;
let onSignedOut: (() => void) | null = null;
let refreshing: Promise<Refreshed> | null = null;

/** Sets where requests go and with which sign-in; called by the session
 * (lib/session.tsx) when the app starts, signs in and signs out. */
export function configure(next: { origin: string; tokens: Tokens; save: (t: Tokens) => void; signedOut: () => void }) {
  origin = next.origin.replace(/\/+$/, "");
  tokens = next.tokens;
  saveTokens = next.save;
  onSignedOut = next.signedOut;
}

export function currentOrigin(): string {
  return origin;
}

export function currentRefreshToken(): string {
  return tokens.refresh;
}

function authHeaders(): Record<string, string> {
  return tokens.access ? { Authorization: `Bearer ${tokens.access}` } : {};
}

/** The token for a file or picture fetched outside `call` (a report card's
 * PDF, a video's playlist), only when it is this address's own API: never
 * handed to another site a picture might point at. */
export function headersFor(url: string): Record<string, string> {
  return origin && url.startsWith(`${origin}/api/`) ? authHeaders() : {};
}

/** The full address of an API path (a PDF to download, a picture). */
export function urlOf(path: string): string {
  return /^https?:\/\//i.test(path) ? path : `${origin}${path.startsWith("/") ? "" : "/"}${path}`;
}

function setTokens(next: Tokens) {
  tokens = next;
  saveTokens?.(next);
}

/** The access token the API gave after the person confirmed it's them
 * (POST /auth/me/recheck/finish): the same sign-in, recent for a few
 * minutes; the refresh token is unchanged. */
export function adoptRecentAccess(access: string) {
  if (access) setTokens({ access, refresh: tokens.refresh });
}

/** A failed refresh is tried once more after this: the server gives the same
 * new pair to a refresh token spent again within its grace, so a reply lost
 * on the way costs nothing. */
const REFRESH_RETRY_MS = 3000;

async function refreshTokens(): Promise<Refreshed> {
  if (!tokens.refresh) return "over";
  if (!refreshing) {
    refreshing = (async () => {
      const spent = tokens.refresh;
      try {
        const first = await refreshOnce(spent);
        if (first !== "failed" || tokens.refresh !== spent) return first;
        await new Promise((resolve) => setTimeout(resolve, REFRESH_RETRY_MS));
        return tokens.refresh === spent ? await refreshOnce(spent) : "failed";
      } finally {
        // After every waiting caller has read the answer.
        setTimeout(() => { refreshing = null; }, 0);
      }
    })();
  }
  return refreshing;
}

async function refreshOnce(refresh: string): Promise<Refreshed> {
  let res: Response;
  try {
    res = await fetch(`${origin}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh_token: refresh }),
    });
  } catch {
    return "failed";
  }
  // Only the server's own "that sign-in has ended" (401) ends it. Anything
  // else, a 400 or 403 from something on the way (a captive portal, a
  // proxy) included, is "try again": the apps are never signed out for a
  // fault that is not the person's (the owner, 2026-11-12).
  if (res.status === 401) return "over";
  if (!res.ok) return "failed";
  const data = (await res.json().catch(() => null)) as { access_token?: string; refresh_token?: string } | null;
  if (!data?.access_token) return "failed";
  // Signed out (or in as somebody else) while this was on its way: the new
  // pair belongs to a sign-in that has ended.
  if (tokens.refresh !== refresh) return "failed";
  setTokens({ access: data.access_token, refresh: data.refresh_token || refresh });
  return "ok";
}

/** The sign-in a request went with has ended: sign out, unless the phone
 * has already moved on (signed out, or in as somebody else). */
function signedOutFrom(access: string) {
  if (tokens.access === access) onSignedOut?.();
}

/** What an access token says about itself (its payload, unverified: the
 * server checks the signature; the app only reads when it runs out and
 * whether it is a demo session's). Null when unreadable. */
function claimsOf(token: string): { exp?: unknown; demo?: unknown } | null {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4)));
  } catch {
    return null;
  }
}

/** Seconds left on an access token (its `exp`); Infinity when unreadable. */
export function secondsLeft(token: string, now = Date.now()): number {
  const exp = claimsOf(token)?.exp;
  return typeof exp === "number" ? exp - now / 1000 : Infinity;
}

/** The token is a demo session's (the School app's "Try the demo",
 * docs/demo.md): the API marks it `demo`. Read from the token itself, so
 * there is no second record on the phone to fall out of step with it. */
export function isDemoToken(token: string): boolean {
  return claimsOf(token)?.demo === true;
}

/** Renew this long before the access token runs out, alongside a request,
 * so a screen never fails for a token that lapsed mid-use. */
const RENEW_BEFORE_SECONDS = 60;

/** The sentences a screen shows when something failed for a reason that is
 * not the person's: never a parser's, a phone's or a proxy's own words. */
export const PLAIN = {
  offline: "No connection. Check your network and try again.",
  server: "danitex had a problem. Try again shortly.",
  busy: "Too many tries. Wait a minute, then try again.",
  file: "Couldn't send the file. Try again.",
  app: "Something went wrong. Try again.",
} as const;

/** Where a failure that is the app's own fault goes besides the console:
 * crash reporting sets it when it starts (feat/crash-reports, GlitchTip),
 * so these reach the crash collector rather than a person's phone alone. */
let reportFault: ((e: unknown, context: Record<string, string>) => void) | null = null;

export function setFaultReporter(fn: ((e: unknown, context: Record<string, string>) => void) | null) {
  reportFault = fn;
}

/** Whether fetch threw because the request could not go or come back (no
 * signal, a dropped connection, a name that did not resolve, a timeout),
 * the one case "No connection" is true:
 * - expo/fetch, the apps' fetch since SDK 57, wraps every failure of the
 *   native request as its FetchError, whose message starts "fetch failed: "
 *   (expo/src/winter/fetch/FetchErrors.ts; matched by its words, as a
 *   release build's class names are minified);
 * - React Native's own fetch throws TypeError "Network request failed";
 * - a browser (the web build) throws a TypeError of its own words for every
 *   network failure ("Failed to fetch", "Load failed").
 * A TypeError on the phone is otherwise Hermes's for a bug ("undefined is
 * not a function"), so it is not taken for the network there. Anything
 * else was thrown before the request left: the app could not build what it
 * was sending (a form it cannot encode, a file it cannot read), which no
 * network fixes; "check your network" hid exactly that for the tutor's
 * photo and microphone (2026-11-27). */
export function isNetworkFailure(e: unknown): boolean {
  if (!(e instanceof Error)) return false;
  if (e.message.startsWith("fetch failed: ")) return true;
  if (e instanceof TypeError) return Platform.OS === "web" || e.message === "Network request failed";
  return false;
}

/** The ApiError for a fetch that threw: "No connection" for the network;
 * otherwise the fault is the app's, logged and reported with what was being
 * sent (the path; never the body), and said plainly: a file that would not
 * go is "Couldn't send the file", anything else "Something went wrong". */
export function sendFailure(e: unknown, sent: { method: string; path: string; file?: boolean }): ApiError {
  if (isNetworkFailure(e)) return new ApiError(0, PLAIN.offline);
  const context = { method: sent.method, path: sent.path.split("?")[0] };
  console.error("danitex: request not sent", context, e);
  try { reportFault?.(e, context); } catch { /* reporting must never be what fails the screen */ }
  return new ApiError(0, sent.file ? PLAIN.file : PLAIN.app, "not-sent");
}

/** Whether a problem body is danitex's own: the API's problems name its
 * ErrorModel schema. Cloudflare answers a cut or failed request with its
 * own error, now sometimes as problem JSON too ("The origin web server
 * returned an invalid or incomplete response to Cloudflare…", the owner's
 * tutor chat, 2026-11-14); its words are not for a learner. */
function isOurs(d: { $schema?: unknown } | null): boolean {
  return typeof d?.$schema === "string" && /\/schemas\/ErrorModel\.json$/.test(d.$schema);
}

/** The words of a refusal: danitex answers problem+json, `detail` the
 * sentence for people and `reason` the code a screen can act on. A server
 * fault (5xx) uses danitex's own words only when the body is danitex's (a
 * 503 "Printing is not set up on this server"); anything else, an HTML page
 * or a proxy's JSON, is a plain sentence. */
export function refusal(data: unknown, status: number): { message: string; reason: string } {
  const d = (data && typeof data === "object" ? data : null) as { $schema?: unknown; detail?: unknown; reason?: unknown; errors?: { message?: string }[] } | null;
  const trusted = status < 500 || isOurs(d);
  const reason = trusted && typeof d?.reason === "string" ? d.reason : "";
  if (trusted && typeof d?.detail === "string" && d.detail) return { message: d.detail, reason };
  if (trusted && Array.isArray(d?.errors) && d.errors[0]?.message) return { message: String(d.errors[0].message), reason };
  if (status === 429) return { message: PLAIN.busy, reason };
  if (status >= 500) return { message: PLAIN.server, reason };
  return { message: `Something went wrong (${status}).`, reason };
}

/** What to show for any failure: an ApiError's own sentence (already
 * plain), else the fallback; never a native error's text ("cannot parse
 * response", "Network request failed"). */
export function plainMessage(e: unknown, fallback: string = PLAIN.server): string {
  return e instanceof ApiError && e.message ? e.message : fallback;
}

type Sent = { method: string; path: string; body?: unknown; form?: FormData; headers?: Record<string, string>; public?: boolean; signal?: AbortSignal; keepalive?: boolean };

/** One request: the token, a renewal first when it is nearly out, a single
 * retry after a refresh on a 401, and problem+json turned into ApiError. */
export async function request<T>(sent: Sent, retried = false): Promise<T> {
  // A reference-and-PIN call carries no sign-in: a wrong PIN's 401 must not
  // renew the tokens or sign the person out (a demo session was signed out
  // by a mistyped PIN, 2026-11-15).
  const sentWith = sent.public ? "" : tokens.access;
  if (!sent.public && !retried && tokens.refresh && secondsLeft(sentWith) < RENEW_BEFORE_SECONDS) {
    // Waited for: the request then goes with the new token. Only "over"
    // matters here; a failed renewal sends the old token, and its 401 (if
    // it has run out) is handled below.
    if ((await refreshTokens()) === "over") {
      signedOutFrom(sentWith);
      throw new ApiError(401, "You've been signed out. Sign in again.");
    }
  }
  const headers: Record<string, string> = { ...(sent.public ? {} : authHeaders()), Accept: "application/json", ...(sent.headers || {}) };
  let body: BodyInit | undefined;
  if (sent.form) body = sent.form;
  else if (sent.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(sent.body);
  }
  let res: Response;
  try {
    res = await fetch(`${origin}${sent.path}`, { method: sent.method, headers, body, signal: sent.signal,
      ...(Platform.OS === "web" && sent.keepalive ? { keepalive: true } : {}) });
  } catch (e) {
    throw sendFailure(e, { method: sent.method, path: sent.path, file: !!sent.form });
  }
  if (res.status === 401 && !sent.public && !retried && tokens.refresh) {
    const refreshed = await refreshTokens();
    if (refreshed === "ok") return request<T>(sent, true);
    if (refreshed === "over") {
      signedOutFrom(sentWith);
      throw new ApiError(401, "You've been signed out. Sign in again.");
    }
    // Still signed in, only out of reach: the tokens stay.
    throw new ApiError(0, "Couldn't reach danitex. Try again shortly.");
  }
  // A sign-in with nothing to renew it (a demo session, which lasts its
  // hour and no longer) has simply ended: back to the signed-out screens,
  // rather than every screen failing until the person finds Sign out.
  if (res.status === 401 && sentWith && !tokens.refresh) {
    signedOutFrom(sentWith);
    throw new ApiError(401, "You've been signed out. Sign in again.");
  }
  let text: string;
  try {
    text = await res.text();
  } catch {
    // The body was cut on its way (a deploy, a dropped connection).
    throw new ApiError(0, "Couldn't reach danitex. Try again shortly.");
  }
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  // A web page where the API's answer should be (a proxy's or a Wi-Fi
  // login page's, with a 200): not danitex's, and not to be shown.
  if (res.ok && typeof data === "string" && /^\s*</.test(data)) {
    throw new ApiError(0, "Couldn't reach danitex. Try again shortly.");
  }
  if (!res.ok) {
    const r = refusal(data, res.status);
    throw new ApiError(res.status, r.message, r.reason);
  }
  return data as T;
}

// ── Typed calls ──────────────────────────────────────────────────────────
// Each is checked against the generated schema: the path must be one the
// API has for that method, and the body and answer are the API's own.

export const api = {
  get<P extends PathsWith<"get">>(path: P, ...[args]: Rest<P, "get">): Promise<Answer<P, "get">> {
    return request({ method: "GET", path: fillPath(path, args?.params as never) + queryString(args?.query as never), headers: args?.headers, public: args?.public, signal: args?.signal });
  },
  post<P extends PathsWith<"post">>(path: P, body: BodyOf<P, "post"> | undefined, ...[args]: Rest<P, "post">): Promise<Answer<P, "post">> {
    return request({ method: "POST", path: fillPath(path, args?.params as never) + queryString(args?.query as never), body: body ?? {}, headers: args?.headers, public: args?.public, signal: args?.signal, keepalive: args?.keepalive });
  },
  put<P extends PathsWith<"put">>(path: P, body: BodyOf<P, "put">, ...[args]: Rest<P, "put">): Promise<Answer<P, "put">> {
    return request({ method: "PUT", path: fillPath(path, args?.params as never) + queryString(args?.query as never), body, headers: args?.headers, public: args?.public, signal: args?.signal });
  },
  patch<P extends PathsWith<"patch">>(path: P, body: BodyOf<P, "patch">, ...[args]: Rest<P, "patch">): Promise<Answer<P, "patch">> {
    return request({ method: "PATCH", path: fillPath(path, args?.params as never) + queryString(args?.query as never), body, headers: args?.headers, public: args?.public, signal: args?.signal });
  },
  del<P extends PathsWith<"delete">>(path: P, ...[args]: Rest<P, "delete">): Promise<Answer<P, "delete">> {
    return request({ method: "DELETE", path: fillPath(path, args?.params as never) + queryString(args?.query as never), headers: args?.headers, public: args?.public, signal: args?.signal });
  },
  /** A multipart upload (a proof of payment, an assignment's file). */
  upload<P extends PathsWith<"post">>(path: P, form: FormData, ...[args]: Rest<P, "post">): Promise<Answer<P, "post">> {
    return request({ method: "POST", path: fillPath(path, args?.params as never) + queryString(args?.query as never), form, headers: args?.headers, public: args?.public, signal: args?.signal });
  },
};

export type { paths };
