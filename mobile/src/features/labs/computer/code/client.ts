// Copied from web/src/complabs/code/client.ts; keep the two in step.
// Changed here: the language is held by a Port, not a Web Worker. Hermes
// has neither WebAssembly nor workers, so the worker lives in a web view's
// page (page.ts) and the Port (host.ts) is the app's handle on it, with the
// four members of a Worker this file uses. The timing and the queue are the
// website's, unchanged.
//
// The app's side of running a program: one worker that holds the
// language, made the first time a program is run. A run that takes too
// long is a program that does not end: the worker is stopped, and a new
// one is made for the next run. Runs are taken one at a time, in order.

import type { CodeRun, Job, Outcome } from './marking';

// What the page and a language's worker say to each other.
export type WorkerRequest = { id: number; job: Job };
export type WorkerReply = { id: number; ok: true; run: CodeRun } | { id: number; ok: false; why: string };

// As much of a Worker as the client uses.
export interface Port {
  postMessage: (request: WorkerRequest) => void;
  terminate: () => void;
  onmessage: ((e: { data: WorkerReply }) => void) | null;
  onerror: (() => void) | null;
}

export interface ClientOptions {
  // Makes the worker's port.
  worker: () => Port;
  // The first run fetches and starts the language; after that a program has a few seconds.
  firstMs: number;
  runMs: number;
  // Said when the first run took longer than firstMs.
  slow: string;
  // Said when the language could not be started, with the worker's reason if it gave one.
  failed: (why?: string) => string;
}

export interface Client {
  run: (job: Job) => Promise<Outcome>;
  // Whether the language is loaded, so that the next run will not have to wait for it.
  started: () => boolean;
}

export function client(o: ClientOptions): Client {
  let worker: Port | null = null;
  let started = false;
  let next = 1;
  let queue: Promise<unknown> = Promise.resolve();

  const once = (job: Job): Promise<Outcome> => new Promise((resolve) => {
    worker ??= o.worker();
    const w = worker;
    const id = next++;
    const stop = () => { w.terminate(); if (worker === w) { worker = null; started = false; } };
    // Whether the language was already running when this program began: if so, a run that goes on too long is the program's doing.
    const running = started;
    const timer = setTimeout(() => { stop(); resolve(running ? 'timeout' : { failed: o.slow }); }, running ? o.runMs : o.firstMs);
    w.onmessage = (e) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      if (e.data.ok) { started = true; resolve(e.data.run); } else { stop(); resolve({ failed: o.failed(e.data.why) }); }
    };
    w.onerror = () => { clearTimeout(timer); stop(); resolve({ failed: o.failed() }); };
    w.postMessage({ id, job } satisfies WorkerRequest);
  });

  return {
    run: (job) => {
      const run = queue.then(() => once(job));
      queue = run.catch(() => undefined);
      return run;
    },
    started: () => started,
  };
}
