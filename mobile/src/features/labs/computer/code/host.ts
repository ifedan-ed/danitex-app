// The app's handle on the page that runs programs (page.ts). The web view
// (CodeHost) connects itself here when its page has loaded; a language's
// client (client.ts) is given a Port that looks like the Web Worker the
// website's client holds. One page is open at a time (the lab on screen),
// so one wire is kept. No React here.

import type { Port, WorkerReply, WorkerRequest } from './client';

/** What the app says to the page (page.ts, window.danitexCode). */
export type ToPage = { run: WorkerRequest } | { stop: true };
type Wire = (message: ToPage) => void;

let wire: Wire | null = null;
// Jobs given before the page had loaded: sent when it connects.
let waiting: ToPage[] = [];
// The port that last sent a job: the page's answers are for it.
let live: Port | null = null;


/** The page has loaded and takes messages through `to`. Returns what to
 * call when the page goes (the lab is left, or the web view's process
 * died): the client is then told its worker failed, so that it forgets the
 * language was started and gives the next run the time a fresh start needs. */
export function connect(to: Wire): () => void {
  wire = to;
  const held = waiting;
  waiting = [];
  held.forEach(to);
  return () => {
    if (wire !== to) return;
    wire = null;
    waiting = [];
    const was = live;
    live = null;
    was?.onerror?.();
  };
}

/** What the page said (a JSON string from page.ts). */
export function heard(data: string): void {
  let message: { reply?: WorkerReply; error?: string };
  try { message = JSON.parse(data) as typeof message; } catch { return; }
  if (message.reply) live?.onmessage?.({ data: message.reply });
  else if (message.error !== undefined) live?.onerror?.();
}

/** A Port on the page's worker, for client.ts. Ending it ends the worker
 * on the page; the next job makes a new one. */
export function pagePort(): Port {
  const port: Port = {
    onmessage: null,
    onerror: null,
    postMessage: (request) => {
      live = port;
      if (wire) wire({ run: request }); else waiting.push({ run: request });
    },
    // With no page there is no worker to end: only the jobs not yet sent are dropped.
    terminate: () => {
      if (live === port) live = null;
      waiting = [];
      wire?.({ stop: true });
    },
  };
  return port;
}
