// A graph question's worked parts in Prep theory (docs/theory.md, "Graph
// and table questions"), as on the website (web/src/prep/WorkedParts.tsx):
// Open graph shows the table to complete, graph paper preset to the stem's
// scale and axes (the website's own presetGraph, web/src/prep/worked.ts),
// and the reading boxes. Once marked: a tick or a cross per part, the table
// as it should be, and the true curve over the learner's graph in green.
// The marking is the server's, by code.
import { useState, type ReactNode } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Circle, Path } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button, Card, useText } from "@/components/ui";
import { DrawingSvg } from "@/features/drawing/DrawingSvg";
import { DrawPad } from "@/features/drawing/DrawPad";
import type { Drawing } from "@/features/drawing/model";
import { makeStyles, useColors } from "@/lib/theme";
import { TRUE_INK, presetGraph, trueOverlay } from "../../../../web/src/prep/worked";
import type { PublicWorked, WorkedCheck } from "@/api/prep";

export interface WorkedState { open: boolean; table: string[][]; drawing: Drawing | null; steps: string[] }

const heading = (h: string, unit?: string) => (unit ? `${h} (${unit})` : h);
const num = (n: number) => String(Number(n.toPrecision(6))).replace("-", "−");

/** The paper at the width it is given, so a phone shows it edge to edge. */
function Paper({ drawing, children, testID }: { drawing: Drawing; children?: ReactNode; testID?: string }) {
  const st = useSt();
  const [room, setRoom] = useState(0);
  // A grown sheet taller than wide is shown whole, at most as tall as the
  // card is wide.
  const w = Math.min(room, (room * drawing.w) / drawing.h);
  return (
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.width)} testID={testID}>
      {w > 0 ? <View style={[st.paper, { width: w }]}><DrawingSvg drawing={drawing} width={w}>{children}</DrawingSvg></View> : null}
    </View>
  );
}

export function WorkedInput({ worked, state, onChange }: { worked: PublicWorked; state: WorkedState; onChange: (s: WorkedState) => void }) {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const [pad, setPad] = useState(false);
  if (!state.open) {
    return <Button label="Open graph" icon="chart" onPress={() => onChange({ ...state, open: true })} style={{ alignSelf: "flex-start" }} testID="worked-open" />;
  }
  const t = worked.table;
  const cols = t?.columns ?? [];
  const g = worked.graph;
  return (
    <View style={{ gap: 14 }} testID="worked">
      {t ? (
        <Card style={{ gap: 8 }}>
          <Text style={text.label}>Table</Text>
          <View style={st.trow}>
            {cols.map((c, j) => <View key={j} style={[st.cell, st.head]}><MathText text={heading(c.heading, c.unit)} style={st.headText} /></View>)}
          </View>
          {(t.rows ?? []).map((row, i) => (
            <View key={i} style={st.trow}>
              {(row ?? []).map((given, j) => (
                <View key={j} style={st.cell}>
                  {given ? <Text style={st.cellText}>{given.replace("-", "−")}</Text> : (
                    <TextInput value={state.table[i]?.[j] ?? ""} keyboardType="numbers-and-punctuation" style={st.cellInput}
                      accessibilityLabel={`Row ${i + 1}, ${cols[j]?.heading ?? ""}`} testID={`worked-cell-${i}-${j}`}
                      onChangeText={(v) => onChange({ ...state, table: state.table.map((r, a) => (a === i ? r.map((c, b) => (b === j ? v : c)) : r)) })} />
                  )}
                </View>
              ))}
            </View>
          ))}
        </Card>
      ) : null}
      {g ? (
        <Card style={{ gap: 8 }}>
          <Text style={text.label}>Graph</Text>
          <Paper drawing={state.drawing ?? presetGraph(g)} testID="worked-paper" />
          <Button small icon="pencil" label={state.drawing ? "Change graph" : "Draw graph"} onPress={() => setPad(true)} style={{ alignSelf: "flex-start" }} testID="worked-draw" />
          {pad ? (
            <DrawPad open initial={state.drawing ?? presetGraph(g)} picture={false} onCancel={() => setPad(false)}
              onDone={(d) => { onChange({ ...state, drawing: d }); setPad(false); }} />
          ) : null}
        </Card>
      ) : null}
      {(worked.steps ?? []).length > 0 ? (
        <Card style={{ gap: 12 }}>
          <Text style={text.label}>Readings</Text>
          {(worked.steps ?? []).map((s, i) => (
            <View key={i} style={{ gap: 6 }}>
              <MathText text={s.prompt} style={{ fontSize: 15.5, lineHeight: 22, color: colors.text }} />
              <View style={st.valueRow}>
                <TextInput value={state.steps[i] ?? ""} keyboardType="numbers-and-punctuation" style={st.value} accessibilityLabel={`Reading ${i + 1}`}
                  testID={`worked-step-${i}`} onChangeText={(v) => onChange({ ...state, steps: state.steps.map((x, k) => (k === i ? v : x)) })} />
                {s.unit ? <Text style={text.muted}>{s.unit}</Text> : null}
              </View>
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

function Tick({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <View style={st.point}>
      <Icon name={ok ? "tickFill" : "x"} size={20} color={ok ? colors.ok : colors.subtle} />
      <View style={{ flex: 1 }}>
        <MathText text={label} style={{ fontSize: 15.5, lineHeight: 22, color: ok ? colors.text : colors.muted }} />
        {detail ? <Text style={text.small}>{detail}</Text> : null}
      </View>
    </View>
  );
}

export function WorkedResult({ worked, check, state }: { worked: PublicWorked; check: WorkedCheck; state: WorkedState }) {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const gc = check.graph;
  const cols = worked.table?.columns ?? [];
  const paper = state.drawing ?? (worked.graph ? presetGraph(worked.graph) : null);
  const over = trueOverlay(paper, check.true_graph);
  return (
    <View style={{ gap: 14 }} testID="worked-result">
      <Card style={{ gap: 10 }}>
        <Text style={text.h2}>{`${num(check.score)} of ${check.marks} marks`}</Text>
        {check.table ? <Tick ok={check.table.right === check.table.checked} label="Table" detail={`${check.table.right} of ${check.table.checked}`} /> : null}
        {gc ? <Tick ok={gc.matched === gc.expected && gc.stray === 0} label="Points" detail={`${gc.matched} of ${gc.expected}`} /> : null}
        {gc && gc.scale_right !== null ? <Tick ok={!!gc.scale_right} label="Scale" /> : null}
        {gc && gc.join_right !== null ? <Tick ok={!!gc.join_right} label="Curve" /> : null}
        {(check.steps ?? []).map((s, i) => (
          <Tick key={i} ok={s.correct} label={worked.steps?.[i]?.prompt ?? `Reading ${i + 1}`}
            detail={`${num(s.answer)}${s.tolerance ? ` ± ${num(s.tolerance)}` : ""}${s.by_tangent ? " · tangent" : ""}`} />
        ))}
      </Card>
      {check.true_table && check.true_table.length > 0 ? (
        <Card style={{ gap: 8 }}>
          <Text style={text.label}>Table</Text>
          <View style={st.trow}>
            {cols.map((c, j) => <View key={j} style={[st.cell, st.head]}><MathText text={heading(c.heading, c.unit)} style={st.headText} /></View>)}
          </View>
          {check.true_table.map((row, i) => (
            <View key={i} style={st.trow}>
              {(row ?? []).map((cell, j) => {
                const mark = check.table?.cells?.[i]?.[j];
                return (
                  <View key={j} style={[st.cell, mark === true && st.right, mark === false && st.wrong]}>
                    <Text style={[st.cellText, mark === false && { color: colors.dangerFg }]}>{cell.replace("-", "−")}</Text>
                  </View>
                );
              })}
            </View>
          ))}
        </Card>
      ) : null}
      {paper ? (
        <Card style={{ gap: 8 }}>
          <Text style={text.label}>Graph</Text>
          <Paper drawing={paper} testID="worked-true-graph">
            {over.paths.map((d, i) => <Path key={i} d={d} stroke={TRUE_INK} strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />)}
            {over.dots.map(([x, y], i) => <Circle key={`d${i}`} cx={x} cy={y} r={5} fill="none" stroke={TRUE_INK} strokeWidth={2} />)}
          </Paper>
          <View style={st.key}><View style={st.swatch} /><Text style={text.small}>True graph</Text></View>
        </Card>
      ) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  // Graph paper stays white in both schemes: it is drawn as on paper, and
  // the learner's ink and the true curve are dark lines meant for white.
  paper: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, overflow: "hidden", backgroundColor: colors.paper },
  trow: { flexDirection: "row" },
  cell: { flex: 1, minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  head: { backgroundColor: colors.well, minHeight: 36 },
  headText: { fontSize: 13.5, color: colors.muted, fontWeight: "600" },
  cellText: { fontSize: 16, color: colors.text, fontVariant: ["tabular-nums"] },
  cellInput: {
    alignSelf: "stretch", minHeight: 40, marginVertical: 2, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 8,
    textAlign: "center", fontSize: 16, color: colors.text, backgroundColor: colors.input,
  },
  right: { backgroundColor: colors.okBg },
  wrong: { backgroundColor: colors.dangerBg },
  valueRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  value: {
    flex: 1, minHeight: 46, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 12, fontSize: 16,
    color: colors.text, backgroundColor: colors.input,
  },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  key: { flexDirection: "row", alignItems: "center", gap: 8 },
  swatch: { width: 18, height: 3, borderRadius: 2, backgroundColor: TRUE_INK },
}));
