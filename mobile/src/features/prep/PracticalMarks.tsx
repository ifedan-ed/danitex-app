// A practical marked, part by part, in the review (web/src/prep/
// PracticalReview.tsx): the table with each reading right or not and what
// was expected; the graph with the learner's points and where they should
// be, or the chart with hers and the right one; every step, with what she
// wrote and the answer (an SQL or sheet step as WorkReview.tsx shows it);
// the precautions a good answer names; and the self-checks, open, where
// marks were lost. The headline, the model answer and the marking guide
// stay with the review screen, around this.
import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import type { Practical, PracticalReveal } from "@/api/prep";
import { MathText } from "@/components/MathText";
import { makeStyles } from "@/lib/theme";
import { axisName, shownExpected } from "../../../../web/src/prep/practical";
import { CheckYourself } from "./CheckYourself";
import { ChartPlot, GraphPlot } from "./PracticalPlots";
import { isChart, marksText, workingFrom } from "./practical";
import { SheetReview, SqlReview } from "./WorkReview";

export function PracticalMarks({ task, reveal, answer }: { task: Practical; reveal: PracticalReveal; answer: string | null | undefined }) {
  const st = useSt();
  const p = reveal.practical;
  const c = reveal.check;
  const w = workingFrom(task, answer);
  const chart = !!task.graph && isChart(task);
  return (
    <View style={{ gap: 16 }}>
      {p.table && c.table ? (
        <Part title={`Your table: ${c.table.right} of ${c.table.checked} ${c.table.checked === 1 ? "reading" : "readings"} right, ${marksText(c.table.score)} of ${marksText(c.table.marks)} ${c.table.marks === 1 ? "mark" : "marks"}`}>
          <ScrollView horizontal style={st.grid} accessibilityLabel="Your table, marked">
            <View>
              <View style={[st.tr, st.thRow]}>
                {(p.table.columns ?? []).map((col, j) => <View key={j} style={st.th}><MathText text={axisName(col.heading, col.unit)} style={st.thText} /></View>)}
              </View>
              {(p.table.rows ?? []).map((row, i) => (
                <View key={i} style={st.tr}>
                  {(row ?? []).map((given, j) => {
                    if (given) return <View key={j} style={st.td}><MathText text={given} style={st.given} /></View>;
                    const ok = c.table?.cells?.[i]?.[j];
                    const yours = w.table[i]?.[j] ?? "";
                    return (
                      <View key={j} style={[st.td, ok === true && st.right, ok === false && st.wrong]}
                        accessibilityLabel={`${yours || "empty"}${ok === true ? ", right" : ok === false ? `, not right, expected ${shownExpected(p.table?.expected?.[i]?.[j])}` : ""}`}>
                        <Text style={st.tdText}>{yours || "—"}</Text>
                        {ok === false ? <Text style={st.expected}>{`expected ${shownExpected(p.table?.expected?.[i]?.[j])}`}</Text> : null}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>
        </Part>
      ) : null}

      {p.graph && c.graph && task.graph && chart ? (
        <Part title={`${task.graph.kind === "bar" ? "Bar chart" : "Pie chart"}: ${marksText(c.graph.score)} of ${c.graph.marks}`}>
          <ChartMarked graph={{ ...task.graph, x: p.graph.x, y: p.graph.y }} values={w.values} expected={p.graph.values ?? []} right={c.graph.values ?? []} />
        </Part>
      ) : null}

      {p.graph && c.graph && task.graph && !chart ? (
        <Part title={`Graph: ${marksText(c.graph.score)} of ${c.graph.marks}`}>
          <MathText style={st.body} text={`${p.graph.choose_axes ? (c.graph.axes_right ? "Axes right. " : `Axes wrong: ${p.graph.y.label} goes on the y-axis, ${p.graph.x.label} on the x-axis. `) : ""}`
            + `${c.graph.matched} of ${c.graph.expected} points within the tolerance${c.graph.plotted > c.graph.expected ? `; ${c.graph.plotted - c.graph.expected} more plotted than needed` : ""}.`} />
          <GraphPlot graph={{ ...task.graph, x: p.graph.x, y: p.graph.y }} points={w.points} expected={p.graph.points ?? []} />
          <Text style={st.note}>Crosses are your points; dashed rings are where they should be.</Text>
        </Part>
      ) : null}

      {(p.steps ?? []).map((s, i) => {
        const sc = c.steps?.[i] ?? undefined;
        const sheetTask = task.steps?.[i]?.sheet;
        return (
          <Part key={i} title={`Step ${i + 1}`} testID={`step-review-${i}`}>
            <MathText text={s.prompt} style={st.body} />
            {s.kind === "sql" ? <SqlReview step={s} query={w.steps[i] ?? ""} rows={w.results[i] ?? null} sc={sc} />
              : s.kind === "sheet" && sheetTask ? <SheetReview step={s} task={sheetTask} cells={w.sheets[i] ?? {}} sc={sc} />
              : (
                <>
                  <MathText style={st.you} text={`You wrote: ${w.steps[i] || "—"}${s.unit && w.steps[i] ? ` ${s.unit}` : ""}`} />
                  {!sc?.checked ? <Text style={st.note}>You mark this one yourself, with the marking guide below.</Text>
                    : sc.correct ? <Text style={st.ok}>{`Right (${marksText(sc.score)} of ${sc.marks})`}</Text>
                    : (
                      <>
                        <MathText style={st.bad} text={`Not right: the answer is ${s.accept?.length ? s.accept[0] : s.answer ?? ""}${s.unit ? ` ${s.unit}` : ""}${s.tolerance ? ` (± ${s.tolerance})` : ""}.`} />
                        <CheckYourself checks={s.checks} open />
                      </>
                    )}
                </>
              )}
          </Part>
        );
      })}

      {(p.precautions ?? []).length ? (
        <Part title="Precautions a good answer names">
          {w.precautions ? <Text style={st.you}>{`You wrote: ${w.precautions}`}</Text> : null}
          {(p.precautions ?? []).map((x, i) => (
            <View key={i} style={st.item}><Text style={st.bullet}>•</Text><MathText text={x} style={[st.body, { flex: 1 }]} /></View>
          ))}
        </Part>
      ) : null}

      {c.score < c.marks ? <CheckYourself checks={p.checks} open title="Check your working" /> : null}
    </View>
  );
}

/** A chart marked: the learner's with the right one dashed over it (bars)
 * or beside it (a pie), and each category's value, hers and the right one. */
function ChartMarked({ graph, values, expected, right }: { graph: NonNullable<Practical["graph"]>; values: string[]; expected: number[]; right: boolean[] }) {
  const st = useSt();
  const cats = graph.categories ?? [];
  const unit = graph.kind === "bar" ? graph.y.unit : graph.measure === "percent" ? "%" : "°";
  const withUnit = (v: number | undefined) => `${v ?? ""}${!unit ? "" : unit === "°" || unit === "%" ? unit : ` ${unit}`}`;
  return (
    <>
      <Text style={st.body}>{`${right.filter(Boolean).length} of ${cats.length} values within the tolerance.`}</Text>
      {graph.kind === "pie" ? (
        <>
          <Text style={st.small}>Yours</Text>
          <ChartPlot graph={graph} values={values} label="Your pie chart" />
          <Text style={st.small}>The right one</Text>
          <ChartPlot graph={graph} values={expected.map(String)} label="The right pie chart" />
        </>
      ) : (
        <>
          <ChartPlot graph={graph} values={values} expected={expected} />
          <Text style={st.note}>Filled bars are yours; dashed outlines are the right heights.</Text>
        </>
      )}
      <View style={st.box}>
        <View style={[st.tr, st.thRow]}>
          <View style={[st.cat, st.th]}><MathText text={graph.x.label} style={st.thText} /></View>
          <View style={[st.val, st.th]}><Text style={st.thText}>Yours</Text></View>
          <View style={[st.val, st.th]}><Text style={st.thText}>Right</Text></View>
        </View>
        {cats.map((cat, i) => (
          <View key={i} style={st.tr}>
            <View style={[st.cat, st.td]}><MathText text={cat} style={st.tdText} /></View>
            <View style={[st.val, st.td, right[i] ? st.right : st.wrong]} accessibilityLabel={`${values[i] || "—"}, ${right[i] ? "right" : "not right"}`}>
              <Text style={st.tdText}>{values[i] || "—"}</Text>
            </View>
            <View style={[st.val, st.td]}><Text style={st.tdText}>{withUnit(expected[i])}</Text></View>
          </View>
        ))}
      </View>
    </>
  );
}

function Part({ title, children, testID }: { title: string; children: ReactNode; testID?: string }) {
  const st = useSt();
  return <View style={{ gap: 8 }} testID={testID}><Text style={st.title}>{title}</Text>{children}</View>;
}

const useSt = makeStyles((colors) => ({
  title: { color: colors.text, fontSize: 15, fontWeight: "800" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  small: { color: colors.muted, fontSize: 13.5, fontWeight: "600" },
  note: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  you: { color: colors.text, fontSize: 15, lineHeight: 21 },
  ok: { color: colors.okFg, fontSize: 15, fontWeight: "700" },
  bad: { color: colors.dangerFg, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  grid: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.card, flexGrow: 0 },
  box: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.card, overflow: "hidden" },
  tr: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  thRow: { backgroundColor: colors.well },
  th: { width: 116, paddingHorizontal: 8, paddingVertical: 6, justifyContent: "flex-end" },
  thText: { color: colors.muted, fontSize: 12.5, fontWeight: "700" },
  td: { width: 116, paddingHorizontal: 8, paddingVertical: 7, justifyContent: "center" },
  tdText: { color: colors.text, fontSize: 14, fontVariant: ["tabular-nums"] },
  given: { color: colors.muted, fontSize: 14 },
  expected: { color: colors.dangerFg, fontSize: 12 },
  right: { backgroundColor: colors.okBg },
  wrong: { backgroundColor: colors.dangerBg },
  cat: { flex: 2, width: undefined },
  val: { flex: 1, width: undefined },
  item: { flexDirection: "row", gap: 8 },
  bullet: { color: colors.muted, fontSize: 15, lineHeight: 21 },
}));
