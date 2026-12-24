// A school exam being sat (the website's web/src/exams/ExamPlayer.tsx, with
// the pieces the scholarship paper is sat with, features/sitting): the
// server's countdown, one question at a time, a grid of every question, Flag
// for review, and Submit. Answers go through the outbox (outbox.ts), so
// nothing waits on the network before the student carries on, and what the
// phone notices (the app left, the connection lost) goes to the
// invigilator's log in the background (proctor.ts). An exam that uses the
// camera never gets here: it is sat in a browser on a computer (SitExam,
// sitting.ts notInApp).
//
// The invigilator reaches the candidate through a light poll (live.ts):
// a message shows over the top of the paper without moving the question, a
// pause covers the paper and stops the clock, and an attempt ended by the
// invigilator goes to the result.
//
// What a phone needs that a browser does not: coming back to the front
// sends what waits and asks the server for the attempt again, since a
// phone's clock may have stood still while it slept and the server may have
// closed the attempt meanwhile.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { HoldScrollView } from "@/components/ScrollHold";
import { MathText } from "@/components/MathText";
import { NoTextSelection } from "@/components/ReadingText";
import NetInfo from "@react-native-community/netinfo";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { ApiError } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Button, Note, Stat, tap } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { clockLabel, gapLabel, passageFor } from "@/features/prep/player";
import { PassageCard } from "@/features/prep/Player";
import { CalcSheet } from "@/features/calc/lazy";
import { calcState0, modesFor, type CalcState } from "@/features/calc/state";
import { ClockPill, ConfirmSubmit, PaperBar, QuestionGrid, WhereLine } from "@/features/sitting/parts";
import { examKeys, exams } from "./api";
import { ExamQuestion } from "./ExamQuestion";
import { loadFlags, saveFlags } from "./flags";
import { addNotices, liveAction, pauseText, pollDelayMs, type AttemptPause, type ExamLive, type ExamNotice } from "./live";
import { examSaveQueue } from "../../../../web/src/exams/delivery";
import { answerStore, flushAnswers } from "./outbox";
import { drawingStore, flushDrawings } from "./drawingOutbox";
import { applyChange, type LocalDrawing } from "@/features/drawing/local";
import type { Drawing } from "@/features/drawing/model";
import { eventQueue, watchApp } from "./proctor";
import {
  anchor, answeredIn, answeredWith, answersFrom, clockMoved, clockTone, drawingsFrom, isLastSection, leftNow, navLabel, nextSectionTitle, nextWhere,
  onBreak, refusedNote, runAt, sectionRuns, serverClock, startsAtText, withWaiting,
  type ClockAnchor, type ExamPaper,
} from "./sitting";
import { useBrand } from "@/lib/brand";

// Autosave: an answer goes this long after the candidate stops changing it
// (typed words reach the player after their own half-second pause), so
// little is ever waiting on the phone when the time ends. Each save is one
// small batch.
const ANSWER_SAVE_MS = 2_000;
// And whatever still waits (a save that failed) goes at least this often.
const AUTOSAVE_MS = 10_000;
// Time up with no connection: how often the hand-in is tried again, for a
// connection that comes back without the phone saying so.
const HAND_IN_RETRY_MS = 5_000;
// What the phone noticed goes in the background this often.
const EVENTS_MS = 5_000;

const OFFLINE = "You're offline. Your answers are kept on this phone and will be sent when you're back online. Keep going.";

/** The paper being sat. Nothing on it may be selected or copied (the
 * stem, a passage, instructions, code): copying a question out would help
 * cheating, so the whole player is under NoTextSelection
 * (components/ReadingText.tsx), whatever any part of it asks for. */
export function ExamPlayer(props: { paper: ExamPaper; deviceKey: string }) {
  // The message queue belongs to the attempt. A section or break needs
  // its own questions and clock, but must keep only the unread messages.
  const inbox = useAttemptNotices();
  const clock = props.paper.section_clock;
  const part = `${clock?.index ?? "all"}${clock?.break ? "-break" : ""}`;
  return <NoTextSelection><Paper key={part} {...props} inbox={inbox} /></NoTextSelection>;
}

function useAttemptNotices() {
  const [notices, setNotices] = useState<ExamNotice[]>([]);
  const after = useRef(0);
  return { notices, setNotices, after };
}

function Paper({ paper, deviceKey, inbox }: { paper: ExamPaper; deviceKey: string; inbox: ReturnType<typeof useAttemptNotices> }) {
  const qc = useQueryClient();
  const store = answerStore();
  const drawingsWaiting = drawingStore();
  const examId = paper.exam_id;
  const attemptId = paper.attempt_id;
  const questions = useMemo(() => paper.questions ?? [], [paper.questions]);
  // A paper in sections (docs/exams.md, "Sections"): a tab each, as JAMB's
  // CBT has a tab per subject. Empty without sections.
  const runs = useMemo(() => sectionRuns(paper.sections, questions), [paper.sections, questions]);
  const brand = useBrand();
  const colors = useColors();
  const st = useSt();
  const [answers, setAnswers] = useState<Map<number, string>>(() => answersFrom(questions));
  // Each written answer's drawings: the paper's, with what waits on this
  // phone laid over them once the outbox is read (below).
  const [drawn, setDrawn] = useState<Map<number, LocalDrawing[]>>(() => drawingsFrom(questions));
  const [index, setIndex] = useState(0);
  // The calculator the teacher allowed: none (no button), basic or scientific.
  // In sections, the section's own calculator (none in the SAT's Reading
  // and Writing, graphing in its Math).
  const [calcFor, setCalcFor] = useState<string>(paper.calculator);
  const calcModes = useMemo(() => modesFor(calcFor), [calcFor]);
  const [calc, setCalc] = useState<CalcState>(() => calcState0(calcModes));
  const [calcOpen, setCalcOpen] = useState(false);
  // The open calculator's height: the paper's scroll is padded by it.
  const [sheetH, setSheetH] = useState(0);
  const closeCalc = useCallback(() => setCalcOpen(false), []);
  const [flags, setFlags] = useState<Set<number>>(() => new Set());
  const [waiting, setWaiting] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // The time ended and the hand-in could not reach the server: the paper
  // closes (nothing more is taken) until the connection is back, when what
  // the phone holds is sent and the attempt handed in (docs/exams.md,
  // "Time up offline"). The server's grace decides what it still takes.
  const [retryHandIn, setRetryHandIn] = useState(false);
  const [grid, setGrid] = useState(false);
  const [clock, setClock] = useState<ClockAnchor>(() => anchor(paper.seconds_left, performance.now()));
  const [left, setLeft] = useState(paper.seconds_left);
  // A paper of timed sections, as the digital SAT (docs/exams.md,
  // "Sections"): the paper holds the running section alone and the clock
  // shows its time; when it ends, or the candidate moves on, the paper is
  // read again and the next opens. The attempt's own clock still closes it.
  const timed = paper.section_clock ?? null;
  const lastSection = isLastSection(paper);
  const [sectionClock, setSectionClock] = useState<ClockAnchor | null>(() => (timed ? anchor(timed.seconds_left, performance.now()) : null));
  const [sectionLeft, setSectionLeft] = useState(timed?.seconds_left ?? 0);
  const [moving, setMoving] = useState(false);
  const [askMove, setAskMove] = useState(false);
  const submitted = useRef(false);
  const expired = useRef(false);
  // A move is a conflict, just as a closed paper is. Only a move
  // leaves the exam in progress elsewhere. Reopen through SitExam so
  // the old questions and clock are gone while the API checks again.
  const moved = useRef(false);
  const checkDevice = useCallback((err: unknown, deviceOnly = false) => {
    if (!(err instanceof ApiError && err.status === 409 && (deviceOnly || err.reason === "exam_on_another_device"))) return false;
    if (!moved.current) {
      moved.current = true;
      void qc.resetQueries({ queryKey: examKeys.paper(examId), exact: true });
    }
    return true;
  }, [examId, qc]);
  // Hands on the words still in a typed answer's box (ExamQuestion).
  const typed = useRef<(() => void) | null>(null);
  const scroll = useRef<ScrollView>(null);
  // An answer's saved_at, on the server's clock (sitting.ts serverClock).
  const [stamp] = useState(() => serverClock(paper.server_now, Date.now()));
  // One save at a time: the autosave timer, a tap, the connection coming
  // back and submitting can all ask at once, and two flushes side by side
  // would send the same answers twice.
  const saveInTurn = useMemo(() => examSaveQueue(), []);
  // The invigilator's pause and messages (live.ts).
  const [paused, setPaused] = useState<AttemptPause | null>((paper.paused as AttemptPause | null) ?? null);
  // A poll can restore time or report a pause while a failed save returns.
  const timeUpOffline = !paused && left === 0 && retryHandIn;
  const { notices, setNotices, after } = inbox;

  useEffect(() => {
    const tick = () => {
      setLeft(leftNow(clock, performance.now()));
      if (sectionClock) setSectionLeft(leftNow(sectionClock, performance.now()));
    };
    tick();
    // Paused, the clock stands still: the server's seconds left do not move
    // until the invigilator lets the candidate carry on.
    if (paused) return;
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [clock, sectionClock, paused]);

  useEffect(() => {
    let live = true;
    void loadFlags(attemptId).then((f) => { if (live) setFlags(f); });
    return () => { live = false; };
  }, [attemptId]);

  const leave = useCallback((to: "result" | "list") => {
    void qc.invalidateQueries({ queryKey: examKeys.mine });
    if (to === "result") router.replace(`/school/exam/${examId}/result` as never);
    else if (router.canGoBack()) router.back();
    else router.replace("/school/exams" as never);
  }, [examId, qc]);

  /** Send what waits; true when nothing is left waiting. A call made while
   * one is in flight runs after it, so what was added meanwhile still goes. */
  const save = useCallback((): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      // Answers the server refused one by one (the rest of their batch is
      // kept): said, so a candidate never reads "All saved" over them alone.
      const refused: { question_id: number; reason: string }[] = [];
      const r = await flushAnswers(store, attemptId, async (a) => {
        const got = await exams.saveAnswers(examId, deviceKey, a);
        refused.push(...(got.refused ?? []));
        return got;
      });
      if (r.reply) setClock(anchor(r.reply.seconds_left, performance.now()));
      // The drawings after the words, only once the words went: a lost
      // connection stops both, and the words are the bigger part of a mark.
      const d = r.error ? { error: null, sent: 0, dropped: 0 } : await flushDrawings(drawingsWaiting, attemptId, (w) => w.op === "put"
        ? exams.saveDrawing(examId, deviceKey, w.question_id, w.key, { image: w.image ?? "", strokes: w.strokes, saved_at: w.saved_at })
        : exams.removeDrawing(examId, deviceKey, w.question_id, w.key));
      const left = (await store.list(attemptId)).length + (await drawingsWaiting.list(attemptId)).length;
      setWaiting(left);
      const err = r.error ?? d.error;
      if (checkDevice(err)) return false;
      // Kept but some answers refused alone: said by question, never "All saved".
      setNote(!err ? refusedNote(refused, questions, paper.sections ?? []) : err instanceof ApiError && err.status !== 0 ? err.message : OFFLINE);
      // Done when nothing waits: a refusal for good drops what it refused
      // (outbox.ts, drawingOutbox.ts), so only a lost connection or a pause
      // leaves anything behind.
      return left === 0;
    };
    return saveInTurn(run);
  }, [attemptId, checkDevice, deviceKey, drawingsWaiting, examId, paper.sections, questions, saveInTurn, store]);

  // Answers kept on this phone from an earlier visit are newer than the
  // server's copy (they never reached it): shown, then sent.
  useEffect(() => {
    let live = true;
    void (async () => {
      const kept = await store.list(attemptId);
      const keptDrawings = await drawingsWaiting.list(attemptId);
      if (live && keptDrawings.length > 0) setDrawn((prev) => withWaiting(prev, keptDrawings));
      if (live && kept.length > 0) {
        setAnswers((prev) => {
          const next = new Map(prev);
          for (const w of kept) next.set(w.question_id, w.answer);
          return next;
        });
      }
      if (live) await save();
    })();
    const t = setInterval(() => void save(), AUTOSAVE_MS);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [attemptId, drawingsWaiting, save, store]);

  // Proctoring: listened for while the paper is open, sent in the
  // background, and never in the student's way.
  // The queue, made once for the attempt (the player is keyed by it).
  const [events] = useState(() => eventQueue((ev) => exams.events(examId, deviceKey, ev)));

  // Back at the front: send what waits, then read the attempt again for
  // the server's clock, or to find it closed while the phone was away.
  const comeBack = useCallback(async () => {
    await save();
    if (moved.current) return;
    try {
      const now = await exams.paper(examId, deviceKey);
      if (now.status !== "in_progress") {
        qc.setQueryData(examKeys.paper(examId), now);
        leave("result");
        return;
      }
      setClock(anchor(now.seconds_left, performance.now()));
    } catch (err) {
      if (checkDevice(err, true)) return;
      // Out of reach: the clock carries on from the last answer the server
      // gave, and the next save sets it again.
    }
  }, [checkDevice, deviceKey, examId, leave, qc, save]);

  // Ask the invigilator's side: new messages, a pause, or the attempt over.
  // A failed ask is simply missed until the next: a weak connection loses
  // nothing, the messages wait on the server.
  const wasPaused = useRef(paused !== null);
  const pollNow = useRef<(() => void) | null>(null);
  // Moving on to the next section's paper (nextPaper, set further down):
  // declared here because check, just below, calls it.
  const nextPaper = useRef<(from?: number, endBreak?: boolean) => Promise<void>>(async () => undefined);
  // Returning to the paper can start a new poll before an earlier one
  // answers. Only the newest reply may set the clock or schedule another poll.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let latest = 0;
    const check = async (request: number): Promise<number | undefined> => {
      try {
        const live = (await exams.live(examId, deviceKey, after.current)) as ExamLive;
        if (request !== latest) return undefined;
        const action = liveAction(live);
        if (action === "over") {
          // Read the attempt once more so the result can say why it ended.
          const now = await exams.paper(examId, deviceKey).catch(() => null);
          if (request !== latest) return undefined;
          if (now) qc.setQueryData(examKeys.paper(examId), now);
          else qc.removeQueries({ queryKey: examKeys.paper(examId) });
          leave("result");
          return undefined;
        }
        if (live.paused || live.seconds_left > 0) setRetryHandIn(false);
        setClock(anchor(live.seconds_left, performance.now()));
        // Moved on by the server (the section's or the break's time ended
        // while the app was away): the paper as it now stands.
        if (timed && live.section_clock) {
          if (clockMoved(timed, live.section_clock)) void nextPaper.current();
          else setSectionClock(anchor(live.section_clock.seconds_left, performance.now()));
        }
        setPaused(live.paused ?? null);
        // Back from a pause: what waited in the outbox (423 meanwhile) goes now.
        if (wasPaused.current && action === "run") void save();
        wasPaused.current = action === "paused";
        const fresh = addNotices([], after.current, live.notices);
        after.current = fresh.after;
        if (fresh.notices.length) setNotices((shown) => [...shown, ...fresh.notices]);
        return live.poll_seconds;
      } catch (err) {
        // A 409 on the live poll only means another device took over.
        if (request === latest) checkDevice(err, true);
        return undefined;
      }
    };

    const loop = async () => {
      if (timer !== null) clearTimeout(timer);
      const request = ++latest;
      if (AppState.currentState === "background") return;
      const secs = await check(request);
      if (request === latest && !moved.current) timer = setTimeout(() => void loop(), pollDelayMs(secs, wasPaused.current));
    };
    pollNow.current = () => void loop();
    void loop();
    const app = AppState.addEventListener("change", (next) => {
      if (next === "active") void loop();
    });
    return () => {
      pollNow.current = null;
      latest++;
      if (timer !== null) clearTimeout(timer);
      app.remove();
    };
  }, [after, checkDevice, deviceKey, examId, leave, qc, save, setNotices, timed]);

  useEffect(() => {
    // Leaving the app: the words being typed are kept and everything is
    // sent while the phone still lets the app run.
    const stop = watchApp(events, () => void comeBack(), () => { typed.current?.(); void save(); });
    const t = setInterval(() => void events.flush(), EVENTS_MS);
    let disconnected = false;
    const net = NetInfo.addEventListener((s) => {
      const on = s.isConnected !== false;
      setOnline(on);
      if (s.isConnected === false) disconnected = true;
      if (disconnected && s.isConnected === true) {
        disconnected = false;
        pollNow.current?.();
      }
      if (on) void save();
    });
    return () => {
      stop();
      net();
      clearInterval(t);
      void events.flush();
    };
  }, [comeBack, events, save]);

  const finish = useCallback(async (timeUp: boolean) => {
    if (submitted.current) return;
    submitted.current = true;
    setSubmitting(true);
    // The answer being typed first: it is put in the outbox before the save
    // below reads it.
    typed.current?.();
    if (timeUp && !online) setRetryHandIn(true);
    const sent = await save();
    if (moved.current) return;
    // Answer saves can fail while hand-in still works. Closing the paper
    // then would discard the server's grace period for the last answers.
    if (!sent) {
      submitted.current = false;
      setSubmitting(false);
      // A manual Submit can still be waiting here when the clock hits
      // zero. The retry only runs at zero and while the clock is active.
      if (timeUp || expired.current) setRetryHandIn(true);
      return;
    }
    try {
      const done = await exams.submit(examId, deviceKey, timeUp);
      if (done.status === "in_progress") {
        // The phone counted down offline through a pause or extra time.
        // Keep the answers and position. A fractional final second still
        // has to elapse before the server will take an automatic hand-in.
        const remaining = Math.max(1, done.seconds_left);
        submitted.current = false;
        setSubmitting(false);
        setRetryHandIn(false);
        setPaused((done.paused as AttemptPause | null) ?? null);
        // A retry can learn about a pause before NetInfo reports the
        // connection. Replace the old 20-second timer and any stale poll.
        const change = Boolean(done.paused) !== wasPaused.current;
        wasPaused.current = Boolean(done.paused);
        if (change) pollNow.current?.();
        setClock(anchor(remaining, performance.now()));
        setLeft(remaining);
        if (timed && done.section_clock) {
          if (clockMoved(timed, done.section_clock)) qc.setQueryData(examKeys.paper(examId), done);
          else {
            setSectionClock(anchor(done.section_clock.seconds_left, performance.now()));
            setSectionLeft(done.section_clock.seconds_left);
          }
        }
        return;
      }
      await events.flush();
      qc.setQueryData(examKeys.paper(examId), done);
      leave("result");
    } catch (err) {
      if (checkDevice(err)) return;
      // Time is up and the server already closed it: the result says so.
      if (err instanceof ApiError && err.status === 409) {
        qc.removeQueries({ queryKey: examKeys.paper(examId) });
        leave("result");
        return;
      }
      submitted.current = false;
      setSubmitting(false);
      const offline = !(err instanceof ApiError && err.status !== 0);
      if (timeUp || expired.current) setRetryHandIn(true);
      if (timeUp && offline) return;
      setNote(offline ? OFFLINE : (err as ApiError).message);
    }
  }, [checkDevice, deviceKey, events, examId, leave, online, qc, save, timed]);

  // Time up offline: hand in as soon as the connection is back (finish sends
  // what waits first), when the phone says so and on a timer too.
  useEffect(() => {
    if (!timeUpOffline) return;
    const retry = () => void finish(true);
    const t = setInterval(retry, HAND_IN_RETRY_MS);
    const net = NetInfo.addEventListener((st) => { if (st.isConnected !== false) retry(); });
    return () => {
      clearInterval(t);
      net();
    };
  }, [finish, timeUpOffline]);

  // Time up: what there is goes in, as a hall's invigilator collects it.
  useEffect(() => {
    expired.current = left === 0 && !paused;
    if (!expired.current) return;
    const t = setTimeout(() => void finish(true), 0);
    return () => clearTimeout(t);
  }, [finish, left, paused]);

  // The next section's paper, once this one's answers are sent: moving on
  // (from), or as its time ends. Put in the paper's place, so SitExam opens
  // the player again on it (keyed by section).
  // On a break, endBreak starts the next section sooner.
  // The ref holds this render's version (it reads moving, save and the
  // rest as they are now) and is brought up to date once the render is
  // committed, before any effect or tap can call it; set during the render
  // itself, a render React threw away would have left its version behind.
  useLayoutEffect(() => { nextPaper.current = async (from?: number, endBreak?: boolean) => {
    if (moving || submitted.current) return;
    setMoving(true);
    typed.current?.();
    await save();
    try {
      const fresh = from === undefined ? await exams.paper(examId, deviceKey)
        : endBreak ? await exams.endBreak(examId, deviceKey, from) : await exams.nextSection(examId, deviceKey, from);
      qc.setQueryData(examKeys.paper(examId), fresh);
      if (fresh.status !== "in_progress") leave("result");
    } catch (err) {
      if (checkDevice(err)) return;
      setNote(err instanceof ApiError && err.status !== 0 ? err.message : OFFLINE);
    } finally {
      setMoving(false);
    }
  }; });
  useEffect(() => {
    if (timed && sectionLeft === 0 && left > 0 && !paused && !lastSection) void nextPaper.current();
  }, [timed, sectionLeft, left, paused, lastSection]);

  // Each change is kept on the phone at once and sent ANSWER_SAVE_MS after
  // the last one: a run of taps is one save, not one per tap.
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (debounce.current) clearTimeout(debounce.current); }, []);
  const answer = (qid: number, value: string) => {
    if (timeUpOffline) return;
    setAnswers((prev) => new Map(prev).set(qid, value));
    void (async () => {
      await store.put({ attemptId, question_id: qid, answer: value, saved_at: stamp(Date.now()) });
      setWaiting((await store.list(attemptId)).length);
      if (debounce.current) clearTimeout(debounce.current);
      debounce.current = setTimeout(() => void save(), ANSWER_SAVE_MS);
    })();
  };

  // A drawing saved or removed: shown at once, kept in the outbox, sent
  // straight away (a drawing is one deliberate act, not keystrokes).
  const draw = (qid: number, key: string, d: Drawing | null, png: string | null) => {
    if (timeUpOffline) return;
    setDrawn((prev) => new Map(prev).set(qid, applyChange(prev.get(qid) ?? [], key, d)));
    void (async () => {
      await drawingsWaiting.put(d
        ? { attemptId, question_id: qid, key, op: "put", image: png ?? "", strokes: d, saved_at: stamp(Date.now()) }
        : { attemptId, question_id: qid, key, op: "delete", saved_at: stamp(Date.now()) });
      void save();
    })();
  };

  const toggleFlag = (qid: number) => {
    tap();
    setFlags((prev) => {
      const next = new Set(prev);
      if (next.has(qid)) next.delete(qid);
      else next.add(qid);
      saveFlags(attemptId, next);
      return next;
    });
  };

  const count = questions.length;
  const go = (i: number) => {
    if (i < 0 || i >= count) return;
    setIndex(i);
    // A new question starts at its top.
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  // The words still in a typed answer's box count before the question
  // "Submit?" says how many are answered.
  const askToSubmit = () => { typed.current?.(); setConfirming(true); };

  const answeredAt = (i: number) => answeredWith(answers.get(questions[i]?.question_id ?? 0), drawn.get(questions[i]?.question_id ?? 0));
  const flaggedAt = (i: number) => flags.has(questions[i]?.question_id ?? 0);
  const cells = useMemo(() => questions.map((q) => {
    const a = answeredWith(answers.get(q.question_id), drawn.get(q.question_id));
    const f = flags.has(q.question_id);
    return { key: q.question_id, number: q.number, answered: a, flagged: f, label: navLabel(q.number, a, f) };
  }), [answers, drawn, flags, questions]);

  const current = questions[index];
  const run = runAt(runs, index);
  const wantCalc = run?.calculator || paper.calculator;
  if (wantCalc !== calcFor) {
    // Set while rendering, as React allows for state derived from props: a
    // new section's calculator, from a fresh start and closed.
    setCalcFor(wantCalc);
    setCalc(calcState0(modesFor(wantCalc)));
    setCalcOpen(false);
  }
  // Timed, the running section's time, never past the attempt's.
  const shownLeft = timed && !lastSection ? Math.min(sectionLeft, left) : left;
  // The break between two timed sections: the paper put away, the break's
  // own countdown, and the next section now if the candidate is ready. The
  // poll, a pause and the invigilator's messages carry on as on the paper.
  if (timed && onBreak(paper)) {
    const breakLeft = Math.min(sectionLeft, left);
    const nextTitle = nextSectionTitle(paper);
    return (
      <Screen title="Exam" back={false} scroll={false} testID="exam-break">
        <View style={{ flex: 1 }}>
          <View style={st.breakCard}>
            <View style={[st.breakIcon, { backgroundColor: brand.soft }]}>
              <Icon name="clock" size={30} color={brand.primary} />
            </View>
            <Text style={st.breakTitle}>{paper.title}</Text>
            <Text style={st.pauseHead}>Break</Text>
            <Text style={st.breakClock} accessibilityLabel={`${clockLabel(breakLeft)} left of the break`} testID="exam-break-clock">{clockLabel(breakLeft)}</Text>
            <Text style={st.pauseText} testID="exam-break-next">{`${nextTitle} starts at ${startsAtText(timed.ends)}`}</Text>
            {note ? <Note tone="warn" text={note} /> : null}
            <Button kind="primary" icon="play" label="Start the next section now" busy={moving} disabled={Boolean(paused)}
              onPress={() => void nextPaper.current(timed.index, true)} style={{ alignSelf: "stretch" }} testID="exam-break-start" />
          </View>
          {notices.length > 0 ? (
            <View style={st.notice} accessibilityLiveRegion="assertive" testID="exam-notice">
              <Text style={st.noticeHead}>Message from the invigilator</Text>
              <Text style={st.noticeText}>{notices[0].body}</Text>
              <Button small label={notices.length > 1 ? `OK (${notices.length - 1} more)` : "OK"} onPress={() => setNotices((n) => n.slice(1))}
                style={{ alignSelf: "flex-end" }} testID="exam-notice-ok" />
            </View>
          ) : null}
          {paused ? (
            <View style={st.pause} accessibilityViewIsModal accessibilityLiveRegion="assertive" testID="exam-paused">
              <Icon name="clock" size={28} color={colors.primary} />
              <Text style={st.pauseHead}>Your exam is paused</Text>
              <Text style={st.pauseText}>{pauseText(paused)}</Text>
              <Text style={st.pauseText}>Your time is stopped.</Text>
            </View>
          ) : null}
        </View>
      </Screen>
    );
  }
  if (!current) {
    return <Screen title={paper.title}><Note tone="warn" text="This paper has no questions." style={{ margin: gutter }} /></Screen>;
  }
  const passage = passageFor(paper.groups, current.group);
  const gap = gapLabel(passage, current.group);
  const answered = cells.filter((c) => c.answered).length;
  const flagged = cells.filter((c) => c.flagged).length;
  const isFlagged = flags.has(current.question_id);
  const firstOpen = cells.findIndex((c) => !c.answered);
  const nextFlagged = nextWhere(count, index, flaggedAt);
  const nextOpen = nextWhere(count, index, (i) => !answeredAt(i));
  // The pause covers the question. Lock controls outside that area too,
  // including the grid and the bottom bar on a phone.
  const blocked = Boolean(paused || left === 0);
  const saveLine = !online ? "Offline: answers kept on this phone" : waiting > 0 ? `${waiting} waiting to save` : "All saved";

  return (
    // No Back in the head: leaving is "Leave for now" in the grid, which
    // says the time keeps running (the phone's own Back does the same).
    <Screen title="Exam" back={false} scroll={false} testID="exam-player"
      right={<ClockPill label={clockLabel(shownLeft)} tone={clockTone(shownLeft)} spoken={`${Math.ceil(shownLeft / 60)} minutes left`} testID="exam-clock" />}>
      <WhereLine name={paper.title} disabled={blocked}
        line={`${run ? `${run.title} · ${current.number} of ${run.count}` : `Question ${index + 1} of ${count}`} · ${answered} answered${flagged ? ` · ${flagged} flagged` : ""}`}
        onPress={() => setGrid(true)} />
      {timed ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.sections} style={{ flexGrow: 0 }} testID="exam-sections">
          {/* Only the running section opens: one over is closed, one to come not started. */}
          {(paper.sections ?? []).map((sec, i) => {
            const on = i === timed.index;
            return (
              <View key={i} accessibilityLabel={`${sec.title}, ${i < timed.index ? "done" : on ? "now" : "next"}`}
                style={[st.section, on && { backgroundColor: brand.primary, borderColor: brand.primary }, !on && { opacity: 0.6 }]}>
                <Text style={[st.sectionText, on && { color: brand.onPrimary }]}>{sec.title}</Text>
                <Text style={[st.sectionCount, on && { color: brand.onPrimary }]}>{i < timed.index ? "Done" : on ? `${answered}/${count}` : "Next"}</Text>
              </View>
            );
          })}
        </ScrollView>
      ) : runs.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.sections} style={{ flexGrow: 0 }} testID="exam-sections">
          {runs.map((r) => {
            const on = r === run;
            return (
              <Pressable key={r.index} onPress={() => { tap(); go(r.start); }} disabled={blocked} accessibilityRole="tab" accessibilityState={{ selected: on, disabled: blocked }}
                accessibilityLabel={`${r.title}, ${answeredIn(r, answeredAt)} of ${r.count} answered`}
                style={[st.section, on && { backgroundColor: brand.primary, borderColor: brand.primary }]}>
                <Text style={[st.sectionText, on && { color: brand.onPrimary }]}>{r.title}</Text>
                <Text style={[st.sectionCount, on && { color: brand.onPrimary }]}>{answeredIn(r, answeredAt)}/{r.count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={st.saveRow} accessibilityLiveRegion="polite">
        <Icon name={!online ? "x" : waiting > 0 ? "refresh" : "check"} size={14} color={!online ? colors.warnFg : colors.muted} />
        <Text style={[st.saveText, !online && { color: colors.warnFg }]} testID="exam-save-state">{saveLine}</Text>
      </View>
      <View style={{ flex: 1 }}>
      <HoldScrollView ref={scroll} contentContainerStyle={[st.body, sheetH > 0 && { paddingBottom: sheetH + 16 }]} keyboardShouldPersistTaps="handled">
        {!online && !blocked ? <Note tone="warn" text={OFFLINE} /> : null}
        {note && (note !== OFFLINE || online) && !blocked ? <Note tone="warn" text={note} /> : null}
        {/* A section's instructions open it, at its first question. */}
        {run?.instructions && index === run.start ? <MathText text={run.instructions} style={st.sectionNote} /> : null}
        {passage ? <PassageCard key={passage.id} title={gap ? `${passage.title || "The passage"} · ${gap}` : passage.title} content={passage.content} imageKey={passage.image_key} imageSize={passage.image_size} /> : null}
        <ExamQuestion key={current.question_id} item={current} answer={answers.get(current.question_id) ?? ""} disabled={submitting || blocked} handOnRef={typed}
          onAnswer={(v) => answer(current.question_id, v)} drawings={drawn.get(current.question_id)}
          onDrawing={(key, d, png) => draw(current.question_id, key, d, png)} />
      </HoldScrollView>
      {/* Over the paper, never pushing it: the question stays where it is. */}
      {notices.length > 0 ? (
        <View style={st.notice} accessibilityLiveRegion="assertive" testID="exam-notice">
          <Text style={st.noticeHead}>Message from the invigilator</Text>
          <Text style={st.noticeText}>{notices[0].body}</Text>
          <Button small label={notices.length > 1 ? `OK (${notices.length - 1} more)` : "OK"} onPress={() => setNotices((n) => n.slice(1))}
            style={{ alignSelf: "flex-end" }} testID="exam-notice-ok" />
        </View>
      ) : null}
      <CalcSheet open={calcOpen && !blocked} onClose={closeCalc} modes={calcModes} state={calc} onState={setCalc} onHeight={setSheetH} />
      {timeUpOffline ? (
        // Over the paper: nothing more is taken until it is handed in.
        <View style={st.pause} accessibilityViewIsModal accessibilityLiveRegion="assertive" testID="exam-time-up">
          <Icon name="x" size={28} color={colors.warnFg} />
          <Text style={st.pauseHead}>Time is up. Reconnect to hand in.</Text>
        </View>
      ) : paused ? (
        <View style={st.pause} accessibilityViewIsModal accessibilityLiveRegion="assertive" testID="exam-paused">
          <Icon name="clock" size={28} color={colors.primary} />
          <Text style={st.pauseHead}>Your exam is paused</Text>
          <Text style={st.pauseText}>{pauseText(paused)}</Text>
          <Text style={st.pauseText}>Your time is stopped.</Text>
        </View>
      ) : null}
      </View>
      <PaperBar first={index === 0} last={index === count - 1} onPrevious={() => go(index - 1)} onNext={() => go(index + 1)}
        onSubmit={timed && !lastSection ? () => { typed.current?.(); setAskMove(true); } : askToSubmit}
        submitLabel={timed && !lastSection ? "Next part" : "Finish"} disabled={submitting || blocked} testIDPrefix="exam"
        middle={<>
          <Button icon={isFlagged ? "flagFill" : "flag"} label={isFlagged ? "Flagged" : "Flag"} disabled={blocked} onPress={() => toggleFlag(current.question_id)}
            accessibilityLabel={isFlagged ? "Flagged for review" : "Flag for review"} style={{ flex: 1 }} testID="exam-flag" />
          {calcModes.length > 0 ? (
            <Pressable onPress={() => { tap(); setCalcOpen(true); }} disabled={blocked} accessibilityRole="button" accessibilityLabel="Calculator" accessibilityState={{ disabled: blocked }}
              style={({ pressed }) => [st.calcBtn, pressed && { opacity: 0.7 }]} testID="exam-calculator">
              <Icon name="calc" size={22} color={colors.text} />
            </Pressable>
          ) : null}
        </>} />

      <QuestionGrid visible={grid && !blocked} onClose={() => setGrid(false)} cells={cells} current={index} onGo={(i) => { go(i); setGrid(false); }}
        groups={runs.map((r) => ({ title: r.title, start: r.start, count: r.count, answered: answeredIn(r, answeredAt) }))}
        summary={`${answered} of ${count} answered${flagged ? ` · ${flagged} flagged` : ""}`}>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button small icon="flag" label={`Flagged (${flagged})`} disabled={nextFlagged === null} onPress={() => { if (nextFlagged !== null) { go(nextFlagged); setGrid(false); } }} style={{ flex: 1 }} />
          <Button small label={`Unanswered (${count - answered})`} disabled={nextOpen === null} onPress={() => { if (nextOpen !== null) { go(nextOpen); setGrid(false); } }} style={{ flex: 1 }} />
        </View>
        <Button kind="primary" icon="check" label="Submit the exam" onPress={() => { setGrid(false); askToSubmit(); }} disabled={submitting} testID="exam-grid-submit" />
        <View style={st.leave}>
          <Button small icon="exit" label="Leave for now" onPress={() => { setGrid(false); void save(); leave("list"); }} testID="exam-leave" />
          <Text style={st.leaveText}>Your time keeps running. Come back on this phone to carry on.</Text>
        </View>
      </QuestionGrid>

      {timed ? (
        <ConfirmSubmit visible={askMove && !blocked} title={`Move on to ${paper.sections?.[timed.index + 1]?.title ?? "the next section"}?`}
          message={`You can't come back to ${paper.sections?.[timed.index]?.title ?? "this section"}. ${answered} of ${count} answered.`}
          busy={moving} confirmLabel="Move on" cancelLabel="Stay" onConfirm={() => { setAskMove(false); void nextPaper.current(timed.index); }}
          onCancel={() => setAskMove(false)} testID="exam-move-on" />
      ) : null}

      {/* The counts are the tiles below; the words only add the warning
          (they repeated "6 questions are not answered…" under the tiles). */}
      <ConfirmSubmit visible={confirming && !blocked} title="Submit your exam?" message="You can't change anything after you submit."
        busy={submitting} error={confirming ? note : null} confirmLabel="Submit now" cancelLabel="Keep working"
        onConfirm={() => void finish(false)} onCancel={() => setConfirming(false)} testID="exam-confirm">
        {runs.length > 0 ? (
          <View style={st.confirmSections}>
            {runs.map((r) => {
              const done = answeredIn(r, answeredAt);
              return (
                <View key={r.index} style={st.confirmRow}>
                  <Text style={st.confirmTitle} numberOfLines={1}>{r.title}</Text>
                  <Text style={[st.confirmCount, done < r.count && { color: colors.danger }]}>{done}/{r.count}</Text>
                </View>
              );
            })}
          </View>
        ) : null}
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Stat value={String(answered)} label={`Answered of ${count}`} style={{ flex: 1 }} />
          <Stat value={String(count - answered)} label="Not answered" tone={count - answered > 0 ? colors.danger : undefined} style={{ flex: 1 }} />
          <Stat value={String(flagged)} label="Flagged" tone={flagged > 0 ? colors.goldInk : undefined} style={{ flex: 1 }} />
        </View>
        {firstOpen >= 0 ? <Button small label="Go to the first unanswered" onPress={() => { setConfirming(false); go(firstOpen); }} style={{ alignSelf: "flex-start" }} /> : null}
      </ConfirmSubmit>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  saveRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: gutter, paddingTop: 8 },
  saveText: { color: colors.muted, fontSize: 13 },
  sections: { gap: 8, paddingHorizontal: gutter, paddingTop: 8 },
  section: {
    flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    borderRadius: 999, paddingHorizontal: 14, height: 36,
  },
  sectionText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  sectionCount: { color: colors.muted, fontSize: 12.5, fontVariant: ["tabular-nums"] },
  sectionNote: { color: colors.muted, fontSize: 15, lineHeight: 21, backgroundColor: colors.well, borderRadius: 12, padding: 12 },
  confirmSections: { gap: 2 },
  confirmRow: { flexDirection: "row", justifyContent: "space-between", gap: 8, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  confirmTitle: { flex: 1, color: colors.text, fontSize: 15 },
  confirmCount: { color: colors.text, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  body: { padding: gutter, gap: 14, paddingBottom: 30 },
  calcBtn: {
    width: 52, height: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
    alignItems: "center", justifyContent: "center",
  },
  leave: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 10, gap: 6, alignItems: "flex-start" },
  leaveText: { color: colors.muted, fontSize: 13 },
  notice: {
    position: "absolute", top: 8, left: gutter, right: gutter, gap: 6, padding: 12, borderRadius: 12, borderWidth: 1,
    backgroundColor: colors.infoBg, borderColor: colors.infoBd, shadowColor: colors.shadow.shadowColor, shadowOpacity: 0.12, shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  noticeHead: { color: colors.infoFg, fontSize: 13, fontWeight: "700" },
  noticeText: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  pause: {
    ...StyleSheet.absoluteFill, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center", gap: 10, padding: gutter * 2,
  },
  pauseHead: { color: colors.text, fontSize: 20, fontWeight: "800", textAlign: "center" },
  pauseText: { color: colors.muted, fontSize: 15.5, textAlign: "center" },
  breakCard: {
    margin: gutter, marginTop: gutter * 2, backgroundColor: colors.card, borderRadius: 22, padding: 24, alignItems: "center", gap: 12,
    borderWidth: 1, borderColor: colors.line,
  },
  breakIcon: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  breakTitle: { color: colors.muted, fontSize: 14, fontWeight: "700", textAlign: "center" },
  breakClock: { fontSize: 48, fontWeight: "800", color: colors.text, fontVariant: ["tabular-nums"] },
}));
