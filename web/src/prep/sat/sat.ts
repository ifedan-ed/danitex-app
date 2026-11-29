import type { SatBand, SatMock } from '../../api/types';

// SAT-style practice's rules for the pages (docs/prep.md#sat-practice). The
// server deals, routes and scores; these only lay things out.

export type SatSection = 'rw' | 'math';

export const sectionName = (s: string): string => (s === 'rw' ? 'Reading and Writing' : 'Math');

// The words beside every band. SAT is the College Board's trademark and the
// College Board has nothing to do with danitex.
export const notOfficial = 'Estimate, not an official SAT score.';
export const trademark = 'SAT is a registered trademark of the College Board, which has nothing to do with danitex.';

// Desmos's own free graphing calculator, opened beside the test rather
// than embedded: its terms for embedding have not been checked.
export const desmosURL = 'https://www.desmos.com/calculator';
// The College Board's free full-length practice tests, in its Bluebook app.
export const bluebookURL = 'https://bluebook.collegeboard.org/';

export function bandText(b: SatBand): string {
  return `${b.low}–${b.high}`;
}

// A Reading and Writing stem is a short text and then its question, the
// last paragraph. On a wide screen they sit side by side, as on the day.
export function splitStem(stem: string): { passage: string; question: string } {
  const parts = stem.trim().split(/\n[ \t]*\n/);
  if (parts.length < 2) return { passage: '', question: stem.trim() };
  return { passage: parts.slice(0, -1).join('\n\n'), question: parts[parts.length - 1]! };
}

// A student-produced response as the SAT's box takes it: digits, one point,
// one slash and a minus sign first; five characters, six with the minus.
export function gridInMax(answer: string): number {
  return answer.startsWith('-') ? 6 : 5;
}

export function gridInClean(raw: string): string {
  let out = '';
  for (const ch of raw.replace(/−/g, '-')) {
    if (ch >= '0' && ch <= '9') out += ch;
    else if (ch === '-' && out === '') out += ch;
    else if (ch === '.' && !out.includes('.') && !out.includes('/')) out += ch;
    else if (ch === '/' && !out.includes('/')) out += ch;
  }
  return out.slice(0, gridInMax(out));
}

// What the answer reads as, for the preview under the box: a fraction drawn
// as one. Null when there is nothing to show.
export function gridInPreview(answer: string): string | null {
  const a = answer.trim();
  if (!a || a === '-') return null;
  const m = /^(-?)([\d.]*)\/([\d.]*)$/.exec(a);
  if (m) return `$${m[1]}\\dfrac{${m[2] || '\\square'}}{${m[3] || '\\square'}}$`;
  return `$${a}$`;
}

// Options crossed out, per question, kept on this device for the session
// (a convenience: lost in a private window, never sent anywhere).
export type Strikes = Record<number, string[]>;

const strikeKey = (sessionId: number) => `danitex-sat-strikes-${sessionId}`;

export function loadStrikes(sessionId: number): Strikes {
  try {
    const raw = window.localStorage.getItem(strikeKey(sessionId));
    const v: unknown = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? (v as Strikes) : {};
  } catch {
    return {};
  }
}

export function saveStrikes(sessionId: number, strikes: Strikes): void {
  try {
    window.localStorage.setItem(strikeKey(sessionId), JSON.stringify(strikes));
  } catch {
    // Storage refused (a private window): crossing out still works on screen.
  }
}

export function toggleStrike(strikes: Strikes, qid: number, option: string): Strikes {
  const now = strikes[qid] ?? [];
  const next = now.includes(option) ? now.filter((o) => o !== option) : [...now, option];
  return { ...strikes, [qid]: next };
}

// Choosing an option takes its cross off: a crossed-out choice is a contradiction.
export function unstrike(strikes: Strikes, qid: number, option: string): Strikes {
  const now = strikes[qid] ?? [];
  return now.includes(option) ? { ...strikes, [qid]: now.filter((o) => o !== option) } : strikes;
}

// The break's time left, in seconds, by the server's clock.
export function breakLeft(mock: SatMock, now: number): number {
  if (!mock.break_ends_at) return 0;
  return Math.max(0, Math.round((Date.parse(mock.break_ends_at) - now) / 1000));
}

// Where a mock in the list goes next, and what its button says.
export function mockLink(m: SatMock): { to: string; label: string } {
  if (m.state === 'finished') return { to: `/prep/sat/${m.id}/result`, label: 'See result' };
  return { to: `/prep/sat/${m.id}`, label: m.state === 'break' ? 'Back from the break' : 'Carry on' };
}

// "Reading and Writing · Module 2 of 2"
export function moduleLabel(section: string, module: number): string {
  return `${sectionName(section)} · Module ${module} of 2`;
}

export function minutes(n: number): string {
  return `${n} minute${n === 1 ? '' : 's'}`;
}

// A video's title on the SAT page, which already says SAT: the "SAT: " its
// title carries elsewhere (a lesson's list, search) is left off here.
// Display only; which videos are listed is their exam mark's business.
export function satVideoTitle(title: string): string {
  return title.replace(/^SAT\s*:\s*/i, '') || title;
}
