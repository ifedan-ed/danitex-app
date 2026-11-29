// The account screens' rules, shared by both apps. Pure.
//
// Every sign-in and security change is made in the app (the owner,
// 2026-11-12: the phone is at least as secure as the website, and people
// are not sent there): the password, passkeys, the authenticator app and
// its recovery codes, the phone number, an email for a phone account, the
// places signed in, and deleting the account. The API keeps the changes
// that could hand an account to someone else for a recent sign-in; the app
// asks the person to confirm it's them when it says so
// (components/ConfirmItsYou.tsx).
import type { DeviceSession, SigninOverview } from "@/api/learn";
import type { components } from "@/api/schema";

/** One line for each part of sign-in & security, as the person reads it,
 * and the screen that changes it. */
export function securityLines(o: SigninOverview): { key: string; title: string; value: string; path: string }[] {
  const passkeys = (o.passkeys ?? []).length;
  return [
    { key: "password", title: "Password", value: o.password ? "Set" : "Not set: you sign in with codes", path: "/account/password" },
    { key: "passkeys", title: "Passkeys", value: passkeys ? `${passkeys} passkey${passkeys === 1 ? "" : "s"}` : "None", path: "/account/passkeys" },
    { key: "totp", title: "Authenticator app", value: o.totp ? (o.recovery_codes ? "On, with recovery codes" : "On") : "Off", path: "/account/authenticator" },
  ];
}

/** An account made with a phone number goes by a stand-in address. */
export function realEmail(email: string | undefined): boolean {
  return !!email && !email.endsWith("@nomail.danitex.org");
}

/** Whether two-step sign-in is on, and so the account well protected. */
export function twoStepOn(o: SigninOverview): boolean {
  return o.totp || (o.passkeys ?? []).length > 0;
}

/** A sign-in's name as people know it: "danitex Prep on iPhone", "Chrome on Windows". */
export function sessionLabel(s: DeviceSession): string {
  if (s.label) return s.label;
  return s.kind === "app" ? "danitex app" : "A browser";
}

/** This device first, then the most recently used. */
export function sortSessions(list: readonly DeviceSession[]): DeviceSession[] {
  return [...list].sort((a, b) => (a.current === b.current ? Date.parse(b.last_used_at) - Date.parse(a.last_used_at) : a.current ? -1 : 1));
}

/** The day an account deletion asked for now is due, as people say dates. */
export function dueWords(days: number, now = new Date()): string {
  return new Date(now.getTime() + days * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

// ── The account's emails (they come with GET /api/v1/auth/me/schools,
// features/shared/MySchools.tsx), as the website's EmailsPanel shows them.

export type EmailView = components["schemas"]["EmailView"];

/** Who added one of the person's own emails, said to them. An address a
 * school added that has never signed in is one that could still join their
 * account, so it says so (the website's emails.ts, `own`). */
export function addedByWords(e: Pick<EmailView, "added_by" | "vouched" | "used">): string {
  if (!e.added_by) return "Added by you";
  const who = `Added by ${e.added_by}`;
  if (!e.vouched) return who;
  if (e.used) return `${who}; signed in with it`;
  return `${who}; not signed in with yet. Not yours? Tell danitex support`;
}

/** The main email first, then the rest as they were added; a phone
 * account's stand-in address is not one the person can use, so it is left out. */
export function ownEmails(list: readonly EmailView[] | null | undefined): EmailView[] {
  return (list ?? []).filter((e) => realEmail(e.email)).sort((a, b) => (a.main === b.main ? Date.parse(a.added_at) - Date.parse(b.added_at) : a.main ? -1 : 1));
}
