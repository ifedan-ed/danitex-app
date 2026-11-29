// Computer safety and ethics on the phone (web/src/complabs/safety/SafetyLab.tsx):
// the five parts (workstation, computer room, viruses, passwords, data and
// ethics), each learnt and practised, then the mastery check: four things
// done and six situations judged, all handed in once and marked at the end.
import { useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";

import { Button, Chip } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import type { LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import type { LabTask } from "../task";
import { checkSet, type CheckSet } from "./check";
import { Computer } from "./Computer";
import { guided, injuries, practice, rules, type Station } from "./desk";
import { ethicsNotes, isRight, principles, rightReason, verdictLabel, type Judged } from "./ethics";
import { kinds, malwareQuestions, pcGuided, pcPractice, prevention, signs, type Pc } from "./malware";
import { PasswordBench } from "./PasswordApp";
import { pwGuided, pwNotes, pwPractice, pwRules, type PwState } from "./password";
import { RoomBench } from "./Room";
import { roomFaults, roomGuided, roomPractice, untidyRoom, type Room } from "./room";
import { Judge, QuestionRound, SituationRound } from "./Situations";
import { WorkstationBench } from "./Workstation";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;
type Part = "desk" | "room" | "virus" | "password" | "ethics";
const parts: readonly [Part, string][] = [["desk", "Workstation"], ["room", "Computer room"], ["virus", "Viruses"], ["password", "Passwords"], ["ethics", "Data and ethics"]];

const benches = (marked: boolean) => ({
  desk: ((s, change, locked) => <WorkstationBench s={s} onChange={change} locked={locked} aided={marked} />) as Bench<Station>,
  room: ((r, change, locked) => <RoomBench r={r} onChange={change} locked={locked} aided={marked} />) as Bench<Room>,
  pc: ((pc, change, locked) => <Computer pc={pc} onChange={change} locked={locked} />) as Bench<Pc>,
  pw: ((s, change, locked) => <PasswordBench s={s} onChange={change} locked={locked} aided={marked} />) as Bench<PwState>,
});
const aided = benches(true);
const bare = benches(false);

export function SafetyLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  const [part, setPart] = useState<Part>("desk");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab !== "check" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityLabel="Part">
          {parts.map(([v, l]) => <Chip key={v} label={l} on={v === part} onPress={() => setPart(v)} testID={`part-${v}`} />)}
        </View>
      ) : null}
      {tab === "learn" ? <Learn key={part} part={part} seed={start} /> : null}
      {tab === "practise" ? <Practise key={part} part={part} seed={start} /> : null}
      {tab === "check" ? <Check lab={lab} seed={start} /> : null}
    </LabFrame>
  );
}

function Defs({ items }: { items: readonly { name: string; is: string }[] }) {
  const t = useLabText();
  return <View style={{ gap: 10 }}>{items.map((d) => <View key={d.name} style={{ gap: 2 }}><Text style={[t.body, { fontWeight: "700" }]}>{d.name}</Text><Text style={t.muted}>{d.is}</Text></View>)}</View>;
}
function Bullets({ items }: { items: readonly string[] }) {
  const t = useLabText();
  return <View style={{ gap: 6 }}>{items.map((x) => <Text key={x} style={t.muted}>{`• ${x}`}</Text>)}</View>;
}
const Notes = ({ title, children }: { title: string; children: ReactNode }) => <Panel title={title}>{children}</Panel>;
const after = "When this is easy, try the other parts, then the mastery check.";

function Learn({ part, seed }: { part: Part; seed: number }) {
  if (part === "desk") {
    return (
      <>
        <Notes title="The rules"><Bullets items={rules.map((r) => `${r.says}.`)} /></Notes>
        <Notes title="The harm when they are broken"><Defs items={injuries} /></Notes>
        <TaskSequence lab="safety" tasks={guided} showHow bench={aided.desk} after="That is every rule. Go on to Practise: whole workstations, everything wrong at once." />
      </>
    );
  }
  if (part === "room") {
    return (
      <>
        <Notes title="The computer room"><Defs items={roomFaults(untidyRoom).map((f) => ({ name: f.says, is: f.why }))} /></Notes>
        <TaskSequence lab="safety" tasks={roomGuided} showHow bench={aided.room} after="That is the room. Practise a whole room next." />
      </>
    );
  }
  if (part === "virus") {
    return (
      <>
        <Notes title="Kinds of malware"><Defs items={kinds.map((k) => ({ name: k.name, is: `${k.is} Spreads: ${k.spreads}` }))} /></Notes>
        <Notes title="Signs of infection"><Bullets items={signs} /></Notes>
        <Notes title="Prevention"><Bullets items={prevention} /></Notes>
        <TaskSequence lab="safety" tasks={pcGuided} showHow bench={aided.pc} after="That is scanning, updating, removing, backing up and recovering. Practise on computers you have not seen." />
      </>
    );
  }
  if (part === "password") {
    return (
      <>
        <Notes title="A strong password"><Bullets items={pwRules} /></Notes>
        <Notes title="How strength is worked out"><Defs items={pwNotes} /></Notes>
        <TaskSequence lab="safety" tasks={pwGuided} showHow bench={aided.pw} after="Practise to a site's rules next." />
      </>
    );
  }
  return (
    <>
      <Notes title="Personal data: the principles"><Defs items={principles} /></Notes>
      <Notes title="The law and right conduct"><Defs items={ethicsNotes} /></Notes>
      <SituationRound seed={seed} n={5} />
    </>
  );
}

function Practise({ part, seed }: { part: Part; seed: number }) {
  if (part === "desk") return <TaskSequence lab="safety" tasks={practice} bench={aided.desk} after={after} />;
  if (part === "room") return <TaskSequence lab="safety" tasks={roomPractice} bench={aided.room} after={after} />;
  if (part === "virus") return <><TaskSequence lab="safety" tasks={pcPractice} bench={aided.pc} after="Now the questions below." /><QuestionRound questions={malwareQuestions} /></>;
  if (part === "password") return <TaskSequence lab="safety" tasks={pwPractice} bench={aided.pw} after={after} />;
  return <SituationRound seed={seed + 1000} n={6} />;
}

const partNames = ["The workstation", "The computer room", "The infected computer", "The password"];

function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const set: CheckSet = useMemo(() => checkSet(seed, turn), [seed, turn]);
  const [missed, setMissed] = useState<string[][]>([]);
  const [pending, setPending] = useState<string[] | null>(null);
  const [judged, setJudged] = useState<Judged[]>([]);
  const [j, setJ] = useState<Judged>({});
  const tasks = [[set.station, bare.desk], [set.room, bare.room], [set.pc, bare.pc], [set.pw, bare.pw]] as unknown as [LabTask<unknown>, Bench<unknown>][];
  const total = tasks.length + 1;

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  const current = tasks[missed.length];
  if (current) {
    const [task, bench] = current;
    return (
      <Panel>
        <TaskBench key={`${turn}-${task.id}`} task={{ ...task, title: `Part ${missed.length + 1} of ${total}` }} aided={false} bench={bench} onFinished={setPending} />
        {pending !== null ? <Button kind="primary" icon="right" label="Next part" testID="check-next" onPress={() => { setMissed([...missed, pending]); setPending(null); }} /> : null}
      </Panel>
    );
  }
  const s = set.situations[judged.length];
  if (s) {
    const last = judged.length + 1 >= set.situations.length;
    return (
      <Panel label={`Part ${total} of ${total}: situation ${judged.length + 1} of ${set.situations.length}`}>
        <Judge key={`${turn}-${s.id}`} s={s} seed={seed + turn} j={j} onJudge={setJ} />
        <Button kind="primary" icon="right" label={last ? "See my result" : "Next situation"} disabled={!j.verdict || !j.reason} testID="check-next" onPress={() => {
          const all = [...judged, j];
          setJudged(all);
          setJ({});
          if (last) record(lab.id, { kind: "check", passed: missed.every((m) => m.length === 0) && set.situations.every((x, i) => isRight(x, all[i])) });
        }} />
      </Panel>
    );
  }
  const wrong = set.situations.filter((x, i) => !isRight(x, judged[i]));
  const passed = missed.every((m) => m.length === 0) && wrong.length === 0;
  return (
    <Verdict passed={passed} lab={lab} onAgain={() => { setTurn((x) => x + 1); setMissed([]); setJudged([]); setJ({}); setPending(null); }}>
      <Missed items={[
        ...tasks.map((_, i) => ({ what: `${partNames[i]}.`, right: (missed[i] ?? []).length === 0, detail: (missed[i] ?? []).map((m) => `• ${m}`).join("\n") })),
        {
          what: `The situations: ${set.situations.length - wrong.length} of ${set.situations.length} right, with the right reason.`, right: wrong.length === 0,
          detail: wrong.map((x) => `• ${x.tells} It is ${verdictLabel[x.verdict].toLowerCase()}: ${rightReason(x)}`).join("\n"),
        },
      ]} />
    </Verdict>
  );
}
