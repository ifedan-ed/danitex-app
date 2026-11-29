// Situations on a phone (web/src/complabs/safety/Situations.tsx): the
// verdict, then the reason, marked at once in practice and never in the
// check; and the round of questions on kinds, signs and prevention.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { Button, Chip } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { Callout, Choices, Panel, useLabText } from "../LabFrame";
import { isRight, reasonsShown, rightReason, round, verdictLabel, type Judged, type Situation } from "./ethics";
import type { Question } from "./malware";

export function Judge({ s, seed, j, onJudge, marks }: { s: Situation; seed: number; j: Judged; onJudge: (j: Judged) => void; marks?: boolean }) {
  const t = useLabText();
  const reasons = reasonsShown(s, seed);
  return (
    <View style={{ gap: 12 }}>
      <Text style={[t.body, { fontSize: 17, lineHeight: 24 }]} testID="tells">{s.tells}</Text>
      <Text style={t.micro}>Is it acceptable?</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(["acceptable", "not"] as const).map((v) => <Chip key={v} label={verdictLabel[v]} on={j.verdict === v} onPress={marks ? undefined : () => onJudge({ ...j, verdict: v })} testID={`verdict-${v}`} />)}
      </View>
      <Text style={t.micro}>Why?</Text>
      <Choices label="Why?" options={reasons.map((r) => ({ value: r, label: r }))} chosen={j.reason} disabled={marks} onChoose={(r) => onJudge({ ...j, reason: r })}
        marks={marks ? { right: rightReason(s), wrong: j.reason !== rightReason(s) ? j.reason : undefined } : undefined} />
    </View>
  );
}

export function SituationRound({ seed, n }: { seed: number; n: number }) {
  const t = useLabText();
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const list = useMemo(() => round(seed + turn * 17, n), [seed, turn, n]);
  const [at, setAt] = useState(0);
  const [j, setJ] = useState<Judged>({});
  const [marked, setMarked] = useState(false);
  const [score, setScore] = useState(0);
  const s = list[at];
  if (!s) {
    return (
      <Panel title={`${score} of ${list.length} right`}>
        <Text style={t.muted}>{score === list.length ? "Every one right, with its reason." : "Go again: each round brings others."}</Text>
        <Button kind="primary" icon="reset" label="Another round" onPress={() => { setTurn((x) => x + 1); setAt(0); setScore(0); setJ({}); setMarked(false); }} />
      </Panel>
    );
  }
  const right = isRight(s, j);
  return (
    <Panel label={`Situation ${at + 1} of ${list.length}`}>
      <Judge key={`${turn}-${s.id}`} s={s} seed={seed} j={j} onJudge={setJ} marks={marked} />
      {marked ? <Callout tone={right ? "success" : "danger"} title={right ? "Right, and for the right reason." : `No. It is ${verdictLabel[s.verdict].toLowerCase()}.`}>{rightReason(s)}</Callout> : null}
      {!marked ? <Button kind="primary" label="Check" disabled={!j.verdict || !j.reason} onPress={() => { setMarked(true); if (right) setScore((x) => x + 1); }} testID="judge-check" />
        : <Button kind="primary" icon="right" label={at + 1 >= list.length ? "See my round" : "Next situation"} testID="judge-next"
          onPress={() => { if (at + 1 >= list.length) record("safety", { kind: "practice" }); setAt(at + 1); setJ({}); setMarked(false); }} />}
    </Panel>
  );
}

export function QuestionRound({ questions }: { questions: readonly Question[] }) {
  const t = useLabText();
  const [at, setAt] = useState(0);
  const [chosen, setChosen] = useState<string>();
  const [score, setScore] = useState(0);
  const q = questions[at];
  if (!q) {
    return (
      <Panel title={`${score} of ${questions.length} right`}>
        <Button kind="primary" icon="reset" label="Again" onPress={() => { setAt(0); setScore(0); setChosen(undefined); }} />
      </Panel>
    );
  }
  return (
    <Panel label={`Question ${at + 1} of ${questions.length}`}>
      <Text style={t.ask}>{q.ask}</Text>
      <Choices label="Answers" options={q.options.map((o) => ({ value: o, label: o }))} chosen={chosen} disabled={chosen !== undefined}
        onChoose={(o) => { setChosen(o); if (o === q.right) setScore((x) => x + 1); }} marks={chosen !== undefined ? { right: q.right, wrong: chosen !== q.right ? chosen : undefined } : undefined} />
      {chosen !== undefined ? (
        <>
          <Callout tone={chosen === q.right ? "success" : "danger"} title={chosen === q.right ? "Right." : `No: ${q.right}.`}>{q.why}</Callout>
          <Button kind="primary" icon="right" label={at + 1 >= questions.length ? "See my round" : "Next question"} onPress={() => { setAt(at + 1); setChosen(undefined); }} />
        </>
      ) : null}
    </Panel>
  );
}
