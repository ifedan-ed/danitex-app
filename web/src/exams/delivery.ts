// Shared by the website, desktop and School app. A dropped connection can
// leave fetch waiting indefinitely, including while reading the response.
// Leave time for another try within the server's 30 seconds of grace.
export class ExamTimeout extends Error {
  constructor() {
    super('Exam request timed out');
  }
}

// Prep can lose the answer service without the device going offline.
// Retry a waiting batch after 10, 20, 40 and then 60 seconds. Leave a
// refusal or a malformed request alone, including rate-limit responses.
export function prepRetryDelay(error: unknown, previous: number): number {
  const { status, reason } = (error ?? {}) as { status?: number; reason?: string };
  if (error instanceof ExamTimeout || error instanceof TypeError ||
    (status === 0 && reason !== 'not-sent') || status === 408 ||
    (typeof status === 'number' && status >= 500 && status < 600)) {
    return previous ? Math.min(60_000, previous * 2) : 10_000;
  }
  return 0;
}

// On exit the answers have already had their own delivery attempt.
// Bound the extra wait for a practice clock separately. A pause without
// a reply cannot be presented to the learner as confirmed.
export function prepClockCall<T>(state: 'running' | 'paused', send: (signal: AbortSignal) => Promise<T>): Promise<T> {
  return examCall(send, state === 'paused' ? 4000 : undefined);
}

export async function examCall<T>(send: (signal: AbortSignal) => Promise<T>, limitMs = 8000, parent?: AbortSignal): Promise<T> {
  const cancelled = () => new DOMException('Exam request cancelled', 'AbortError');
  if (parent?.aborted) throw cancelled();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const stalled = new Promise<never>((_, reject) => {
    // Reject even if the transport ignores cancellation. An old answer
    // must not clear the outbox or make a stale monitor look current.
    const stop = (error: Error) => {
      reject(error);
      controller.abort();
    };
    timer = setTimeout(() => stop(new ExamTimeout()), limitMs);
    if (parent) {
      cancel = () => stop(cancelled());
      parent.addEventListener('abort', cancel, { once: true });
    }
  });
  try {
    return await Promise.race([send(controller.signal), stalled]);
  } finally {
    clearTimeout(timer);
    if (cancel) parent?.removeEventListener('abort', cancel);
  }
}

// Each run reads the latest answers from storage when it starts. While one
// save is in flight a single follow-up covers every further tap, autosave
// and reconnect, so hand-in cannot wait behind a long queue of retries.
export function examSaveQueue() {
  let tail = Promise.resolve(true);
  let waiting: Promise<boolean> | null = null;
  return (flush: () => Promise<boolean>) => {
    if (waiting) return waiting;
    const start = () => {
      waiting = null;
      return flush();
    };
    tail = tail.then(start, start);
    waiting = tail;
    return tail;
  };
}
