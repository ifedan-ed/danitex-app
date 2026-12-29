// The question player: a practice, a timed mock or a JAMB CBT, one question
// at a time (web/src/prep/SessionPlayerPage.tsx and cbt/CbtPlayer.tsx, on a
// phone).
//
// - Practice marks each answer at once and shows why (RevealPanel); a mock
//   keeps answers until the end and sends them in batches (shouldSend); a
//   CBT lets an answer be changed until it is submitted, as in JAMB's.
// - Every answer goes through the outbox first (outbox.ts), so a dropped
//   connection never loses one: it shows as given at once and is sent now
//   or when the app next can.
// - A mock's option chosen but not saved is saved by itself two seconds
//   after the last change, and at once when the question is left (Next,
//   Previous, the grid, Exit, Finish, time up, the app going to the
//   background), so tapping Next without "Save answer" loses nothing
//   (web/src/prep/pendingAnswer.ts, which the website's player shares).
// - The clock is the server's (useClock): it stops while the app is in the
//   background unless the mock's clock runs on, and the mock finishes
//   itself when time is up.
// - A question can be flagged (to come back to) and saved (Saved questions);
//   the grid shows every question's state and jumps to any of them. Any
//   question, in a mock too, can be reported to the bank's editors
//   (QuestionMeta.tsx), as the website's players offer.
// - Every question has a calculator (features/calc/CalcSheet.tsx), the
//   website's: scientific, basic and graphing, but basic only on a JAMB CBT (as
//   JAMB's screen has) and none in an SAT-style Reading and Writing module.
//   The sums survive closing it.
// - An SAT-style module (kind "sat", sat.ts) is sat as a CBT paper is (the
//   latest answer stands until the module is submitted); when it is
//   finished, onDone hands back to the mock, which deals what comes next.
//   As on the SAT's own screen, options can be crossed out ("Cross out",
//   kept on the phone for the module) and a Math module has its reference
//   sheet of formulas (web/src/prep/sat/SatPlayer.tsx, ReferenceSheet.tsx).
//
// - A CBT and an SAT module keep JAMB's and the SAT's screens' habits, as
//   the website's CbtPlayer and SatPlayer do: an answer can be cleared;
//   the subject tabs say how many are answered; each question is numbered
//   within its subject; the grid is a subject's palette with its key; the
//   top says whether the clock is practice or the real one and whether the
//   answers are saved; and submitting is always asked first, with what is
//   answered in each subject (or, for an SAT module, that it cannot be
//   opened again and that a wrong answer costs nothing).
// - Answers waiting on the phone go as soon as the phone is back online
//   (NetInfo), not only with the next answer, as the website's "online"
//   event sends them.
// - A practice's practical, once checked, is marked part by part at once
//   and its rubric marked by the learner there (PracticalSelfMark), as on
//   the website, instead of only in the review.
// - A passage says what it is and which questions are on it ("Comprehension
//   passage · Questions 3–7 are on this passage"), numbered as the screen
//   numbers them (web/src/passage/passage.ts).
//
// The session's query is marked meta.sitting by the route, so the app's
// refresh on coming back to the front never reloads it mid-way.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { HoldScrollView } from "@/components/ScrollHold";
import { KeyboardRoom, useFieldInView } from "@/components/KeyboardRoom";
import { BAR_TEXT_SCALE } from "@/lib/largeText";
import { Modal } from "@/components/Modal";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, ApiError, request } from "@/api/client";
import { examCall, examSaveQueue, prepRetryDelay } from "../../../../web/src/exams/delivery";
import type { AnswerOut, ImageSize, Session } from "@/api/prep";
import { Icon, type IconName } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { NoTextSelection } from "@/components/ReadingText";
import { Badge, Bar, Button, Note, tap, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { usePageRoom, useSidePadding } from "@/lib/page";
import { contrast, gutter, makeStyles, useColors } from "@/lib/theme";
import { CalcSheet } from "@/features/calc/lazy";
import { calcState0, type CalcMode, type CalcState } from "@/features/calc/state";
import { answeredIn, paletteLabel, sectionAt, sectionsOf, type Section } from "./cbt";
import { flush, outbox } from "./outbox";
import { PracticalSelfMark } from "./PracticalSelfMark";
import { passageKinds, spanLabel } from "../../../../web/src/passage/passage";
import { PracticalCard } from "./PracticalCard";
import { clockLabel, firstUnanswered, gapLabel, givenFrom, isAnswered, openingIndex, passageFor, refusedNote, shouldSend, withoutRefused, withWaiting, type Given } from "./player";
import { QuestionImage } from "./QuestionImage";
import { QuestionView, RevealPanel } from "./QuestionView";
import { RevealExtras } from "./RevealExtras";
import { aboutQuestion } from "@/features/learn/ask";
import { QuestionReport } from "./QuestionReport";
import { withBookmark } from "./questionMeta";
import { SatReference } from "./SatReference";
import { desmosURL, gridInClean, moduleLabel, parseStrikes, strikesKey, toggleStrike, unstrike, type Strikes } from "./sat";
import { useClock } from "./useClock";
import { plainTitle } from "@/features/shared/plainMath";
import { PendingAnswer } from "../../../../web/src/prep/pendingAnswer";

const box = outbox();
const OFFLINE = "You're offline. Your answers are kept on this phone and sent when you're back online.";

export function Player({ session, onDone }: { session: Session; onDone?: () => void }) {
  const brand = useBrand();
  const colors = useColors();
  const st = useSt();
  const sheetSides = useSidePadding(gutter);
  const dialogSides = useSidePadding(24);
  const qc = useQueryClient();
  const toast = useToast();
  const questions = useMemo(() => session.questions ?? [], [session.questions]);
  const ids = useMemo(() => questions.map((q) => q.id), [questions]);
  const sat = session.kind === "sat";
  // An SAT-style module is sat as a CBT paper: answers change until submitted.
  const cbt = session.kind === "cbt" || sat;
  const mock = session.mode === "mock" || cbt;
  const calcModes: readonly CalcMode[] = sat
    ? (session.sat?.section === "math" ? ["scientific", "basic", "graphing"] : [])
    : session.kind === "cbt" ? ["basic"] : ["scientific", "basic", "graphing"];
  const [calc, setCalc] = useState<CalcState>(() => calcState0(calcModes));
  const [calcOpen, setCalcOpen] = useState(false);
  // The SAT's reference sheet, offered through a Math module as on the day.
  const [refOpen, setRefOpen] = useState(false);
  const satMath = sat && session.sat?.section === "math";
  // The open calculator's height: the question's scroll is padded by it.
  const [sheetH, setSheetH] = useState(0);
  const closeCalc = useCallback(() => setCalcOpen(false), []);
  const [given, setGiven] = useState<Map<number, Given>>(() => givenFrom(session));
  // A cleared CBT choice also has to be sent, even though the question is
  // unanswered. Count entries in the outbox, including those empty answers.
  const [waitingCount, setWaitingCount] = useState(0);
  // Each practical's working as it stands, filled in but not yet sent
  // (PracticalCard's onWorking): finishing sends it rather than leave it out.
  const drafts = useRef(new Map<number, string>());
  const [index, setIndex] = useState(() => openingIndex(session.position, ids.length, firstUnanswered(ids, givenFrom(session))));
  const [flags, setFlags] = useState<Set<number>>(() => new Set(questions.filter((q) => q.flagged).map((q) => q.id)));
  const [saved, setSaved] = useState<Set<number>>(() => new Set(questions.filter((q) => q.bookmarked).map((q) => q.id)));
  const [note, setNote] = useState<string | null>(null);
  const [grid, setGrid] = useState(false);
  // The SAT's answer eliminator.
  const [strikes, setStrikes] = useState<Strikes>({});
  const [striking, setStriking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Practicals filled in but not yet sent, counted as Finish is pressed (askFinish).
  const [unsentAtAsk, setUnsentAtAsk] = useState(0);
  const [finishing, setFinishing] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [retryIn, setRetryIn] = useState(0);
  const [sending, setSending] = useState(false);
  // Whether the phone is online, for a CBT's save state (NetInfo; unknown
  // counts as online, so a phone that cannot say is never called offline).
  const [online, setOnline] = useState(true);
  // The palette's subject (a CBT's grid shows one subject at a time).
  const [shownSection, setShownSection] = useState<number | null>(null);
  // One request at a time, so reconnect, autosave and Finish cannot deliver
  // two versions of an answer in the wrong order.
  const saveInTurn = useMemo(() => examSaveQueue(), []);
  // A mock's choice not yet saved (pendingAnswer.ts); its save is handed
  // the current keep after every render, below.
  const [pending] = useState(() => new PendingAnswer(() => undefined));
  // When the question on screen was shown, for the seconds spent on it:
  // set as each question comes up (an effect, so render stays pure).
  const shownAt = useRef(0);
  const finished = useRef(false);
  const scroll = useRef<ScrollView>(null);
  const { side } = usePageRoom();
  // The page gives way to the keyboard and scrolls the box being typed in
  // into view: a lab's results table ("Mass before") sat under the number
  // pad (iPhone test, 2026-11-21).
  const field = useFieldInView(scroll);
  // Time is up: whatever was answered is sent and the mock is finished,
  // called from the clock's tick (useClock's onTimeUp).
  const finishRef = useRef<((timeUp?: boolean) => Promise<void>) | null>(null);
  const timeUp = useCallback(() => { if (mock) finishRef.current?.(true); }, [mock]);
  const clock = useClock(session, index, timeUp);
  const endClock = clock.end;
  const refreshClock = clock.refresh;
  useEffect(() => { shownAt.current = Date.now(); }, [index]);
  const secondsShown = useCallback(() => Math.min(86_400, Math.round((Date.now() - shownAt.current) / 1000)), []);
  const left = session.time_limit_seconds ? clock.left : null;
  const due = mock && left === 0;

  const apply = useCallback((replies: AnswerOut[]) => {
    setGiven((prev) => {
      const next = new Map(prev);
      for (const r of replies) {
        const g = next.get(r.question_id);
        if (g) next.set(r.question_id, { ...g, correct: r.correct, reveal: r.reveal ?? null, waiting: false });
      }
      return next;
    });
  }, []);

  /** Send what waits; true when nothing is left waiting. */
  const send = useCallback((): Promise<boolean> => {
    const run = async () => {
      for (;;) {
        const r = await flush(box, session.id, (answers) => examCall((signal) =>
          api.post("/api/v1/prep/sessions/{id}/answers", { answers }, { params: { id: session.id }, signal })));
        if (r.replies.length) apply(r.replies as AnswerOut[]);
        // Answers the server can never take (an answer too long, a
        // practical's working it cannot read, a question no longer in the
        // session) were dropped from the outbox and the rest sent: say
        // which, and let the question be answered again, rather than retry
        // them for ever and hold Finish (and the time-up screen) behind them.
        if (r.rejected.length) {
          setGiven((prev) => withoutRefused(prev, r.rejected));
          toast(refusedNote(r.rejected, ids), { error: true });
        }
        setRetryIn((ms) => prepRetryDelay(r.error, ms));
        if (r.error) {
          // On this endpoint 409 means the session or its delivery window
          // already closed. Retrying cannot change the recorded result.
          if (r.error instanceof ApiError && r.error.status === 409) {
            await box.drop(session.id, await box.list(session.id));
            setWaitingCount(0);
            toast("The server could not accept the last changes. Check the recorded answers in your result.", { error: true });
          }
          setNote(r.error instanceof ApiError && r.error.status !== 0 ? r.error.message : OFFLINE);
          return false;
        }
        setWaitingCount(r.left);
        if (!r.left) { setNote(null); return true; }
        // An answer changed while this batch was being marked. Send the
        // newer choice before treating Exit or Finish as complete.
      }
    };
    return saveInTurn(run);
  }, [apply, ids, saveInTurn, session.id, toast]);

  // Answers left waiting from an earlier visit show as given at once, then go.
  useEffect(() => {
    let live = true;
    (async () => {
      const waiting = await box.list(session.id);
      if (live && waiting.length) {
        setWaitingCount(waiting.length);
        setGiven((prev) => withWaiting(prev, waiting, cbt));
      }
      if (live) await send();
    })();
    return () => { live = false; };
  }, [cbt, send, session.id]);

  // Back online: what waits goes now, as the website's "online" event sends
  // it, rather than with the next answer or the finish.
  useEffect(() => {
    let was = true;
    const stop = NetInfo.addEventListener((n) => {
      const on = n.isConnected !== false;
      setOnline(on);
      // The first connected reading is not a reconnection. In particular
      // don't retry a finish while the server is restoring a paused clock.
      if (on && !was) {
        if (due) void finishRef.current?.(true);
        else void send();
      }
      was = on;
    });
    return () => stop();
  }, [due, send]);

  // NetInfo can stay connected through a temporary service failure.
  // The time-up screen has its own retry. Only one should be active.
  useEffect(() => {
    if (!retryIn || !online || exiting || finishing || due) return;
    const timer = setInterval(() => {
      if (AppState.currentState !== "background" && AppState.currentState !== "inactive") void send();
    }, retryIn);
    return () => clearInterval(timer);
  }, [due, exiting, finishing, online, retryIn, send]);

  // An SAT module's crossings-out, read back once and kept as they change
  // (a convenience: a phone that refuses to store them still crosses out).
  const strikesRead = useRef(false);
  useEffect(() => {
    if (!sat) return;
    let live = true;
    AsyncStorage.getItem(strikesKey(session.id)).then((raw) => { if (live) setStrikes((now) => ({ ...parseStrikes(raw), ...now })); }, () => {})
      .finally(() => { strikesRead.current = true; });
    return () => { live = false; };
  }, [sat, session.id]);
  useEffect(() => {
    if (sat && strikesRead.current) AsyncStorage.setItem(strikesKey(session.id), JSON.stringify(strikes)).catch(() => {});
  }, [sat, session.id, strikes]);

  // Each answer kept in the cached session, so leaving and coming back
  // does not ask a question the server already has the answer to.
  useEffect(() => {
    qc.setQueryData(["prep", "session", session.id], (old: Session | undefined) => !old?.questions ? old : {
      ...old,
      questions: old.questions.map((q) => {
        const g = given.get(q.id);
        if (cbt && !g && q.answer) return { ...q, answer: null, correct: null, reveal: null };
        return g && !g.waiting ? { ...q, answer: g.answer, correct: g.correct, reveal: g.reveal } : q;
      }),
    });
  }, [cbt, given, qc, session.id]);
  // And the question on screen, as the player is left or the app goes to
  // the background: coming back (Carry on, or the app opened again from its
  // kept cache after being closed) reads the cached session, not the
  // server, so without this it opened where the first load put the
  // learner, not where they left (clock walkthrough, 2026-11-16). Not on
  // every move, so the session is not replaced mid-way.
  const onScreen = useRef(index);
  useEffect(() => { onScreen.current = index; }, [index]);
  useEffect(() => {
    const keepPlace = () => qc.setQueryData(["prep", "session", session.id], (old: Session | undefined) => (old ? { ...old, position: onScreen.current } : old));
    // A held choice goes into the outbox too, which outlives the app being
    // closed from the background (and is sent on the next visit).
    const leave = () => { void pending.flush(); keepPlace(); };
    const sub = AppState.addEventListener("change", (s) => { if (s !== "active") leave(); });
    return () => { sub.remove(); leave(); };
  }, [pending, qc, session.id]);

  // The CBT setup has its own history alongside Home's recent sessions.
  // Refresh both after sending the last answer so Carry on and the final
  // score agree with the paper the learner just left.
  const refreshHistory = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ["prep", "sessions"] });
    void qc.invalidateQueries({ queryKey: ["prep", "progress"] });
    if (session.kind === "cbt") void qc.invalidateQueries({ queryKey: ["prep", "cbt", "attempts"] });
  }, [qc, session.kind]);

  const finish = useCallback(async (timeIsUp = false) => {
    if (finished.current) return;
    finished.current = true;
    setFinishing(true);
    setConfirming(false);
    // A choice still waiting on its pause counts: kept before the send.
    await pending.flush();
    const sentAll = await send();
    // Let the server receive the last answer before closing the session.
    if (!sentAll) { finished.current = false; setFinishing(false); return; }
    try {
      const result = await examCall((signal) => api.post("/api/v1/prep/sessions/{id}/finish", undefined, {
        params: { id: session.id }, query: timeIsUp ? { if_time_up: true } : undefined, signal,
      }));
      endClock();
      if (onDone) { onDone(); return; }
      qc.setQueryData(["prep", "result", session.id], result);
      qc.invalidateQueries({ queryKey: ["prep", "session", session.id] });
      refreshHistory();
      router.replace(`/prep/result/${session.id}`);
    } catch (e) {
      finished.current = false;
      setFinishing(false);
      if (timeIsUp) {
        // The retry message belongs to the time-up screen. The next
        // clock update can bring back the paper without a network event.
        if (e instanceof ApiError && e.status === 409 && e.reason === "prep_time_remaining") refreshClock();
        return;
      }
      setNote((e as Error).message || OFFLINE);
    }
  }, [endClock, onDone, pending, qc, refreshClock, refreshHistory, send, session.id]);

  useEffect(() => { finishRef.current = finish; }, [finish]);

  // The first attempt comes from the clock's tick. Retry at zero even if
  // the phone never noticed that the network went away.
  useEffect(() => {
    if (!due) return;
    const t = setInterval(() => { void finishRef.current?.(true); }, 5000);
    return () => clearInterval(t);
  }, [due]);

  const exit = async () => {
    if (exiting || finishing) return;
    setExiting(true);
    try {
      await pending.flush();
      const sent = await send();
      const paused = await clock.leave();
      if (!sent) {
        const kept = (await box.list(session.id)).length > 0;
        toast(kept ? "Some answers are still on this phone. Reopen this session on this phone when you’re online to send them."
          : "Some answers could not be saved. Check the recorded answers in your result.", { error: true });
      } else if (clock.left !== null) {
        if (clock.pausable && !paused) toast("Answers saved. The clock may still be running. Check the time when you return.", { error: true });
        else toast(clock.pausable ? "Saved. Your clock is paused until you come back." : "Saved. This clock keeps running, as in the real exam.");
      }
      // When a session opens directly, Home can have its first focus
      // only after Exit. Its list may already contain the old count.
      refreshHistory();
      router.back();
    } finally {
      setExiting(false);
    }
  };

  const go = (i: number) => {
    if (i < 0 || i >= questions.length) return;
    // Leaving a question saves what was chosen on it (a mock's).
    void pending.flush();
    tap();
    setIndex(i);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };

  /** Keeps one answer: shown at once, into the outbox (one write after
   * another), and sent as the mode says. By question id, since a mock's
   * held choice is kept after its pause or as its question is left. */
  const keep = async (questionId: number, value: string, seconds: number) => {
    setGiven((prev) => {
      const next = new Map(prev);
      if (cbt && !value) next.delete(questionId); else next.set(questionId, { answer: value, correct: null, reveal: null, waiting: true });
      return next;
    });
    // A CBT's latest answer stands until submitted; elsewhere the first counts.
    const waiting = await box.put(session.id, { question_id: questionId, answer: value, seconds }, cbt);
    setWaitingCount(waiting);
    if (!mock) await send();
    else if (shouldSend(waiting, left)) void send();
  };
  // A held choice is kept as any answer is, without moving on (a choice
  // saved after its pause must not turn the page under the learner).
  useEffect(() => { pending.setSave((questionId, value) => keep(questionId, value, secondsShown())); });

  const current = questions[index];
  if (exiting) return (
    <SafeAreaView style={st.safe}>
      <View style={st.timeUp} accessibilityLiveRegion="polite">
        <Text style={st.title}>Saving your session…</Text>
      </View>
    </SafeAreaView>
  );
  if (due) return (
    <SafeAreaView style={st.safe} testID="prep-time-up">
      <ScrollView contentContainerStyle={st.timeUp} accessibilityLiveRegion="polite">
        <Icon name="clock" size={32} color={colors.muted} />
        <Text style={st.title} accessibilityRole="header">Time is up</Text>
        <Text style={st.delivery}>{finishing ? "Sending your answers and checking the clock…"
          : "Keep this screen open and check your connection. We’ll retry automatically. Only answers received in time can count."}</Text>
        {!finishing && <Button kind="primary" label="Try again" onPress={() => void finish(true)} testID="prep-retry-finish" />}
      </ScrollView>
    </SafeAreaView>
  );
  if (!current) return <SafeAreaView style={st.safe}><Note tone="warn" text="This session has no questions left. Start another." style={{ margin: gutter }} /></SafeAreaView>;
  const mine = given.get(current.id);
  const passage = passageFor(session.groups, current.group);
  const gap = gapLabel(passage, current.group);
  const answered = given.size;
  const rightCount = [...given.values()].filter((g) => g.correct === true).length;
  const last = index === questions.length - 1;
  // A CBT's subjects as runs of the paper (the website's sectionsOf).
  const sections: Section[] = cbt ? sectionsOf(session as never) : [];
  const section = cbt ? sectionAt(sections, index) : -1;
  const sec = sections[section];
  const answers = new Map([...given].map(([id, g]) => [id, g.answer]));
  const jamb = session.kind === "cbt";
  const numberIn = sec ? index - sec.start + 1 : index + 1;

  const answer = async (typed: string) => {
    // Saved by the learner: nothing is left held for this question.
    pending.drop();
    // An SAT typed answer as the SAT's box takes it (digits, one point or
    // slash, a leading minus; five characters, six with the minus).
    const value = sat && current.question.type === "fill_blank" ? gridInClean(typed) : typed;
    const seconds = secondsShown();
    if (sat && value) setStrikes((st0) => unstrike(st0, current.id, value));
    setSending(true);
    // Shown at once (an SAT box is the answer as it is typed, so it must not
    // wait on the phone's storage); an empty answer is a CBT's cleared one.
    await keep(current.id, value, seconds);
    setSending(false);
    if (mock && !cbt && !last) go(index + 1);
  };

  const toggleFlag = async () => {
    const on = !flags.has(current.id);
    setFlags((f) => { const n = new Set(f); if (on) n.add(current.id); else n.delete(current.id); return n; });
    try { await request({ method: on ? "PUT" : "DELETE", path: `/api/v1/prep/sessions/${session.id}/flags/${current.id}` }); }
    catch { /* a flag is the learner's own reminder; the phone keeps it shown */ }
  };
  const toggleSave = async () => {
    const on = !saved.has(current.id);
    setSaved((f) => { const n = new Set(f); if (on) n.add(current.id); else n.delete(current.id); return n; });
    try {
      await request({ method: on ? "PUT" : "DELETE", path: `/api/v1/prep/bookmarks/${current.id}` });
      toast(on ? "Saved to Saved questions" : "Taken out of Saved questions");
      qc.invalidateQueries({ queryKey: ["prep", "saved"] });
      // The cached session learns it too, so the result's and the review's
      // Save buttons say Saved for a question saved here (they read it).
      qc.setQueryData(["prep", "session", session.id], (s: Session | undefined) => withBookmark(s, current.id, on));
    } catch (e) {
      setSaved((f) => { const n = new Set(f); if (on) n.delete(current.id); else n.add(current.id); return n; });
      toast((e as Error).message, { error: true });
    }
  };

  const unanswered = questions.length - answered;
  // A session of one question (a practical opened from a lab or a lesson) is
  // not a quiz: no counter, no bar, no Previous, no grid, no "Question 1", as
  // on the website (the owner, 2026-11-14).
  const single = questions.length === 1;
  // A CBT numbers each subject's questions from 1, under its name, as JAMB's
  // screen does; an SAT module says "of" how many; elsewhere the paper's own.
  const number = jamb && sec ? `${sec.name} · Question ${numberIn} of ${sec.count}` : sat ? `Question ${index + 1} of ${questions.length}` : `Question ${index + 1}`;
  const label = single ? "" : gap ? `${number} · ${gap}` : number;
  // "Questions 3–7 are on this passage", numbered as this screen numbers them.
  const spanIds = jamb && sec ? ids.slice(sec.start, sec.start + sec.count) : ids;
  const flagWord = sat ? ["Mark for review", "Marked for review"] : jamb ? ["Flag for review", "Flagged"] : ["Flag", "Flagged"];
  const submitWord = sat ? "Submit module" : jamb ? "Submit" : mock ? "Finish" : "See result";
  // A practical filled in but not yet sent with its own button (Check my
  // practical, Save answer) is not unanswered: finishing sends it first, as
  // it stands, so that every box filled is marked (the walkthrough of
  // 2026-11-22 was told "1 question is not answered" with every box filled).
  const unsent = () => questions.filter((q) => q.question.practical && !given.has(q.id) && (drafts.current.get(q.id) ?? "") !== "");
  // The dialog's count uses how many were unsent when Finish was pressed
  // (unsentAtAsk): the drafts are a ref, read in the handler, never while
  // drawing, so a draw cannot show a count older than the drafts.
  const notAnswered = unanswered - unsentAtAsk;
  const finishAll = async () => {
    for (const q of unsent()) await keep(q.id, drafts.current.get(q.id) ?? "", secondsShown());
    await finish();
  };
  // A CBT or an SAT module always asks before it is submitted; a practice or
  // a mock only when something is left unanswered.
  // Counted when asked, not when last drawn: typing into a practical does
  // not draw the player again.
  const askFinish = () => {
    const waitingToSend = unsent().length;
    if (cbt || unanswered - waitingToSend > 0) { setUnsentAtAsk(waitingToSend); setConfirming(true); }
    else void finishAll();
  };
  // A CBT's answers wait on the phone in batches (shouldSend), sent five at
  // a time and at the end: "Saving…" there stood for minutes as if stuck,
  // so what waits is said as it is, kept on the phone.
  const saveState = !online ? "Offline" : waitingCount > 0 ? (mock ? "On this phone" : "Saving…") : "Saved";
  // A session made from one practical or a link may have no title of its
  // own; the counter takes the title's line then, rather than a blank one.
  const heading = sat && session.sat ? moduleLabel(session.sat.section, session.sat.module) : plainTitle(session.title ?? "").trim();
  const hasTitle = heading !== "" && heading !== (mock ? "Mock exam" : "Practice");
  const counter = cbt ? `${answered} of ${questions.length} answered`
    : `Question ${index + 1} of ${questions.length} · ${answered} answered${!mock && answered ? ` · ${rightCount} right` : ""}`;

  // A mock or a CBT is sat as an exam: nothing in it may be selected or
  // copied (components/ReadingText.tsx). Practice is read and selectable.
  return (
    <NoTextSelection on={mock}>
    <SafeAreaView style={[st.safe, side > 0 && { paddingHorizontal: side }]} edges={["top", "left", "right", "bottom"]}>
      <View style={st.top}>
        <Pressable onPress={exit} style={st.iconBtn} accessibilityRole="button" accessibilityLabel="Exit and carry on later" hitSlop={6}>
          <Icon name="x" />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          {hasTitle ? <Text style={st.title} numberOfLines={1}>{heading}</Text> : null}
          {single ? null : <Text style={hasTitle ? st.count : st.title} numberOfLines={1} accessibilityLiveRegion="polite" testID="counter">{counter}</Text>}
        </View>
        <View style={[st.clock, left !== null && left <= 300 && { backgroundColor: colors.dangerBg }]} accessibilityLabel={left !== null ? `${clockLabel(left)} left` : `${clockLabel(clock.used)} used`}>
          <Icon name={left !== null ? "timer" : "clock"} size={16} color={left !== null && left <= 300 ? colors.danger : colors.muted} />
          <Text style={[st.clockText, left !== null && left <= 300 && { color: colors.danger }]} testID="clock">{clockLabel(left ?? clock.used)}</Text>
        </View>
      </View>
      {single ? null : <Bar value={answered / Math.max(1, questions.length)} style={{ marginHorizontal: gutter, marginBottom: 6 }} />}
      {cbt ? (
        <View style={st.state}>
          <Badge tone="warn" label={clock.pausable ? "Practice" : sat ? "Real test clock" : "Real exam clock"} />
          <View style={st.saveState} accessibilityRole="text" accessibilityLiveRegion="polite" testID="save-state">
            <Icon name={!online ? "plug" : waitingCount > 0 && !mock ? "upload" : "check"} size={14} color={!online ? colors.warnFg : colors.muted} />
            <Text style={[st.saveText, !online && { color: colors.warnFg }]}>{saveState}</Text>
          </View>
        </View>
      ) : null}

      {jamb && sections.length > 1 ? (
        <ScrollView testID="subject-tabs" horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={st.sections}>
          {sections.map((s, i) => {
            const done = answeredIn(s, questions, answers);
            return (
              <Pressable key={`${s.name}-${i}`} onPress={() => go(s.start)} style={[st.section, i === section && { backgroundColor: brand.primary, borderColor: brand.primary }]}
                accessibilityRole="tab" accessibilityState={{ selected: i === section }} accessibilityLabel={`${s.name}, ${done} of ${s.count} answered`} testID={`section-${i}`}>
                <Text style={[st.sectionText, i === section && { color: brand.onPrimary }]}>{s.name}</Text>
                <Text style={[st.sectionCount, i === section && { color: brand.onPrimary }]}>{`${done}/${s.count}`}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      <KeyboardRoom>
      <HoldScrollView ref={scroll} contentContainerStyle={[st.body, sheetH > 0 && { paddingBottom: sheetH + 16 }]} keyboardShouldPersistTaps="handled" {...field}>
        {note ? <Note tone="warn" text={note} /> : null}
        {passage ? <PassageCard key={passage.id} title={passage.title} content={passage.content} imageKey={passage.image_key}
          imageSize={passage.image_size} kind={passageKinds[passage.type]} span={spanLabel(passage, spanIds)} /> : null}
        {current.question.practical ? (
          <PracticalCard key={current.id} practical={current.question.practical} stem={current.question.stem} label={label}
            imageKey={current.question.stem_image_key} imageSize={current.question.stem_image_size}
            locked={!!mine || finishing} busy={sending} submitLabel={mock ? "Save answer" : "Check my practical"} onAnswer={answer}
            onWorking={(json) => { drafts.current.set(current.id, json); }}
            // Practice is walked through; a mock is sat (docs/prep.md).
            onWalk={mock ? undefined : (ask) => api.post("/api/v1/prep/sessions/{id}/walk-through", { ...ask, question_id: current.id }, { params: { id: session.id } })} />
        ) : (
          <QuestionView key={current.id} question={current.question} label={label} given={cbt ? null : mine?.answer ?? null} chosenNow={cbt ? mine?.answer ?? null : undefined}
            correct={mine?.correct} reveal={!mock ? mine?.reveal : null} locked={finishing || (!cbt && !!mine)} mock={mock} changeable={cbt}
            busy={sending} waiting={mine?.waiting} onAnswer={answer} testID="question"
            onChoice={mock && !cbt ? (v, typed) => pending.choose(current.id, v, !typed) : undefined}
            struck={sat ? strikes[current.id] : undefined} striking={sat && striking}
            onStrike={sat ? (o) => setStrikes((st0) => toggleStrike(st0, current.id, o)) : undefined} gridIn={sat} />
        )}
        {!mock && mine?.reveal && !current.question.practical ? <><RevealPanel reveal={mine.reveal} correct={mine.correct} given={mine.answer}
          about={aboutQuestion(current.id, current.question, mine.answer, mine.reveal.correct_answer)} /><RevealExtras questionId={current.id} /></> : null}
        {!mock && mine?.reveal?.practical ? (
          <PracticalSelfMark key={`m${current.id}`} task={current.question.practical} reveal={mine.reveal.practical} answer={mine.answer}
            // The marks go, and the answer the API returns (the new score and
            // whether it now counts as right) replaces the one shown.
            onSelfMark={async (marks) => {
              const r = await api.put("/api/v1/prep/sessions/{id}/answers/{question_id}/self-marks", { marks }, { params: { id: session.id, question_id: current.id } });
              apply([r as AnswerOut]);
              qc.invalidateQueries({ queryKey: ["prep", "result", session.id] });
            }} />
        ) : null}
        {!mock && mine?.waiting && !note ? <Text style={st.status}>Marking…</Text> : null}
        <View style={st.tools}>
          <ToolButton icon={flags.has(current.id) ? "flagFill" : "flag"} label={flagWord[flags.has(current.id) ? 1 : 0]} on={flags.has(current.id)} onPress={toggleFlag} testID="flag" />
          {cbt && !current.question.practical && isAnswered(mine?.answer) ? (
            <ToolButton icon="reset" label="Clear answer" on={false} disabled={finishing} onPress={() => { void answer(""); }} testID="clear-answer" />
          ) : null}
          {!mock ? <ToolButton icon={saved.has(current.id) ? "bookmarkFill" : "bookmark"} label={saved.has(current.id) ? "Saved" : "Save"} on={saved.has(current.id)} onPress={toggleSave} /> : null}
          {calcModes.length > 0 ? <ToolButton icon="calc" label="Calculator" on={calcOpen} testID="open-calculator"
            // The question back at the top, above the sheet.
            onPress={() => { setCalcOpen(true); scroll.current?.scrollTo({ y: 0, animated: true }); }} /> : null}
          {sat && current.question.type !== "fill_blank" ? <ToolButton icon="x" label="Cross out" on={striking} onPress={() => setStriking((v) => !v)} testID="cross-out" /> : null}
          {satMath ? (
            <>
              {/* The calculator opened on its graph, as the SAT screen's Graph tool. */}
              <ToolButton icon="chart" label="Graph" on={calcOpen && calc.mode === "graphing"} testID="open-graph"
                onPress={() => { setCalc((c) => ({ ...c, mode: "graphing" })); setCalcOpen(true); scroll.current?.scrollTo({ y: 0, animated: true }); }} />
              {/* Desmos in the browser: its embedding licence is paid (as the website links it). */}
              <ToolButton icon="external" label="Desmos" on={false} onPress={() => { Linking.openURL(desmosURL).catch(() => {}); }} testID="open-desmos" />
              <ToolButton icon="doc" label="Reference" on={refOpen} onPress={() => setRefOpen(true)} testID="open-reference" />
            </>
          ) : null}
        </View>
        <QuestionReport key={`r${current.id}`} questionId={current.id} />
      </HoldScrollView>
      {satMath ? <SatReference open={refOpen} onClose={() => setRefOpen(false)} /> : null}
      <CalcSheet open={calcOpen} onClose={closeCalc} modes={calcModes} state={calc} onState={setCalc} onHeight={setSheetH} />
      </KeyboardRoom>

      {/* A line of its own above the foot bar: placed over the page at a
          fixed height, it lay across the buttons (iPhone test, 2026-11-21). */}
      {waitingCount > 0 && mock && !cbt ? <Text style={st.waiting} maxFontSizeMultiplier={BAR_TEXT_SCALE} testID="waiting-line">{`${waitingCount} answer${waitingCount === 1 ? "" : "s"} saved on this phone`}</Text> : null}
      <View style={[st.foot, waitingCount > 0 && mock && !cbt && { borderTopWidth: 0, paddingTop: 6 }]}>
        {single ? null : (
          <>
            <Pressable onPress={() => go(index - 1)} disabled={index === 0} style={[st.footBtn, index === 0 && { opacity: 0.35 }]} accessibilityRole="button" accessibilityLabel="Previous question">
              <Icon name="left" />
            </Pressable>
            <Pressable onPress={() => setGrid(true)} style={st.gridBtn} accessibilityRole="button" accessibilityLabel="All questions" testID="open-grid">
              <Icon name="grid" size={20} color={colors.muted} />
              <Text style={st.gridText} maxFontSizeMultiplier={BAR_TEXT_SCALE}>{jamb && sec ? `${numberIn} / ${sec.count}` : `${index + 1} / ${questions.length}`}</Text>
            </Pressable>
          </>
        )}
        {last ? (
          <Button kind="primary" label={finishing ? "Finishing…" : submitWord} icon={cbt ? "send" : "flag"} busy={finishing}
            onPress={askFinish} style={{ flex: 1.3 }} maxScale={BAR_TEXT_SCALE} testID="finish" />
        ) : (
          <Button kind="primary" label="Next" onPress={() => go(index + 1)} style={{ flex: 1.3 }} maxScale={BAR_TEXT_SCALE} testID="next" />
        )}
      </View>

      <Modal visible={grid} animationType="slide" transparent onRequestClose={() => setGrid(false)}>
        <Pressable style={st.scrim} onPress={() => setGrid(false)} accessibilityLabel="Close" />
        <View style={[st.sheet, sheetSides]}>
          <View style={st.sheetHead}>
            <Text style={st.sheetTitle}>{`${answered} of ${questions.length} answered`}</Text>
            <Pressable onPress={() => setGrid(false)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close"><Icon name="x" /></Pressable>
          </View>
          {cbt ? (
            <Palette questions={questions} sections={sections} shown={shownSection ?? Math.max(0, section)} onShow={setShownSection} index={index}
              answers={answers} flags={flags} flagWord={sat ? "For review" : "Flagged"} onPick={(i) => { setGrid(false); go(i); }} />
          ) : (
            <ScrollView contentContainerStyle={st.grid}>
              {questions.map((q, i) => {
                const g = given.get(q.id);
                const tone = g ? (!mock && g.correct === true ? colors.ok : !mock && g.correct === false ? colors.danger : brand.primary) : null;
                // The number on a filled cell is the fill's own text colour:
                // white on light's deep fills, dark on dark's bright ones (the
                // palette has no onOk, so ok takes brandFrom's white-or-dark rule).
                const ink = tone === colors.danger ? colors.onDanger : tone === colors.ok
                  ? (contrast(colors.ok, "#ffffff") >= 4.5 ? "#ffffff" : colors.bg) : brand.onPrimary;
                return (
                  <Pressable key={q.id} onPress={() => { setGrid(false); go(i); }}
                    style={[st.cellBtn, tone ? { backgroundColor: tone, borderColor: tone } : null, i === index && st.cellNow, flags.has(q.id) && st.cellFlag]}
                    accessibilityRole="button" accessibilityLabel={`Question ${i + 1}, ${g ? "answered" : "not answered"}${flags.has(q.id) ? ", flagged" : ""}`}>
                    <Text style={[st.cellText, tone ? { color: ink } : null]}>{i + 1}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          <Button kind="primary" label={cbt ? submitWord : mock ? "Finish and see result" : "Finish"} icon={cbt ? "send" : "flag"} testID="grid-finish"
            onPress={() => { setGrid(false); askFinish(); }} />
        </View>
      </Modal>

      <Modal visible={confirming} animationType="fade" transparent onRequestClose={() => setConfirming(false)}>
        <View style={[st.center, dialogSides]}>
          <View style={st.dialog} accessibilityRole="alert" testID="confirm">
            {jamb ? (
              <>
                {/* JAMB's confirmation: what is answered in each subject. */}
                <Text style={st.sheetTitle}>Submit your paper?</Text>
                <View style={st.table} testID="confirm-table">
                  <View style={st.tr}>
                    <Text style={[st.th, { flex: 1 }]}>Subject</Text>
                    <Text style={st.th}>Answered</Text>
                    <Text style={[st.th, st.num]}>Left</Text>
                  </View>
                  {sections.map((x, i) => {
                    const done = answeredIn(x, questions, answers);
                    return (
                      <View key={`${x.name}-${i}`} style={st.tr}>
                        <Text style={[st.td, { flex: 1 }]} numberOfLines={1}>{x.name}</Text>
                        <Text style={st.td}>{`${done} of ${x.count}`}</Text>
                        <Text style={[st.td, st.num, x.count - done > 0 && { color: colors.warnFg, fontWeight: "800" }]}>{String(x.count - done)}</Text>
                      </View>
                    );
                  })}
                </View>
                <Text style={st.dialogText}>{`${unanswered === 0 ? "Every question is answered." : `${unanswered} question${unanswered === 1 ? " is" : "s are"} not answered.`} You can't change anything after you submit.`}</Text>
              </>
            ) : sat ? (
              <>
                <Text style={st.sheetTitle}>{`Submit module ${session.sat?.module ?? 1}?`}</Text>
                <Text style={st.dialogText}>{`${session.sat?.module === 1 ? "Module 2 starts once this one is marked. " : ""}You cannot come back to this module.`}</Text>
                <Text style={st.dialogText}>{`${unanswered === 0 ? "Every question is answered." : `${unanswered} question${unanswered === 1 ? " is" : "s are"} not answered. A wrong answer costs nothing, so answer every one.`}${flags.size > 0 ? ` ${flags.size} marked for review.` : ""}`}</Text>
              </>
            ) : (
              <>
                <Text style={st.sheetTitle}>Finish now?</Text>
                <Text style={st.dialogText}>{`${notAnswered} question${notAnswered === 1 ? " is" : "s are"} not answered. ${notAnswered === 1 ? (mock ? "It counts as wrong." : "You can still answer it first.") : mock ? "They count as wrong." : "You can still answer them first."}`}</Text>
              </>
            )}
            <Button kind="primary" label={cbt ? "Yes, submit" : "Finish"} busy={finishing} onPress={() => void finishAll()} testID="confirm-finish" />
            <Button label={cbt ? "No, go back" : "Keep going"} onPress={() => setConfirming(false)} testID="confirm-back" />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
    </NoTextSelection>
  );
}

function ToolButton({ icon, label, on, onPress, disabled, testID }: { icon: IconName; label: string; on: boolean; onPress: () => void; disabled?: boolean; testID?: string }) {
  const brand = useBrand();
  const colors = useColors();
  const st = useSt();
  return (
    <Pressable testID={testID} onPress={() => { tap(); onPress(); }} disabled={disabled} style={[st.tool, on && { borderColor: brand.primary, backgroundColor: brand.soft }, disabled && { opacity: 0.5 }]}
      accessibilityRole="button" accessibilityState={{ selected: on, disabled: !!disabled }}>
      <Icon name={icon} size={18} color={on ? brand.primary : colors.muted} />
      <Text style={[st.toolText, on && { color: brand.primary }]}>{label}</Text>
    </Pressable>
  );
}

/** A CBT's or an SAT module's palette (the website's CbtPlayer Palette):
 * one subject at a time, numbered within it, with chips to switch subject
 * and the key; answered filled, flagged ringed in gold, the current one
 * ringed dark. */
function Palette({ questions, sections, shown, onShow, index, answers, flags, flagWord, onPick }: {
  questions: Session["questions"] & object; sections: readonly Section[]; shown: number; onShow: (i: number) => void; index: number;
  answers: ReadonlyMap<number, string>; flags: ReadonlySet<number>; flagWord: string; onPick: (i: number) => void;
}) {
  const brand = useBrand();
  const st = useSt();
  const s = sections[shown] ?? sections[0];
  if (!s) return null;
  const done = answeredIn(s, questions, answers);
  return (
    <View style={{ gap: 12, flexShrink: 1 }} testID="palette">
      {sections.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
          {sections.map((x, i) => (
            <Pressable key={`${x.name}-${i}`} onPress={() => onShow(i)} style={[st.section, i === shown && { backgroundColor: brand.primary, borderColor: brand.primary }]}
              accessibilityRole="tab" accessibilityState={{ selected: i === shown }} testID={`palette-section-${i}`}>
              <Text style={[st.sectionText, i === shown && { color: brand.onPrimary }]}>{x.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={st.sheetHead}>
        <Text style={st.paletteName} numberOfLines={1}>{s.name}</Text>
        <Text style={st.paletteCount}>{`${done} of ${s.count} answered`}</Text>
      </View>
      <View style={st.legend}>
        <View style={st.key}><View style={[st.keyDot, { backgroundColor: brand.primary, borderColor: brand.primary }]} /><Text style={st.keyText}>Answered</Text></View>
        <View style={st.key}><View style={st.keyDot} /><Text style={st.keyText}>Not answered</Text></View>
        <View style={st.key}><View style={[st.keyDot, st.cellFlag]} /><Text style={st.keyText}>{flagWord}</Text></View>
      </View>
      <ScrollView contentContainerStyle={st.grid}>
        {Array.from({ length: s.count }, (_, k) => {
          const i = s.start + k;
          const q = questions[i];
          if (!q) return null;
          const a = isAnswered(answers.get(q.id));
          const f = flags.has(q.id);
          return (
            <Pressable key={q.id} onPress={() => onPick(i)} testID={`palette-${i}`}
              style={[st.cellBtn, a && { backgroundColor: brand.primary, borderColor: brand.primary }, i === index && st.cellNow, f && st.cellFlag]}
              accessibilityRole="button" accessibilityLabel={paletteLabel(k + 1, a, f)}>
              <Text style={[st.cellText, a && { color: brand.onPrimary }]}>{k + 1}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** A passage the question belongs to (a comprehension, a cloze, a figure),
 * folded to a few lines so the question stays in sight; a tap opens it.
 * `kind` and `span` say what it is and which questions are on it.
 *
 * Its picture comes first, as a printed paper sets a figure above the words
 * about it, so the folded card still shows what the questions are about. A
 * passage that is only a picture (a shared figure or table) never folds:
 * cut to a strip, a graph's axes or a table's rows would be lost, and there
 * is no text to read further. */
export function PassageCard({ title, content, imageKey, imageSize, kind, span }: {
  title: string; content: string; imageKey?: string | null; imageSize?: ImageSize | null; kind?: string; span?: string;
}) {
  const colors = useColors();
  const st = useSt();
  const [open, setOpen] = useState(false);
  const about = [kind, span].filter(Boolean).join(" · ");
  const foldable = content.trim() !== "";
  const shown = open || !foldable;
  return (
    <View style={st.passage} testID="passage-card">
      <Pressable onPress={() => setOpen((o) => !o)} disabled={!foldable} style={st.passageHead} accessibilityRole="button"
        accessibilityState={{ expanded: shown }}>
        <Icon name="doc" size={18} color={colors.info} />
        <View style={{ flex: 1, minWidth: 0 }}>
          {about ? <Text style={st.passageKind} numberOfLines={2} testID="passage-about">{about}</Text> : null}
          <Text style={st.passageTitle} numberOfLines={1}>{plainTitle(title) || kind || "Read the passage"}</Text>
        </View>
        {foldable ? <Icon name={open ? "up" : "down"} size={18} color={colors.muted} /> : null}
      </Pressable>
      <QuestionImage imageKey={imageKey} size={imageSize} alt={`The picture for ${plainTitle(title) || "the passage"}`} />
      {foldable ? (
        <View style={open ? null : { maxHeight: 110, overflow: "hidden" }}>
          {/* Selectable, except while a mock or an exam is sat (its lock). */}
          <MathText text={content} style={{ fontSize: 15.5, lineHeight: 23, color: colors.text }} selectable />
        </View>
      ) : null}
      {!shown ? <Text style={st.more} onPress={() => setOpen(true)}>Read all</Text> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  timeUp: { flexGrow: 1, justifyContent: "center", alignItems: "center", gap: 16, padding: 28 },
  delivery: { color: colors.text, fontSize: 16, lineHeight: 24, textAlign: "center", maxWidth: 420 },
  top: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingTop: 4, paddingBottom: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 17, fontWeight: "800" },
  count: { color: colors.muted, fontSize: 13, marginTop: 1 },
  clock: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.well, borderRadius: 999, paddingHorizontal: 10, height: 34, marginRight: 8 },
  clockText: { color: colors.text, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  sections: { gap: 8, paddingHorizontal: gutter, paddingVertical: 6 },
  section: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 14, height: 36 },
  sectionText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  sectionCount: { color: colors.subtle, fontWeight: "700", fontSize: 12.5, fontVariant: ["tabular-nums"] },
  state: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter, marginBottom: 4 },
  saveState: { flexDirection: "row", alignItems: "center", gap: 5 },
  saveText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  paletteName: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "800" },
  paletteCount: { color: colors.muted, fontSize: 14, fontVariant: ["tabular-nums"] },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  key: { flexDirection: "row", alignItems: "center", gap: 6 },
  keyDot: { width: 16, height: 16, borderRadius: 5, borderWidth: 1.5, borderColor: colors.border },
  keyText: { color: colors.muted, fontSize: 13 },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 12, overflow: "hidden" },
  tr: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  th: { color: colors.muted, fontSize: 12.5, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.4 },
  td: { color: colors.text, fontSize: 15, fontVariant: ["tabular-nums"] },
  num: { minWidth: 36, textAlign: "right" },
  body: { padding: gutter, gap: 12, paddingBottom: 30 },
  status: { color: colors.muted, fontSize: 14, textAlign: "center" },
  tools: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  foot: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: gutter, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  footBtn: { width: 50, height: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  gridBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 50, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  gridText: { color: colors.text, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: gutter, paddingBottom: 30, maxHeight: "75%", gap: 12 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sheetTitle: { color: colors.text, fontSize: 19, fontWeight: "800" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cellBtn: { width: 48, height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  cellNow: { borderWidth: 3, borderColor: colors.text },
  cellFlag: { borderColor: colors.gold, borderWidth: 3 },
  cellText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  center: { flex: 1, backgroundColor: colors.scrim, justifyContent: "center", padding: 24 },
  dialog: { backgroundColor: colors.card, borderRadius: 20, padding: 20, gap: 12 },
  dialogText: { color: colors.muted, fontSize: 15.5, lineHeight: 22 },
  passage: { backgroundColor: colors.infoBg, borderColor: colors.infoBd, borderWidth: 1, borderRadius: 16, padding: 14, gap: 8 },
  passageHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  passageTitle: { color: colors.infoFg, fontWeight: "800", fontSize: 15 },
  passageKind: { color: colors.infoFg, fontSize: 12.5, fontWeight: "600", opacity: 0.85 },
  more: { color: colors.info, fontWeight: "700", fontSize: 14.5 },
  // The top of the foot bar when shown: the bar's ground, and its border.
  waiting: { textAlign: "center", color: colors.muted, fontSize: 12.5, paddingTop: 8, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
