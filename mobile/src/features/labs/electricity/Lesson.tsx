// One lesson of Electricity from the ground up on the phone: what it
// teaches a step at a time, practice with help (jobs on the board with a
// checklist and a hint, then rounds of questions marked at once), and the
// mastery check with no help and nothing marked until the end. The
// website's LessonPage.tsx, with the same rules (lesson.ts) and the same
// progress kept (electricityProgress: a practice when every job or a round
// is finished, a check with whether it was passed).
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Badge, Button, Note, Segmented } from "@/components/ui";
import { electricityProgress } from "@/features/labs/stores";
import { gutter, makeStyles, palettes, useColors, useScheme } from "@/lib/theme";
import { Board } from "./Board";
import { settle, type Board as BoardT } from "./circuit";
import { steps } from "./LearnSteps";
import { checkQuestions, PRACTICE, tasksOf } from "./lesson";
import { electricityRoute, lessonRoute, lessons, nextLesson, type LessonInfo } from "./lessons";
import { mark, round, showAnswer, type Question } from "./questions";
import { check, type Task } from "./tasks";

type Tab = "learn" | "practise" | "check";

export function Lesson({ lesson, seed }: { lesson: LessonInfo; seed?: number }) {
  const st = useSt();
  const [tab, setTab] = useState<Tab>("learn");
  const [start] = useState(() => seed ?? Date.now());
  const { progress } = electricityProgress.use();
  const scroll = useRef<ScrollView>(null);
  // Every move to a new step, job or question starts at its top: on a
  // phone the next thing is otherwise off the screen above.
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  const go = (t: Tab) => { setTab(t); toTop(); };
  const n = lessons.findIndex((l) => l.id === lesson.id) + 1;
  return (
    <ScrollView ref={scroll} contentContainerStyle={st.page} keyboardShouldPersistTaps="handled" testID="electricity-lesson">
      <Text style={st.kicker}>{`Lesson ${n} of ${lessons.length}`}</Text>
      <Text style={st.title} accessibilityRole="header">{lesson.name}</Text>
      <Text style={st.summary}>{lesson.summary}</Text>
      {progress[lesson.id]?.mastered ? <Badge tone="ok" label="Mastered" style={{ alignSelf: "flex-start" }} /> : null}
      <Segmented value={tab} onChange={go} options={[["learn", "Learn"], ["practise", "Practise"], ["check", "Mastery check"]]} />
      {tab === "learn" ? <Learn lesson={lesson} onPractise={() => go("practise")} onMove={toTop} /> : null}
      {tab === "practise" ? <Practise lesson={lesson} seed={start} onCheck={() => go("check")} onMove={toTop} /> : null}
      {tab === "check" ? <Check lesson={lesson} seed={start} onMove={toTop} /> : null}
    </ScrollView>
  );
}

function Panel({ children, label }: { children: ReactNode; label?: string }) {
  const st = useSt();
  return <View style={st.panel} accessibilityLabel={label}>{children}</View>;
}

/** Numbered steps across the top, scrolled sideways when they do not fit. */
function Stepper({ items, at, done, onPick, label }: { items: readonly string[]; at: number; done?: (i: number) => boolean; onPick: (i: number) => void; label: string }) {
  const st = useSt();
  const colors = useColors();
  // The tick on the solid green: white in light, as before; the page's dark in dark, where the green is light.
  const onOk = useScheme() === "dark" ? colors.bg : "#ffffff";
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityLabel={label}>
      {items.map((t, i) => {
        const on = i === at;
        const ok = done?.(i);
        return (
          <Pressable key={t} onPress={() => onPick(i)} style={[st.stepChip, on && st.stepChipOn]} accessibilityRole="button"
            accessibilityLabel={`${i + 1}. ${t}`} accessibilityState={{ selected: on }}>
            <View style={[st.stepN, on && { backgroundColor: colors.primary }, ok && { backgroundColor: colors.ok }]}>
              {ok ? <Icon name="check" size={13} color={onOk} /> : <Text style={[st.stepNText, on && { color: colors.primaryFg }]}>{i + 1}</Text>}
            </View>
            <Text style={[st.stepText, on && st.stepTextOn]} numberOfLines={1}>{t}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function Learn({ lesson, onPractise, onMove }: { lesson: LessonInfo; onPractise: () => void; onMove: () => void }) {
  const st = useSt();
  const list = steps[lesson.id];
  const [at, setAt] = useState(0);
  const step = list[at]!;
  const move = (i: number) => { setAt(i); onMove(); };
  return (
    <Panel label="Learn">
      <Stepper label="Steps" items={list.map((s) => s.title)} at={at} onPick={move} />
      <Text style={st.h}>{step.title}</Text>
      <View key={at} style={{ gap: 12 }}>{step.body()}</View>
      <View style={st.actions}>
        {at > 0 ? <Button icon="left" label="Back" onPress={() => move(at - 1)} /> : null}
        {at + 1 < list.length
          ? <Button kind="primary" label={`Next: ${list[at + 1]!.title}`} onPress={() => move(at + 1)} style={{ flexShrink: 1 }} />
          : <Button kind="primary" label="Practise this" onPress={onPractise} />}
      </View>
    </Panel>
  );
}

/** A job on the board. With help, the conditions tick as they are met and
 * a hint can be asked for; in the check there is neither, and the circuit
 * is looked at once, when the learner asks. */
function TaskBench({ task, aided, onChecked }: { task: Task; aided: boolean; onChecked: (right: boolean, board: BoardT) => void }) {
  const st = useSt();
  const colors = useColors();
  const [board, setBoard] = useState<BoardT>(task.start);
  const [hinted, setHinted] = useState(false);
  const [taken, setTaken] = useState(false);
  const result = check(task, board);
  // Told once, after the render that shows it done. (The website tells the
  // page while rendering this part, which React warns against: the page's
  // own state changed in the middle of drawing the bench.)
  const told = useRef(false);
  useEffect(() => {
    if (aided && result.done && !told.current) {
      told.current = true;
      onChecked(true, board);
    }
  }, [aided, result.done, board, onChecked]);
  return (
    <View style={{ gap: 12 }}>
      <Text style={st.ask}>{task.ask}</Text>
      {aided ? (
        <View style={st.checklist} accessibilityLabel="What is checked">
          {result.conditions.map((c) => (
            <View key={c.says} style={st.checkRow} accessibilityLabel={`${c.says}${c.met ? " (done)" : " (not yet)"}`}>
              <Icon name={c.met ? "tickFill" : "target"} size={18} color={c.met ? colors.ok : colors.subtle} />
              <Text style={[st.checkText, c.met && { color: colors.okFg }]}>{c.says}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {aided && hinted && !result.done ? <Note tone="info" text={`Hint: ${task.hint}`} /> : null}
      {aided && result.done ? <Note tone="ok" text="Done: the circuit does what was asked." /> : null}
      <Board board={board} onBoard={setBoard} tray={task.tray} start={task.start} locked={taken} />
      {aided && !hinted && !result.done ? <Button icon="bulb" label="Give me a hint" onPress={() => setHinted(true)} style={{ alignSelf: "flex-start" }} /> : null}
      {!aided && !taken ? (
        <Button kind="primary" label="Check my circuit" testID="check-circuit"
          onPress={() => { setTaken(true); onChecked(check(task, settle(board).board).done, board); }} />
      ) : null}
    </View>
  );
}

/** A question and the place to answer it: a number with its unit, or one of the options. */
function Ask({ question, disabled, onAnswer }: { question: Question; disabled?: boolean; onAnswer: (given: string) => void }) {
  const st = useSt();
  const colors = useColors();
  const scheme = useScheme();
  const [given, setGiven] = useState("");
  const send = () => { if (given.trim() !== "") onAnswer(given); };
  return (
    <View style={{ gap: 12 }}>
      <Text style={st.ask}>{question.ask}</Text>
      {question.kind === "choice" ? (
        <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Answers">
          {question.options.map((o, i) => {
            const on = given === String(i);
            return (
              <Pressable key={o} disabled={disabled} onPress={() => setGiven(String(i))} style={[st.option, on && st.optionOn]}
                accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} accessibilityLabel={o}>
                <View style={[st.dot, on && st.dotOn]}>{on ? <View style={st.dotIn} /> : null}</View>
                <Text style={st.optionText}>{o}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <View style={st.unitRow}>
          {question.unit === "₦" ? <Text style={st.unit}>₦</Text> : null}
          <TextInput value={given} onChangeText={setGiven} editable={!disabled} keyboardType="decimal-pad" onSubmitEditing={send} returnKeyType="done"
            style={st.answer} selectionColor={colors.primary} keyboardAppearance={scheme} accessibilityLabel={`Your answer${question.unit === "₦" ? ", in naira" : question.unit === "lamps" ? "" : `, in ${question.unit}`}`} testID="answer" />
          {question.unit !== "₦" ? <Text style={st.unit}>{question.unit}</Text> : null}
        </View>
      )}
      {!disabled ? <Button kind="primary" label="Check" disabled={given.trim() === ""} onPress={send} testID="answer-check" /> : null}
    </View>
  );
}

function Working({ question }: { question: Question }) {
  const st = useSt();
  return (
    <View style={st.working} accessibilityLabel="Working">
      {question.working.map((w, i) => (
        <Text key={w} style={st.workingLine}>{question.working.length > 1 ? `${i + 1}.  ${w}` : w}</Text>
      ))}
    </View>
  );
}

function Practise({ lesson, seed, onCheck, onMove }: { lesson: LessonInfo; seed: number; onCheck: () => void; onMove: () => void }) {
  const jobs = tasksOf(lesson).practice;
  const [part, setPart] = useState<"board" | "questions">(jobs.length > 0 ? "board" : "questions");
  return (
    <>
      {jobs.length > 0 ? <Segmented value={part} onChange={setPart} options={[["board", "On the board"], ["questions", "Questions"]]} /> : null}
      {part === "board" ? <BoardPractice lesson={lesson} jobs={jobs} onQuestions={() => { setPart("questions"); onMove(); }} onMove={onMove} /> : null}
      {part === "questions" ? <QuestionPractice lesson={lesson} seed={seed} onCheck={onCheck} onMove={onMove} /> : null}
    </>
  );
}

function BoardPractice({ lesson, jobs, onQuestions, onMove }: { lesson: LessonInfo; jobs: readonly Task[]; onQuestions: () => void; onMove: () => void }) {
  const { record } = electricityProgress.use();
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const task = jobs[at]!;
  return (
    <Panel label="Practice on the board">
      {jobs.length > 1 ? <Stepper label="Jobs" items={jobs.map((_, i) => `Job ${i + 1}`)} at={at} done={(i) => done.has(jobs[i]!.id)} onPick={(i) => { setAt(i); onMove(); }} /> : null}
      <TaskBench key={task.id} task={task} aided onChecked={() => {
        if (done.has(task.id)) return;
        const all = new Set([...done, task.id]);
        setDone(all);
        if (all.size === jobs.length) record(lesson.id, { kind: "practice" });
      }} />
      {done.has(task.id) ? (
        at + 1 < jobs.length
          ? <Button kind="primary" icon="right" label="Next job" onPress={() => { setAt(at + 1); onMove(); }} />
          : <Button kind="primary" icon="right" label="On to the questions" onPress={onQuestions} />
      ) : null}
    </Panel>
  );
}

function QuestionPractice({ lesson, seed, onCheck, onMove }: { lesson: LessonInfo; seed: number; onCheck: () => void; onMove: () => void }) {
  const st = useSt();
  const { record } = electricityProgress.use();
  const [turn, setTurn] = useState(0);
  const questions = useMemo(() => round(lesson.id, PRACTICE, seed + turn * 31), [lesson.id, seed, turn]);
  const [at, setAt] = useState(0);
  const [marked, setMarked] = useState<{ right: boolean; why: string } | null>(null);
  const [reminded, setReminded] = useState(false);
  const [score, setScore] = useState(0);
  const q = questions[at];

  if (!q) {
    const clean = score === PRACTICE;
    return (
      <Panel label="Your round">
        <Text style={st.h}>{`${score} of ${PRACTICE} right`}</Text>
        <Text style={st.muted}>{clean ? "A clean round. Take the mastery check: the same kinds of question, with nothing marked until the end." : "Go again: each round has different questions and new numbers. When a round is clean, take the mastery check."}</Text>
        <View style={st.actions}>
          <Button kind={clean ? "quiet" : "primary"} icon="reset" label="Another round" onPress={() => { setTurn((t) => t + 1); setAt(0); setScore(0); setMarked(null); setReminded(false); onMove(); }} />
          {clean ? <Button kind="primary" label="Take the mastery check" onPress={onCheck} /> : null}
        </View>
      </Panel>
    );
  }
  const last = at + 1 >= questions.length;
  return (
    <Panel label="Practice questions">
      <Text style={st.kicker}>{`Question ${at + 1} of ${PRACTICE}`}</Text>
      <Ask key={`${turn}-${at}`} question={q} disabled={marked !== null} onAnswer={(given) => { const m = mark(q, given); setMarked(m); if (m.right) setScore((s) => s + 1); }} />
      {marked === null && q.kind === "number" && !reminded ? <Button icon="bulb" label="Remind me of the formula" onPress={() => setReminded(true)} style={{ alignSelf: "flex-start" }} /> : null}
      {marked === null && reminded ? <Note tone="info" text={`Start from: ${q.working[0]}`} /> : null}
      {marked ? <Note tone={marked.right ? "ok" : "warn"} text={marked.right ? "Right." : `Not quite. ${marked.why}`} /> : null}
      {marked ? <Working question={q} /> : null}
      {marked ? (
        <Button kind="primary" icon="right" label={last ? "See my round" : "Next question"} testID="next-question"
          onPress={() => { if (last) record(lesson.id, { kind: "practice" }); setAt(at + 1); setMarked(null); setReminded(false); onMove(); }} />
      ) : null}
    </Panel>
  );
}

/** The mastery check: the board job (if the lesson has one) and then the
 * questions, with no help and nothing marked until the end. Everything
 * right in one go is mastery. */
function Check({ lesson, seed, onMove }: { lesson: LessonInfo; seed: number; onMove: () => void }) {
  const st = useSt();
  const { record } = electricityProgress.use();
  const jobs = tasksOf(lesson).check;
  const count = checkQuestions(lesson);
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const questions = useMemo(() => round(lesson.id, count, seed + 500 + turn * 17), [lesson.id, count, seed, turn]);
  const [built, setBuilt] = useState<{ right: boolean; board: BoardT }[]>([]);
  const [pending, setPending] = useState<{ right: boolean; board: BoardT } | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const total = jobs.length + count;
  const next = nextLesson(lesson.id);

  if (!started) {
    return (
      <Panel label="The mastery check">
        <Text style={st.h}>Mastery check</Text>
        <Text style={st.muted}>{lesson.mastery}</Text>
        <Text style={st.muted}>There are no hints here and nothing is marked until the end. Miss anything and you will be shown what, with the working, to practise before trying again.</Text>
        <Button kind="primary" label="Start the check" onPress={() => setStarted(true)} testID="start-check" />
      </Panel>
    );
  }
  const job = jobs[built.length];
  if (job) {
    return (
      <Panel label="Mastery check">
        <Text style={st.kicker}>{`Part ${built.length + 1} of ${total}`}</Text>
        <TaskBench key={`${turn}-${job.id}`} task={job} aided={false} onChecked={(right, board) => setPending({ right, board })} />
        {pending ? (
          <View style={{ gap: 8 }}>
            <Text style={st.muted}>Taken. It is marked at the end.</Text>
            <Button kind="primary" icon="right" label="Next part" onPress={() => { setBuilt([...built, pending]); setPending(null); onMove(); }} />
          </View>
        ) : null}
      </Panel>
    );
  }
  const q = questions[answers.length];
  if (q) {
    return (
      <Panel label="Mastery check">
        <Text style={st.kicker}>{`Part ${jobs.length + answers.length + 1} of ${total}`}</Text>
        <Ask key={`${turn}-${answers.length}`} question={q} onAnswer={(given) => {
          const all = [...answers, given];
          setAnswers(all);
          onMove();
          if (all.length === count) record(lesson.id, { kind: "check", passed: built.every((b) => b.right) && questions.every((x, i) => mark(x, all[i] as string).right) });
        }} />
      </Panel>
    );
  }
  const missedJobs = jobs.flatMap((t, i) => (built[i]?.right ? [] : [{ task: t, result: check(t, settle((built[i] as { board: BoardT }).board).board) }]));
  const missed = questions.flatMap((x, i) => (mark(x, answers[i] as string).right ? [] : [{ q: x, given: answers[i] as string }]));
  const passed = missedJobs.length === 0 && missed.length === 0;
  const again = () => { setTurn((t) => t + 1); setBuilt([]); setAnswers([]); onMove(); };
  return (
    <Panel label="Your mastery check">
      <Note tone={passed ? "ok" : "warn"} text={passed ? `Mastered: ${lesson.name}. All of it right, with no help, in one go.` : `Not yet. Mastery is everything right, unaided, in one go. ${lesson.mastery}`} />
      <Text style={st.score}>{`${total - missedJobs.length - missed.length} of ${total}`}</Text>
      {!passed ? (
        <View style={{ gap: 12 }} accessibilityLabel="What you missed">
          {missedJobs.map((m) => (
            <View key={m.task.id} style={st.missed}>
              <Text style={st.missedWhat}>{m.task.ask}</Text>
              <Text style={st.muted}>Your circuit did not do all of this:</Text>
              {m.result.conditions.map((c) => <Text key={c.says} style={st.muted}>{`• ${c.says}: ${c.met ? "yes" : "no"}`}</Text>)}
              <Text style={st.muted}>{m.task.hint}</Text>
            </View>
          ))}
          {missed.map((m) => (
            <View key={m.q.ask} style={st.missed}>
              <Text style={st.missedWhat}>{m.q.ask}</Text>
              <Text style={st.muted}>{`You answered ${m.q.kind === "choice" ? `“${m.q.options[Number(m.given)]}”` : m.given.trim()}. The answer is ${showAnswer(m.q)}.`}</Text>
              <Working question={m.q} />
            </View>
          ))}
        </View>
      ) : null}
      <View style={st.actions}>
        <Button kind={passed ? "quiet" : "primary"} icon="reset" label={passed ? "Take it again" : "Try the check again"} onPress={again} />
        {passed && next ? <Button kind="primary" icon="right" label={`Next lesson: ${next.name}`} onPress={() => router.replace(lessonRoute(next.id) as never)} style={{ flexShrink: 1 }} /> : null}
        {passed && !next ? <Button kind="primary" icon="right" label="All the lessons" onPress={() => router.replace(electricityRoute as never)} /> : null}
      </View>
    </Panel>
  );
}

const useSt = makeStyles((colors) => ({
  page: { paddingHorizontal: gutter, paddingBottom: 48, gap: 14 },
  kicker: { color: colors.subtle, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  title: { color: colors.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.3, lineHeight: 30 },
  summary: { color: colors.muted, fontSize: 15.5, lineHeight: 22 },
  panel: { gap: 14, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14 },
  h: { color: colors.text, fontSize: 19, fontWeight: "800" },
  muted: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stepChip: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, maxWidth: 240, minHeight: 44 },
  stepChipOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  stepN: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.well, alignItems: "center", justifyContent: "center" },
  stepNText: { color: colors.text, fontSize: 12.5, fontWeight: "800" },
  stepText: { color: colors.text, fontSize: 14, fontWeight: "700", flexShrink: 1 },
  // The chosen step's name on the soft green: the deep green in light; in
  // dark both greens are dark, so it is the text colour there.
  stepTextOn: { color: colors === palettes.light ? colors.primaryDeep : colors.text },
  ask: { color: colors.text, fontSize: 17, fontWeight: "700", lineHeight: 24 },
  checklist: { gap: 6 },
  checkRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  checkText: { color: colors.text, fontSize: 15, lineHeight: 21, flex: 1 },
  option: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, minHeight: 50, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  optionOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionText: { color: colors.text, fontSize: 15.5, lineHeight: 21, flex: 1 },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  dotOn: { borderColor: colors.primary },
  dotIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  unitRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  unit: { color: colors.text, fontSize: 17, fontWeight: "700" },
  answer: { flex: 1, maxWidth: 200, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 17, color: colors.text,
    // The near-white field ground in light, as before; the scheme's field ground in dark.
    backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  working: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.well },
  workingLine: { color: colors.text, fontSize: 15, lineHeight: 22, fontVariant: ["tabular-nums"] },
  score: { color: colors.text, fontSize: 30, fontWeight: "800" },
  missed: { gap: 6, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  missedWhat: { color: colors.text, fontSize: 15.5, fontWeight: "700", lineHeight: 22 },
}));
