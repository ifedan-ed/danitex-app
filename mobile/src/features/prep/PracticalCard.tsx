// A practical on the phone (docs/prep.md, the practical suite): the aim,
// apparatus and procedure to read; the observation table to fill in, a
// cell at a time with the number pad (a 0/1 cell with a tap); the graph's
// points typed as pairs or tapped on the graph paper (react-native-svg),
// checked as the website checks them; the apparatus with its labelled
// pictures; the
// calculation and written steps; the precautions. In practice "Walk me
// through it" opens the walk-through, as on the website: "Why this works"
// (the practical's theory), and each cell and step checked as it is
// written ("Check this step": POST /prep/sessions/{id}/walk-through), which
// tells the learner what was expected and why. It is a toggle so that a
// learner trying it cold is not shown right and wrong as she types; a mock
// is sat without it. Each part shows its marks as the paper prints them. An SQL step's query is run
// on the phone's own SQLite (SqlStep, sqlRun.ts) and a sheet step filled in
// on a worksheet whose formulas calculate (SheetStep), as on the website:
// the rows the last run gave and the cells filled are sent with the answer.
// A bar or pie chart is drawn under its values as they are typed. In
// practice each step, and the practical as a whole, has its self-checks
// folded under it (CheckYourself), as on the website.
//
// A practical with a virtual lab (p.lab, docs/labs-and-atlas.md) has its
// bench drawn above the table (features/labs/bench), as on the website:
// readings taken at the bench go into the table, and from there it is the
// practical as it always was. A lab with a guide has the coach at the bench
// and, in practice, the idea in cards; the procedure is then read from the
// coach. A graph paper lab's paper is the graph itself, under the table,
// where a tap plots a point.
//
// A school exam draws a practical on this card too (features/exams,
// ExamQuestion), with onChange: the working is handed on as it changes,
// read back from the answer kept so far (given), with no submit button and
// no "your first answer counts", since an exam's answer may change to the
// end. A box of typed text is no practical's answer, and the server
// refuses it.
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import type { ImageSize, Practical, Told, WalkAsk } from "@/api/prep";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button, Chip, Note, useToast } from "@/components/ui";
import { GraphPaperBench } from "@/features/labs/bench/GraphPaperBench";
import { ConstructionDrawing } from "@/features/labs/bench/ConstructionBench";
import { hasBench, LabBench } from "@/features/labs/bench/LabBench";
import { IdeaCards, LabCoach, StepBar, TermText, useLabGuide } from "@/features/labs/bench/LabGuide";
import { useHasScreenFoot, useScreenFoot } from "@/components/ScrollHold";
import { toggled } from "@/features/labs/bench/paperTap";
import { makeStyles, mix, useColors } from "@/lib/theme";
import { toSend, type Dataset, type RunResult, type SqlRows } from "../../../../web/src/prep/sqlRows";
import { CheckYourself } from "./CheckYourself";
import { plainMath } from "@/features/shared/plainMath";
import { Apparatus, BitCell, lookingFor, StepTold } from "./PracticalParts";
import { ChartPlot, GraphPlot } from "./PracticalPlots";
import { QuestionImage } from "./QuestionImage";
import { WatchRunButton } from "./RunPlayer";
import { answerOf, isBlank, isChart, marksTag, missingParts, readTappedPoint, readTypedPoint, workingFrom, type Working } from "./practical";
import { SheetStep } from "./SheetStep";
import { runSql } from "./sqlRun";
import { SqlStep } from "./SqlStep";
import { doneBar, KeyboardDone } from "@/components/KeyboardDone";

export function PracticalCard({ practical: p, stem, imageKey, imageSize, label, locked, onAnswer, onWalk, busy, submitLabel, given, keptDrawing, onChange, onWorking }: {
  practical: Practical; stem: string; label: string; locked: boolean; busy?: boolean; submitLabel: string;
  /** The question's own picture (stem_image_key and its size), under the stem. */
  imageKey?: string | null; imageSize?: ImageSize | null;
  onAnswer: (json: string) => void;
  /** Practice only: check one cell or step as it is written. */
  onWalk?: (ask: Omit<WalkAsk, "question_id">) => Promise<Told>;
  /** An exam: the answer kept so far, drawn when the card opens. */
  given?: string | null;
  /** Show a construction's kept drawing on the locked card (an exam). */
  keptDrawing?: boolean;
  /** An exam: every change handed on as the answer ("" when nothing is
   * filled in), in place of the submit button. */
  onChange?: (json: string) => void;
  /** Practice and a mock: the working as it changes ("" when nothing is
   * filled in), beside the submit button, so that finishing can send a
   * practical filled in but not yet checked rather than call it unanswered. */
  onWorking?: (json: string) => void;
}) {
  const colors = useColors();
  const st = useSt();
  const toast = useToast();
  const [w, setW] = useState<Working>(() => workingFrom(p, given));
  // Handed on after the first draw, never for the answer it opened with:
  // reopening a question must not stamp it as newly answered.
  const latestChange = useRef(onChange);
  useEffect(() => { latestChange.current = onChange; }, [onChange]);
  const latestWorking = useRef(onWorking);
  useEffect(() => { latestWorking.current = onWorking; }, [onWorking]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const json = isBlank(p, w) ? "" : answerOf(p, w);
    latestChange.current?.(json);
    latestWorking.current?.(json);
  }, [p, w]);
  const [told, setTold] = useState<Record<string, Told>>({});
  const [point, setPoint] = useState("");
  // Why the last point was refused (off the graph, plotted already, not two
  // numbers), said under the box until the next try.
  const [pointProblem, setPointProblem] = useState<string | null>(null);
  // The walk-through, opened by the learner (practice only, as onWalk is).
  const [walking, setWalking] = useState(false);
  const [warned, setWarned] = useState(false);
  const set = (patch: Partial<Working>) => { setW((x) => ({ ...x, ...patch })); setWarned(false); };
  const missing = missingParts(p, w);
  // An SQL step's last run, shown under it; stale once its query changes.
  const [runs, setRuns] = useState<Record<number, { result: RunResult; stale: boolean }>>({});
  const [running, setRunning] = useState<number | null>(null);
  // The lab's guide, while the practical is being answered; practice
  // teaches (the notes and the idea), a mock has the steps alone.
  const guide = (!locked && p.lab?.guide) || undefined;
  const guided = useLabGuide(guide);
  const teach = onWalk !== undefined;
  // A drawing sheet needs the screen: its coach is one slim bar (StepBar)
  // at the foot of the page that holds the sheet, where there is one,
  // instead of the card the other benches have above them. On a page with
  // no foot the same bar goes above the sheet.
  const footed = useHasScreenFoot();
  const { at: stepAt, setAt: setStepAt, met: stepMet } = guided;
  const stepBar = useMemo(() => (guide && p.lab?.kind === "construction"
    ? <StepBar guide={guide} procedure={p.procedure ?? []} at={stepAt} onAt={setStepAt} met={stepMet} teach={teach} />
    : null), [guide, p.lab?.kind, p.procedure, stepAt, setStepAt, stepMet, teach]);
  useScreenFoot(footed ? stepBar : null);
  const paper = p.lab?.kind === "graph_paper" && p.lab.graph_paper && p.graph && !isChart(p) ? p.lab.graph_paper : null;
  // A reading taken at the bench goes into the table as the table then
  // stands: a bench may record two cells at once (an observation and its
  // inference).
  const onRecord = (i: number, j: number, v: string) => {
    setW((x) => ({ ...x, table: x.table.map((r, a) => (a === i ? r.map((c, b) => (b === j ? v : c)) : r)) }));
    setWarned(false);
  };

  // A point read from the box or a tap: plotted when the checks pass,
  // otherwise the reason is said under the box. True when it was plotted.
  const plot = (r: ReturnType<typeof readTypedPoint>): boolean => {
    if (!r.ok) { setPointProblem(r.message); return false; }
    setPointProblem(null);
    set({ points: [...w.points, r.point] });
    return true;
  };

  const walk = async (key: string, ask: Omit<WalkAsk, "question_id">) => {
    if (!onWalk) return;
    try { setTold((t) => ({ ...t, [key]: undefined as never })); const r = await onWalk(ask); setTold((t) => ({ ...t, [key]: r })); }
    catch (e) { toast((e as Error).message, { error: true }); }
  };

  // One cell of the table: a given value to read, or the learner's box
  // with its walk-through mark and hint (checked as it is left, while the
  // learner is being walked through). The same in the grid and in a row's
  // card.
  const cell = (i: number, j: number, given: string | undefined) => {
    const c = p.table!.columns![j]!;
    const key = `t${i}-${j}`;
    const t = told[key];
    const text = c.kind === "text";
    const put = (v: string) => set({ table: w.table.map((r, a) => (a === i ? r.map((x, b) => (b === j ? v : x)) : r)) });
    return (
      <View style={{ gap: 4 }}>
        {given ? <View style={[st.cell, st.cellGiven]}><MathText text={given} style={st.cellText} /></View> : c.kind === "bit" ? (
          <BitCell value={w.table[i]?.[j] ?? ""} disabled={locked} label={`${plainMath(c.heading)}, row ${i + 1}`}
            onChange={(v) => { put(v); if (walking) walk(key, { part: "table", index: i, column: j, value: v }); }} />
        ) : (
          // A text cell is typed as written ("FA", a colour), never
          // "corrected" or capitalised by the phone, as on the website.
          <TextInput value={w.table[i]?.[j] ?? ""} editable={!locked} keyboardType={text ? "default" : "decimal-pad"} inputAccessoryViewID={doneBar} multiline={text && tableAsCards(p)}
            autoCorrect={false} autoCapitalize="none" spellCheck={false}
            onChangeText={put}
            onEndEditing={() => { if (walking && (w.table[i]?.[j] ?? "").trim()) walk(key, { part: "table", index: i, column: j, value: w.table[i][j] }); }}
            style={[st.cell, text && tableAsCards(p) && { minHeight: 52, paddingTop: 12, textAlignVertical: "top" }, t && walking && t.checked ? (t.right ? st.cellRight : st.cellWrong) : null]}
            accessibilityLabel={`${plainMath(c.heading)}, row ${i + 1}`} />
        )}
        {t && walking && !t.right && t.hint ? <Text style={st.hint}>{t.hint}</Text> : null}
      </View>
    );
  };

  // Step i's query run on a fresh copy of the tables; the rows it gives are
  // kept as the step's answer, unless the query was changed meanwhile.
  const runQuery = async (i: number, query: string): Promise<SqlRows | null> => {
    const s = p.steps?.[i];
    if (!s?.sql || !p.dataset) return null;
    setRunning(i);
    try {
      const result = await runSql(p.dataset as Dataset, query, s.sql);
      const rows = result.ok ? toSend(result.rows) : null;
      setRuns((prev) => ({ ...prev, [i]: { result, stale: false } }));
      setW((prev) => (prev.steps[i] === query ? { ...prev, results: prev.results.map((r, j) => (j === i ? rows : r)) } : prev));
      return rows;
    } finally {
      setRunning(null);
    }
  };
  const setStep = (i: number, v: string) => {
    if (p.steps?.[i]?.kind === "sql") {
      // A changed query has not given any rows yet.
      set({ steps: w.steps.map((x, k) => (k === i ? v : x)), results: w.results.map((r, k) => (k === i ? null : r)) });
      setRuns((prev) => (prev[i] ? { ...prev, [i]: { ...prev[i], stale: true } } : prev));
      return;
    }
    set({ steps: w.steps.map((x, k) => (k === i ? v : x)) });
  };
  // What a walk-through is asked to check for an SQL or a sheet step: the
  // rows (run now if the query has not been), or the cells, as JSON.
  const walkWork = async (i: number) => {
    const s = p.steps?.[i];
    let value: string;
    if (s?.kind === "sheet") value = JSON.stringify(w.sheets[i] ?? {});
    else {
      const rows = w.results[i] ?? (w.steps[i]?.trim() ? await runQuery(i, w.steps[i] ?? "") : null);
      value = JSON.stringify(rows ?? { columns: [], rows: [] });
    }
    await walk(`s${i}`, { part: "step", index: i, column: 0, value });
  };

  const submit = async () => {
    if (running !== null) return;
    // A query typed but not run as it stands is run now: the rows it gives
    // are what is marked.
    let cur = w;
    for (const [i, s] of (p.steps ?? []).entries()) {
      const q = cur.steps[i] ?? "";
      if (s.kind !== "sql" || !q.trim() || cur.results[i]) continue;
      const rows = await runQuery(i, q);
      cur = { ...cur, results: cur.results.map((r, j) => (j === i ? rows : r)) };
    }
    // The first answer counts: what is missing is said once, then a second
    // tap sends it as it is.
    if (missingParts(p, cur).length && !warned) { setWarned(true); return; }
    onAnswer(answerOf(p, cur));
  };

  return (
    <View style={st.card}>
      {/* The Done bar over the iPhone's number pad, for every number box
          here and on the bench (KeyboardDone.tsx). */}
      <KeyboardDone />
      {label ? <Text style={st.label}>{label}</Text> : null}
      <MathText text={stem} style={st.stem} />
      <QuestionImage imageKey={imageKey} size={imageSize} alt="The question's picture" />
      {p.aim ? <Section title="Aim">{guide ? <TermText text={p.aim} terms={guide.terms ?? []} /> : <MathText text={p.aim} style={st.body} />}</Section> : null}
      {onWalk && !locked ? (
        <Button small kind={walking ? "outline" : "quiet"} icon="compass" label={walking ? "Hide the walk-through" : "Walk me through it"}
          style={{ alignSelf: "flex-start", marginTop: 12 }} onPress={() => setWalking((on) => !on)} testID="practical-walk" />
      ) : null}
      {guide && teach && (guide.cards ?? []).length ? <View style={{ marginTop: 14 }}><IdeaCards cards={guide.cards ?? []} terms={guide.terms ?? []} /></View> : null}
      {walking && p.theory && !guide ? (
        <View style={st.theory} testID="practical-theory">
          <Text style={st.theoryTitle}>Why this works</Text>
          <MathText text={p.theory} style={st.body} />
        </View>
      ) : null}
      {/* A real run, where the API hands one in (practice, and a finished
          mock), with the learner's table so far to set beside its results. */}
      <WatchRunButton run={p.run} columns={p.table?.columns} given={p.table?.rows} mine={w.table} />
      <Apparatus items={p.apparatus} bench={!!guide} />
      {(p.procedure ?? []).length && !guide ? (
        <Section title="Procedure">
          <MathText text={(p.procedure ?? []).map((s, i) => `${i + 1}. ${s}`).join("\n")} style={st.body} gap={4} />
        </Section>
      ) : null}

      {!locked && hasBench(p) ? (
        <Section title={p.lab?.kind === "construction" ? "Your drawing sheet" : "The bench"}>
          {stepBar ? (footed ? null : stepBar) : guide ? <LabCoach guide={guide} procedure={p.procedure ?? []} at={guided.at} onAt={guided.setAt} met={guided.met} teach={teach} />
            : p.lab?.intro ? <MathText text={p.lab.intro} style={st.intro} /> : null}
          <LabBench practical={p} table={w.table} onRecord={onRecord} drawing={w.figure} onDrawing={(figure) => set({ figure })}
            focus={guide?.steps?.[guided.at]?.focus} onEvent={guide ? guided.onEvent : undefined} />
        </Section>
      ) : null}

      {/* Handed in where no marked block follows (an exam's question): the
          sheet is put away, and the drawing stays to be seen. In Prep the
          marked block under the card shows it (PracticalSelfMark). */}
      {locked && keptDrawing && p.lab?.kind === "construction" && p.lab.construction && w.figure ? (
        <Section title="Your construction">
          <ConstructionDrawing lab={p.lab.construction} figure={w.figure} label="Your construction" />
        </Section>
      ) : null}

      {p.table && (p.table.columns ?? []).length ? (
        <Section title="Observations" marks={p.table.marks}>
          {tableAsCards(p) ? (
            // Too wide for a phone as a grid: each row is a card of its own,
            // headed by what the row is about, with every column labelled.
            (p.table.rows ?? []).map((row, i) => {
              const cols = p.table!.columns ?? [];
              const head = row?.[0] ? `${cols[0]?.heading ?? ""}${cols[0]?.unit ? ` (${cols[0].unit})` : ""}: ${row[0]}` : `Row ${i + 1}`;
              return (
                <View key={i} style={st.rowCard} testID={`table-row-${i}`}>
                  <MathText text={head} style={st.rowCardHead} />
                  {cols.map((c, j) => (j === 0 && row?.[0] ? null : (
                    <View key={j} style={c.kind === "text" ? { gap: 6 } : st.rowCardField}>
                      <View style={{ flex: 1 }}><MathText text={`${c.heading}${c.unit ? ` (${c.unit})` : ""}`} style={st.thead} /></View>
                      <View style={c.kind === "text" ? null : { width: 150 }}>{cell(i, j, row?.[j])}</View>
                    </View>
                  )))}
                </View>
              );
            })
          ) : (
            <>
              {/* The headings in a row of their own, set on one baseline: a
                  long heading wraps upward rather than pushing its column's
                  boxes out of line with the others. */}
              <View style={[st.trow, { alignItems: "flex-end" }]}>
                {(p.table.columns ?? []).map((c, j) => (
                  <View key={j} style={{ flex: 1 }}><MathText text={`${c.heading}${c.unit ? ` (${c.unit})` : ""}`} style={st.thead} /></View>
                ))}
              </View>
              {(p.table.rows ?? []).map((row, i) => (
                <View key={i} style={st.trow}>
                  {(p.table!.columns ?? []).map((_, j) => <View key={j} style={{ flex: 1 }}>{cell(i, j, row?.[j])}</View>)}
                </View>
              ))}
            </>
          )}
        </Section>
      ) : null}

      {p.graph && isChart(p) ? (
        <Section title={p.graph.kind === "pie" ? "Pie chart" : "Bar chart"} marks={p.graph.marks}>
          <MathText text={p.graph.prompt} style={st.body} />
          {(p.graph.categories ?? []).map((cat, i) => (
            <View key={i} style={st.valueRow}>
              <View style={{ flex: 1 }}><MathText text={cat} style={st.body} /></View>
              <TextInput value={w.values[i]} editable={!locked} keyboardType="decimal-pad" inputAccessoryViewID={doneBar} style={[st.cell, { width: 100, flex: 0 }]}
                onChangeText={(v) => set({ values: w.values.map((x, k) => (k === i ? v : x)) })} accessibilityLabel={`${plainMath(cat)}: ${chartWhat(p)}`} />
              {chartUnit(p) ? <View style={st.unit}><MathText text={chartUnit(p)} style={st.body} /></View> : null}
            </View>
          ))}
          {/* The chart the values make, drawn as they are typed. */}
          <ChartPlot graph={p.graph} values={w.values} />
        </Section>
      ) : p.graph && p.graph.points_expected > 0 ? (
        <Section title="Graph" marks={p.graph.marks}>
          <MathText text={p.graph.prompt} style={st.body} />
          {p.graph.choose_axes ? (
            <>
              <Text style={st.small}>Across (x)</Text>
              <View style={st.chips}>{(p.graph.quantities ?? []).map((qn) => <Chip key={qn} label={qn} on={w.xAxis === qn} onPress={() => !locked && set({ xAxis: qn })} />)}</View>
              <Text style={st.small}>Up (y)</Text>
              <View style={st.chips}>{(p.graph.quantities ?? []).map((qn) => <Chip key={qn} label={qn} on={w.yAxis === qn} onPress={() => !locked && set({ yAxis: qn })} />)}</View>
            </>
          ) : null}
          {paper ? (
            <>
              {p.lab?.intro && !locked ? <MathText text={p.lab.intro} style={st.intro} /> : null}
              <GraphPaperBench graph={p.graph} lab={paper} points={w.points} given={p.table?.rows ?? undefined} table={w.table}
                onTap={locked ? undefined : (pt) => set({ points: toggled(w.points, pt) })} />
            </>
          ) : (
            <GraphPlot graph={p.graph} points={w.points} xName={p.graph.choose_axes ? w.xAxis : undefined} yName={p.graph.choose_axes ? w.yAxis : undefined}
              onAdd={locked ? undefined : (pt) => plot(readTappedPoint(pt, p.graph!, w.points))} />
          )}
          {!locked ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput value={point} onChangeText={(v) => { setPoint(v); setPointProblem(null); }} placeholder="x, y  e.g. 0.05, 0.05" placeholderTextColor={colors.subtle}
                keyboardType="numbers-and-punctuation" style={[st.cell, { flex: 1 }]} accessibilityLabel="A point to plot, x then y" testID="practical-point"
                onSubmitEditing={() => { if (plot(readTypedPoint(point, p.graph!, w.points))) setPoint(""); }} returnKeyType="done" />
              <Button small label="Plot" icon="plus" testID="practical-plot"
                onPress={() => { if (plot(readTypedPoint(point, p.graph!, w.points))) setPoint(""); }} />
            </View>
          ) : null}
          {pointProblem ? <Text style={st.problem} accessibilityRole="alert" testID="practical-point-problem">{pointProblem}</Text> : null}
          <Text style={st.small} accessibilityLiveRegion="polite" testID="practical-points-count">{`${w.points.length} of ${p.graph.points_expected} points plotted`}</Text>
          {w.points.length ? (
            <View style={st.chips}>
              {w.points.map((pt, i) => (
                <Pressable key={i} onPress={() => !locked && set({ points: w.points.filter((_, k) => k !== i) })} style={st.pill}
                  accessibilityRole="button" accessibilityLabel={`Point ${pt.x}, ${pt.y}. Remove`}>
                  <Text style={st.pillText}>{`(${pt.x}, ${pt.y})`}</Text>{!locked ? <Icon name="x" size={14} color={colors.muted} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}

      {(p.steps ?? []).map((s, i) => {
        const key = `s${i}`;
        const t = told[key];
        if (s.kind === "sql" || (s.kind === "sheet" && s.sheet)) {
          return (
            <Section key={i} title={`Step ${i + 1}`} marks={s.marks}>
              <MathText text={s.prompt} style={st.body} />
              {s.kind === "sql" ? (
                <SqlStep step={s} dataset={p.dataset} query={w.steps[i] ?? ""} run={runs[i]} running={running === i} locked={locked}
                  label={`Step ${i + 1}: your query`} onQuery={(v) => setStep(i, v)} onRun={() => void runQuery(i, w.steps[i] ?? "")} />
              ) : (
                <SheetStep sheet={s.sheet!} cells={w.sheets[i] ?? {}} locked={locked} label={`Worksheet for step ${i + 1}`}
                  onCells={(cells) => set({ sheets: w.sheets.map((c, k) => (k === i ? cells : c)) })} />
              )}
              {walking && !locked ? (
                <Button small label="Check this step" icon="check" style={{ alignSelf: "flex-start" }} busy={t === undefined && key in told}
                  disabled={s.kind === "sql" ? !w.steps[i]?.trim() || running !== null : !Object.keys(w.sheets[i] ?? {}).length}
                  onPress={() => void walkWork(i)} />
              ) : null}
              <CheckYourself checks={s.checks} />
              {t && walking ? <StepTold told={t} targets={s.sheet?.targets?.map((x) => x.cell)} /> : null}
            </Section>
          );
        }
        return (
          <Section key={i} title={`Step ${i + 1}`} marks={s.marks}>
            <MathText text={s.prompt} style={st.body} />
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              {/* A short text answer danitex checks ("FA", "PASS") is one
                  line typed as written, never corrected by the phone; a
                  written answer worth no marks of its own is a box to
                  write in (the website's input and textarea). */}
              <TextInput value={w.steps[i]} editable={!locked} multiline={long(s)} keyboardType={s.kind === "number" ? "decimal-pad" : "default"} inputAccessoryViewID={doneBar}
                autoCorrect={long(s)} autoCapitalize={long(s) ? "sentences" : "none"} spellCheck={long(s)}
                onChangeText={(v) => setStep(i, v)}
                style={[st.cell, { flex: 1 }, long(s) && { minHeight: 80, textAlignVertical: "top", paddingTop: 10 }, t && walking && t.checked ? (t.right ? st.cellRight : st.cellWrong) : null]}
                accessibilityLabel={`Step ${i + 1}`} testID={`practical-step-${i}`} />
              {s.unit ? <View style={st.unit}><MathText text={s.unit} style={st.body} /></View> : null}
            </View>
            {walking && !locked ? (
              <Button small label="Check this step" icon="check" style={{ alignSelf: "flex-start" }} disabled={!w.steps[i]?.trim()} busy={t === undefined && key in told}
                onPress={() => walk(key, { part: "step", index: i, column: 0, value: w.steps[i] })} testID={`practical-check-${i}`} />
            ) : null}
            <CheckYourself checks={s.checks} />
            {t && walking ? <StepTold told={t} /> : null}
          </Section>
        );
      })}

      {p.asks_precautions ? (
        <Section title="Precautions">
          <TextInput value={w.precautions} editable={!locked} multiline onChangeText={(v) => set({ precautions: v })}
            placeholder="The precautions you took, one per line" placeholderTextColor={colors.subtle}
            style={[st.cell, { minHeight: 90, textAlignVertical: "top", paddingTop: 10 }]} accessibilityLabel="Precautions" />
        </Section>
      ) : null}

      {p.checks?.length ? <View style={{ marginTop: 14 }}><CheckYourself checks={p.checks} title="Check your whole practical" /></View> : null}

      {!locked && !onChange ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          {warned && missing.length ? <Note tone="warn" text={`Still to do: ${missing.join("; ")}. Your first answer counts. Tap again to send it as it is.`} /> : null}
          <Button kind="primary" label={warned && missing.length ? "Send it as it is" : submitLabel} busy={busy || running !== null} onPress={() => void submit()} testID="practical-submit" />
        </View>
      ) : null}
    </View>
  );
}

/** What a walk-through said of a step, in a line; for a worksheet, each
 * target cell right or not yet (web StepTold). */
export function toldText(t: Told, targets?: string[]): string {
  const said = t.right ? "That's right." : [t.hint, t.teach].filter(Boolean).join(" ") || "Not quite: look again.";
  const cells = t.checked && targets && t.cells ? ` ${targets.map((c, k) => `${c} ${t.cells?.[k] ? "right" : "not yet"}`).join("; ")}.` : "";
  const looking = lookingFor(t);
  return said + cells + (looking ? ` ${looking}` : "");
}

/** A step written at length: a text step worth no marks of its own (the
 * rubric's, marked by the learner). One worth marks is a short answer
 * danitex checks, typed on one line (web PracticalCard). */
function long(s: { kind: string; marks: number }): boolean {
  return s.kind === "text" && !(s.marks > 0);
}

/** A chart value's unit, beside each box: the bar chart's y unit, or a
 * pie's % or ° (web ChartInput). */
function chartUnit(p: Practical): string {
  const g = p.graph;
  if (!g) return "";
  return g.kind === "bar" ? g.y.unit ?? "" : g.measure === "percent" ? "%" : "°";
}

function chartWhat(p: Practical): string {
  const g = p.graph;
  if (!g) return "";
  return g.kind === "bar" ? plainMath(g.y.label) : g.measure === "percent" ? "percentage" : "angle";
}

/** Whether a practical's table is too wide for a phone as a grid: four or
 * more columns leave each under 80 points, where a word breaks mid-way and
 * a reading cannot be read back; three with words to write (food tests,
 * salts) are too tight as well. Then each row is filled as a card. */
export function tableAsCards(p: Practical): boolean {
  const cols = p.table?.columns ?? [];
  return cols.length > 3 || (cols.length === 3 && cols.some((c) => c.kind === "text"));
}

function Section({ title, marks, children }: { title: string; marks?: number; children: React.ReactNode }) {
  const st = useSt();
  const tag = marksTag(marks);
  return (
    <View style={{ gap: 8, marginTop: 14 }}>
      <View style={st.secHead}>
        <Text style={st.sec}>{title}</Text>
        {tag ? <Text style={st.marks}>{tag}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16 },
  label: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8 },
  stem: { color: colors.text, fontSize: 17.5, lineHeight: 26 },
  sec: { color: colors.text, fontSize: 15, fontWeight: "800" },
  secHead: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  marks: { color: colors.subtle, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  theory: { gap: 6, marginTop: 12, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.infoBd, backgroundColor: colors.infoBg },
  theoryTitle: { color: colors.infoFg, fontSize: 14.5, fontWeight: "800" },
  unit: { minWidth: 18 },
  problem: { color: colors.dangerFg, fontSize: 13.5 },
  body: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  small: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  intro: { color: colors.muted, fontSize: 14.5, lineHeight: 21 },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.well, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { color: colors.text, fontSize: 13.5 },
  trow: { flexDirection: "row", gap: 8 },
  // A row's card is a shade off the card it sits on, toward the page (the
  // near-white it always was in light, a little deeper in dark).
  rowCard: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: mix(colors.card, colors.bg, 0.35) },
  rowCardHead: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  rowCardField: { flexDirection: "row", alignItems: "center", gap: 10 },
  thead: { color: colors.muted, fontSize: 13, fontWeight: "700" },
  cell: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 46, paddingHorizontal: 10, fontSize: 16, color: colors.text, backgroundColor: colors.input, justifyContent: "center" },
  cellGiven: { backgroundColor: colors.well, borderColor: colors.border },
  cellText: { color: colors.muted, fontSize: 16 },
  cellRight: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  cellWrong: { borderColor: colors.warnBd, backgroundColor: colors.warnBg },
  hint: { color: colors.warnFg, fontSize: 12.5 },
  valueRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
}));
