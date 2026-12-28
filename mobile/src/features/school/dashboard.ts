// What Home shows for who is signed in to the school: the daily things of
// the view they are in (lib/roles.ts: the office, staff, parent or student),
// in the order they are reached for. Someone with several roles in one view
// (a teacher who is also a house master) gets each role's tiles, the
// teacher's first; someone with roles in several views (a principal with a
// child at the school) switches view, as on the website (the owner,
// 2026-11-13), and sees one view's tiles at a time. Pure, so tests hold it.
import type { IconName } from "@/components/Icon";
import type { RoleFlags } from "@/lib/roles";

/** A tile opens an app screen (href, a route), or with web a page of the
 * school's website (href, a path there): the bursary's fees have no
 * phone screen of their own, so the bursar's tile opens the website's. */
export type Tile = { key: string; title: string; sub: string; icon: IconName; href: string; web?: boolean };

/** What a tile may know beyond the roles. formArms: the arms the teacher
 * is form teacher of this year (my-classes form_arms), and sessionId the
 * year's; undefined while they are not known. */
export type TileFacts = { formArms?: { id: number; name: string; level_name: string }[]; sessionId?: number;
  /** The school boards (lib/boarding.ts); false hides roll call and leave. */
  boarding?: boolean;
  /** The school's own library has books (my-roles school_books). */
  schoolBooks?: boolean };

/** Where a teacher's "Take the register" goes: their one form class's
 * register itself; with several (or before they are known), the form
 * classes on Scores (show=forms), not the top of Scores, where the
 * register sat under every subject they teach (cloud test 2026-11-20). */
export function registerHref(facts: TileFacts): string {
  const arms = facts.formArms;
  if (arms?.length === 1 && facts.sessionId) {
    const a = arms[0];
    return `/school/register/${a.id}?session=${facts.sessionId}&name=${encodeURIComponent(`${a.level_name} ${a.name}`)}`;
  }
  return "/scores?show=forms";
}

/** The view's tiles, each screen once; r is the roles in the view
 * (SchoolRoles from useSchoolRoles is already narrowed to it). */
export function tilesFor(r: RoleFlags, facts: TileFacts = {}): Tile[] {
  const t: Tile[] = [];
  const add = (x: Tile) => { if (!t.some((y) => y.key === x.key)) t.push(x); };
  // Staff ask for leave for a student who may have no phone; a student or
  // parent asks for their own.
  // A day school (boarding off) has no roll call and no leave to ask for.
  const boarding = facts.boarding !== false;
  const staffLeave = boarding && (r.office || r.gate || r.houseMaster);
  if (r.office || r.teaches) {
    // The office's Scores lists every class (my-classes every=true).
    add({ key: "scores", title: "Enter scores", sub: r.office ? "Every class's mark sheets" : "Your subjects' mark sheets", icon: "edit", href: "/scores" });
    // The office may open any class's register; a teacher only their form
    // classes' (the API refuses others), which the Scores tab lists. A
    // teacher known to have no form class gets no register tile: it led to
    // Scores, where there was none to take (walkthrough 2026-11-16).
    if (r.office) add({ key: "register", title: "Attendance", sub: "Every class's register today", icon: "check", href: "/school/registers" });
    else if (facts.formArms?.length !== 0) add({ key: "register", title: "Take the register", sub: "Your form class's attendance", icon: "check", href: registerHref(facts) });
  }
  if (r.teaches && !r.office) add({ key: "timetable", title: "Timetable", sub: "Your week, and your classes'", icon: "calendar", href: "/school/timetable" });
  if (r.office) add({ key: "post", title: "Post a notice", sub: "To students, parents or staff", icon: "bell", href: "/school/notice-new" });
  if (r.office || r.teaches) add({ key: "messages", title: "Messages", sub: "From parents", icon: "chat", href: "/school/messages" });
  if (r.gate) add({ key: "gate", title: "The gate", sub: "Tick students in and out", icon: "exit", href: "/school/gate" });
  // The driver records the bus on the gate's screen (Gate.tsx, gateWays).
  if (r.driver) add({ key: "gate", title: "The bus", sub: "Tick students on and off", icon: "bus", href: "/school/gate" });
  if (r.librarian || r.office) add({ key: "school-library", title: "School library", sub: "Lend and take back books", icon: "book", href: "/school/library-desk" });
  // The bursary's invoices and payments are on the website alone.
  if (r.bursar && !r.office) add({ key: "fees-office", title: "School fees", sub: "On the website", icon: "money", href: "/staff/fees", web: true });
  if (boarding && r.houseMaster) add({ key: "rollcall", title: "Roll call", sub: "Who is in the house", icon: "users", href: "/school/roll-call" });
  if (staffLeave) add({ key: "leave", title: "Leave", sub: "Ask for a student, and who is out", icon: "calendar", href: "/school/leave" });
  if (r.parent) {
    add({ key: "fees", title: "School fees", sub: "Invoices, paying, receipts", icon: "money", href: "/school/fees" });
    add({ key: "results", title: "Results", sub: "Report cards", icon: "award", href: "/results" });
    add({ key: "timetable", title: "Timetable", sub: "Your children's lessons", icon: "calendar", href: "/school/timetable" });
    add({ key: "messages", title: "Message the form teacher", sub: "About your child", icon: "chat", href: "/school/messages" });
    add({ key: "assignments", title: "Assignments", sub: "What your children were set", icon: "clipboard", href: "/school/assignments" });
  }
  if (r.student) {
    add({ key: "results", title: "My results", sub: "Report cards", icon: "award", href: "/results" });
    add({ key: "timetable", title: "Timetable", sub: "Your class's lessons", icon: "calendar", href: "/school/timetable" });
    add({ key: "assignments", title: "Assignments", sub: "Classwork and projects", icon: "clipboard", href: "/school/assignments" });
    add({ key: "exams", title: "My exams", sub: "Sit them here, and see your results", icon: "timer", href: "/school/exams" });
  }
  if (boarding && (r.student || r.parent)) add({ key: "leave", title: "Leave", sub: "Exeat from the hostel", icon: "calendar", href: "/school/leave" });
  if (facts.schoolBooks && r.roles.length) add({ key: "my-library-books", title: "My library books", sub: r.parent ? "What your children have, and when it is due" : "What you have, and when it is due", icon: "bookmark", href: "/school/my-library-books" });
  // A driver's, librarian's or bursar's day has one tile of its own; the school's
  // notices sit beside it so Home is not a single lonely card.
  if (r.driver || r.bursar || r.librarian) add({ key: "notices", title: "Notices", sub: "From the school office", icon: "bell", href: "/notices" });
  return t;
}

/** The School app's tabs for the view's roles, in order: Home, the daily
 * thing of the view (Scores for the office and teachers, who enter and
 * correct marks; Results for a student or a parent), Notices and More. */
export function tabsFor(r: RoleFlags): { name: string; title: string; icon: IconName }[] {
  return [
    { name: "index", title: "Home", icon: "home" },
    ...(r.teaches || r.office ? [{ name: "scores", title: "Scores", icon: "edit" as IconName }] : []),
    ...(r.student || r.parent ? [{ name: "results", title: "Results", icon: "award" as IconName }] : []),
    { name: "notices", title: "Notices", icon: "bell" },
    { name: "more", title: "More", icon: "menu" },
  ];
}

/** How a person may record at the gate, as the API allows it
 * (schools.MayRecordAtGate): the office anything, the gateman the gate,
 * the bus driver the bus. Held roles, not the view's: what may be done. */
export function gateWays(r: Pick<RoleFlags, "office" | "gate" | "driver">): ("gate" | "bus")[] {
  if (r.office) return ["gate", "bus"];
  return [...(r.gate ? ["gate" as const] : []), ...(r.driver ? ["bus" as const] : [])];
}

/** What More's "Open the school's website" offers the view: the office's
 * setup is no use as a promise to a student or a parent (walkthrough
 * 2026-11-15), so each view is told what it will find there. */
export function websiteSub(r: RoleFlags, boarding = true): string {
  if (r.office) return "Setup, staff, report card design and more";
  if (r.teaches) return "Mark sheets, exams, question bank and more";
  if (r.bursar) return "Fees, invoices and receipts";
  // A day school keeps its houses (for sports), with no leave.
  if (r.gate || r.houseMaster) return boarding ? "Houses, leave and the gate" : "Houses and the gate";
  if (r.driver) return "The gate and the bus";
  if (r.librarian) return "The school library's books and settings";
  if (r.parent) return "Results, fees and more";
  if (r.student) return "Results, exams and more";
  return "The school's own pages";
}

/** The newest notice for the view: a staff notice ("Mark sheets due") is
 * not news in a parent's or student's view of somebody who also teaches.
 * The API lists the notices for every role held, newest first, each with
 * its audience; without a view, the newest of them all. */
export function latestNotice<T extends { audience?: readonly string[] | null }>(list: readonly T[] | null | undefined, view: string | undefined): T | undefined {
  const all = list ?? [];
  const want = view === "office" || view === "staff" ? "staff" : view === "parent" ? "parents" : view === "student" ? "students" : undefined;
  return want ? all.find((n) => (n.audience ?? []).includes(want)) : all[0];
}

/** A greeting by the hour in Lagos. */
export function greeting(now: Date = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
