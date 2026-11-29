// Inside Linux on the phone (web/src/complabs/linux/LinuxLab.tsx): six
// parts (the desktop, Files, the terminal, installing software, users and
// safety, what Linux is), each learnt with its notes and moves and then
// practised as whole jobs, and one mastery check across all six, a
// different set of jobs at each attempt. The tasks and what is checked are
// the website's (tasks.ts).
import { useState } from "react";
import { Text, TextInput, View } from "react-native";

import { Button, Chip } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { CheckIntro, Choices, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import { notes, partNames, shownOptions, syllabus, type PartId } from "./about";
import type { Machine } from "./machine";
import { guided, masteryRound, practice } from "./tasks";
import { Ubuntu } from "./Ubuntu";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;
const parts = Object.keys(partNames) as PartId[];

// What a task works on: the questions, a box for an answer found on the
// computer, and the computer itself. In practice a question is marked as
// soon as it is answered, with the reason; in the check it is not.
function benchOf(marks: boolean): Bench<Machine> {
  return function LinuxBench(m, change, locked) {
    return (
      <View style={{ gap: 12 }}>
        {m.quiz ? <Quiz m={m} change={change} locked={locked} marks={marks} /> : null}
        {m.answer !== null ? <Answer value={m.answer} locked={locked} onChange={(v) => change({ ...m, answer: v })} /> : null}
        {!m.quiz ? <Ubuntu m={m} onChange={change} locked={locked} /> : null}
      </View>
    );
  };
}
// The box for an answer read off the computer. Its own component because
// a bench is a plain render function (TaskScreens calls bench(...)), where
// the theme hooks cannot be called; a component can, so the box follows
// the phone's light or dark scheme like every other field in the app.
function Answer({ value, locked, onChange }: { value: string; locked: boolean; onChange: (v: string) => void }) {
  const st = useSt();
  return (
    <View style={{ gap: 4 }}>
      <Text style={st.label}>Your answer</Text>
      <TextInput style={st.input} value={value} editable={!locked} onChangeText={onChange} autoCapitalize="none" autoCorrect={false} spellCheck={false}
        accessibilityLabel="Your answer" testID="answer" />
    </View>
  );
}

const aided = benchOf(true);
const bare = benchOf(false);

function Quiz({ m, change, locked, marks }: { m: Machine; change: (m: Machine) => void; locked: boolean; marks: boolean }) {
  const t = useLabText();
  const colors = useColors();
  const quiz = m.quiz!;
  return (
    <View style={{ gap: 18 }} accessibilityLabel="Questions">
      {quiz.questions.map((q, i) => {
        const chosen = quiz.chosen[q.id];
        const fixed = marks && chosen !== undefined;
        return (
          <View key={q.id} style={{ gap: 8 }} testID={`q-${q.id}`}>
            <Text style={t.ask}>{`${i + 1}. ${q.ask}`}</Text>
            <Choices label={q.ask} options={shownOptions(q).map((o) => ({ value: o, label: o }))} chosen={chosen} disabled={locked || fixed}
              marks={fixed ? { right: q.right, wrong: chosen === q.right ? undefined : chosen } : undefined}
              onChoose={(o) => change({ ...m, quiz: { ...quiz, chosen: { ...quiz.chosen, [q.id]: o } } })} />
            {fixed ? <Text style={[t.body, { color: chosen === q.right ? colors.okFg : colors.dangerFg }]} testID={`why-${q.id}`}>{`${chosen === q.right ? "Right. " : `No: ${q.right}. `}${q.why}`}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

function Defs({ items }: { items: readonly { name: string; is: string }[] }) {
  const t = useLabText();
  return <View style={{ gap: 10 }}>{items.map((d) => <View key={d.name} style={{ gap: 2 }}><Text style={[t.body, { fontWeight: "700" }]}>{d.name}</Text><Text style={t.muted}>{d.is}</Text></View>)}</View>;
}

export function LinuxLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  const [part, setPart] = useState<PartId>("desktop");
  const [start] = useState(() => seed ?? Math.floor(Date.now() / 1000));
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab !== "check" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityLabel="Part">
          {parts.map((p) => <Chip key={p} label={partNames[p]} on={p === part} onPress={() => setPart(p)} testID={`part-${p}`} />)}
        </View>
      ) : null}
      {tab === "learn" ? (
        <View key={part} style={{ gap: 14 }}>
          <Panel title={partNames[part]}><Defs items={notes[part]} /></Panel>
          {part === "about" ? <Panel title="Operating systems in the syllabus"><Defs items={syllabus.map((x) => ({ name: x.point, is: x.where }))} /></Panel> : null}
          <TaskSequence lab="linux" tasks={guided[part]} showHow bench={aided} after="Those are the moves. Practise them next, or go on to another part." />
        </View>
      ) : null}
      {tab === "practise" ? <TaskSequence key={part} lab="linux" tasks={practice[part]} bench={aided} after="When every part is easy, take the mastery check." /> : null}
      {tab === "check" ? <Check lab={lab} seed={start} /> : null}
    </LabFrame>
  );
}

// The shared check, with a different set of jobs at each retake: one from
// each part, the kernel of a computer not seen before, and questions.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const tasks = masteryRound(seed + turn);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = tasks[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (task) {
    const last = results.length + 1 >= tasks.length;
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: `Job ${results.length + 1} of ${tasks.length}` }} aided={false} bench={bare} onFinished={setPending} />
        {pending !== null ? (
          <Button kind="primary" icon="right" label={last ? "See my result" : "Next job"} testID="check-next" onPress={() => {
            const all = [...results, pending];
            setResults(all);
            setPending(null);
            if (last) record(lab.id, { kind: "check", passed: all.every((x) => x.length === 0) });
          }} />
        ) : null}
      </Panel>
    );
  }
  const right = results.filter((x) => x.length === 0).length;
  return (
    <Verdict passed={right === tasks.length} lab={lab} score={`${right} of ${tasks.length}`} onAgain={() => { setTurn(turn + 1); setResults([]); }}>
      <Missed items={tasks.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}

// The answer box on the theme: the app's input colours in both schemes
// (the pretend Ubuntu screen itself stays as Ubuntu draws it).
const useSt = makeStyles((colors) => ({
  label: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.3, textTransform: "uppercase" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 16, color: colors.text, backgroundColor: colors.input },
}));
