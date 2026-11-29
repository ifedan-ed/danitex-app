// SAT-style practice's rules for the screens (docs/prep.md, SAT practice;
// the website's web/src/prep/sat/sat.ts). The server deals, routes and
// scores; these only lay things out, so the tests hold them.
import type { components } from "@/api/schema";

type S = components["schemas"];
export type SatSetup = S["SatSetupBody"];
export type SatMock = S["SatMockView"];
export type SatDomain = S["SatDomainView"];
export type SatResult = S["SatResult"];
export type Band = S["Band"];
export type SatSection = "rw" | "math";

export const sectionName = (s: string): string => (s === "rw" ? "Reading and Writing" : "Math");

// The words beside every band. SAT is the College Board's trademark and the
// College Board has nothing to do with danitex.
export const notOfficial = "Estimate, not an official SAT score.";
export const trademark = "SAT is a registered trademark of the College Board, which has nothing to do with danitex.";
// The College Board's free full-length practice tests, in its Bluebook app;
// Desmos's free graphing calculator, opened in the browser (its terms for
// embedding have not been checked, as on the website).
export const bluebookURL = "https://bluebook.collegeboard.org/";
export const desmosURL = "https://www.desmos.com/calculator";

/** A domain practised from the SAT page deals a sitting's worth. */
export const PRACTICE_COUNT = 10;

export function bandText(b: Band): string {
  return `${b.low}–${b.high}`;
}

export function minutes(n: number): string {
  return `${n} minute${n === 1 ? "" : "s"}`;
}

/** "Reading and Writing · Module 2 of 2" */
export function moduleLabel(section: string, module: number): string {
  return `${sectionName(section)} · Module ${module} of 2`;
}

// A student-produced response as the SAT's box takes it (digits, one point,
// one slash and a minus sign first; five characters, six with the minus),
// and how it reads under the box: the website's own rules (web/src/prep/
// sat/sat.ts, which imports nothing at run time), so the phone's box takes
// exactly what the website's does.
export { gridInClean, gridInMax, gridInPreview } from "../../../../web/src/prep/sat/sat";

/** The break's time left, in seconds, by the server's clock. */
export function breakLeft(mock: Pick<SatMock, "break_ends_at">, now: number): number {
  if (!mock.break_ends_at) return 0;
  return Math.max(0, Math.round((Date.parse(mock.break_ends_at) - now) / 1000));
}

/** Where a mock in the list goes next, and what its button says. */
export function mockLink(m: Pick<SatMock, "id" | "state">): { to: string; label: string } {
  if (m.state === "finished") return { to: `/prep/sat/${m.id}/result`, label: "See result" };
  return { to: `/prep/sat/${m.id}`, label: m.state === "break" ? "Back from the break" : "Carry on" };
}

export type SectionsChoice = "both" | "rw" | "math";

/** The sections a choice sits. */
export function chosenSections(c: SectionsChoice): SatSection[] {
  return c === "both" ? ["rw", "math"] : [c];
}

/** What a mock of these sections and this length is: each section's
 * questions and minutes a module (a short test is a quarter, its time in
 * proportion, rounded up), as the plan under the Start button says. */
export function plan(setup: Pick<SatSetup, "sections">, sections: SatSection[], length: "full" | "short"): { name: string; questions: number; minutes: number }[] {
  return (setup.sections ?? []).filter((s) => sections.includes(s.section)).map((s) => ({
    name: s.name,
    questions: length === "short" ? s.short_questions : s.full_questions,
    minutes: length === "short" ? Math.ceil((s.minutes * s.short_questions) / s.full_questions) : s.minutes,
  }));
}

/** A domain's practice: the questions it has, or why it cannot start. */
export function domainLine(d: Pick<SatDomain, "available">): string {
  const a = d.available;
  if (a.total === 0) return "No questions yet";
  return `${a.total} question${a.total === 1 ? "" : "s"} · easy ${a.easy}, medium ${a.medium}, hard ${a.hard}`;
}

/** Options crossed out, per question (the SAT's answer eliminator): a
 * convenience kept on the phone for the module, never sent anywhere. */
export type Strikes = Record<number, string[]>;

export function toggleStrike(strikes: Strikes, qid: number, option: string): Strikes {
  const now = strikes[qid] ?? [];
  return { ...strikes, [qid]: now.includes(option) ? now.filter((o) => o !== option) : [...now, option] };
}

/** Choosing an option takes its cross off: a crossed-out choice is a contradiction. */
export function unstrike(strikes: Strikes, qid: number, option: string): Strikes {
  const now = strikes[qid] ?? [];
  return now.includes(option) ? { ...strikes, [qid]: now.filter((o) => o !== option) } : strikes;
}

/** Where a module's crossings-out are kept (AsyncStorage). */
export const strikesKey = (sessionId: number) => `dx:prep:sat-strikes:${sessionId}`;

/** Stored crossings-out read back, anything malformed as none. */
export function parseStrikes(raw: string | null): Strikes {
  try {
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    const out: Strikes = {};
    for (const [k, list] of Object.entries(v as Record<string, unknown>)) {
      if (Array.isArray(list)) out[Number(k)] = list.filter((o): o is string => typeof o === "string");
    }
    return out;
  } catch {
    return {};
  }
}

/** A video's title on the SAT screen, which already says SAT: the "SAT: "
 * its title carries elsewhere is left off (web/src/prep/sat/sat.ts
 * satVideoTitle). Display only; which videos are listed is their exam
 * mark's business (videos.exam). */
export function satVideoTitle(title: string): string {
  return title.replace(/^SAT\s*:\s*/i, "") || title;
}
