// A Prep session's clock as the player shows it (docs/prep.md, "Pause and
// exit"): the server keeps the time. The phone says "here" when the player
// opens, on each heartbeat while it stays on screen and when the app comes
// back to the front; and "away" when the app goes to the background or the
// player is left, so a learner called away is not charged for it (unless
// the mock's clock runs on, as in the real exam: pausable false). The
// question on screen goes with each word, so coming back lands on it.
//
// Between words the display counts on from the server's own reading,
// corrected for the phone's clock being off (server_now).
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { api } from "@/api/client";
import type { Session } from "@/api/prep";

type Reading = { used: number; left: number | null; running: boolean; at: number };

function readingOf(c: Session["clock"], offset: number): Reading {
  return { used: c.used_seconds, left: c.left_seconds ?? null, running: c.running, at: Date.now() + offset };
}

/** Stopped at now: the time counted since the reading is kept, not thrown
 * back to the reading's figures. */
function frozen(b: Reading, now: number): Reading {
  if (!b.running) return b;
  const ran = Math.max(0, Math.floor((now - b.at) / 1000));
  return { used: b.used + ran, left: b.left === null ? null : Math.max(0, b.left - ran), running: false, at: now };
}

/** `onTimeUp` is called once, from the clock's own one-second tick, when a
 * timed session's time runs out: the event comes from the timer, as it does
 * in the real exam, not from a render noticing a zero. */
export function useClock(session: Session, position: number, onTimeUp?: () => void) {
  // How far the server's clock is ahead of the phone's, in ms: read once,
  // when the player opens (a lazy initialiser, so render stays pure).
  const [offset] = useState(() => Date.parse(session.server_now) - Date.now() || 0);
  const [base, setBase] = useState<Reading>(() => ({ ...readingOf(session.clock, offset), running: true }));
  const [now, setNow] = useState(() => Date.now() + offset);
  // The question on screen, for the clock's words sent from effects and
  // timers; kept up to date in an effect declared before the ones that read
  // it, so they always send the current question.
  const pos = useRef(position);
  useEffect(() => { pos.current = position; }, [position]);
  const gone = useRef(false);
  const id = session.id;
  // The latest reading and callback, for the tick (a timer's closure would
  // otherwise hold the first render's); written in effects, read in the tick.
  const baseNow = useRef(base);
  useEffect(() => { baseNow.current = base; }, [base]);
  const timeUp = useRef(onTimeUp);
  useEffect(() => { timeUp.current = onTimeUp; }, [onTimeUp]);
  const timeUpSaid = useRef(false);
  // The session finished: its clock is the server's to close, and a last
  // "away" as the player goes would only be refused (409, finished).
  const ended = useRef(false);
  const end = useCallback(() => { ended.current = true; gone.current = true; }, []);

  const say = useCallback(async (state: "running" | "paused") => {
    try {
      const c = await api.post("/api/v1/prep/sessions/{id}/clock", { state, position: pos.current }, { params: { id } });
      if (state === "running" && gone.current) return;
      const r = readingOf(c, offset);
      // Time given back (the phone counted a paused clock out while
      // offline, and its finish failed): the next zero is time up again.
      // The tick reads the new figures at once, not after the render, or
      // it would see the old zero with the event re-armed.
      if (r.left !== null && r.left > 0) {
        baseNow.current = r;
        timeUpSaid.current = false;
      }
      setBase(r);
    } catch {
      // Offline or finished: the server stops charging soon after the last word anyway.
    }
  }, [id, offset]);

  useEffect(() => {
    gone.current = false;
    say("running");
    const beat = setInterval(() => { if (!gone.current && AppState.currentState === "active") say("running"); }, Math.max(5, session.clock.heartbeat_seconds) * 1000);
    const tick = setInterval(() => {
      const n = Date.now() + offset;
      setNow(n);
      const b = baseNow.current;
      const ran = b.running ? Math.max(0, Math.floor((n - b.at) / 1000)) : 0;
      if (b.left !== null && b.left - ran <= 0 && !timeUpSaid.current) {
        timeUpSaid.current = true;
        timeUp.current?.();
      }
    }, 1000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") say("running");
      else {
        // A pausable clock stands still here, at what it showed; one that
        // runs on (the real exam's) keeps counting, as it does on the
        // server, so coming back with no network still shows the time gone.
        if (session.clock.pausable) setBase((b) => frozen(b, Date.now() + offset));
        say("paused");
      }
    });
    return () => {
      clearInterval(beat);
      clearInterval(tick);
      sub.remove();
      gone.current = true;
      if (!ended.current) api.post("/api/v1/prep/sessions/{id}/clock", { state: "paused", position: pos.current }, { params: { id } }).catch(() => {});
    };
  }, [id, offset, say, session.clock.heartbeat_seconds, session.clock.pausable]);

  useEffect(() => { if (!gone.current) say("running"); }, [position, say]);

  const ran = base.running ? Math.max(0, Math.floor((now - base.at) / 1000)) : 0;
  return {
    used: base.used + ran,
    left: base.left === null ? null : Math.max(0, base.left - ran),
    pausable: session.clock.pausable,
    /** Exit: the clock stops, and the server has it before the player goes. */
    leave: async () => { gone.current = true; await say("paused"); },
    /** Finished: no more words to the server about this clock. */
    end,
  };
}
