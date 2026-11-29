// Word processing on the phone (web/src/complabs/word/WordLab.tsx): the
// moves one at a time, whole documents with a checklist, and the mastery
// check: a notice and a formal letter, unaided. The tasks and what is
// checked are the website's (tasks.ts).
import { useState } from "react";

import type { LabInfo } from "../catalogue";
import { LabFrame } from "../LabFrame";
import { TaskCheck, TaskSequence, type Bench } from "../TaskScreens";
import type { Doc } from "./doc";
import { guided, mastery, practice } from "./tasks";
import { WordApp } from "./WordApp";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

const bench: Bench<Doc> = (doc, change, locked) => <WordApp doc={doc} onChange={change} locked={locked} />;

export function WordLab({ lab }: { lab: LabInfo }) {
  const [tab, setTab] = useState<Tab>("learn");
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="word" tasks={guided} showHow bench={bench} after="Those are the moves. Go on to Practise: whole documents, with a checklist but no instructions." />}
      {tab === "practise" && <TaskSequence key="practise" lab="word" tasks={practice} bench={bench} after="When these feel easy, take the mastery check." />}
      {tab === "check" && <TaskCheck lab={lab} tasks={mastery} bench={bench} />}
    </LabFrame>
  );
}
