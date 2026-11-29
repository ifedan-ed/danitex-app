// Networks on the phone (web/src/complabs/networks/NetworksLab.tsx): one move
// at a time, whole networks and faults with a checklist, and the mastery
// check (a network built to a brief, a fault found, five networks named),
// drawn afresh for every attempt. The tasks and what is checked are the
// website's (tasks.ts).
import { useMemo, useState } from "react";

import { Button } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import type { LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import { NetApp } from "./NetApp";
import { ScopeQuiz } from "./ScopeQuiz";
import { guided, mastery, practice, type Work } from "./tasks";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

const bench: Bench<Work> = (w, change, locked) => (w.quiz
  ? <ScopeQuiz quiz={w.quiz} exam={w.exam} lesson={w.lesson} locked={locked} onChange={(quiz) => change({ ...w, quiz })} />
  : <NetApp net={w.net} exam={w.exam} lesson={w.lesson} locked={locked} onChange={(net) => change({ ...w, net })} />);

export function NetworksLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  const [start] = useState(() => seed ?? Date.now());
  const rounds = useMemo(() => practice(start), [start]);
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="networks" tasks={guided} showHow bench={bench} after="Those are the moves. Go on to Practise: whole networks and faults, with a checklist but no instructions." />}
      {tab === "practise" && <TaskSequence key="practise" lab="networks" tasks={rounds} bench={bench} after="When these feel easy, take the mastery check." />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

// As TaskCheck, but with new tasks for every attempt (TaskCheck keeps one list).
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [turn, setTurn] = useState(0);
  const tasks = useMemo(() => mastery(seed + turn * 101), [seed, turn]);
  // For each task finished, what was not as asked (nothing, when it was right).
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = tasks[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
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
