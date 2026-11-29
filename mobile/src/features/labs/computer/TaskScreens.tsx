// A task at one of the labs' simulated programs (the BIOS setup screen
// here), as web/src/complabs/TaskScreens.tsx: aided, the checklist ticks as
// the work is done and "how" can be asked for; unaided (the mastery check),
// the work is checked once, when the learner says it is finished. Work is
// checked from what was made, never from which buttons were pressed.
// TaskCheck is a mastery check made wholly of such tasks.
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabId, LabInfo } from "./catalogue";
import { Callout, CheckIntro, Missed, Panel, Verdict, useLabText } from "./LabFrame";
import { checkTask, missedOf, type LabTask } from "./task";

/** How a lab draws its program for a task: the state, and how to change it. */
export type Bench<S> = (state: S, change: (next: S) => void, locked: boolean) => ReactNode;

export function TaskBench<S>({ task, aided, showHow, bench, onFinished }: {
  task: LabTask<S>; aided: boolean; showHow?: boolean; bench: Bench<S>; onFinished: (missed: string[]) => void;
}) {
  const [state, setState] = useState<S>(() => task.start());
  const [how, setHow] = useState(Boolean(showHow));
  const [taken, setTaken] = useState(false);
  const t = useLabText();
  const result = checkTask(task, state);
  const change = (next: S) => {
    if (taken) return;
    setState(next);
    if (aided && !result.done && checkTask(task, next).done) onFinished([]);
  };
  return (
    <View style={{ gap: 12 }}>
      <Text style={t.micro}>{task.title}</Text>
      <Text style={t.ask}>{task.ask}</Text>
      {task.given && task.given.length > 0 ? task.given.map((g) => <Text key={g} style={t.body}>{`• ${g}`}</Text>) : null}
      {/* The program comes straight after the instruction, so on a phone the
          keys and what they change are on the screen together; the checklist
          and the how follow it. */}
      {bench(state, change, taken)}
      {aided ? <Checklist items={result.conditions} /> : null}
      {aided && how && task.how.length > 0 ? <HowList steps={task.how} /> : null}
      <View style={t.actions}>
        {aided && !how && task.how.length > 0 ? <Button small icon="bulb" label="Show me how" onPress={() => setHow(true)} /> : null}
        {!taken && !(aided && result.done) ? <Button small icon="reset" label="Start this task again" onPress={() => setState(task.start())} /> : null}
      </View>
      {aided && result.done ? <Callout tone="success" title="Done: everything is as it was asked for." /> : null}
      {!aided && !taken ? <Button kind="primary" label="I have finished: check my work" onPress={() => { setTaken(true); onFinished(missedOf(task, state)); }} testID="task-finished" /> : null}
      {!aided && taken ? <Text style={t.muted}>Taken. It is marked at the end.</Text> : null}
    </View>
  );
}

export function Checklist({ items }: { items: readonly { says: string; met: boolean }[] }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  return (
    <View style={{ gap: 6 }} accessibilityLabel="What is checked">
      {items.map((c) => (
        <View key={c.says} style={st.check}>
          <Icon name={c.met ? "tickFill" : "tick"} size={18} color={c.met ? colors.ok : colors.subtle} />
          <Text style={[t.body, { flex: 1 }, c.met && { color: colors.okFg }]}>{c.says}</Text>
        </View>
      ))}
    </View>
  );
}

export function HowList({ steps }: { steps: readonly string[] }) {
  const st = useSt();
  const t = useLabText();
  return (
    <View style={st.how} accessibilityLabel="How to do it">
      {steps.map((h, i) => <Text key={h} style={t.body}>{`${i + 1}. ${h}`}</Text>)}
    </View>
  );
}

/** The tasks as numbered buttons in a row, ticked when done; tap one to go
 * to it. The task's own title is over its instruction, so a row of numbers
 * is enough here and keeps the program on the first screen. */
export function Stepper({ items, at, done, onPick }: { items: readonly { id: string; title: string }[]; at: number; done: ReadonlySet<string>; onPick: (i: number) => void }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={st.steps} accessibilityLabel="Tasks">
      {items.map((x, i) => (
        <Pressable key={x.id} onPress={() => { tap(); onPick(i); }} style={[st.n, done.has(x.id) && st.nDone, i === at && st.nAt]} accessibilityRole="button"
          accessibilityState={{ selected: i === at }} accessibilityLabel={`${i + 1}. ${x.title}${done.has(x.id) ? ", done" : ""}`} testID={`step-${i + 1}`}>
          {done.has(x.id) && i !== at ? <Icon name="check" size={16} color={colors.okFg} /> : <Text style={[st.nText, i === at && { color: colors.primaryFg }]}>{i + 1}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

// Tasks one after another, each finished before the next is offered.
export function TaskSequence<S>({ lab, tasks, showHow, bench, after }: {
  lab: LabId; tasks: readonly LabTask<S>[]; showHow?: boolean; bench: Bench<S>; after: string;
}) {
  const { record } = computerProgress.use();
  const [at, setAt] = useState(0);
  const [done, setDone] = useState<ReadonlySet<string>>(new Set());
  const task = tasks[at] as LabTask<S>;
  const last = at + 1 >= tasks.length;
  const t = useLabText();
  return (
    <Panel>
      <Stepper items={tasks} at={at} done={done} onPick={setAt} />
      <TaskBench key={task.id} task={task} aided showHow={showHow} bench={bench} onFinished={() => {
        const all = new Set([...done, task.id]);
        if (all.size === tasks.length && done.size < tasks.length) record(lab, { kind: "practice" });
        setDone(all);
      }} />
      {done.has(task.id) ? (last ? <Text style={t.muted}>{after}</Text> : <Button kind="primary" icon="right" label="Next task" onPress={() => setAt(at + 1)} testID="task-next" />) : null}
    </Panel>
  );
}

// A mastery check made of tasks: none seen before, no checklist, no "how".
// Each is checked once, and the result is given at the end.
export function TaskCheck<S>({ lab, tasks, bench, intro }: { lab: LabInfo; tasks: readonly LabTask<S>[]; bench: Bench<S>; intro?: ReactNode }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  // For each task finished, what was not as asked (nothing, when it was right).
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = tasks[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)}>{intro}</CheckIntro>;
  if (task) {
    const last = results.length + 1 >= tasks.length;
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: `Task ${results.length + 1} of ${tasks.length}` }} aided={false} bench={bench} onFinished={setPending} />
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
    <Verdict passed={right === tasks.length} lab={lab} score={`${right} of ${tasks.length}`} onAgain={() => { setTurn((x) => x + 1); setResults([]); }}>
      <Missed items={tasks.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  check: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  how: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.infoBg, borderWidth: 1, borderColor: colors.infoBd },
  steps: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  n: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  nDone: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  nAt: { backgroundColor: colors.primary, borderColor: colors.primary },
  nText: { color: colors.text, fontWeight: "800", fontSize: 15 },
}));
