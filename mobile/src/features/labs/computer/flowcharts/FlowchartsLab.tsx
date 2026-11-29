// Flowcharts and algorithms on the phone (web/src/complabs/flowcharts/FlowchartsLab.tsx):
// the symbols and the moves one at a time, whole problems built and run,
// trace tables filled, and the mastery check: an unseen problem that
// decides, one that loops and an unseen trace, new ones on each retake.
// The tasks, the marking and the running are the website's (flow.ts,
// tasks.ts); progress is recorded as on the website.
import { useCallback, useMemo, useState } from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { Button } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { useCl } from "../palette";
import { Stepper, TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import type { LabTask } from "../task";
import type { Chart, Kind } from "./flow";
import { FlowCanvas, SymbolIcon } from "./FlowCanvas";
import { Runner } from "./Runner";
import { asTask, checkParts, moves, practice, tableOf, traceAsk, tracePractice, type Work } from "./tasks";
import { TraceFill, TraceQuiz } from "./Trace";

type Tab = "learn" | "practise" | "trace" | "check";
const tabs = [
  { value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" },
  { value: "trace", label: "Trace tables" }, { value: "check", label: "Mastery check" },
] as const;

const moveTasks = moves.map(asTask);
const practiceTasks = practice.map(asTask);

export function FlowchartsLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && (
        <>
          <Key />
          <TaskSequence key="learn" lab="flowcharts" tasks={moveTasks} showHow bench={bench} after="Those are the moves. Go on to Practise: whole problems, from Start and Stop." />
        </>
      )}
      {tab === "practise" && <TaskSequence key="practise" lab="flowcharts" tasks={practiceTasks} bench={bench} after="When these feel easy, fill some trace tables, then take the mastery check." />}
      {tab === "trace" && <Tracing />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

/** The canvas, then the runner under it, the symbol being done lit. */
function FlowBench({ chart, onChange, locked }: { chart: Chart; onChange?: (c: Chart) => void; locked?: boolean }) {
  const [current, setCurrent] = useState<string | null>(null);
  const onCurrent = useCallback((id: string | null) => setCurrent(id), []);
  return (
    <View style={{ gap: 12 }}>
      <FlowCanvas chart={chart} onChange={onChange} locked={locked} current={current} />
      <Runner chart={chart} onCurrent={onCurrent} />
    </View>
  );
}

const bench: Bench<Chart> = (chart, change, locked) => <FlowBench chart={chart} onChange={change} locked={locked} />;

const keyOf: readonly { kind: Kind | "predefined" | "line"; name: string; does: string }[] = [
  { kind: "terminal", name: "Terminator", does: "Where the flowchart begins and ends: START or STOP." },
  { kind: "io", name: "Input/output", does: "Data taken in (INPUT A, B) or a result given out (PRINT SUM)." },
  { kind: "process", name: "Process", does: "A calculation or an assignment: SUM = A + B. The variable on the left takes the value worked out on the right." },
  { kind: "decision", name: "Decision", does: "A question with a Yes or No answer, such as A > B? Exactly two lines leave it, Yes and No." },
  { kind: "connector", name: "Connector", does: "Carries the flow on at the connector with the same label, where a line would be too long or cross others." },
  { kind: "line", name: "Flow line", does: "The order of the steps. The arrow gives the direction: down the page and left to right unless it points otherwise." },
  { kind: "predefined", name: "Predefined process", does: "A module (subroutine) set out in a flowchart of its own. Not drawn in this lab." },
];

const language: readonly [string, string][] = [
  ["INPUT A, B", "Reads values into variables (READ also)."],
  ['PRINT SUM, "Pass"', "Prints values; words in quotes are printed as they are (OUTPUT, DISPLAY also)."],
  ["SUM = A + B", "Works out the right side and keeps it in the variable on the left (← also). One to a line in a process; + − * / ^, and MOD for the remainder: 17 MOD 5 = 2."],
  ["COUNT <= N?", "Compares with = <> < > <= >=, joined by AND, OR and NOT."],
];

function Key() {
  const st = useSt();
  const t = useLabText();
  const cl = useCl();
  return (
    <>
      <Panel title="Algorithm, pseudocode, flowchart">
        <Text style={t.body}>An algorithm is a finite set of clear steps, in order, that solves a problem. It takes input and gives output, each step has one meaning and can be carried out, and it ends after a finite number of steps. It can be written as numbered steps in plain words, as pseudocode (structured English close to a program), or drawn as a flowchart with standard symbols.</Text>
        <Text style={t.micro}>Algorithm</Text>
        <Text style={t.body}>{"1. Start.\n2. Read A and B.\n3. If A is greater than B, print A; otherwise print B.\n4. Stop."}</Text>
        <Text style={t.micro}>Pseudocode</Text>
        <Text style={st.code}>{"BEGIN\n  INPUT A, B\n  IF A > B THEN\n    PRINT A\n  ELSE\n    PRINT B\n  ENDIF\nEND"}</Text>
        <Text style={t.micro}>Flowchart</Text>
        <FlowCanvas chart={moves[4]!.solution} testID="key-chart" />
      </Panel>
      <Panel title="The symbols">
        {keyOf.map((k) => (
          <View key={k.name} style={st.keyRow}>
            {k.kind === "line"
              ? <Svg width={30} height={21} viewBox="-17 -12 34 24"><Path d="M-12 0 H10 M5 -5 L11 0 L5 5" fill="none" stroke={cl.text} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /></Svg>
              : <SymbolIcon kind={k.kind} />}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.keyName}>{k.name}</Text>
              <Text style={t.muted}>{k.does}</Text>
            </View>
          </View>
        ))}
        <Text style={st.h3}>What the symbols hold</Text>
        {language.map(([code, does]) => (
          <View key={code} style={{ gap: 2 }}>
            <Text style={st.codeLine}>{code}</Text>
            <Text style={t.muted}>{does}</Text>
          </View>
        ))}
      </Panel>
    </>
  );
}

function Tracing() {
  const { record } = computerProgress.use();
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const [current, setCurrent] = useState<string | null>(null);
  const onCurrent = useCallback((id: string | null) => setCurrent(id), []);
  const t = useLabText();
  const tr = tracePractice[at]!;
  const table = useMemo(() => tableOf(tr), [tr]);
  return (
    <Panel>
      <Stepper items={tracePractice} at={at} done={done} onPick={setAt} />
      <Text style={t.muted}>A trace table (a dry run) follows each variable as the flowchart runs: one row for each step that changes a value or prints.</Text>
      <Text style={t.ask}>{traceAsk(tr)}</Text>
      <FlowCanvas key={tr.id} chart={tr.chart} current={current} testID="trace-chart" />
      <TraceQuiz key={`q-${tr.id}`} table={table} onChecked={() => {
        const all = new Set([...done, tr.id]);
        if (all.size === tracePractice.length && done.size < tracePractice.length) record("flowcharts", { kind: "practice" });
        setDone(all);
      }} />
      {done.has(tr.id) ? <Runner key={`r-${tr.id}`} chart={tr.chart} onCurrent={onCurrent} /> : null}
      {done.has(tr.id) && at + 1 < tracePractice.length ? <Button kind="primary" icon="right" label="Next trace" onPress={() => setAt(at + 1)} testID="trace-next" /> : null}
    </Panel>
  );
}

const checkBench: Bench<Work> = (w, change, locked) =>
  w.kind === "build"
    ? <FlowBench chart={w.chart} onChange={(chart) => change({ kind: "build", chart })} locked={locked} />
    : (
      <View style={{ gap: 12 }}>
        <FlowCanvas chart={w.trace.chart} testID="trace-chart" />
        <TraceFill table={w.table} answers={w.answers} locked={locked} onChange={(answers) => change({ ...w, answers })} />
      </View>
    );

// The mastery check, put together here (as on the website) so a retake
// draws new parts.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const parts: LabTask<Work>[] = useMemo(() => checkParts(seed + turn * 7), [seed, turn]);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const part = parts[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (part) {
    const last = results.length + 1 >= parts.length;
    return (
      <Panel>
        <TaskBench key={`${turn}-${part.id}`} task={{ ...part, title: `Part ${results.length + 1} of ${parts.length}` }} aided={false} bench={checkBench} onFinished={setPending} />
        {pending !== null ? (
          <Button kind="primary" icon="right" label={last ? "See my result" : "Next part"} testID="check-next" onPress={() => {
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
    <Verdict passed={right === parts.length} lab={lab} score={`${right} of ${parts.length}`} onAgain={() => { setTurn((x) => x + 1); setResults([]); }}>
      <Missed items={parts.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  code: { fontFamily: "monospace", fontSize: 14, lineHeight: 20, color: colors.text, backgroundColor: colors.well, borderRadius: 10, padding: 10 },
  keyRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  keyName: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  h3: { color: colors.text, fontSize: 16.5, fontWeight: "800", marginTop: 4 },
  codeLine: { fontFamily: "monospace", fontSize: 14.5, fontWeight: "700", color: colors.text },
}));
