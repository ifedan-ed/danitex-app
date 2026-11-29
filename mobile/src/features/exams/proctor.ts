// What the phone noticed during an exam, for the invigilator (the website's
// web/src/exams/proctor.ts; the queue is the same, the signals are a
// phone's). Queued and sent in the background, a few seconds at a time; a
// failure keeps them for the next try and never stops the student. None of
// it changes the attempt.
//
// A phone has no window to lose focus in and no full screen to leave: what
// it has is the app leaving the front (another app, the home screen, a
// call, the screen locking), which is logged as focus_lost, as a browser
// tab hidden is. The connection going and coming back is logged as on the
// website. A paste cannot be seen by a React Native app (a text box does
// not say where its words came from), so none is logged.
import { AppState, type AppStateStatus } from "react-native";
import NetInfo from "@react-native-community/netinfo";

import type { ExamEventIn } from "./sitting";

export type Kind = ExamEventIn["kind"];

export interface EventQueue {
  add(kind: Kind, detail?: string): void;
  /** Sends what waits; resolves when the try is over, sent or not. */
  flush(): Promise<void>;
  size(): number;
}

// The API takes at most 50 per call and 30 calls a minute; a queue past 500
// keeps the newest.
const PER_CALL = 50;
const KEEP = 500;

export function eventQueue(send: (events: ExamEventIn[]) => Promise<unknown>, now: () => Date = () => new Date()): EventQueue {
  let waiting: ExamEventIn[] = [];
  let busy = false;
  return {
    add(kind, detail) {
      waiting.push({ kind, detail: detail?.slice(0, 500), at: now().toISOString() });
      if (waiting.length > KEEP) waiting = waiting.slice(-KEEP);
    },
    async flush() {
      if (busy || waiting.length === 0) return;
      busy = true;
      const batch = waiting.slice(0, PER_CALL);
      try {
        await send(batch);
        waiting = waiting.slice(batch.length);
      } catch {
        // Kept for the next try. An attempt that has ended answers 409 for
        // good; the player stops the queue then.
      } finally {
        busy = false;
      }
    },
    size: () => waiting.length,
  };
}

/** What a change of the app's state adds to the log: leaving the front is
 * focus_lost, once per leaving (iOS passes through "inactive" on its way to
 * "background", and that is one leaving, not two). */
export function leftTheApp(before: AppStateStatus, now: AppStateStatus): string | null {
  if (before !== "active" || now === "active") return null;
  return now === "inactive" ? "the app was covered or left" : "the app was left";
}

/** Adds the phone's own signals to the queue and returns the way to stop
 * listening. onLeave is called as the app leaves the front (the phone may
 * stop the app soon after, so what waits is sent now), onBack when it
 * comes back. */
export function watchApp(q: EventQueue, onBack?: () => void, onLeave?: () => void): () => void {
  let state: AppStateStatus = AppState.currentState ?? "active";
  const app = AppState.addEventListener("change", (next) => {
    const why = leftTheApp(state, next);
    if (why) {
      q.add("focus_lost", why);
      // Sent at once: the phone may stop the app's timers while it is away.
      void q.flush();
      onLeave?.();
    }
    if (state !== "active" && next === "active") onBack?.();
    state = next;
  });
  let online: boolean | null = null;
  const net = NetInfo.addEventListener((s) => {
    const now = s.isConnected !== false;
    if (online !== null && now !== online) {
      q.add(now ? "network_online" : "network_offline");
      if (now) void q.flush();
    }
    online = now;
  });
  return () => {
    app.remove();
    net();
  };
}
