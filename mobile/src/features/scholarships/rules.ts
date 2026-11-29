// The scholarship screens' rules, pure so they are tested without a server
// (docs/scholarships.md, docs/scholarship-programmes.md). Copied from the
// website's web/src/scholarships/rules.ts, web/src/programmes/rules.ts,
// web/src/programmes/formEditor.ts (words), web/src/programmes/FormFields.tsx
// (answered) and web/src/scholarships/ScholarshipsBoard.tsx (examWhen,
// programmeFacts); keep them in step. Only what a candidate's screens use
// is here; the organisers' rules stay on the website. Added for the app:
// what a registration may do next (nextStep) and what the form still needs
// (missingForRegister), which the website works out inline in its JSX.
import type { components } from "@/api/schema";

type S = components["schemas"];
export type PublicScholarship = S["PublicScholarship"];
export type MyScholarship = S["MyScholarship"];
export type FeedAnnouncement = S["FeedAnnouncement"];
export type PublicProgramme = S["PublicProgramme"];
export type FormQuestion = S["FormQuestion"];
export type MyApplication = S["MyApplication"];
export type WantedDocument = S["WantedDocument"];
export type SitResult = S["Post-api-v1-scholarships-sit-resultResponse"];

const LAGOS = "Africa/Lagos";

/** When the paper may be sat, as the public page and the emails say it. */
export function windowText(from: string | null | undefined, until: string | null | undefined, now = new Date()): string {
  const f = from ? new Date(from) : null;
  const u = until ? new Date(until) : null;
  // Built from the parts rather than toLocaleString's own sentence, which
  // changes with the ICU version ("Saturday, 6 March 2027 at 09:00").
  const say = (d: Date) => {
    const parts = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false, timeZone: LAGOS }).formatToParts(d);
    const part = (type: string) => parts.find((x) => x.type === type)?.value ?? "";
    return `${part("weekday")} ${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")}`;
  };
  if (u && now >= u) return `The exam closed on ${say(u)}.`;
  if (f && u) return `Sit it from ${say(f)} until ${say(u)} (Nigerian time).`;
  if (f) return `Sit it from ${say(f)} (Nigerian time).`;
  if (u) return `Sit it any time until ${say(u)} (Nigerian time).`;
  return "Sit it as soon as your PIN arrives.";
}

/** A moment in Nigerian time as the pages write it: "Friday 15 January
 * 2027, 23:59". */
function nigerianDateTime(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false, timeZone: LAGOS }).formatToParts(d);
  const part = (type: string) => parts.find((x) => x.type === type)?.value ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")} ${part("year")}, ${part("hour")}:${part("minute")}`;
}

/** Registration is taken now: the programme is open and its closing time
 * (docs/scholarship-programmes.md, "When registration closes") has not
 * come. The API already answers a programme past its date as closed; this
 * also covers a screen left open across the moment, so the form goes
 * rather than ending in the API's refusal. */
export function registering(status: string, closesAt: string | null | undefined, now = new Date()): boolean {
  return status === "open" && (!closesAt || now < new Date(closesAt));
}

/** What a page says of registration: when it closes while open, when it
 * closed once it has, nothing for an open one with no date. A programme
 * closed by hand before its date did not close on that date, so the date
 * is only named once it has passed. As the website's rules.ts. */
export function registrationText(status: string, closesAt: string | null | undefined, now = new Date()): string {
  const closes = closesAt ? new Date(closesAt) : null;
  if (registering(status, closesAt, now)) return closes ? `Registration closes on ${nigerianDateTime(closes)} (Nigerian time).` : "";
  return closes && now >= closes ? `Registration closed on ${nigerianDateTime(closes)} (Nigerian time).` : "Registration has closed.";
}

/** The few words a card says of registration: "Apply by 15 January 2027". */
export function registrationFact(status: string, closesAt: string | null | undefined, now = new Date()): string {
  if (!registering(status, closesAt, now)) return "Registration closed";
  if (!closesAt) return "Registering now";
  return `Apply by ${new Date(closesAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: LAGOS })}`;
}

/** One programme's line on its organisation's page: whether it registers
 * now (by its closing time too), and whether its winners are out. */
export function orgProgrammeLine(p: Pick<PublicProgramme, "status" | "registration_closes_at" | "winners_published">, now = new Date()): string {
  return `${registrationFact(p.status, p.registration_closes_at, now)}${p.winners_published ? " · winners announced" : ""}`;
}

/** A score as a result shows it: "66.67 / 100", or a dash before they sit. */
export function scoreText(score: number | null | undefined, total: number): string {
  if (score === null || score === undefined) return "—";
  const s = Number.isInteger(score) ? String(score) : score.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
  return total > 0 ? `${s} / ${total}` : s;
}

/** Where an application stands, as the applicant reads it on their own page. */
export const stageLabel: Record<string, string> = {
  applied: "Applied",
  shortlisted: "Shortlisted",
  invited: "Invited to sit",
  interview: "Invited to the interview",
  not_selected: "Not selected this time",
};

export const modeLabel: Record<string, string> = { online: "Online on danitex", paper: "On paper at a centre" };

export const nigerianStates = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta",
  "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi",
  "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers",
  "Sokoto", "Taraba", "Yobe", "Zamfara",
] as const;

export type Level = "primary" | "junior_secondary" | "senior_secondary" | "tertiary";
export const levels: Level[] = ["primary", "junior_secondary", "senior_secondary", "tertiary"];
export const levelLabel: Record<Level, string> = {
  primary: "Primary", junior_secondary: "JSS", senior_secondary: "SSS", tertiary: "University or college",
};

/** Who it is for, in a few words: "SSS · Delta, Rivers", or anyone. */
export function audienceText(states: readonly string[] | null | undefined, lv: readonly string[] | null | undefined): string {
  const parts: string[] = [];
  if (lv && lv.length > 0) parts.push(lv.map((l) => levelLabel[l as Level] ?? l).join(", "));
  if (states && states.length > 0) parts.push(states.length > 4 ? `${states.slice(0, 3).join(", ")} and ${states.length - 3} more states` : states.join(", "));
  return parts.length > 0 ? parts.join(" · ") : "Any level, anywhere in Nigeria";
}

export const announcementLabel: Record<string, string> = { news: "News", dates: "Dates", shortlist: "Shortlist", venue: "Venue", results: "Results" };
export const announcementTone: Record<string, "neutral" | "info" | "ok" | "warn"> = {
  news: "neutral", dates: "info", shortlist: "ok", venue: "warn", results: "ok",
};

/** When an announcement was posted: "11 Nov 2026". */
export function postedOn(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: LAGOS });
}

export const awardKindLabel: Record<string, string> = { cash: "Cash", tuition: "Tuition", device: "Device", books: "Books", other: "Other" };

/** Kobo as a prize is said: whole naira without the kobo when there are none. */
export function naira(kobo: number): string {
  const whole = Math.floor(kobo / 100);
  const rest = kobo % 100;
  const n = whole.toLocaleString("en-GB");
  return rest ? `₦${n}.${String(rest).padStart(2, "0")}` : `₦${n}`;
}

/** Age in whole years on a day, both as dates in Nigeria (UTC+1, no summer
 * time), as the API counts it. */
export function ageOn(dob: string, now = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const lagos = new Date(now.getTime() + 60 * 60 * 1000);
  const y = lagos.getUTCFullYear(), mo = lagos.getUTCMonth() + 1, d = lagos.getUTCDate();
  let age = y - Number(m[1]);
  if (mo < Number(m[2]) || (mo === Number(m[2]) && d < Number(m[3]))) age--;
  return age;
}

/** A programme's age range in words, as its page's facts say it. */
export function ageRange(min?: number | null, max?: number | null): string {
  if (min && max) return `Ages ${min} to ${max}`;
  if (min) return `Aged ${min} or over`;
  return `Aged ${max} or under`;
}

/** Why a date of birth falls outside the programme's ages, said as soon as it
 * is chosen rather than after Register (the API refuses it all the same);
 * null inside them or before a whole date. Copied from
 * web/src/programmes/rules.ts. */
export function ageProblem(rules: { min_age?: number | null; max_age?: number | null } | null | undefined, dob: string, now = new Date()): string | null {
  const age = ageOn(dob, now);
  const min = rules?.min_age, max = rules?.max_age;
  if (age === null || (!min && !max)) return null;
  if ((min && age < min) || (max && age > max)) return `${ageRange(min, max)}: on this date of birth the candidate is ${age}.`;
  return null;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]?.toUpperCase() ?? "").join("");
}

/** The exam's day for a paper sitting, otherwise its window. */
export function examWhen(s: { mode: string; selection: boolean; sits_from?: string | null; sits_until?: string | null }, now = new Date()): string {
  if (s.mode === "paper" && s.sits_from) {
    return `Exam ${new Date(s.sits_from).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: LAGOS })}`;
  }
  if (s.selection && !s.sits_from && !s.sits_until) return "Exam date to be announced";
  return windowText(s.sits_from, s.sits_until, now).replace(/\.$/, "");
}

/** What a programme is, in a few words each: who it is for, how and when it is sat. */
export function programmeFacts(s: Pick<PublicScholarship, "status" | "registration_closes_at" | "states" | "levels" | "mode" | "selection" | "sits_from" | "sits_until">, now = new Date()): string[] {
  const out: string[] = [];
  // Closed, or the date to apply by; an open one with no date says nothing
  // (the list is of the ones registering).
  if (!registering(s.status, s.registration_closes_at, now) || s.registration_closes_at) out.push(registrationFact(s.status, s.registration_closes_at, now));
  out.push(audienceText(s.states, s.levels), modeLabel[s.mode] ?? s.mode);
  if (s.selection) out.push("By invitation after review");
  out.push(examWhen(s, now));
  return out;
}

export function words(s: string): number {
  return s.split(/\s+/).filter(Boolean).length;
}

/** Whether every required question of the organisers' own has an answer,
 * and no essay is over its word limit. */
export function answered(questions: readonly FormQuestion[], answers: Record<string, string>): boolean {
  return questions.every((q) => (!q.required || (answers[q.key] ?? "").trim() !== "")
    && (q.kind !== "essay" || words(answers[q.key] ?? "") <= (q.max_words ?? 0)));
}

/** What one registration of the learner's may do next, in the order the
 * website's application card offers it: sitting is for an online paper the
 * candidate is registered for (and, by invitation, invited to); the result
 * once it is published and they sat. */
export function nextStep(r: Pick<MyScholarship, "mode" | "candidate_status" | "selection" | "stage" | "results_published">): "sit" | "result" | null {
  if (r.results_published && r.candidate_status === "sat") return "result";
  if (r.mode === "online" && r.candidate_status === "registered" && (!r.selection || r.stage === "invited")) return "sit";
  return null;
}

export type RegisterFields = {
  first_name: string; last_name: string; date_of_birth: string; email: string; phone: string; school: string; state: string;
  centre: string;
};

/** What the registration form still needs, in the form's own order, so the
 * button can say it rather than sit greyed out with no reason (the website
 * only disables it). Empty when it may be sent. */
export function missingForRegister(p: Pick<PublicProgramme, "form" | "mode" | "selection" | "centres">, f: RegisterFields,
  answers: Record<string, string>, now = new Date()): string[] {
  const v = (k: keyof RegisterFields) => f[k].trim();
  const out: string[] = [];
  if (!v("first_name")) out.push("the first name");
  if (!v("last_name")) out.push("the surname");
  const age = ageOn(v("date_of_birth"), now);
  if (age === null) out.push("the date of birth");
  if (!v("email") && !v("phone")) out.push("an email or a phone number");
  if (!v("school")) out.push("the school");
  if (!v("state")) out.push("the state");
  if (p.mode === "paper" && !p.selection && (p.centres ?? []).length > 0 && !v("centre")) out.push("the centre");
  if (!answered(p.form ?? [], answers)) out.push("the organisers’ questions");
  return out;
}

export type PublicWinner = S["PublicWinner"];
export type ProgrammeSection = S["Section"];

/** Where a candidate or family gets help, a lost PIN included: the help
 * centre, whose Ike hands a question to the help desk (there is no
 * PIN reissue of its own: a person checks who is asking). */
export const helpURL = (siteURL: string) => `${siteURL.replace(/\/+$/, "")}/schools/help`;

/** Winners grouped by award, in the order the API gives them (award, then
 * score). Copied from web/src/programmes/public/WinnersPublicPage.tsx. */
export function byAward(winners: readonly PublicWinner[]): { award: string; winners: PublicWinner[] }[] {
  const out: { award: string; winners: PublicWinner[] }[] = [];
  for (const w of winners) {
    const last = out[out.length - 1];
    if (last && last.award === w.award) last.winners.push(w);
    else out.push({ award: w.award, winners: [w] });
  }
  return out;
}

/** The list said as English: "a, b and c". */
export function listed(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
