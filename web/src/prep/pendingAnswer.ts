// A mock's answer that is chosen but not yet saved, and saved without being
// asked: two seconds after the last change (as a school exam saves, see
// docs/exams.md), or at once when the learner leaves the question (Next,
// Previous, a jump from the grid, Exit, Finish, time up, the page or app
// going to the background, the player closing).
//
// Why: a mock keeps "Save answer" so a slip of the thumb is not the answer
// that counts (the first saved answer stands, docs/prep.md). But the APK
// test (2026-11-17) chose an option, tapped Next without saving, and the
// choice was silently gone. The pause keeps the slip-of-the-thumb guard for
// those two seconds, and leaving the question never loses what was chosen.
// A typed answer is saved only on leaving: two seconds' pause while typing
// would lock half a word in.
//
// Shared by the website's player (SessionPlayerPage.tsx) and the phone
// apps' (mobile/src/features/prep/Player.tsx, through Metro's watch of this
// folder), so it imports nothing and knows nothing of React: each player
// holds one in a ref and calls it from its own handlers.

/** How long a chosen option waits before it is saved without being asked. */
export const AUTOSAVE_MS = 2000;

/** Keeps one answer the way the player keeps any answer (its outbox). */
export type SaveAnswer = (questionId: number, answer: string) => Promise<void> | void;

export class PendingAnswer {
  private held: { questionId: number; answer: string } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  // Read on each use, so the player can hand in a fresh closure every
  // render (setSave) and a timer never calls a stale one.
  private save: SaveAnswer;
  private readonly delayMs: number;

  constructor(save: SaveAnswer, delayMs = AUTOSAVE_MS) {
    this.save = save;
    this.delayMs = delayMs;
  }

  setSave(save: SaveAnswer) {
    this.save = save;
  }

  /** The learner chose (or typed) something on a question. An option
   * (timed) is saved after the pause unless changed again; a typed answer
   * waits for the learner to leave. An empty choice holds nothing. */
  choose(questionId: number, answer: string, timed: boolean) {
    this.stop();
    const a = answer.trim();
    this.held = a ? { questionId, answer: a } : null;
    if (this.held && timed) this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Saves what is held now, if anything; resolves once the player has
   * kept it (so a send that follows includes it). */
  flush(): Promise<void> {
    this.stop();
    const h = this.held;
    this.held = null;
    if (!h) return Promise.resolve();
    return Promise.resolve(this.save(h.questionId, h.answer));
  }

  /** Forgets what is held: the learner saved it themselves. */
  drop() {
    this.stop();
    this.held = null;
  }

  /** Whether something chosen waits to be saved. */
  get holding(): boolean {
    return this.held !== null;
  }

  private stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
