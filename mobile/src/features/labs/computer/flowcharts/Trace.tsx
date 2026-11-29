// A trace table to fill in on the phone (web/src/complabs/flowcharts/Trace.tsx):
// the statement of each step is given with a box for each value it changes
// (or what it prints). In practice it is marked row by row, the right value
// beside a wrong one; in the mastery check nothing is marked until the end.
// The table scrolls sideways when its columns are wider than the screen.
import { useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";

import { Button } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { Callout, useLabText } from "../LabFrame";
import { markTrace, outputColumn, show, type TraceMark, type TraceTable } from "./flow";

export function TraceFill({ table, answers, onChange, mark, locked }: {
  table: TraceTable; answers: readonly (readonly string[])[]; onChange: (a: string[][]) => void; mark?: TraceMark; locked?: boolean;
}) {
  const st = useSt();
  const colors = useColors();
  const set = (r: number, c: number, v: string) => onChange(answers.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : [...row])));
  return (
    <ScrollView horizontal style={st.box} keyboardShouldPersistTaps="handled" accessibilityLabel="Trace table to complete">
      <View>
        <View style={[st.tr, st.thead]}>
          <Text style={[st.th, st.n]}>#</Text>
          <Text style={[st.th, st.stmt]}>Step</Text>
          {table.columns.map((c) => <Text key={c} style={[st.th, c === outputColumn ? st.outCol : st.col]}>{c}</Text>)}
        </View>
        {table.rows.map((row, r) => (
          <View key={r} style={[st.tr, mark && { backgroundColor: mark.rows[r]!.right ? colors.okBg : colors.dangerBg }]}>
            <Text style={[st.td, st.n]}>{mark ? (mark.rows[r]!.right ? "✓" : "✗") : r + 1}</Text>
            <Text style={[st.td, st.stmt]}>{row.text}</Text>
            {table.columns.map((col) => {
              const c = row.cells.findIndex((x) => x.col === col);
              const wide = col === outputColumn ? st.outCol : st.col;
              if (c < 0) return <View key={col} style={[wide, st.blank]} />;
              const cell = row.cells[c]!;
              const wrong = mark && !mark.rows[r]!.cells[c];
              return (
                <View key={col} style={[wide, st.cellBox]}>
                  <TextInput style={[st.cell, wrong && st.cellWrong]} value={answers[r]?.[c] ?? ""} editable={!locked} autoCapitalize="characters" autoCorrect={false}
                    onChangeText={(v) => set(r, c, v)} accessibilityLabel={`Row ${r + 1}, ${col === outputColumn ? "output" : col}`} testID={`cell-${r + 1}-${col}`} />
                  {wrong ? <Text style={st.want}>{typeof cell.want === "number" ? show(cell.want) : cell.want}</Text> : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export function TraceQuiz({ table, onChecked }: { table: TraceTable; onChecked: (right: boolean) => void }) {
  const [answers, setAnswers] = useState<string[][]>(() => table.rows.map((r) => r.cells.map(() => "")));
  const [mark, setMark] = useState<TraceMark | null>(null);
  const t = useLabText();
  const filled = answers.every((r) => r.every((x) => x.trim() !== ""));
  return (
    <View style={{ gap: 10 }}>
      <TraceFill table={table} answers={answers} onChange={setAnswers} mark={mark ?? undefined} locked={mark !== null} />
      {!mark ? (
        <View style={t.actions}>
          <Button kind="primary" label="Check my table" disabled={!filled} onPress={() => { const m = markTrace(table, answers); setMark(m); onChecked(m.right); }} testID="trace-check" />
          {!filled ? <Text style={t.muted}>Fill every box.</Text> : null}
        </View>
      ) : (
        <Callout tone={mark.right ? "success" : "danger"} title={mark.right ? "Every row is right." : `${mark.rows.filter((r) => !r.right).length} of ${mark.rows.length} rows are wrong.`}>
          {mark.right ? undefined : "The right value is beside each wrong one. Run the flowchart a step at a time to see each value change."}
        </Callout>
      )}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: 10 },
  tr: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.border },
  thead: { backgroundColor: colors.well },
  th: { paddingHorizontal: 6, paddingVertical: 6, color: colors.text, fontWeight: "800", fontSize: 13, textAlign: "center" },
  td: { paddingHorizontal: 6, paddingVertical: 6, color: colors.text, fontSize: 14 },
  n: { width: 30, textAlign: "center", color: colors.subtle },
  stmt: { width: 150, fontFamily: "monospace", fontSize: 13 },
  col: { width: 64, alignItems: "center" },
  outCol: { width: 112, alignItems: "center" },
  blank: { alignSelf: "stretch", backgroundColor: colors.well },
  cellBox: { paddingVertical: 4, alignItems: "center" },
  cell: { width: "90%", minHeight: 38, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 8, backgroundColor: colors.input, textAlign: "center", color: colors.text, fontSize: 15, fontFamily: "monospace" },
  cellWrong: { borderColor: colors.danger, textDecorationLine: "line-through" },
  want: { color: colors.okFg, fontWeight: "800", fontSize: 13.5, marginTop: 2 },
}));
