// Email and phishing on the phone (web/src/complabs/email/EmailLab.tsx):
// the moves one at a time, whole jobs with a checklist, and the mastery
// check: a message to a brief, an answer to one, and an inbox to sort,
// unaided, drawn afresh for every attempt. The tasks and what is checked
// are the website's (tasks.ts).
import { useMemo, useState } from "react";

import { Button } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import type { LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import type { Mailbox } from "./mail";
import { MailApp } from "./MailApp";
import { guided, masteryOf, practice } from "./tasks";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

// In Learn and Practise the program says, after a report or a tap on a
// link, whether the message was phishing; in the check only what happened.
const coached: Bench<Mailbox> = (mb, change, locked) => <MailApp mb={mb} onChange={change} locked={locked} coach />;
const plainBench: Bench<Mailbox> = (mb, change, locked) => <MailApp mb={mb} onChange={change} locked={locked} />;

export function EmailLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  const [start] = useState(() => seed ?? Math.floor(Math.random() * 1_000_000));
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="email" tasks={guided} showHow bench={coached} after="Those are the moves. Go on to Practise: whole jobs, with a checklist but no instructions." />}
      {tab === "practise" && <TaskSequence key="practise" lab="email" tasks={practice} bench={coached} after="When these feel easy, take the mastery check." />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

// The mastery check, as the shared TaskCheck but with its tasks drawn
// again for every attempt, so that a retake cannot be passed from memory.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const tasks = useMemo(() => masteryOf(seed + round), [seed, round]);
  const [results, setResults] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const task = tasks[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (task) {
    const last = results.length + 1 >= tasks.length;
    return (
      <Panel>
        <TaskBench key={`${round}-${task.id}`} task={{ ...task, title: `Task ${results.length + 1} of ${tasks.length}` }} aided={false} bench={plainBench} onFinished={setPending} />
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
    <Verdict passed={right === tasks.length} lab={lab} score={`${right} of ${tasks.length}`} onAgain={() => { setRound((r) => r + 1); setResults([]); }}>
      <Missed items={tasks.map((x, i) => ({ what: x.ask, right: (results[i] ?? []).length === 0, detail: (results[i] ?? []).map((m) => `• ${m}`).join("\n") }))} />
    </Verdict>
  );
}
