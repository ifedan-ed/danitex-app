// Presentations on the phone (web/src/complabs/slides/SlidesLab.tsx): the
// moves one at a time, a whole deck with a checklist, and the mastery
// check: five slides from a brief, unaided. The tasks and what is checked
// are the website's (deck.ts).
import { useState } from "react";

import type { LabInfo } from "../catalogue";
import { LabFrame } from "../LabFrame";
import { TaskCheck, TaskSequence, type Bench } from "../TaskScreens";
import { guided, mastery, practice, type Deck } from "./deck";
import { SlidesApp } from "./SlidesApp";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;

const bench: Bench<Deck> = (deck, change, locked) => <SlidesApp deck={deck} onChange={change} locked={locked} />;

export function SlidesLab({ lab }: { lab: LabInfo }) {
  const [tab, setTab] = useState<Tab>("learn");
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "learn" && <TaskSequence key="learn" lab="slides" tasks={guided} showHow bench={bench} after="Those are the moves. Go on to Practise: a whole presentation, with a checklist but no instructions." />}
      {tab === "practise" && <TaskSequence key="practise" lab="slides" tasks={practice} bench={bench} after="When this feels easy, take the mastery check." />}
      {tab === "check" && <TaskCheck lab={lab} tasks={mastery} bench={bench} />}
    </LabFrame>
  );
}
