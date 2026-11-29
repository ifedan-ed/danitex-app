// Graphics on the phone (web/src/complabs/graphics/GraphicsLab.tsx): a paint
// program on a grid of pixels, a drawing program of shapes, and pixels and
// resolution; each part learnt one move at a time and practised, then one
// mastery check of all three, on the website's tasks and marking.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { Button, Segmented } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import type { LabInfo } from "../catalogue";
import { CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { TaskBench, TaskSequence, type Bench } from "../TaskScreens";
import { wrongPixels, type Paint } from "./bitmap";
import { DrawApp } from "./DrawApp";
import { checkDrawTask, guided as drawGuided, practice as drawPractice, type DrawState } from "./drawTasks";
import { PaintApp, Pixels } from "./PaintApp";
import { checkPaintTask, guided as paintGuided, practice as paintPractice } from "./pictures";
import { AnswerForm, Facts, QuestionRound, SizeCalculator, Working, ZoomCompare } from "./Resolution";
import { ask, checkRound, mark } from "./resolution";

type Tab = "learn" | "practise" | "check";
const tabs = [{ value: "learn", label: "Learn the moves" }, { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" }] as const;
type Part = "paint" | "draw" | "pixels";

// In learning and practice the learner may see which pixels are wrong; in the check, not.
const paintAided: Bench<Paint> = (p, change, locked) => <PaintApp paint={p} onChange={change} locked={locked} marking />;
const drawBench: Bench<DrawState> = (d, change, locked) => <DrawApp drawing={d} onChange={change} locked={locked} target={d.target} />;

export function GraphicsLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("learn");
  const [part, setPart] = useState<Part>("paint");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab !== "check" ? <Segmented value={part} onChange={setPart} options={[["paint", "Paint"], ["draw", "Draw"], ["pixels", "Pixels"]]} /> : null}
      {tab === "learn" && part === "paint" ? <TaskSequence key="learn-paint" lab="graphics" tasks={paintGuided} showHow bench={paintAided} after="Those are the paint tools. Go on to Draw, or practise whole pictures." /> : null}
      {tab === "learn" && part === "draw" ? <TaskSequence key="learn-draw" lab="graphics" tasks={drawGuided} showHow bench={drawBench} after="Those are the drawing moves. Go on to Pixels, or practise whole drawings." /> : null}
      {tab === "learn" && part === "pixels" ? <><ZoomCompare /><Facts /><SizeCalculator /></> : null}
      {tab === "practise" && part === "paint" ? <TaskSequence key="practise-paint" lab="graphics" tasks={paintPractice} bench={paintAided} after="When pictures come out right first time, practise drawing, then take the mastery check." /> : null}
      {tab === "practise" && part === "draw" ? <TaskSequence key="practise-draw" lab="graphics" tasks={drawPractice} bench={drawBench} after="When drawings come out right first time, practise the questions, then take the mastery check." /> : null}
      {tab === "practise" && part === "pixels" ? <QuestionRound seed={start} /> : null}
      {tab === "check" ? <Check lab={lab} seed={start} /> : null}
    </LabFrame>
  );
}

// The mastery check: a picture painted, a drawing made to a brief, and four
// questions, all unseen, nothing marked until the end. A retake has another
// picture, another brief and other numbers.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const paintTask = useMemo(() => checkPaintTask(seed + turn), [seed, turn]);
  const drawTask = useMemo(() => checkDrawTask(seed + turn), [seed, turn]);
  const questions = useMemo(() => checkRound(seed + 900 + turn * 17), [seed, turn]);
  const [paintMissed, setPaintMissed] = useState<string[] | null>(null);
  const [drawMissed, setDrawMissed] = useState<string[] | null>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  // The picture as it was last changed, which is as handed in (the program
  // is locked after), to show its wrong pixels in the result.
  const [painted, setPainted] = useState<Paint | null>(null);
  const t = useLabText();
  const paintSeen: Bench<Paint> = (p, change, locked) => <PaintApp paint={p} locked={locked} onChange={(next) => { setPainted(next); change(next); }} />;
  const total = 2 + questions.length;

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (step === 0 || step === 1) {
    const missed = step === 0 ? paintMissed : drawMissed;
    return (
      <Panel>
        {step === 0
          ? <TaskBench key={`p${turn}`} task={{ ...paintTask, title: "Part 1 of 3: paint" }} aided={false} bench={paintSeen} onFinished={setPaintMissed} />
          : <TaskBench key={`d${turn}`} task={{ ...drawTask, title: "Part 2 of 3: draw" }} aided={false} bench={drawBench} onFinished={setDrawMissed} />}
        {missed !== null ? <Button kind="primary" icon="right" label="Next part" onPress={() => setStep(step + 1)} testID="check-next" /> : null}
      </Panel>
    );
  }
  const q = questions[answers.length];
  if (q) {
    return (
      <Panel label={`Part 3 of 3: question ${answers.length + 1} of ${questions.length}`}>
        <Text style={t.ask}>{ask(q)}</Text>
        <AnswerForm key={`${turn}-${answers.length}`} q={q} onAnswer={(typed) => {
          const all = [...answers, typed];
          setAnswers(all);
          if (all.length === questions.length) {
            record("graphics", { kind: "check", passed: paintMissed?.length === 0 && drawMissed?.length === 0 && questions.every((x, i) => mark(x, all[i] as string).right) });
          }
        }} />
      </Panel>
    );
  }

  const marks = questions.map((x, i) => ({ q: x, typed: answers[i] as string, ...mark(x, answers[i] as string) }));
  const pm = paintMissed ?? [];
  const dm = drawMissed ?? [];
  const right = (pm.length === 0 ? 1 : 0) + (dm.length === 0 ? 1 : 0) + marks.filter((m) => m.right).length;
  // Handed in untouched, the picture is as the task began.
  const handed = painted ?? paintTask.start();
  const target = handed.target;
  return (
    <Verdict passed={right === total} lab={lab} score={`${right} of ${total}`} onAgain={() => {
      setTurn((x) => x + 1); setStep(0); setAnswers([]); setPaintMissed(null); setDrawMissed(null); setPainted(null);
    }}>
      <Missed items={[
        {
          what: paintTask.ask, right: pm.length === 0,
          detail: (
            <View style={{ gap: 8 }}>
              <Text style={t.muted}>{pm.map((m) => `• ${m}`).join("\n")}</Text>
              {target ? (
                <View style={{ flexDirection: "row", gap: 12, flexWrap: "wrap" }}>
                  <View style={{ gap: 2 }}><Pixels bmp={handed.bmp} width={120} wrong={wrongPixels(handed.bmp, target)} label="Your picture, the wrong pixels crossed" /><Text style={t.muted}>Yours</Text></View>
                  <View style={{ gap: 2 }}><Pixels bmp={target} width={120} label="The picture to copy" /><Text style={t.muted}>The picture</Text></View>
                </View>
              ) : null}
            </View>
          ),
        },
        { what: drawTask.ask, right: dm.length === 0, detail: dm.map((m) => `• ${m}`).join("\n") },
        ...marks.map((m) => ({ what: ask(m.q), right: m.right, detail: <View style={{ gap: 6 }}><Text style={t.muted}>{`You answered ${m.typed.trim()}. ${m.why}`}</Text><Working q={m.q} /></View> })),
      ]} />
    </Verdict>
  );
}
