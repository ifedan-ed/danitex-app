// Logic gates on the phone (web/src/complabs/gates/GatesLab.tsx): each gate
// worked with switches and a lamp, truth tables completed a row at a time,
// circuits built by choosing a gate for each numbered place, and the
// mastery check. Progress is recorded as on the website: a practice when a
// round of tables or every circuit is done, a check at its end.
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button, Chip, tap } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { Callout, CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { Expr } from "./Expr";
import { CircuitArt, fromCircuit, fromTemplate } from "./GateArt";
import {
  buildTasks, checkBuild, checkParts, expressionText, fill, gateInputs, gateKinds, gateRule, inputsOf, markTable, single, slotsOf, tableRound, truthTable,
  type Bit, type BuildTask, type Choice, type Circuit, type GateKind,
} from "./logic";

type Tab = "gates" | "tables" | "build" | "check";
const tabs = [
  { value: "gates", label: "The gates" }, { value: "tables", label: "Truth tables" },
  { value: "build", label: "Build a circuit" }, { value: "check", label: "Mastery check" },
] as const;

export function GatesLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("gates");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "gates" && <Gates />}
      {tab === "tables" && <Tables seed={start} />}
      {tab === "build" && <Build />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

/** A switch for each input: tap to change it between 0 and 1. */
function InputSwitches({ names, env, onChange }: { names: readonly string[]; env: Record<string, Bit>; onChange: (env: Record<string, Bit>) => void }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={st.switches} accessibilityLabel="Inputs">
      {names.map((n) => {
        const on = env[n] === 1;
        return (
          <Pressable key={n} onPress={() => { tap(); onChange({ ...env, [n]: on ? 0 : 1 }); }} style={[st.switch, on && st.switchOn]}
            accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={`Input ${n}: ${env[n] ?? 0}`} testID={`switch-${n}`}>
            <View style={[st.knobTrack, on && { backgroundColor: colors.primary }]}><View style={[st.knob, on && { alignSelf: "flex-end" }]} /></View>
            <Text style={st.switchText}>{`${n} = ${env[n] ?? 0}`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function TruthTable({ circuit, current }: { circuit: Circuit; current?: Record<string, Bit> }) {
  const st = useSt();
  const names = inputsOf(circuit);
  return (
    <View style={st.table} accessibilityLabel="Truth table">
      <View style={[st.tr, st.thead]}>{names.map((n) => <Text key={n} style={st.th}>{n}</Text>)}<Text style={[st.th, st.out]}>X</Text></View>
      {truthTable(circuit).map((r, i) => {
        const now = current && names.every((n, k) => current[n] === r.in[k]);
        return (
          <View key={i} style={[st.tr, now && st.trNow]}>
            {r.in.map((b, k) => <Text key={k} style={st.td}>{b}</Text>)}<Text style={[st.td, st.out]}>{r.out}</Text>
          </View>
        );
      })}
    </View>
  );
}

// One gate at a time: flip its inputs and watch the lamp and the row of the
// truth table the switches are on.
function Gates() {
  const st = useSt();
  const t = useLabText();
  const [kind, setKind] = useState<GateKind>("AND");
  const [env, setEnv] = useState<Record<string, Bit>>({ A: 0, B: 0 });
  const circuit = single(kind);
  const out = truthTable(circuit).find((r) => inputsOf(circuit).every((n, k) => env[n] === r.in[k]))?.out ?? 0;
  return (
    <>
      <View style={st.slotChoices}>
        {gateKinds.map((k) => <Chip key={k} label={k} on={k === kind} onPress={() => setKind(k)} testID={`gate-${k}`} />)}
      </View>
      <Panel title={`${kind} gate`}>
        <CircuitArt drawn={fromCircuit(circuit)} env={env} label={`${kind} gate: ${inputsOf(circuit).map((n) => `${n} is ${env[n]}`).join(", ")}, output X is ${out}`} />
        <InputSwitches names={inputsOf(circuit)} env={env} onChange={setEnv} />
        <Text style={[t.body, { fontWeight: "700" }]} accessibilityLiveRegion="polite">{`The lamp is ${out === 1 ? "on: X = 1" : "off: X = 0"}.`}</Text>
      </Panel>
      <Panel title="What it does">
        <Text style={t.body}>{gateRule[kind]}</Text>
        <Expr circuit={circuit} />
        <TruthTable circuit={circuit} current={env} />
        <Text style={t.muted}>{`1 means on, true or high voltage; 0 means off, false or low voltage. A dot means AND, a plus means OR, and a bar over something means NOT.${gateInputs(kind) === 2 ? " With two inputs there are 2² = 4 rows; with three there are 2³ = 8." : ""}`}</Text>
      </Panel>
    </>
  );
}

// A truth table to be completed: the learner sets the output of every row,
// then asks for it to be checked. `quiet` (the mastery check) says nothing.
export function TableQuiz({ circuit, title, onChecked, quiet }: { circuit: Circuit; title: string; onChecked: (right: boolean) => void; quiet?: boolean }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const names = inputsOf(circuit);
  const rows = truthTable(circuit);
  const [answers, setAnswers] = useState<(Bit | null)[]>(() => rows.map(() => null));
  const [checked, setChecked] = useState(false);
  const result = markTable(circuit, answers);
  return (
    <View style={{ gap: 12 }}>
      <Text style={t.ask}>{title}</Text>
      <CircuitArt drawn={fromCircuit(circuit)} label={`The circuit X = ${expressionText(circuit)}`} />
      <Expr circuit={circuit} />
      <View style={st.table} accessibilityLabel="Truth table to complete">
        <View style={[st.tr, st.thead]}>{names.map((n) => <Text key={n} style={st.th}>{n}</Text>)}<Text style={[st.th, st.pickCol]}>X</Text></View>
        {rows.map((r, i) => {
          const said = names.map((n, k) => `${n} = ${r.in[k]}`).join(", ");
          const wrong = checked && answers[i] !== r.out;
          return (
            <View key={i} style={[st.tr, checked && !quiet && (wrong ? st.trWrong : st.trRight)]}>
              {r.in.map((b, k) => <Text key={k} style={st.td}>{b}</Text>)}
              <View style={[st.pickCol, st.picks]} accessibilityRole="radiogroup" accessibilityLabel={`Output when ${said}`}>
                {([0, 1] as Bit[]).map((b) => (
                  <Pressable key={b} disabled={checked} onPress={() => { tap(); setAnswers((a) => a.map((x, k) => (k === i ? b : x))); }}
                    style={[st.bit, answers[i] === b && st.bitOn]} accessibilityRole="radio" accessibilityState={{ checked: answers[i] === b }}
                    accessibilityLabel={`${b} when ${said}`} testID={`row-${i}-${b}`}>
                    <Text style={[st.bitText, answers[i] === b && { color: colors.primaryFg }]}>{b}</Text>
                  </Pressable>
                ))}
                {checked && !quiet && wrong ? <Text style={st.mark}>{`it is ${r.out}`}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
      {!checked ? (
        <View style={{ gap: 6 }}>
          <Button kind="primary" label="Check my table" disabled={!result.complete} onPress={() => { setChecked(true); onChecked(result.right); }} testID="table-check" />
          {!result.complete ? <Text style={t.muted}>Choose 0 or 1 for every row.</Text> : null}
        </View>
      ) : null}
      {checked && !quiet ? (
        <Callout tone={result.right ? "success" : "danger"} title={result.right ? "Every row is right." : `${result.wrong.length} row${result.wrong.length === 1 ? " is" : "s are"} wrong.`}>
          {result.right ? undefined : "Work each row through the gates one at a time, from the inputs to X. The right outputs are shown beside your answers."}
        </Callout>
      ) : null}
    </View>
  );
}

// Practice in rounds of three tables: two gates, then a circuit.
function Tables({ seed }: { seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const items = useMemo(() => tableRound(seed + turn * 101), [seed, turn]);
  const [at, setAt] = useState(0);
  const [done, setDone] = useState(false);
  const circuit = items[at] as Circuit;
  const last = at + 1 >= items.length;
  return (
    <Panel label={`Table ${at + 1} of ${items.length}`}>
      <TableQuiz key={`${turn}-${at}`} circuit={circuit} onChecked={() => { setDone(true); if (last) record("gates", { kind: "practice" }); }}
        title={typeof circuit !== "string" && inputsOf(circuit).length < 3 ? `Complete the truth table of the ${circuit.gate} gate.` : "Complete the truth table of this circuit."} />
      {done ? (
        <Button kind="primary" icon="right" label={last ? "Another round" : "Next table"}
          onPress={() => { setDone(false); if (last) { setTurn((x) => x + 1); setAt(0); } else setAt(at + 1); }} testID="table-next" />
      ) : null}
    </Panel>
  );
}

// A circuit to build: its shape is drawn with numbered places, and a gate is
// chosen for each. The switches test it before it is checked.
export function BuildBench({ task, hints, onChecked }: { task: BuildTask; hints: boolean; onChecked: (right: boolean) => void }) {
  const st = useSt();
  const t = useLabText();
  const slots = slotsOf(task.template);
  const names = inputsOf(task.target);
  const [choices, setChoices] = useState<Record<string, Choice | undefined>>({});
  const [env, setEnv] = useState<Record<string, Bit>>(() => Object.fromEntries(names.map((n) => [n, 0 as Bit])));
  const [result, setResult] = useState<ReturnType<typeof checkBuild> | null>(null);
  const [hinted, setHinted] = useState(false);
  const made = fill(task.template, choices);
  const locked = result !== null && (result.state === "right" || !hints);
  return (
    <View style={{ gap: 12 }}>
      <Text style={t.ask}>{task.ask}</Text>
      <Expr circuit={task.target} lead="Wanted:" />
      <CircuitArt drawn={fromTemplate(task.template, choices)} env={env}
        label={made ? `Your circuit: X = ${expressionText(made)}` : "Your circuit, with gates still to be chosen"} />
      {slots.map((s) => {
        const options: [Choice, string][] = s.inputs === 1 ? [["NOT", "NOT"], ["WIRE", "No gate (a wire)"]] : task.allowed.map((k) => [k, k]);
        return (
          <View key={s.slot} style={st.slot}>
            <Text style={st.slotName}>{`Gate ${s.slot}`}</Text>
            <View style={st.slotChoices}>
              {options.map(([v, label]) => (
                <Chip key={v} label={label} on={choices[s.slot] === v} testID={`slot-${s.slot}-${v}`}
                  onPress={() => { if (locked) return; setChoices({ ...choices, [s.slot]: choices[s.slot] === v ? undefined : v }); setResult(null); }} />
              ))}
            </View>
          </View>
        );
      })}
      <InputSwitches names={names} env={env} onChange={setEnv} />
      <Text style={t.muted}>{made ? "Try your circuit with the switches before you have it checked." : "Choose a gate for every numbered place."}</Text>
      {!locked ? (
        <View style={t.actions}>
          <Button kind="primary" label="Check my circuit" disabled={!made} onPress={() => { const r = checkBuild(task, choices); setResult(r); onChecked(r.state === "right"); }} testID="build-check" />
          {hints && !hinted ? <Button icon="bulb" label="Give me a hint" onPress={() => setHinted(true)} /> : null}
        </View>
      ) : null}
      {hints && hinted && result?.state !== "right" ? <Callout tone="info" title="Hint">{task.hint}</Callout> : null}
      {result?.state === "right" && hints ? <Callout tone="success" title="Right: your circuit does exactly what was asked.">It gives the wanted output for every combination of the inputs.</Callout> : null}
      {result?.state === "wrong" && hints ? <Callout tone="danger" title="Not yet.">{`${result.says} Change a gate and check again.`}</Callout> : null}
    </View>
  );
}

function Build() {
  const { record } = computerProgress.use();
  const [at, setAt] = useState(0);
  const st = useSt();
  const [solved, setSolved] = useState<ReadonlySet<string>>(new Set());
  const task = buildTasks[at] as BuildTask;
  return (
    <Panel label={`Circuit ${at + 1} of ${buildTasks.length}`}>
      <View style={st.slotChoices}>
        {buildTasks.map((b, i) => <Chip key={b.id} label={`${i + 1}${solved.has(b.id) ? " ✓" : ""}`} on={i === at} onPress={() => setAt(i)} />)}
      </View>
      <BuildBench key={task.id} task={task} hints onChecked={(right) => {
        if (!right || solved.has(task.id)) return;
        const all = new Set([...solved, task.id]);
        setSolved(all);
        if (all.size === buildTasks.length) record("gates", { kind: "practice" });
      }} />
      {solved.has(task.id) && at + 1 < buildTasks.length ? <Button kind="primary" icon="right" label="Next circuit" onPress={() => setAt(at + 1)} /> : null}
    </Panel>
  );
}

// The mastery check: two gates' tables, a three-input circuit's table and a
// circuit to build. Each is checked once; nothing is said until the end.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const steps = useMemo(() => checkParts(seed + 900 + turn * 37), [seed, turn]);
  const [results, setResults] = useState<boolean[]>([]);
  const [pending, setPending] = useState<boolean | null>(null);
  const t = useLabText();
  const step = steps[results.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (step) {
    const last = results.length + 1 >= steps.length;
    return (
      <Panel label={`Part ${results.length + 1} of ${steps.length}`}>
        {step.kind === "table"
          ? <TableQuiz key={`${turn}-${results.length}`} circuit={step.circuit} title={step.title} quiet onChecked={setPending} />
          : <BuildBench key={`${turn}-${results.length}`} task={step.task} hints={false} onChecked={setPending} />}
        {pending !== null ? (
          <>
            <Text style={t.muted}>Taken. It is marked at the end.</Text>
            <Button kind="primary" icon="right" label={last ? "See my result" : "Next part"} testID="check-next" onPress={() => {
              const all = [...results, pending];
              setResults(all);
              setPending(null);
              if (last) record("gates", { kind: "check", passed: all.every(Boolean) });
            }} />
          </>
        ) : null}
      </Panel>
    );
  }
  return (
    <Verdict passed={results.every(Boolean)} lab={lab} score={`${results.filter(Boolean).length} of ${steps.length}`}
      onAgain={() => { setTurn((x) => x + 1); setResults([]); }}>
      <Missed items={steps.map((s, i) => ({
        what: s.kind === "table" ? s.title : s.task.ask, right: !!results[i],
        detail: s.kind === "table" ? <TruthTable circuit={s.circuit} /> : s.task.hint,
      }))} />
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  switches: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  switch: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  switchOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  knobTrack: { width: 40, height: 24, borderRadius: 12, backgroundColor: colors.borderStrong, padding: 3, justifyContent: "center" },
  // A switch's knob is white in both schemes, as the phone's own switches.
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff" },
  switchText: { color: colors.text, fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: "hidden" },
  tr: { flexDirection: "row", alignItems: "center", minHeight: 40, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  thead: { backgroundColor: colors.well, borderTopWidth: 0 },
  trNow: { backgroundColor: colors.primarySoft },
  trRight: { backgroundColor: colors.okBg },
  trWrong: { backgroundColor: colors.dangerBg },
  th: { flex: 1, textAlign: "center", color: colors.text, fontWeight: "800", fontSize: 15 },
  td: { flex: 1, textAlign: "center", color: colors.text, fontSize: 16, fontVariant: ["tabular-nums"] },
  out: { fontWeight: "800", color: colors.primary },
  pickCol: { flex: 2.2, textAlign: "center" },
  picks: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingVertical: 4 },
  bit: { width: 44, height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  bitOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  bitText: { color: colors.text, fontSize: 17, fontWeight: "800" },
  mark: { color: colors.dangerFg, fontSize: 12.5, fontWeight: "700" },
  slot: { gap: 6 },
  slotName: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  slotChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
