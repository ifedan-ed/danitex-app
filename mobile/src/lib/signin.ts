// danitex's own sign-in, in the app (docs/signin.md): the website's steps,
// by the same API (/api/v1/auth/signin/*), with "app": true and a `device`
// so the server answers with a refresh token for this phone as well as the
// access token. No browser sheet and no redirect, as PedsHub's app does it.
//
// The pure parts are here, apart from the screens, so tests can hold them:
// what each answer means for the screen, what a refusal says, how a typed
// number is read, and how a scanned QR sign-in link is read.
import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js/min";

import type { components } from "@/api/schema";
import { ApiError, refusal, type Tokens } from "@/api/client";

type S = components["schemas"];
export type SigninConfig = S["SigninConfigBody"];
export type SigninAnswer = S["SigninBody"];

/** Where this phone's sign-ins are listed (Settings › Where you're signed
 * in); `os` is Platform.OS. */
export function deviceLabel(appName: string, os: string): string {
  return os === "ios" ? `${appName} on iPhone` : os === "android" ? `${appName} on Android` : `${appName} app`;
}

export type Screen =
  | { name: "done"; tokens: Tokens }
  | { name: "choose"; methods: string[] }
  | { name: "code" }
  | { name: "second"; methods: string[] }
  | { name: "setup" }
  | { name: "details" };

/** What the screen shows after an answer. An app sign-in always gets a
 * refresh token; one without is a server fault, said rather than kept
 * (the app could not stay signed in with it). */
export function screenFor(a: SigninAnswer): Screen {
  switch (a.status) {
    case "signed_in":
      if (!a.token?.access_token || !a.token.refresh_token) throw new ApiError(500, "Sign-in didn't finish. Try again.");
      return { name: "done", tokens: { access: a.token.access_token, refresh: a.token.refresh_token } };
    case "started":
      return { name: "choose", methods: a.methods ?? [] };
    case "code_sent":
      return { name: "code" };
    case "second_step":
      return { name: "second", methods: a.methods ?? [] };
    case "setup_second_step":
      return { name: "setup" };
    case "details_needed":
      return { name: "details" };
    default:
      throw new ApiError(500, "Sign-in didn't finish. Try again.");
  }
}

/** The first way in to offer after the address: a password when the account
 * has one, else the first code way in the API's own order (it lists them in
 * the order it prefers: for a number, its phone channels' order, WhatsApp
 * alone while texts are hidden), else a passkey. The others are offered
 * under it. */
export function firstWay(methods: string[], passkeyHere: boolean): "password" | CodeWay | "passkey" | null {
  if (methods.includes("password")) return "password";
  const code = methods.find((m): m is CodeWay => isCodeWay(m) && offeredNow(m, null, methods));
  if (code) return code;
  if (passkeyHere && methods.includes("passkey")) return "passkey";
  return null;
}

/** A refusal as thrown by the sign-in steps: the server's reason kept. */
export class SignInError extends ApiError {}

/** POST to the sign-in API, signed out, at the address being signed in to
 * (danitex Prep: app.danitex.org; danitex School: the school's own). */
export async function signinPost<T>(origin: string, path: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${origin}/api/v1${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new SignInError(0, "danitex could not be reached. Check your connection.", "offline");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const r = refusal(data, res.status);
    throw new SignInError(res.status, r.message, r.reason);
  }
  return data as T;
}

/** The address's sign-in settings: the ways in, who may join, and whether
 * codes go to phones here. Anything but an answer is thrown: the screen
 * says danitex could not be reached, with Try again. */
export async function signinConfig(origin: string): Promise<SigninConfig> {
  let res: Response;
  try {
    res = await fetch(`${origin}/api/v1/auth/signin/config`, { headers: { Accept: "application/json" } });
  } catch {
    throw new SignInError(0, "danitex could not be reached. Check your connection.", "offline");
  }
  if (!res.ok) {
    const r = refusal(await res.json().catch(() => null), res.status);
    throw new SignInError(res.status, r.message, r.reason);
  }
  return (await res.json()) as SigninConfig;
}

/** The countries offered first in the phone box, Nigeria chosen at start
 * (the owner: "country code auto nigeria select unless changed"). A number
 * typed with + and its code works for any country. */
export const COUNTRIES: { code: CountryCode; name: string; dial: string; flag: string }[] = [
  { code: "NG", name: "Nigeria", dial: "+234", flag: "🇳🇬" },
  { code: "GH", name: "Ghana", dial: "+233", flag: "🇬🇭" },
  { code: "BJ", name: "Benin", dial: "+229", flag: "🇧🇯" },
  { code: "CM", name: "Cameroon", dial: "+237", flag: "🇨🇲" },
  { code: "TG", name: "Togo", dial: "+228", flag: "🇹🇬" },
  { code: "SL", name: "Sierra Leone", dial: "+232", flag: "🇸🇱" },
  { code: "LR", name: "Liberia", dial: "+231", flag: "🇱🇷" },
  { code: "GM", name: "The Gambia", dial: "+220", flag: "🇬🇲" },
  { code: "KE", name: "Kenya", dial: "+254", flag: "🇰🇪" },
  { code: "ZA", name: "South Africa", dial: "+27", flag: "🇿🇦" },
  { code: "GB", name: "United Kingdom", dial: "+44", flag: "🇬🇧" },
  { code: "US", name: "United States", dial: "+1", flag: "🇺🇸" },
  { code: "CA", name: "Canada", dial: "+1", flag: "🇨🇦" },
];

/** A number as typed (0803 000 0123, or +44 7…) in international form for
 * the API, or null when it is not a valid number for its country. The
 * server checks again (internal/sms.Normalise); this only spares a round
 * trip and lets the screen say so at once. */
export function internationalNumber(typed: string, country: CountryCode): string | null {
  const t = typed.trim();
  if (!t) return null;
  const n = parsePhoneNumberFromString(t, t.startsWith("+") ? undefined : country);
  return n && n.isValid() ? n.number : null;
}

/** What was typed is a number, by the server's rule: no "@", and a + or at
 * least seven digits (docs/signin.md, Phone numbers). */
export function looksLikeNumber(typed: string): boolean {
  const t = typed.trim();
  if (t.includes("@")) return false;
  return t.startsWith("+") || (t.match(/\d/g) || []).length >= 7;
}

/** The QR sign-in id in what the camera read: the computer's sign-in page
 * shows https://<address>/qr/<id> (docs/signin.md, Signing in with a QR
 * code). Only a link to the address this phone is signed in to is read: a
 * QR pointing anywhere else is not a sign-in for this account here, and the
 * server would refuse it (qr_other_place) anyway. */
export function qrIdFrom(text: string, origin: string): string | null {
  const t = String(text || "").trim();
  const prefix = `${origin.replace(/\/+$/, "")}/qr/`;
  if (!t.toLowerCase().startsWith(prefix.toLowerCase())) return null;
  const id = t.slice(prefix.length).split(/[?#/]/)[0];
  return /^[A-Za-z0-9_-]{16,}$/.test(id) ? id : null;
}

/** The authenticator-app key in groups of four, as people copy it by hand. */
export function groupedKey(secret: string): string {
  return (secret.match(/.{1,4}/g) || []).join(" ");
}

/** The ways a code goes, as the API names them (sign-in `methods`, Confirm
 * it's you's `ways`), and the channel `/auth/signin/phone/send` takes
 * for each one sent to a phone: by text message (Robase) or by WhatsApp
 * (Twilio), whichever the server runs, in its order (docs/signin.md, Phone
 * numbers; SIGNIN_PHONE_CHANNELS: WhatsApp alone from 2026-11-15). The app
 * follows what the API returns and never guesses a channel. */
export type PhoneWay = "sms_code" | "whatsapp_code";
export type CodeWay = "email_code" | PhoneWay;
export const PHONE_WAYS: readonly PhoneWay[] = ["sms_code", "whatsapp_code"];

export function isCodeWay(m: string): m is CodeWay {
  return m === "email_code" || (PHONE_WAYS as string[]).includes(m);
}

/** The phone channel for a way (the API's `channel`: sms or whatsapp). */
export function channelOf(way: CodeWay): "email" | "sms" | "whatsapp" {
  return way === "email_code" ? "email" : way === "sms_code" ? "sms" : "whatsapp";
}

/** The way a phone code really went: the answer's `channel` says so (a
 * channel the server doesn't run goes by its default). Anything else is the
 * way asked. */
export function wentBy(asked: CodeWay, channel: string | undefined): CodeWay {
  if (asked === "email_code") return asked;
  return channel === "sms" ? "sms_code" : channel === "whatsapp" ? "whatsapp_code" : asked;
}

/** "We've sent a code …" for each way. */
export function sentWords(way: CodeWay, to: string): string {
  switch (way) {
    case "email_code": return `We've sent a code to ${to}.`;
    case "whatsapp_code": return `We sent a code to your WhatsApp, ${to}.`;
    default: return `We've sent a code to ${to} by text message.`;
  }
}

/** The link that sends the code another way ("Get the code by text message
 * instead"), for each way. */
export function otherWayWords(way: CodeWay): string {
  switch (way) {
    case "email_code": return "Email me a code instead";
    case "whatsapp_code": return "Get it on WhatsApp instead";
    default: return "Get it by text message instead";
  }
}

function isPhoneWay(way: string | null): way is PhoneWay {
  return way !== null && (PHONE_WAYS as readonly string[]).includes(way);
}

/** Only one phone way is a first choice: the first the API lists (ways, in
 * its order). A second, where texts and WhatsApp both run, is offered once
 * a code went to the phone, as "Get it … instead", the same code (the owner,
 * 2026-11-14: never two equal choices). Every other way is offered as it
 * is. */
export function offeredNow(way: string, current: string | null, ways: readonly string[]): boolean {
  return !isPhoneWay(way) || way === ways.find(isPhoneWay) || isPhoneWay(current);
}

/** The ways a number may be sent its first code, as buttons: the first
 * phone way the API lists only (offeredNow), as on the website's phone
 * screen. */
export function phoneChoices(methods: readonly string[]): PhoneWay[] {
  return methods.filter((w): w is PhoneWay => isPhoneWay(w) && offeredNow(w, null, methods));
}

/** The ways a new account's number may be sent its code. Before there is
 * an account there are no `methods`; the address's sign-in settings say
 * whether codes go to phones at all (`phone`) and by which channels, the
 * first first (`phone_channels`), as the website's phoneWays. */
export function joinPhoneChoices(config: { phone?: boolean; phone_channels?: readonly string[] | null } | null | undefined): PhoneWay[] {
  if (!config?.phone) return [];
  return (config.phone_channels ?? []).map((c): PhoneWay | null => (c === "whatsapp" ? "whatsapp_code" : c === "sms" ? "sms_code" : null))
    .filter((w): w is PhoneWay => w !== null);
}

/** The one phone way's button before any code has gone. */
export const firstPhoneWords: Record<PhoneWay, string> = { sms_code: "Text me a code", whatsapp_code: "Send a code to my WhatsApp" };

/** The code ways the API offers, in its order, apart from the one in use:
 * what the code screen offers as the other ways. */
export function otherWays(methods: string[], current: CodeWay | null): CodeWay[] {
  return methods.filter(isCodeWay).filter((m) => m !== current && offeredNow(m, current, methods));
}

/** A sign-in with nothing to choose: one phone way and no password or
 * passkey here, so the code goes at once, with no button first (WhatsApp
 * alone, 2026-11-15). */
export function sendsAtOnce(methods: readonly string[], passkeyHere: boolean): boolean {
  return methods.filter(isPhoneWay).length === 1 && !methods.includes("password") && !(passkeyHere && methods.includes("passkey"));
}
