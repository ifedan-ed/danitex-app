// Running a flowchart on the phone (web/src/complabs/flowcharts/Runner.tsx):
// a step at a time with the symbol lit, or to the end; a value asked for at
// each input; the output screen; the trace table of every variable after
// each step. A chart that cannot run is refused with every problem; a loop
// that never ends is stopped.
import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";

import { Button } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { Callout, useLabText } from "../LabFrame";
import { begin, compile, feed, show, step, typed, type Chart, type Machine, type Problem, type Program } from "./flow";

export function Runner({ chart, onCurrent }: { chart: Chart; onCurrent: (id: string | null) => void }) {
  // A run and a refusal belong to the chart they were made from: a changed
  // chart is a different program, so they are dropped and the run starts again.
  const [held, setHeld] = useState<{ chart: Chart; run: { program: Program; m: Machine } | null; problems: Problem[] | null }>({ chart, run: null, problems: null });
  const run = held.chart === chart ? held.run : null;
  const problems = held.chart === chart ? held.problems : null;
  const setRun = (r: { program: Program; m: Machine } | null) => setHeld((h) => ({ chart, run: r, problems: h.chart === chart ? h.problems : null }));
  const setProblems = (p: Problem[] | null) => setHeld((h) => ({ chart, run: h.chart === chart ? h.run : null, problems: p }));
  const [value, setValue] = useState("");
  const st = useSt();
  const t = useLabText();

  const m = run?.m;
  const lit = m && (m.state === "running" || m.state === "input") ? m.at : null;
  useEffect(() => { onCurrent(lit ?? null); }, [lit, onCurrent]);

  const ready = (): { program: Program; m: Machine } | null => {
    if (run && (run.m.state === "running" || run.m.state === "input")) return run;
    const c = compile(chart);
    if (!c.ok) { setProblems(c.problems); setRun(null); return null; }
    setProblems(null);
    return { program: c.program, m: begin(c.program) };
  };
  // Whether the run was started with Run: then, once an input has its
  // values, it goes on by itself to the end (or the next input).
  const [auto, setAuto] = useState(false);
  const toEnd = (program: Program, m: Machine) => {
    let next = m;
    while (next.state === "running") next = step(program, next);
    return next;
  };
  const doStep = () => {
    setAuto(false);
    const r = ready();
    if (!r || r.m.state === "input") { if (r) setRun(r); return; }
    setRun({ ...r, m: step(r.program, r.m) });
  };
  const doRun = () => {
    const r = ready();
    if (!r) return;
    setAuto(true);
    setRun({ ...r, m: toEnd(r.program, r.m) });
  };
  const give = () => {
    if (!run) return;
    const v = typed(value);
    if (v === null) return;
    setValue("");
    const fed = feed(run.program, run.m, v);
    setRun({ ...run, m: auto ? toEnd(run.program, fed) : fed });
  };

  const status = !m ? null
    : m.state === "done" ? `Reached Stop after ${m.steps} steps.`
      : m.state === "input" ? `Waiting at the input for ${m.waiting[0]}.`
        : m.state === "running" ? `Step ${m.steps} done.` : null;

  return (
    <View style={{ gap: 10 }}>
      <View style={t.actions}>
        <Button kind="primary" small icon="play" label="Run" onPress={doRun} testID="run-all" />
        <Button small icon="next" label="Step" onPress={doStep} testID="run-step" />
        {run ? <Button small icon="reset" label="Reset" onPress={() => { setRun(null); setProblems(null); }} testID="run-reset" /> : null}
      </View>
      {problems ? (
        <Callout tone="danger" title="The flowchart cannot run yet">
          <View style={{ gap: 4 }}>{problems.map((p, i) => <Text key={i} style={st.problem}>{`• ${p.says}`}</Text>)}</View>
        </Callout>
      ) : null}
      {m && (m.state === "error" || m.state === "limit") ? <Callout tone="danger" title={m.state === "limit" ? "Stopped: a loop that never ends" : "Stopped"}>{m.says ?? ""}</Callout> : null}
      {status ? <Text style={t.muted} testID="run-status">{status}</Text> : null}
      {m?.state === "input" ? (
        <View style={st.ask}>
          <Text style={st.label}>{`Value for ${m.waiting[0]}`}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput style={st.input} value={value} onChangeText={setValue} keyboardType="numbers-and-punctuation" autoFocus returnKeyType="done" onSubmitEditing={give}
              accessibilityLabel={`Value for ${m.waiting[0]}`} testID="run-value" />
            <Button kind="primary" small label="Enter" onPress={give} testID="run-enter" />
          </View>
        </View>
      ) : null}
      <View style={st.screen} accessibilityLabel="Output" testID="run-output">
        {m && m.lines.length > 0 ? m.lines.map((l, i) => <Text key={i} style={st.screenText}>{l}</Text>) : <Text style={[st.screenText, st.screenEmpty]}>Output</Text>}
      </View>
      {m && m.trace.length > 0 ? <TraceView m={m} /> : null}
    </View>
  );
}

function TraceView({ m }: { m: Machine }) {
  const st = useSt();
  const colors = useColors();
  return (
    <ScrollView horizontal style={st.tableBox} accessibilityLabel="Trace table">
      <View>
        <View style={[st.tr, st.thead]}>
          <Text style={[st.th, st.stmt]}>Step</Text>
          {m.order.map((v) => <Text key={v} style={st.th}>{v}</Text>)}
          <Text style={st.th}>Output</Text>
        </View>
        {m.trace.map((r, i) => (
          <View key={i} style={[st.tr, i === m.trace.length - 1 && { backgroundColor: colors.primarySoft }]} testID={`trace-row-${i + 1}`}>
            <Text style={[st.td, st.stmt, { color: colors.text }]}>{`${r.text.replace(/\s*\n\s*/g, "; ")}${r.answer ? ` → ${r.answer}` : ""}`}</Text>
            {m.order.map((v) => <Text key={v} style={[st.td, r.changed.includes(v) && st.changed]}>{r.vars[v] === undefined ? "" : show(r.vars[v]!)}</Text>)}
            <Text style={[st.td, r.printed !== undefined && st.changed]}>{r.printed ?? ""}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const useSt = makeStyles((colors) => ({
  problem: { color: colors.dangerFg, fontSize: 14.5, lineHeight: 20 },
  ask: { gap: 6 },
  label: { color: colors.text, fontSize: 14, fontWeight: "700" },
  input: { flex: 1, maxWidth: 180, minHeight: 44, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, backgroundColor: colors.input, paddingHorizontal: 12, color: colors.text, fontSize: 16 },
  // The output screen is a pretend terminal: dark with green-white letters
  // in both schemes, as a real one is.
  screen: { minHeight: 64, padding: 12, borderRadius: 12, backgroundColor: "#0d1a24" },
  screenText: { color: "#d4f0dc", fontFamily: "monospace", fontSize: 15, lineHeight: 22 },
  screenEmpty: { color: "#6f8796" },
  tableBox: { borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border },
  thead: { backgroundColor: colors.well },
  th: { minWidth: 56, paddingHorizontal: 8, paddingVertical: 6, color: colors.text, fontWeight: "800", fontSize: 13, textAlign: "center" },
  td: { minWidth: 56, paddingHorizontal: 8, paddingVertical: 6, color: colors.subtle, fontSize: 14, textAlign: "center", fontVariant: ["tabular-nums"] },
  stmt: { minWidth: 150, textAlign: "left", fontFamily: "monospace" },
  changed: { color: colors.text, fontWeight: "800" },
}));
