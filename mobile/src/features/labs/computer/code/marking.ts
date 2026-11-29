// Copied from web/src/complabs/code/marking.ts; keep the two in step.
// What the programming labs (Python, Go) share: a task is marked by tests
// on the learner's own program. It is run with each test's input and what
// it prints is compared, or its function is called and what it returns is
// compared. The language's lab gives its own words for its errors and its
// values. No React here.

export interface Problem {
  type: string;
  message: string;
  line: number | null;
  // Go: how many more compile errors there were after this one.
  more?: number;
  // Go: the function a panic happened in.
  func?: string;
}

export interface CodeRun {
  // Everything on the screen: prompts, what was typed, and what was printed.
  stdout: string;
  // Only what the program printed: what a test compares.
  printed: string;
  error: Problem | null;
  results: ({ ok: true; value: unknown } | { ok: false; error: Problem })[];
  // Go: the program tried to read more input than it was given.
  wantedMore?: boolean;
}

export interface Job { code: string; stdin: string; calls: string[] }

// A run's outcome: the run, a program stopped for running too long, or the language could not be started.
export type Outcome = CodeRun | 'timeout' | { failed: string };
export type Runner = (job: Job) => Promise<Outcome>;

export interface CodeTest {
  // The test in the learner's words.
  says: string;
  // What is typed when the program reads its input, one line each.
  stdin?: string;
  // The last lines the program must print.
  lines?: readonly string[];
  // Or: an expression using the learner's function, and the value it must have.
  call?: string;
  want?: unknown;
  // Or: something the program must not contain (a package it was told not to use), and why.
  forbids?: { pattern: RegExp; why: string };
}

export interface CodeTask {
  id: string;
  title: string;
  ask: string;
  // What is in the editor to begin with.
  starter: string;
  tests: readonly CodeTest[];
  how: readonly string[];
  // A program that passes, shown in practice when asked for; the tests prove it with the real language.
  solution: string;
}

export interface Lesson {
  id: string;
  title: string;
  // The idea, in a few sentences.
  explains: readonly string[];
  // A program to run and change.
  example: string;
  exampleInput?: string;
  task: CodeTask;
}

export const jobOf = (code: string, t: CodeTest): Job => ({ code, stdin: t.stdin ?? '', calls: t.call ? [t.call] : [] });

const tidy = (s: string) => s.replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
// The lines a program printed, without the empty ones at the end.
export function printed(stdout: string): string[] {
  const lines = tidy(stdout);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

const isNum = (s: string) => /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(s);
// Two lines say the same thing: word for word, a number equal to a number (3 and 3.0), spaces however many.
export function sameLine(a: string, b: string): boolean {
  const x = a.trim().split(/\s+/);
  const y = b.trim().split(/\s+/);
  return x.length === y.length && x.every((t, i) => {
    const u = y[i] as string;
    return isNum(t) && isNum(u) ? Math.abs(Number(t) - Number(u)) <= 1e-6 * Math.max(1, Math.abs(Number(u))) : t === u;
  });
}

export function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  return a === b;
}

export interface TestResult { says: string; passed: boolean; why: string }

// How a language puts its errors and values to the learner.
export interface Words {
  // An error in plain words, beside the language's own.
  plain: (p: Problem) => string;
  // A value as the language writes it.
  value: (v: unknown) => string;
  // What to add when a function's call gave this value (Python: None from a function that prints).
  gaveHint?: (v: unknown) => string;
  // What to add to a failed test when the program asked for more input than it was given.
  wantedMoreHint?: string;
}

// One test's verdict from the run made for it (none for a test on the program's text).
export function judge(words: Words, t: CodeTest, run: CodeRun | 'timeout' | null, code?: string): TestResult {
  const fail = (why: string): TestResult => ({ says: t.says, passed: false, why });
  const pass: TestResult = { says: t.says, passed: true, why: '' };
  if (t.forbids) return t.forbids.pattern.test(code ?? '') ? fail(t.forbids.why) : pass;
  if (run === null) return fail('The program was not run.');
  if (run === 'timeout') return fail('The program did not finish: a loop is probably not stopping.');
  if (run.error) return fail(words.plain(run.error));
  if (t.call !== undefined) {
    const r = run.results[0];
    if (!r) return fail('The function could not be called.');
    if (!r.ok) return fail(`${t.call} stopped with an error. ${words.plain(r.error)}`);
    if (!sameValue(r.value, t.want)) return fail(`${t.call} gave ${words.value(r.value)}; it should give ${words.value(t.want)}.${words.gaveHint?.(r.value) ?? ''}`);
    return pass;
  }
  const want = t.lines ?? [];
  const got = printed(run.printed);
  const last = got.slice(Math.max(0, got.length - want.length));
  if (last.length === want.length && want.every((w, i) => sameLine(last[i] as string, w))) return pass;
  const more = run.wantedMore && words.wantedMoreHint ? ` ${words.wantedMoreHint}` : '';
  if (want.length > 3) {
    // Many lines: say how many were wanted and where the first difference is, not all of them.
    const ends = `It should end by printing ${want.length} lines, from "${want[0]}" to "${want[want.length - 1]}"`;
    if (got.length < want.length) return fail(`${ends}; it printed ${got.length === 0 ? 'nothing' : `only ${got.length} ${got.length === 1 ? 'line' : 'lines'}, the last of them "${got[got.length - 1]}"`}.${more}`);
    const at = want.findIndex((w, i) => !sameLine(last[i] as string, w));
    return fail(`${ends}. Of its last ${want.length} lines, line ${at + 1} should be "${want[at]}"; it is "${last[at]}".${more}`);
  }
  const shown = got.length === 0 ? 'nothing' : last.map((l) => `"${l}"`).join(', ');
  return fail(`It should end by printing ${want.map((w) => `"${w}"`).join(', ')}; it printed ${shown}.${more}`);
}

export const typed = (...values: (string | number)[]) => values.join('\n');
export const io = (says: string, stdin: string, ...lines: string[]): CodeTest => ({ says, stdin, lines });
