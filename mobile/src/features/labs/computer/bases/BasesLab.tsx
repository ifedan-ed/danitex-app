// Number bases on the phone (web/src/complabs/bases/BasesLab.tsx): a
// place-value board of eight bits, the division ladder a line at a time,
// mixed practice with the working shown, and the mastery check of ten.
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Button, Segmented, tap } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import type { LabInfo } from "../catalogue";
import { Callout, CheckIntro, LabFrame, Missed, Panel, Verdict, useLabText } from "../LabFrame";
import { rng } from "../random";
import { answerBase, ask, baseName, divisionSteps, groupBits, mark, round, toBase, working, type Base, type Marked, type Question } from "./bases";
import { sup, Working } from "./Working";

type Tab = "board" | "ladder" | "practise" | "check";
const tabs = [
  { value: "board", label: "Place values" }, { value: "ladder", label: "Divide" },
  { value: "practise", label: "Practise" }, { value: "check", label: "Mastery check" },
] as const;

export const PRACTICE = 5;
export const CHECK = 10;

export function BasesLab({ lab, seed }: { lab: LabInfo; seed?: number }) {
  const [tab, setTab] = useState<Tab>("board");
  const [start] = useState(() => seed ?? Date.now());
  return (
    <LabFrame lab={lab} tabs={tabs} tab={tab} onTab={setTab}>
      {tab === "board" && <Board seed={start} />}
      {tab === "ladder" && <Ladder seed={start} />}
      {tab === "practise" && <Practise seed={start} />}
      {tab === "check" && <Check lab={lab} seed={start} />}
    </LabFrame>
  );
}

const weights = [128, 64, 32, 16, 8, 4, 2, 1];

// Eight switches, one for each bit, with the place value over each. What
// they make is shown in all four bases; a target gives it a purpose.
function Board({ seed }: { seed: number }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [bits, setBits] = useState<number[]>(() => weights.map(() => 0));
  const [turn, setTurn] = useState(0);
  const target = useMemo(() => 9 + Math.floor(rng(seed + turn * 7919)() * 246), [seed, turn]);
  const value = bits.reduce((n, b, i) => n + b * (weights[i] as number), 0);
  const on = weights.filter((_, i) => bits[i] === 1);
  const binary = bits.join("");
  const made = value === target;
  return (
    <>
      <Panel title={`Make ${target} in binary`}>
        <Text style={t.muted}>Each switch is one bit. A bit that is on (1) adds its place value; a bit that is off (0) adds nothing. The place values double from right to left because binary is base 2.</Text>
        <View style={st.bits} accessibilityLabel="Bits">
          {weights.map((w, i) => (
            <View key={w} style={st.bitCol}>
              <Text style={st.weight}>{w}</Text>
              <Pressable onPress={() => { tap(); setBits((b) => b.map((x, k) => (k === i ? 1 - x : x))); }} style={[st.bitKey, bits[i] === 1 && st.bitOn]}
                accessibilityRole="switch" accessibilityState={{ checked: bits[i] === 1 }} accessibilityLabel={`The ${w}s bit`} testID={`bit-${w}`}>
                <Text style={[st.bitText, bits[i] === 1 && { color: colors.primaryFg }]}>{bits[i]}</Text>
              </Pressable>
              <Text style={st.power}>{`2${sup(7 - i)}`}</Text>
            </View>
          ))}
        </View>
        <Text style={[t.body, { fontWeight: "700" }]} accessibilityLiveRegion="polite">
          {on.length === 0 ? "Nothing is on: 0" : `${on.join(" + ")} = ${value}`}{made ? `  That is ${target}.` : ""}
        </Text>
        {made ? <Button kind="primary" icon="right" label="Another number" onPress={() => { setTurn((r) => r + 1); setBits(weights.map(() => 0)); }} /> : null}
      </Panel>
      <Panel title="The same number in each base">
        {[
          ["Binary (base 2)", `${binary.slice(0, 4)} ${binary.slice(4)}`, ""],
          ["Decimal (base 10)", String(value), ""],
          ["Octal (base 8)", toBase(value, 8), `bits in threes: ${groupBits(binary, 3).map((g) => `${g.bits} → ${g.digit}`).join(", ")}`],
          ["Hexadecimal (base 16)", toBase(value, 16), `bits in fours: ${groupBits(binary, 4).map((g) => `${g.bits} → ${g.digit}`).join(", ")}`],
        ].map(([name, num, how]) => (
          <View key={name} style={st.baseRow}>
            <Text style={st.baseName}>{name}</Text>
            <Text style={st.baseNum}>{num}</Text>
            {how ? <Text style={t.muted}>{how}</Text> : null}
          </View>
        ))}
        <Text style={t.muted}>Hexadecimal needs sixteen digits, so after 9 it uses letters: A = 10, B = 11, C = 12, D = 13, E = 14, F = 15. Eight bits make one byte, written as two hexadecimal digits.</Text>
      </Panel>
    </>
  );
}

// Decimal to another base by repeated division, one line at a time: the
// learner does each division, and is told at once whether it is right.
function Ladder({ seed }: { seed: number }) {
  const st = useSt();
  const t = useLabText();
  const [base, setBase] = useState<Base>(2);
  const [turn, setTurn] = useState(0);
  const n = useMemo(() => {
    const next = rng(seed + turn * 104729 + base);
    return base === 2 ? 19 + Math.floor(next() * 100) : 70 + Math.floor(next() * 186);
  }, [seed, turn, base]);
  const steps = useMemo(() => divisionSteps(n, base), [n, base]);
  const [done, setDone] = useState(0);
  const [q, setQ] = useState("");
  const [r, setR] = useState("");
  const [said, setSaid] = useState("");
  const reset = () => { setDone(0); setQ(""); setR(""); setSaid(""); };
  const step = steps[done];
  const finished = done >= steps.length;

  const submit = () => {
    if (!step) return;
    const quotient = Number(q.trim());
    const rem = r.trim().toUpperCase();
    if (q.trim() === "" || rem === "") { setSaid("Fill in both the quotient and the remainder."); return; }
    if (quotient !== step.quotient) {
      setSaid(`${base} goes into ${step.dividend} a whole number of times: how many? (${base} × ? is the largest multiple not above ${step.dividend}.)`);
      return;
    }
    if (rem !== String(step.remainder) && rem !== step.digit) {
      setSaid(`The quotient is right. The remainder is what is left over: ${step.dividend} − (${base} × ${step.quotient}).`);
      return;
    }
    setDone(done + 1);
    setQ("");
    setR("");
    setSaid(done + 1 >= steps.length ? "The quotient has reached 0, so the division is finished." : "Right. Now divide that quotient.");
  };

  return (
    <Panel title={`Convert ${n} to ${baseName[base]}`}>
      <Segmented value={String(base) as "2" | "8" | "16"} onChange={(v) => { setBase(Number(v) as Base); reset(); }}
        options={[["2", "Base 2"], ["8", "Base 8"], ["16", "Base 16"]]} />
      <Text style={t.muted}>{`Divide by ${base}. Write the quotient and the remainder. Then divide the quotient, and go on until the quotient is 0.`}</Text>
      {steps.slice(0, done).map((s, i) => (
        <Text key={i} style={[t.body, t.mono]}>{`${s.dividend} ÷ ${base} = ${s.quotient}  remainder `}<Text style={{ fontWeight: "800" }}>{s.remainder}</Text>{s.digit !== String(s.remainder) ? ` (written ${s.digit})` : ""}</Text>
      ))}
      {step ? (
        <View style={{ gap: 10 }}>
          <Text style={[t.ask, t.mono]}>{`${step.dividend} ÷ ${base} =`}</Text>
          <View style={st.pair}>
            <Field label="Quotient" value={q} onChange={setQ} keyboard="number-pad" />
            <Field label="Remainder" value={r} onChange={setR} keyboard={base === 16 ? "default" : "number-pad"} onSubmit={submit} />
          </View>
          <Button kind="primary" label="Check this line" onPress={submit} testID="ladder-check" />
        </View>
      ) : null}
      {said ? <Text style={t.body} accessibilityLiveRegion="polite">{said}</Text> : null}
      {finished ? (
        <>
          <Callout tone="success" title={`${n} in ${baseName[base]} is ${toBase(n, base)}`}>
            {`Read the remainders from the last line up to the first: ${steps.map((s) => s.digit).reverse().join(" ")}.${base === 16 ? " A remainder of 10 to 15 is written as a letter, A to F." : ""}`}
          </Callout>
          <Button kind="primary" icon="right" label="Another number" onPress={() => { setTurn((x) => x + 1); reset(); }} />
        </>
      ) : null}
    </Panel>
  );
}

function Field({ label, value, onChange, keyboard, onSubmit, disabled }: {
  label: string; value: string; onChange: (v: string) => void; keyboard: "number-pad" | "default"; onSubmit?: () => void; disabled?: boolean;
}) {
  const st = useSt();
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={st.fieldLabel}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} editable={!disabled} keyboardType={keyboard} autoCapitalize="characters" autoCorrect={false}
        onSubmitEditing={onSubmit} style={st.input} accessibilityLabel={label} />
    </View>
  );
}

function AnswerForm({ question, onAnswer, disabled }: { question: Question; onAnswer: (typed: string) => void; disabled?: boolean }) {
  const [typed, setTyped] = useState("");
  const base = answerBase(question);
  const send = () => { if (typed.trim() !== "") onAnswer(typed); };
  return (
    <View style={{ gap: 10 }}>
      <Field label={`Your answer in ${baseName[base]}`} value={typed} onChange={setTyped} keyboard={base === 16 ? "default" : "number-pad"} onSubmit={send} disabled={disabled} />
      <Button kind="primary" label="Check" disabled={disabled || typed.trim() === ""} onPress={send} testID="answer-check" />
    </View>
  );
}

// Practice: a short round of mixed questions. Each is marked at once and
// its working shown; the method can be asked for before answering.
function Practise({ seed }: { seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const questions = useMemo(() => round(PRACTICE, seed + turn * 31), [seed, turn]);
  const t = useLabText();
  const [at, setAt] = useState(0);
  const [marked, setMarked] = useState<Marked | null>(null);
  const [shown, setShown] = useState(false);
  const [score, setScore] = useState(0);
  const q = questions[at];

  if (!q) {
    return (
      <Panel title={`${score} of ${PRACTICE} right`}>
        <Text style={t.muted}>{score === PRACTICE ? "A clean round. Try the mastery check: the same kind of question, with no method shown." : "Go again: each round has new numbers. When a round feels easy, take the mastery check."}</Text>
        <Button kind="primary" label="Another round" onPress={() => { setTurn((x) => x + 1); setAt(0); setScore(0); setMarked(null); setShown(false); }} />
      </Panel>
    );
  }
  const next = () => {
    if (at + 1 >= questions.length) record("bases", { kind: "practice" });
    setAt(at + 1);
    setMarked(null);
    setShown(false);
  };
  return (
    <Panel label={`Question ${at + 1} of ${PRACTICE}`}>
      <Text style={t.ask}>{ask(q)}</Text>
      <AnswerForm key={`${turn}-${at}`} question={q} disabled={marked !== null} onAnswer={(typed) => { const m = mark(q, typed); setMarked(m); if (m.right) setScore((s) => s + 1); }} />
      {marked === null && !shown ? <Button icon="bulb" label="Show me the method" onPress={() => setShown(true)} /> : null}
      {marked ? <Callout tone={marked.right ? "success" : "danger"} title={marked.right ? "Right." : `Not quite. ${marked.why}`} /> : null}
      {marked || shown ? <Working work={working(q)} /> : null}
      {marked ? <Button kind="primary" icon="right" label={at + 1 >= questions.length ? "See my round" : "Next question"} onPress={next} testID="practise-next" /> : null}
    </Panel>
  );
}

// The mastery check: ten mixed questions, no method, nothing marked until
// the end. All ten right is mastery.
function Check({ lab, seed }: { lab: LabInfo; seed: number }) {
  const { record } = computerProgress.use();
  const [turn, setTurn] = useState(0);
  const [started, setStarted] = useState(false);
  const questions = useMemo(() => round(CHECK, seed + 500 + turn * 17), [seed, turn]);
  const t = useLabText();
  const [answers, setAnswers] = useState<string[]>([]);
  const q = questions[answers.length];

  if (!started) return <CheckIntro lab={lab} onStart={() => setStarted(true)} />;
  if (q) {
    return (
      <Panel label={`Question ${answers.length + 1} of ${CHECK}`}>
        <Text style={t.ask}>{ask(q)}</Text>
        <AnswerForm key={`${turn}-${answers.length}`} question={q} onAnswer={(typed) => {
          const all = [...answers, typed];
          setAnswers(all);
          if (all.length === CHECK) record("bases", { kind: "check", passed: questions.every((x, i) => mark(x, all[i] as string).right) });
        }} />
      </Panel>
    );
  }
  const missed = questions.flatMap((x, i) => (mark(x, answers[i] as string).right ? [] : [{ q: x, typed: answers[i] as string }]));
  return (
    <Verdict passed={missed.length === 0} lab={lab} score={`${CHECK - missed.length} of ${CHECK}`} onAgain={() => { setTurn((x) => x + 1); setAnswers([]); }}>
      {missed.length > 0 ? (
        <Missed items={missed.map((m) => ({ what: `${ask(m.q)} You wrote ${m.typed.trim()}.`, right: false, detail: <Working work={working(m.q)} /> }))} />
      ) : null}
    </Verdict>
  );
}

const useSt = makeStyles((colors) => ({
  bits: { flexDirection: "row", justifyContent: "space-between" },
  bitCol: { alignItems: "center", gap: 4, flex: 1 },
  weight: { color: colors.muted, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  bitKey: { width: 36, height: 48, borderRadius: 9, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  bitOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  bitText: { color: colors.text, fontSize: 20, fontWeight: "800", fontFamily: "monospace" },
  power: { color: colors.subtle, fontSize: 12 },
  baseRow: { gap: 2, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  baseName: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  baseNum: { color: colors.text, fontSize: 22, fontWeight: "800", fontFamily: "monospace" },
  pair: { flexDirection: "row", gap: 10 },
  fieldLabel: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 18, color: colors.text, backgroundColor: colors.input, fontFamily: "monospace" },
}));
