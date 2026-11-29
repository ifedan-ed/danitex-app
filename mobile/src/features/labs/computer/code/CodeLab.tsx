// A programming lab on the phone (web/src/complabs/code/CodeLab.tsx):
// lessons each with a program to run and change and a task marked by
// tests, the syllabus's algorithms as practice, and the mastery check:
// programs written unaided from an empty editor. The tasks, the tests, the
// marking and the progress are the website's (marking.ts, python.ts,
// go.ts); the programs run in the real language (page.ts).
//
// What a phone changes is the typing. Its keyboard hides the brackets,
// quotes and signs a program is full of, so they are a row of keys over
// it; Enter indents as a programmer's editor does (editor.ts); and a long
// line scrolls sideways instead of wrapping, so the line numbers that the
// errors name stay true.
import { useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { Callout, CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { Stepper } from "../TaskScreens";
import { inserted, typedInto, widestLine, type Indenting, type Selection } from "./editor";
import { jobOf, judge, type CodeTask, type Lesson, type Outcome, type Runner, type TestResult, type Words } from "./marking";

// A programming lab's language: how its programs are run, how its errors
// are put, how its editor indents, and its lessons and tasks.
export interface Language extends Indenting {
  name: string;
  started: () => boolean;
  words: Words;
  lessons: readonly Lesson[];
  practice: readonly CodeTask[];
  mastery: readonly CodeTask[];
  // The signs its programs use most, for the row of keys over the phone's keyboard.
  keys: readonly string[];
  // Shown while the first run waits for the language to load.
  starting: string;
  // Why a program was stopped for running too long.
  stopped: string;
  // Under the lab: what runs the programs.
  note: string;
  // Where the plain words end and the language's own begin ("Go says: "), to set the latter apart.
  says?: string;
}

// A font whose characters are all one width, which a program's layout
// needs. "monospace" names one on Android and the web; an iPhone has none
// by that name and would fall back to the ordinary font.
const mono = Platform.select({ ios: "Menlo", default: "monospace" });
const LINE = 21;
const SIZE = 14;
// A little over the true width of a character at this size, so that the
// box is never narrower than its longest line.
const CHAR = 8.7;

/** Text with `code` marked by backticks, as in the lessons' explanations. */
export function Prose({ text, style }: { text: string; style?: object }) {
  const st = useSt();
  return <Text style={style}>{text.split("`").map((part, i) => (i % 2 === 1 ? <Text key={i} style={st.code}>{part}</Text> : part))}</Text>;
}

// An error put plainly, with the language's own words set apart after it.
function Said({ text, lang, style }: { text: string; lang: Language; style?: object }) {
  const st = useSt();
  const at = lang.says ? text.indexOf(` ${lang.says}`) : -1;
  if (at < 0 || !lang.says) return <Text style={style}>{text}</Text>;
  return <Text style={style}>{text.slice(0, at)} <Text style={st.said}>{lang.says}<Text style={{ fontFamily: mono }}>{text.slice(at + 1 + lang.says.length)}</Text></Text></Text>;
}

type Tab = "lessons" | "practise" | "check";
const tabs = [{ value: "lessons", label: "Lessons" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

/** `host` is what runs the programs (the web view, CodeHost); a test that
 * brings its own runner leaves it out. */
export function CodeLab({ lab, lang, run, host }: { lab: LabInfo; lang: Language; run: Runner; host?: ReactNode }) {
  const t = useLabText();
  const [tab, setTab] = useState<Tab>("lessons");
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {host}
      {tab === "lessons" && <Lessons lab={lab} lang={lang} run={run} />}
      {tab === "practise" && <Practise lab={lab} lang={lang} run={run} />}
      {tab === "check" && <Check lab={lab} lang={lang} run={run} />}
      <Text style={t.muted}>{lang.note}</Text>
    </LabFrame>
  );
}

/** The program's text, with its line numbers and the row of sign keys. */
export function CodeEditor({ code, onChange, label, lang, readOnly, testID }: {
  code: string; onChange: (c: string) => void; label: string; lang: Language; readOnly?: boolean; testID?: string;
}) {
  const st = useSt();
  const colors = useColors();
  // Where the cursor is, as the keyboard last said.
  const [sel, setSel] = useState<Selection>({ start: code.length, end: code.length });
  // Where the editor wants the cursor after a change of its own (an
  // indentation, a sign key): given to the box once, then let go, so that
  // the keyboard moves the cursor freely again.
  const [placed, setPlaced] = useState<Selection | undefined>();
  const lines = code.split("\n").length;
  const place = (caret: number) => { const at = { start: caret, end: caret }; setSel(at); setPlaced(at); };
  const typed = (next: string) => {
    const made = typedInto(code, next, sel, lang);
    onChange(made.code);
    if (made.caret !== undefined) place(made.caret);
  };
  const key = (text: string) => {
    const made = inserted(code, sel, text);
    onChange(made.code);
    place(made.caret);
  };
  return (
    <View style={st.editor}>
      <View style={st.editorRow}>
        <Text style={st.numbers} accessibilityElementsHidden importantForAccessibility="no">{Array.from({ length: lines }, (_, i) => i + 1).join("\n")}</Text>
        <ScrollView horizontal keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ minWidth: "100%" }}>
          <TextInput value={code} onChangeText={typed} editable={!readOnly} selectionColor={colors.primary} multiline scrollEnabled={false} accessibilityLabel={label} testID={testID}
            selection={placed} onSelectionChange={(e) => { setSel(e.nativeEvent.selection); if (placed) setPlaced(undefined); }}
            autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" smartInsertDelete={false} textAlignVertical="top"
            // Tall enough for every line and one more (at least six), and as
            // wide as the longest: nothing inside it scrolls or wraps.
            style={[st.input, { height: Math.max(6, lines + 1) * LINE + 16, width: Math.ceil((widestLine(code) + 2) * CHAR) + 20 }]} />
        </ScrollView>
      </View>
      {readOnly ? null : (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={st.keys} contentContainerStyle={st.keysIn}
          accessibilityLabel="Signs to put in the program">
          <SignKey label="Tab" says="One step of indentation" onPress={() => key(lang.indent)} />
          {lang.keys.map((k) => <SignKey key={k} label={k} says={k} onPress={() => key(k)} />)}
        </ScrollView>
      )}
    </View>
  );
}

function SignKey({ label, says, onPress }: { label: string; says: string; onPress: () => void }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [st.key, pressed && { backgroundColor: colors.primarySoft }]}
      accessibilityRole="button" accessibilityLabel={says} testID={`sign-${label}`}>
      <Text style={st.keyText}>{label}</Text>
    </Pressable>
  );
}

// What a run gave: what was printed, then the error that stopped it, if any.
function Output({ outcome, busy, lang }: { outcome: Outcome | null; busy: boolean; lang: Language }) {
  const st = useSt();
  const quiet = (text: string) => <Text style={st.outQuiet}>{text}</Text>;
  let body: ReactNode;
  if (busy) body = quiet(lang.started() ? "Running…" : lang.starting);
  else if (outcome === null) body = quiet("Nothing has been run yet. What the program prints will appear here.");
  else if (outcome === "timeout") body = <Text style={st.outErr}>{lang.stopped}</Text>;
  else if ("failed" in outcome) body = <Text style={st.outErr}>{outcome.failed}</Text>;
  else {
    body = (
      <>
        {/* What is printed keeps its own lines: a long one scrolls sideways. */}
        {outcome.stdout !== "" ? <ScrollView horizontal><Text style={st.outText} selectable>{outcome.stdout.replace(/\n$/, "")}</Text></ScrollView> : null}
        {outcome.error ? <Said text={lang.words.plain(outcome.error)} lang={lang} style={st.outErr} /> : null}
        {outcome.stdout === "" && !outcome.error ? quiet("The program ran and printed nothing.") : null}
      </>
    );
  }
  return (
    <View style={st.out} accessibilityLabel="Output" accessibilityLiveRegion="polite" testID="code-output">
      <Text style={st.outLabel}>Output</Text>
      {body}
    </View>
  );
}

// An editor with an Input box, a Run button and the output.
function Runnable({ code, onChange, run, lang, label, input: startInput = "", children, readOnly, testID }: {
  code: string; onChange: (c: string) => void; run: Runner; lang: Language; label: string; input?: string; children?: ReactNode; readOnly?: boolean; testID: string;
}) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [input, setInput] = useState(startInput);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const go = async () => {
    if (busy) return;
    setBusy(true);
    setOutcome(await run({ code, stdin: input.replace(/\n+$/, ""), calls: [] }));
    setBusy(false);
  };
  return (
    <View style={{ gap: 10 }}>
      <CodeEditor code={code} onChange={onChange} label={label} lang={lang} readOnly={readOnly} testID={`${testID}-editor`} />
      <View style={{ gap: 4 }}>
        <Text style={t.muted}>Input: what is typed when the program asks, one value on each line</Text>
        <TextInput value={input} selectionColor={colors.primary} onChangeText={setInput} multiline autoCapitalize="none" autoCorrect={false} spellCheck={false} textAlignVertical="top"
          style={[st.stdin, { height: Math.min(6, Math.max(2, input.split("\n").length)) * LINE + 16 }]} accessibilityLabel="Input for the program" testID={`${testID}-input`} />
      </View>
      <View style={t.actions}>
        <Button kind="outline" icon="play" label="Run" busy={busy} onPress={go} testID={`${testID}-run`} />
        {children}
      </View>
      <Output outcome={outcome} busy={busy} lang={lang} />
    </View>
  );
}

// Run a task's tests on a program, one after another. A test on the program's text needs no run.
async function mark(task: CodeTask, code: string, run: Runner, words: Words): Promise<TestResult[] | string> {
  const out: TestResult[] = [];
  for (const test of task.tests) {
    if (test.forbids) { out.push(judge(words, test, null, code)); continue; }
    const r = await run(jobOf(code, test));
    if (typeof r === "object" && "failed" in r) return r.failed;
    out.push(judge(words, test, r, code));
  }
  return out;
}

// One task: the program is written, run as often as wanted, and checked
// by its tests. Aided, each test is shown passed or failed with the
// reason; unaided, the tests are run once, when the learner says so.
function TaskBench({ task, aided, run, lang, onFinished }: { task: CodeTask; aided: boolean; run: Runner; lang: Language; onFinished: (missed: string[]) => void }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [code, setCode] = useState(task.starter);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [checked, setChecked] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState("");
  const [how, setHow] = useState(false);
  const [solution, setSolution] = useState(false);
  const [taken, setTaken] = useState(false);
  const fresh = results !== null && checked === code;
  const passed = fresh && results.every((r) => r.passed);
  const check = async () => {
    if (busy) return;
    setBusy(true);
    setFault("");
    const r = await mark(task, code, run, lang.words);
    setBusy(false);
    if (typeof r === "string") { setFault(r); return; }
    setResults(r);
    setChecked(code);
    if (aided) { if (r.every((x) => x.passed)) onFinished([]); } else { setTaken(true); onFinished(r.filter((x) => !x.passed).map((x) => `${x.says}. ${x.why}`)); }
  };
  return (
    <View style={{ gap: 12 }}>
      <Text style={t.micro}>{task.title}</Text>
      <Prose text={task.ask} style={t.ask} />
      {/* The editor straight after the instruction, as in the other labs'
          tasks: the tests and the help follow it. */}
      <Runnable code={code} onChange={taken ? () => undefined : setCode} run={run} lang={lang} label="Your program" readOnly={taken} testID="task">
        {!taken ? <Button kind="primary" label={aided ? "Check my program" : "I have finished: check my work"} busy={busy} onPress={check} testID="task-check" /> : null}
      </Runnable>
      {aided ? (
        <View style={{ gap: 6 }} accessibilityLabel="The tests">
          {task.tests.map((test, i) => {
            const r = fresh ? results[i] : undefined;
            return (
              <View key={test.says} style={st.test}>
                <Icon name={r?.passed ? "tickFill" : r ? "x" : "tick"} size={18} color={r?.passed ? colors.ok : r ? colors.danger : colors.subtle} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[t.body, r?.passed && { color: colors.okFg }]}>{test.says}</Text>
                  {r && !r.passed ? <Said text={r.why} lang={lang} style={st.why} /> : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {aided && how ? <View style={st.how} accessibilityLabel="How to do it">{task.how.map((h, i) => <Prose key={h} text={`${i + 1}. ${h}`} style={t.body} />)}</View> : null}
      {aided && solution ? (
        <ScrollView horizontal style={st.solution} accessibilityLabel="A program that passes"><Text style={st.solutionText} selectable>{task.solution}</Text></ScrollView>
      ) : null}
      <View style={t.actions}>
        {aided && !how ? <Button small icon="bulb" label="Show me how" onPress={() => setHow(true)} /> : null}
        {aided && how && !solution ? <Button small label="Show a program that passes" onPress={() => setSolution(true)} /> : null}
        {!taken ? <Button small icon="reset" label="Start this task again" onPress={() => { setCode(task.starter); setResults(null); }} /> : null}
      </View>
      {aided && passed ? <Callout tone="success" title="Done: the program passes every test." /> : null}
      {aided && fresh && !passed ? <Callout tone="danger" title={`${results.filter((r) => r.passed).length} of ${results.length} tests passed.`}>Read what the failed tests say, change the program and check it again.</Callout> : null}
      {fault ? <Callout tone="warning" title="The tests could not be run.">{fault}</Callout> : null}
      {!aided && taken ? <Text style={t.muted}>Taken. It is marked at the end.</Text> : null}
    </View>
  );
}

function Lessons({ lab, lang, run }: { lab: LabInfo; lang: Language; run: Runner }) {
  const st = useSt();
  const t = useLabText();
  const { record } = computerProgress.use();
  const { lessons } = lang;
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const lesson = lessons[at] as Lesson;
  const [example, setExample] = useState(lesson.example);
  const go = (i: number) => { setAt(i); setExample((lessons[i] as Lesson).example); };
  return (
    <Panel>
      <Stepper items={lessons} at={at} done={done} onPick={go} />
      <Text style={t.h} accessibilityRole="header">{lesson.title}</Text>
      {lesson.explains.map((p) => <Prose key={p} text={p} style={t.body} />)}
      <Text style={t.micro}>Run it, then change it and run it again</Text>
      <Runnable key={lesson.id} code={example} onChange={setExample} run={run} lang={lang} label="An example program" input={lesson.exampleInput} testID="example" />
      <View style={st.rule} />
      <TaskBench key={lesson.task.id} task={lesson.task} aided run={run} lang={lang} onFinished={() => {
        const all = new Set([...done, lesson.id]);
        if (all.size === lessons.length && done.size < lessons.length) record(lab.id, { kind: "practice" });
        setDone(all);
      }} />
      {done.has(lesson.id) ? (at + 1 < lessons.length
        ? <Button kind="primary" icon="right" label="Next lesson" onPress={() => go(at + 1)} testID="lesson-next" />
        : <Text style={t.muted}>Those are the lessons. Go on to Practise: whole programs, as the syllabus sets them.</Text>) : null}
    </Panel>
  );
}

function Practise({ lab, lang, run }: { lab: LabInfo; lang: Language; run: Runner }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const { practice } = lang;
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const task = practice[at] as CodeTask;
  return (
    <Panel>
      <Stepper items={practice} at={at} done={done} onPick={setAt} />
      <TaskBench key={task.id} task={task} aided run={run} lang={lang} onFinished={() => {
        const all = new Set([...done, task.id]);
        if (all.size === practice.length && done.size < practice.length) record(lab.id, { kind: "practice" });
        setDone(all);
      }} />
      {done.has(task.id) ? (at + 1 < practice.length
        ? <Button kind="primary" icon="right" label="Next task" onPress={() => setAt(at + 1)} testID="task-next" />
        : <Text style={t.muted}>When these feel easy, take the mastery check.</Text>) : null}
    </Panel>
  );
}

// The mastery check: programs not met before, written from an empty
// editor. Each is run against its tests once, and the result given at the end.
function Check({ lab, lang, run }: { lab: LabInfo; lang: Language; run: Runner }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const { mastery } = lang;
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = mastery[results.length];
  if (!started) {
    return <CheckIntro lab={lab} onStart={() => setStarted(true)}><Text style={t.muted}>You may run each program as often as you like, with your own input, before handing it in.</Text></CheckIntro>;
  }
  if (task) {
    const last = results.length + 1 >= mastery.length;
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: `Task ${results.length + 1} of ${mastery.length}` }} aided={false} run={run} lang={lang} onFinished={setPending} />
        {pending !== null ? (
          <Button kind="primary" icon="right" label={last ? "See my result" : "Next task"} testID="check-next" onPress={() => {
            const all = [...results, pending];
            setResults(all);
            setPending(null);
            if (last) record(lab.id, { kind: "check", passed: all.every((m) => m.length === 0) });
          }} />
        ) : null}
      </Panel>
    );
  }
  const right = results.filter((m) => m.length === 0).length;
  return (
    <Verdict passed={right === mastery.length} lab={lab} score={`${right} of ${mastery.length}`} onAgain={() => { setTurn((x) => x + 1); setResults([]); }}>
      <Missed items={mastery.map((x, i) => ({
        // The ask without its backticks: Missed sets it in bold as one piece.
        what: x.ask.replace(/`/g, ""), right: (results[i] ?? []).length === 0,
        detail: `These tests failed:\n${(results[i] ?? []).map((m) => `• ${m}`).join("\n")}`,
      }))} />
    </Verdict>
  );
}

// A browser draws a tab eight characters wide, a phone's text box about
// four: the web build is told to draw them as a phone does.
const webTabs = Platform.OS === "web" ? ({ tabSize: 4 } as object) : null;

const useSt = makeStyles((colors) => ({
  code: { fontFamily: mono, fontSize: 14, backgroundColor: colors.primarySoft, color: colors.text },
  // The language's own words, quieter than the plain ones before them, on the dark output and the light list alike.
  said: { opacity: 0.8 },
  editor: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 12, backgroundColor: colors.input, overflow: "hidden" },
  editorRow: { flexDirection: "row" },
  numbers: { fontFamily: mono, fontSize: SIZE, lineHeight: LINE, color: colors.subtle, textAlign: "right", minWidth: 34, paddingTop: 8, paddingHorizontal: 6,
    backgroundColor: colors.bg, borderRightWidth: 1, borderRightColor: colors.line, includeFontPadding: false },
  input: { fontFamily: mono, fontSize: SIZE, lineHeight: LINE, color: colors.text, paddingTop: 8, paddingBottom: 8, paddingHorizontal: 10, minWidth: "100%", includeFontPadding: false,
    // The web build's box would otherwise draw its own outline and resize grip.
    ...(Platform.OS === "web" ? ({ outlineStyle: "none", resize: "none", whiteSpace: "pre", overflow: "hidden", tabSize: 4 } as object) : null) },
  keys: { borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.bg },
  keysIn: { paddingHorizontal: 6, paddingVertical: 6, gap: 6 },
  // 40 points square: the smallest a finger hits surely, and eight to a phone's width before the row scrolls.
  key: { minWidth: 40, height: 40, paddingHorizontal: 8, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  keyText: { fontFamily: mono, fontSize: 16, fontWeight: "700", color: colors.text },
  stdin: { fontFamily: mono, fontSize: SIZE, lineHeight: LINE, color: colors.text, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, paddingTop: 8, paddingBottom: 8,
    paddingHorizontal: 10, backgroundColor: colors.input, includeFontPadding: false },
  // The program's screen: dark, as a terminal is, so that it is not taken for the editor.
  // The output is a console: light text on its own dark ground, in both schemes.
  out: { borderRadius: 12, backgroundColor: "#111a16", padding: 12, gap: 6 },
  outLabel: { color: "#8fa399", fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  outText: { fontFamily: mono, fontSize: SIZE, lineHeight: LINE, color: "#e8f1ec", ...webTabs },
  outQuiet: { color: "#a9bab1", fontSize: 14.5, lineHeight: 20 },
  outErr: { color: "#ffc9c2", fontSize: 14.5, lineHeight: 21 },
  test: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  why: { color: colors.dangerFg, fontSize: 14, lineHeight: 20 },
  how: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.infoBg, borderWidth: 1, borderColor: colors.infoBd },
  solution: { borderRadius: 12, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line, padding: 12 },
  solutionText: { fontFamily: mono, fontSize: SIZE, lineHeight: LINE, color: colors.text, ...webTabs },
  rule: { height: 1, backgroundColor: colors.line, marginVertical: 4 },
}));
