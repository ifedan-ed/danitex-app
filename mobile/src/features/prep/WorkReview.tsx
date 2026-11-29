// A practical's SQL and sheet steps marked, in the review (web/src/prep/
// WorkReview.tsx; PracticalMarks.tsx shows them among the steps). An SQL
// step: the learner's query and its rows, those that are wanted marked,
// why it is not right in words, then a query that gives the right rows and
// the rows wanted. A sheet step: the worksheet with each target right or
// not, then cell by cell what was typed, what it shows, the right value
// and a formula that gives it. The task is what the learner was set (the
// grid, the given cells); the reveal is the marker's (the rows expected,
// the targets' values, the solution).
import { Platform, Text, View } from "react-native";

import type { Practical, PracticalReveal } from "@/api/prep";
import { isFormula, Sheet } from "@/features/labs/computer/sheets/formula";
import { makeStyles, useColors } from "@/lib/theme";
import type { SqlRows } from "../../../../web/src/prep/sqlRows";
import { CheckYourself } from "./CheckYourself";
import { marksText } from "./practical";
import { SheetStep } from "./SheetStep";
import { RowsTable } from "./SqlStep";
import { shownValue, sqlVerdict, targetShown } from "./work";

type FullStep = NonNullable<PracticalReveal["practical"]["steps"]>[number];
type Checked = NonNullable<PracticalReveal["check"]["steps"]>[number];

const mono = Platform.select({ ios: "Menlo", default: "monospace" });

/** An SQL step marked. */
export function SqlReview({ step, query, rows, sc }: { step: FullStep; query: string; rows: SqlRows | null; sc: Checked | undefined }) {
  const st = useSt();
  const task = step.sql;
  if (!task) return null;
  const v = sqlVerdict(task, rows);
  return (
    <View style={{ gap: 8 }}>
      <Text style={st.small}>Your query</Text>
      <Text style={st.code} selectable>{query.trim() || "—"}</Text>
      {sc?.correct
        ? <Text style={st.right}>{`Right (${marksText(sc.score)} of ${sc.marks})`}</Text>
        : <><Text style={st.wrong}>{`Not right. ${v.why}`}</Text><CheckYourself checks={step.checks} open /></>}
      {rows ? <RowsTable rows={rows} label={task.modifies ? `The ${task.modifies} table after your statements` : "Your rows"} right={v.rowRight} /> : null}
      {task.query ? (
        <>
          <Text style={st.small}>{`A query that gives the right ${task.modifies ? `${task.modifies} table` : "rows"}`}</Text>
          <Text style={st.code} selectable>{task.query}</Text>
        </>
      ) : null}
      {!sc?.correct ? (
        <>
          <Text style={st.small}>{task.modifies ? `The ${task.modifies} table it should leave` : "The rows wanted"}</Text>
          <RowsTable rows={v.want} label={task.modifies ? `The ${task.modifies} table it should leave` : "The rows wanted"} />
        </>
      ) : null}
    </View>
  );
}

type SheetTask = NonNullable<NonNullable<Practical["steps"]>[number]["sheet"]>;

/** A sheet step marked. */
export function SheetReview({ step, task, cells, sc }: { step: FullStep; task: SheetTask; cells: Record<string, string>; sc: Checked | undefined }) {
  const colors = useColors();
  const st = useSt();
  const sheet = step.sheet;
  if (!sheet) return null;
  const right = sc?.cells ?? [];
  const grid = new Sheet(task.columns, task.rows, cells, task.cells ?? {});
  const targets = sheet.targets ?? [];
  return (
    <View style={{ gap: 8 }}>
      <Text style={sc?.correct ? st.right : st.wrong}>
        {`${right.filter(Boolean).length} of ${targets.length} cells right (${marksText(sc?.score ?? 0)} of ${sc?.marks ?? 0})`}
      </Text>
      <SheetStep sheet={task} cells={cells} locked right={right} label="Your worksheet, marked" />
      {targets.map((t, k) => {
        const typed = cells[t.cell] ?? "";
        const ok = right[k] === true;
        const shows = typed.trim() ? shownValue(grid.value(t.cell)) : "";
        return (
          <View key={t.cell} style={[st.target, { borderColor: ok ? colors.okBd : colors.dangerBd }]} accessibilityLabel={`${t.cell}: ${ok ? "right" : "not right"}`}>
            <Text style={[st.targetHead, { color: ok ? colors.okFg : colors.dangerFg }]}>{`${t.cell} · ${ok ? "right" : "not right"}`}</Text>
            <Line label="You typed" value={typed || "—"} code />
            {t.formula && typed.trim() !== "" && !isFormula(typed) ? <Text style={st.hint}>A value typed: this cell asks for a formula.</Text> : null}
            <Line label="It shows" value={shows || "—"} />
            <Line label="Right" value={`${targetShown(t.value)}${t.tolerance ? ` (± ${t.tolerance})` : ""}`} />
            {sheet.solution?.[t.cell] ? <Line label="A formula that gives it" value={sheet.solution[t.cell]!} code /> : null}
          </View>
        );
      })}
      {!sc?.correct ? <CheckYourself checks={step.checks} open /> : null}
    </View>
  );
}

function Line({ label, value, code }: { label: string; value: string; code?: boolean }) {
  const st = useSt();
  return (
    <View style={st.line}>
      <Text style={st.lineLabel}>{label}</Text>
      <Text style={[st.lineValue, code && { fontFamily: mono, fontSize: 14 }]} selectable>{value}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  small: { color: colors.muted, fontSize: 13.5, fontWeight: "600" },
  code: { fontFamily: mono, fontSize: 14, color: colors.text, backgroundColor: colors.well, borderRadius: 8, padding: 10 },
  right: { color: colors.okFg, fontSize: 15, fontWeight: "700" },
  wrong: { color: colors.dangerFg, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  target: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  targetHead: { fontSize: 14.5, fontWeight: "800" },
  hint: { color: colors.warnFg, fontSize: 13 },
  line: { flexDirection: "row", gap: 10 },
  lineLabel: { width: 112, color: colors.muted, fontSize: 13.5 },
  lineValue: { flex: 1, color: colors.text, fontSize: 14.5 },
}));
