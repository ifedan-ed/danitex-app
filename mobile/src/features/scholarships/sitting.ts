// Sitting a paper with a reference and a PIN, the rules apart from the
// screen (the website's web/src/sitting/PaperSitting.tsx, kept in step).
// The clock is the server's (docs/scholarships.md, "Sitting"): opening the
// paper says when the time is up (deadline: the paper's minutes, or the end
// of the sitting window if that comes first) and what the server's clock
// read as it answered (now). The app counts down to the one by the other,
// so a phone with a wrong clock, or a paper opened near the end of the
// window, shows the time the server will really give, and a reopened app
// shows the same clock. The app never adds time of its own.

/** The deadline on this phone's clock: the server's deadline, moved by how
 * far this clock is from the server's. NaN when either time is unreadable,
 * which secondsLeft reads as no time left. */
export function endsAtOnThisPhone(deadline: string, serverNow: string, phoneNow = Date.now()): number {
  return Date.parse(deadline) - (Date.parse(serverNow) - phoneNow);
}

/** Seconds left to `endsAt` (endsAtOnThisPhone), never below zero. */
export function secondsLeft(endsAt: number, now = Date.now()): number {
  return Number.isFinite(endsAt) ? Math.max(0, Math.round((endsAt - now) / 1000)) : 0;
}

// Time up submits by itself. A submit that fails then (a dropped line, a
// busy server) is tried again, each wait twice the last up to half a
// minute: at once, then after 1, 2, 4, 8, 16, 30 and 30 seconds, as the
// website does. After the last try the error stays on the screen with the
// Submit button.
export const AUTO_SUBMIT_TRIES = 8;
export function autoSubmitWait(tries: number): number {
  return tries === 0 ? 0 : Math.min(30_000, 1000 * 2 ** (tries - 1));
}

/** What every call of a sitting carries. The sitting key is what opening
 * the paper answered with: proof that the right PIN was given, with which a
 * save or the submit goes through even while the reference is locked after
 * someone else's wrong PINs (docs/security.md, "PINs per reference"). Left
 * out before the paper is first opened: the API reads a missing key, not
 * an empty one. */
export function sittingBody(k: { reference: string; pin: string; sittingKey?: string }): { reference: string; pin: string; sitting_key?: string } {
  return { reference: k.reference, pin: k.pin, ...(k.sittingKey ? { sitting_key: k.sittingKey } : {}) };
}

/** The clock as it is shown: "42:07", or "1:02:07" past an hour. */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** How many questions have an answer. */
export function answeredCount(questions: readonly { id: number }[], answers: Record<string, string>): number {
  return questions.filter((q) => (answers[String(q.id)] ?? "").trim() !== "").length;
}

/** What the confirmation before submitting says. */
export function submitWarning(answered: number, total: number): string {
  return answered < total
    ? `You have answered ${answered} of ${total}. Unanswered questions are marked wrong.`
    : "You have answered every question. You cannot change them after this.";
}

// The website waits four seconds after the last change before saving: at
// fifty thousand candidates that wait is what keeps the database from a
// write on every tap (docs/scholarships.md, capacity plan).
export const SAVE_AFTER_MS = 4000;

/** A reference as typed: spaces gone and in capitals, as the API reads it. */
export function cleanReference(s: string): string {
  return s.replace(/\s+/g, "").toUpperCase();
}
