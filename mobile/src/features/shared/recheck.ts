// Confirming it's you before a security change, in both apps (docs/signin.md,
// "Confirming it's you in the apps"). Pure: the screens are in
// components/ConfirmItsYou.tsx.
//
// An app's sign-in lasts until it is signed out, so it is never "recent" by
// itself, and the API refuses the changes that could hand an account to
// somebody else (reason "reauth") until the person confirms it's them. The
// app does not guess when that is due: it makes the change, and only when
// the API says "reauth" does it ask, then makes the change again. The API
// stays the one gate.
import { ApiError } from "@/api/client";
import { isCodeWay, type CodeWay } from "@/lib/signin";

/** A way to confirm: the API's names (GET /auth/me/recheck). */
export type RecheckWay = "passkey" | "password" | CodeWay;

/** Whether a refusal is the API asking for a recent sign-in. */
export function isReauth(e: unknown): boolean {
  return e instanceof ApiError && e.status === 403 && e.reason === "reauth";
}

/** The ways to offer, in the API's order (best first), leaving out a
 * passkey this phone cannot use (the web build, an old phone). */
export function recheckChoices(ways: readonly string[], passkeyHere: boolean): RecheckWay[] {
  return ways.filter((w): w is RecheckWay => w === "password" || isCodeWay(w) || (w === "passkey" && passkeyHere));
}

/** The words on each way's button: one line on a small phone, so where a
 * code goes is said under the buttons (codesGoTo), not on them. */
export function recheckWords(way: RecheckWay): string {
  switch (way) {
    case "passkey": return "Use your passkey";
    case "password": return "Type your password";
    case "email_code": return "Email me a code";
    case "sms_code": return "Text me a code";
    case "whatsapp_code": return "Send a code to my WhatsApp";
  }
}

/** Where the offered codes go, or null when no code way is offered. */
export function codesGoTo(ways: readonly RecheckWay[], to: { email?: string; phone?: string }): string | null {
  const where = [ways.includes("email_code") ? to.email : "", ways.some((w) => w === "sms_code" || w === "whatsapp_code") ? to.phone : ""].filter(Boolean);
  return where.length ? `Codes go to ${where.join(" or ")}.` : null;
}
