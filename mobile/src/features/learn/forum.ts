// The forums' rules the phone needs before it asks (docs/forum.md): what a
// person can do with a study group from where they stand in it, an invite
// code as people type it, the reasons a post can be reported, how a
// blocked person is listed, and a notification's line and a forum name's
// rules (the website's own, web/src/forum/rules.ts). Pure, so tests hold them; the server decides in
// the end.
import type { components } from "@/api/schema";
import { when } from "@/features/shared/when";
import { nameProblems, notificationText } from "../../../../web/src/forum/rules";

export type GroupStanding = { my_status: "" | "active" | "requested"; my_role: "" | "owner" | "admin" | "member"; visibility: "public" | "private" };

/** The one button a group's page offers: join a public group at once, ask
 * to join a private one, wait while asked (and withdraw it), leave as a
 * member. The owner cannot leave: they hand the group on first, from its
 * member list. */
export function groupAction(g: GroupStanding): "join" | "ask" | "requested" | "leave" | "owner" {
  if (g.my_status === "requested") return "requested";
  if (g.my_status === "active") return g.my_role === "owner" ? "owner" : "leave";
  return g.visibility === "public" ? "join" : "ask";
}

/** An invite code as typed ("abcd-efgh jk"): ten of its letters, in capitals,
 * or null when it cannot be one (no 0, 1, O or I is ever in a code). */
export function inviteCode(typed: string): string | null {
  const c = typed.toUpperCase().replace(/[\s-]/g, "");
  return /^[A-HJ-NP-Z2-9]{10}$/.test(c) ? c : null;
}

export type ReportReason = "spam" | "abuse" | "off_topic" | "answer_leak" | "personal_info" | "other";

/** The reasons, as the website words them; "other" needs a note. */
export const REPORT_REASONS: [ReportReason, string][] = [
  ["spam", "Spam or advertising"],
  ["abuse", "Rude, bullying or hateful"],
  ["off_topic", "Off topic"],
  ["answer_leak", "Answers to a live exam"],
  ["personal_info", "Someone's personal details"],
  ["other", "Something else"],
];

/** Whether a report can be sent: a reason, and a note when it is "other". */
export function reportReady(reason: ReportReason | null, note: string): boolean {
  return !!reason && (reason !== "other" || note.trim().length >= 3);
}

/** One line under a blocked person's name in Account: their handle, whether
 * they are blocked or only muted (a mute folds their posts away in threads;
 * the list undoes both), and since when. */
export function blockLine(handle: string, kind: "mute" | "block", at: string, now = Date.now()): string {
  const since = when(at, now);
  return `@${handle} · ${kind === "block" ? "blocked" : "muted"}${since ? ` ${since}` : ""}`;
}

// ── Notifications and the forum name (web/src/forum/rules.ts) ────────────
// The website's own words for a notification and its rules for a forum
// name, read across the repo (metro.config.js), so both say the same.

export { nameProblems };

type ForumNotification = components["schemas"]["ForumNotification"];

/** A notification's line, and the app's screen it opens: its thread on the
 * page that holds the post (the thread screen asks the server which), or
 * the group it is about. */
export function notificationLine(n: ForumNotification): { text: string; route: string } {
  const text = notificationText(n as never).text;
  if (n.kind === "group_request" || n.kind === "group_joined") return { text, route: n.group_id ? `/forums/group/${n.group_id}` : "/forums/groups" };
  return { text, route: n.thread_id ? `/forums/thread/${n.thread_id}${n.post_id ? `?post=${n.post_id}` : ""}` : "/forums" };
}

export type GroupRole = "owner" | "admin" | "member";
export type MemberAction = "admin" | "member" | "owner" | "remove";

/** What the person running a group may do to one of its members, as the
 * website's member menu offers: the owner makes admins and plain members,
 * hands the group over and removes anyone but themself; an admin removes
 * plain members only (the server checks again). */
export function memberActions(me: { my_role: "" | GroupRole; manage: boolean }, them: { role: GroupRole }): MemberAction[] {
  const out: MemberAction[] = [];
  const owner = me.my_role === "owner";
  if (owner && them.role !== "owner") out.push(them.role === "admin" ? "member" : "admin", "owner");
  if ((owner && them.role !== "owner") || (me.manage && them.role === "member")) out.push("remove");
  return out;
}

/** What the server would refuse in a group's settings (the website's groupProblems). */
export function groupProblems(g: { name: string; max_members: number; subject_ids: number[] }, limit: number): string[] {
  const out: string[] = [];
  const n = [...g.name.trim()].length;
  if (n < 3 || n > 80) out.push("Give the group a name of 3 to 80 characters.");
  if (!Number.isInteger(g.max_members) || g.max_members < 2 || g.max_members > limit) out.push(`A group holds 2 to ${limit} members.`);
  if (g.subject_ids.length > 5) out.push("Choose at most five subjects.");
  return out;
}

/** An invite code as the owner reads it out: two halves of five. */
export function codeShown(code: string): string {
  return code.length > 5 ? `${code.slice(0, 5)}-${code.slice(5)}` : code;
}

/** A group's invite as a link on the platform's address: the website's
 * invite page opens it (web/src/forum/InvitePage.tsx, signing in first when
 * needed), and so does this app's invite screen (lib/links). Shared with
 * the code, so a friend taps rather than types. */
export function inviteLink(host: string, code: string): string {
  return `https://${host}/forums/invites/${codeShown(code)}`;
}
