// A practical's SQL step on the phone (web/src/prep/SqlStep.tsx): the
// tables, folded away until wanted; the line saying what the step allows;
// a box for the query; Run; and what the query gave, as SQLite gave it,
// or what went wrong in plain words with SQLite's own beneath them. The
// query runs on the phone's own SQLite, on a fresh copy of the tables
// every time (sqlRun.ts), so nothing a learner types can spoil the next
// try. The rows the last run gave are what is sent with the answer.
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import type { Practical } from "@/api/prep";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { MAX_SHOWN_ROWS, type Cell, type Dataset, type RunResult, type SqlRows } from "../../../../web/src/prep/sqlRows";
import { rulesLine, runLine } from "./work";

type Step = NonNullable<Practical["steps"]>[number];

const mono = Platform.select({ ios: "Menlo", default: "monospace" });

export function SqlStep({ step, dataset, query, run, running, locked, onQuery, onRun, label }: {
  step: Step;
  dataset: Practical["dataset"];
  query: string;
  /** The last run: undefined before the first, stale once the query changes. */
  run: { result: RunResult; stale: boolean } | undefined;
  running: boolean;
  locked: boolean;
  onQuery: (q: string) => void;
  onRun: () => void;
  label: string;
}) {
  const colors = useColors();
  const st = useSt();
  const rules = step.sql;
  return (
    <View style={{ gap: 8 }}>
      {dataset ? <Tables dataset={dataset as Dataset} /> : null}
      <Text style={st.note}>{rulesLine(rules)}</Text>
      <TextInput value={query} onChangeText={onQuery} editable={!locked} multiline
        placeholder={rules?.modifies ? `UPDATE ${rules.modifies} SET …;` : "SELECT … FROM … ;"} placeholderTextColor={colors.subtle}
        autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off"
        style={st.query} accessibilityLabel={label} />
      {!locked ? (
        <Button small label={running ? "Running…" : "Run"} icon="play" busy={running} disabled={running || !query.trim()} onPress={onRun}
          style={{ alignSelf: "flex-start" }} testID="sql-run" />
      ) : null}
      {run ? <RunShown result={run.result} stale={run.stale} /> : null}
    </View>
  );
}

// The practical's tables, folded away until wanted: on a phone they are
// long, and the question often shows them already.
function Tables({ dataset }: { dataset: Dataset }) {
  const colors = useColors();
  const st = useSt();
  const [open, setOpen] = useState(false);
  const tables = dataset.tables ?? [];
  return (
    <View style={st.tables}>
      <Pressable onPress={() => setOpen(!open)} style={st.tablesHead} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Icon name={open ? "down" : "right"} size={16} color={colors.muted} />
        <Text style={st.tablesTitle}>{`Tables: ${tables.map((t) => `${t.name} (${(t.rows ?? []).length} rows)`).join(", ")}`}</Text>
      </Pressable>
      {open ? tables.map((t) => (
        <View key={t.name} style={{ gap: 6 }}>
          <Text style={st.tableName}>{`${t.name}(${(t.columns ?? []).map((c) => c.name).join(", ")})`}</Text>
          <RowsTable rows={{ columns: (t.columns ?? []).map((c) => c.name), rows: (t.rows ?? []).map((r) => (r ?? []) as Cell[]) }} label={`The ${t.name} table`} />
        </View>
      )) : null}
    </View>
  );
}

function RunShown({ result, stale }: { result: RunResult; stale: boolean }) {
  const st = useSt();
  if (!result.ok) {
    return (
      <View style={st.error} accessibilityLiveRegion="polite" testID="sql-error">
        <Text style={st.errorTitle}>The query did not run</Text>
        <Text style={st.errorText}>{result.error}</Text>
        {result.detail && result.detail !== result.error ? <Text style={st.detail}>{`SQLite: ${result.detail}`}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
      <Text style={st.note} testID="sql-result-line">{runLine(result, MAX_SHOWN_ROWS, stale)}</Text>
      <RowsTable rows={result.rows} label={result.table ? `The ${result.table} table after your statements` : "Your query's result"} />
    </View>
  );
}

/** Rows as SQLite gives them, NULL where there is no value; in the review,
 * each row marked as one wanted or not. Columns are as wide as what is in
 * them, and the table slides sideways when it is wider than the phone. */
export function RowsTable({ rows, label, right }: { rows: SqlRows; label: string; right?: boolean[] }) {
  const st = useSt();
  const widths = rows.columns.map((c, j) => {
    const most = Math.max(c.length, ...rows.rows.map((r) => (r[j] === null || r[j] === undefined ? 4 : String(r[j]).length)));
    return Math.min(220, Math.max(56, most * 8.5 + 20));
  });
  return (
    <ScrollView horizontal style={st.rows} accessibilityLabel={label}>
      <View>
        <View style={[st.tr, st.thRow]}>
          {rows.columns.map((c, j) => <Text key={j} style={[st.th, { width: widths[j] }]} numberOfLines={1}>{c}</Text>)}
        </View>
        {rows.rows.length === 0 ? <Text style={[st.td, st.none]}>No rows</Text> : null}
        {rows.rows.map((r, i) => (
          <View key={i} style={[st.tr, right && (right[i] ? st.rowRight : st.rowWrong)]}
            accessibilityLabel={right ? `${r.map((v) => (v === null ? "NULL" : String(v))).join(", ")}: ${right[i] ? "a row wanted" : "not a row wanted"}` : undefined}>
            {r.map((v, j) => (
              <Text key={j} style={[st.td, { width: widths[j] }, typeof v === "number" && st.num, v === null && st.null]} numberOfLines={2}>
                {v === null ? "NULL" : String(v)}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const useSt = makeStyles((colors) => ({
  note: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  query: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 96, padding: 10, paddingTop: 10, textAlignVertical: "top",
    fontFamily: mono, fontSize: 15, color: colors.text, backgroundColor: colors.input },
  tables: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, gap: 8 },
  tablesHead: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 },
  tablesTitle: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "600" },
  tableName: { color: colors.text, fontSize: 13.5, fontFamily: mono },
  error: { borderWidth: 1, borderColor: colors.warnBd, backgroundColor: colors.warnBg, borderRadius: 10, padding: 12, gap: 4 },
  errorTitle: { color: colors.warnFg, fontSize: 14.5, fontWeight: "800" },
  errorText: { color: colors.warnFg, fontSize: 14.5, lineHeight: 20 },
  detail: { color: colors.warnFg, fontSize: 12.5, fontFamily: mono },
  rows: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, backgroundColor: colors.card, flexGrow: 0 },
  tr: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  thRow: { backgroundColor: colors.well },
  th: { paddingHorizontal: 8, paddingVertical: 6, color: colors.muted, fontSize: 12.5, fontWeight: "700" },
  td: { paddingHorizontal: 8, paddingVertical: 6, color: colors.text, fontSize: 13.5 },
  num: { textAlign: "right", fontVariant: ["tabular-nums"] },
  null: { color: colors.subtle, fontStyle: "italic" },
  none: { color: colors.subtle },
  rowRight: { backgroundColor: colors.okBg },
  rowWrong: { backgroundColor: colors.dangerBg },
}));
