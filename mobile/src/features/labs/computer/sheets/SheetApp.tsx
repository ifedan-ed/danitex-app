// The spreadsheet on a phone (web/src/complabs/sheets/SheetApp.tsx): a
// name box and formula bar, the grid, a toolbar (number format, fill down,
// sort, chart) and the chart under it, on the website's worksheet
// (book.ts), whose formulas really calculate.
//
// What a finger changes. A cell is chosen by a tap and typed in the bar,
// as on a desktop sheet. A drag across the grid has to scroll it, so a
// range is chosen with "Select a range" and a tap on its other corner
// (the website's own way on a phone). A phone's keyboard keeps = ( ) : $
// and the arithmetic signs two layers down, so they are a row of keys
// under the bar. And while a formula is being typed, a tap on a cell puts
// that cell's name into it, as pointing does in Excel.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { tap } from "@/components/ui";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { inserted, straightened, type Selection } from "../code/editor";
import { DialogChoice, DialogField, LabDialog } from "../Dialog";
import {
  cellsOf, chartKinds, fillDown, numFmts, parseRange, rangeName, rangeOf, rawOf, setCell, setChart, setFormat, sheetOf, shown, sortRows,
  type Book, type Chart, type ChartKind, type NumFmt, type Range,
} from "./book";
import { ChartView } from "./ChartView";
import { cellName, columnName, isFormula, parseCellName } from "./formula";

// Four columns and the row numbers fit a phone 390 points wide before the grid has to slide.
export const CELL_W = 72;
export const CELL_H = 42;
export const HEAD_W = 34;
// After one of these a formula is waiting for a cell or a value: a tap on a cell then gives its name.
const POINTS = "=(+-*/,:<>&^";
export const signs = ["=", "(", ")", ":", ",", "+", "-", "*", "/", "$", '"', ">", "<", "&", "%"] as const;

/** Whether a tap on a cell should put its name into the formula being
 * typed: the bar holds a formula, and the cursor is where a cell is wanted. */
export function pointing(raw: string, caret: number): boolean {
  return raw.startsWith("=") && caret > 0 && POINTS.includes(raw[caret - 1] as string);
}

interface Shown { text: string; says: string; num: boolean; error: boolean }

export function SheetApp({ book, onChange, locked }: { book: Book; onChange: (b: Book) => void; locked?: boolean }) {
  const st = useSt();
  const colors = useColors();
  const [anchor, setAnchor] = useState("A1");
  const [focus, setFocus] = useState("A1");
  const [extend, setExtend] = useState(false);
  const [formulas, setFormulas] = useState(false);
  const [dialog, setDialog] = useState<null | "sort" | "chart" | "format">(null);
  const [said, setSaid] = useState("");
  // Whether the bar has the keyboard, and where its cursor is: what a tap on a cell does depends on both.
  const [typing, setTyping] = useState(false);
  const [sel, setSel] = useState<Selection>({ start: 0, end: 0 });
  // Where the bar's cursor is put after the sheet itself changed its text (a sign key, a cell's name).
  const [placed, setPlaced] = useState<Selection | undefined>();
  const bar = useRef<TextInput>(null);
  const range = rangeOf(anchor, focus) as Range;
  const at = parseCellName(anchor) ?? { col: 0, row: 0 };
  const raw = rawOf(book, anchor);
  const many = anchor !== focus;
  const fmt = book.formats[anchor] ?? "general";

  // What every cell shows, worked out once for each state of the sheet, not once for each cell drawn.
  const cells = useMemo(() => {
    const sheet = sheetOf(book);
    const out: Shown[][] = [];
    for (let r = 0; r < book.rows; r++) {
      const row: Shown[] = [];
      for (let c = 0; c < book.cols; c++) {
        const name = cellName(c, r);
        const typed = rawOf(book, name);
        const v = sheet.value(name);
        const text = typed.trim() === "" ? "" : formulas && isFormula(typed) ? typed : shown(v, book.formats[name]);
        row.push({ text, says: `${name}: ${text || "empty"}${isFormula(typed) && !formulas ? ` (${typed})` : ""}`, num: !formulas && v.kind === "number", error: v.kind === "error" && typed !== "" });
      }
      out.push(row);
    }
    return out;
  }, [book, formulas]);

  const change = (next: Book | string, done = "") => {
    if (locked) return;
    if (typeof next === "string") { setSaid(next); return; }
    setSaid(done);
    onChange(next);
  };
  const choose = (name: string) => {
    setAnchor(name);
    setFocus(name);
    const end = rawOf(book, name).length;
    setSel({ start: end, end });
  };
  const put = (text: string) => {
    const made = inserted(raw, sel, text);
    change(setCell(book, anchor, made.code));
    const caret = { start: made.caret, end: made.caret };
    setSel(caret);
    setPlaced(caret);
  };
  const pressCell = (name: string) => {
    if (extend) { setFocus(name); setExtend(false); return; }
    if (!locked && typing && name !== anchor && pointing(raw, sel.start)) { put(name); return; }
    choose(name);
  };
  // The rows are remembered between draws, so they are given one function
  // that never changes, which calls the newest pressCell (kept after each draw).
  const latest = useRef(pressCell);
  useEffect(() => { latest.current = pressCell; });
  const onCell = useCallback((name: string) => latest.current(name), []);
  const fill = () => change(fillDown(book, range), `Filled down ${rangeName(range)}: the formula in row ${range.r1 + 1} was copied, its relative references moving a row at a time.`);
  const cols = Array.from({ length: book.cols }, (_, c) => c);

  return (
    <View style={st.app} accessibilityLabel="Spreadsheet">
      <View style={st.bar}>
        <Text style={st.name} testID="sheet-name">{many ? rangeName(range) : anchor}</Text>
        <Text style={st.fx} accessibilityElementsHidden importantForAccessibility="no">fx</Text>
        <TextInput ref={bar} style={st.input} value={raw} editable={!locked} placeholder={locked ? "" : "a value, or =B2+C2"} placeholderTextColor={sheet.subtle} selectionColor={sheet.primary}
          autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" submitBehavior="submit" returnKeyType="next"
          accessibilityLabel={`Formula bar: cell ${anchor}`} testID="formula-input"
          selection={placed} onSelectionChange={(e) => { setSel(e.nativeEvent.selection); if (placed) setPlaced(undefined); }}
          onFocus={() => { setTyping(true); setFocus(anchor); }} onBlur={() => setTyping(false)}
          // A phone may curl the quotation marks an IF formula needs: they are kept straight.
          onChangeText={(text) => change(setCell(book, anchor, straightened(text)))}
          // Enter takes the entry and goes down a row, as on a desktop sheet; the keyboard stays up for the next cell.
          onSubmitEditing={() => choose(cellName(at.col, Math.min(book.rows - 1, at.row + 1)))} />
      </View>
      {locked ? null : (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.signs} accessibilityLabel="Signs for a formula">
          {signs.map((s) => (
            <Pressable key={s} onPress={() => { tap(); put(s); }} style={({ pressed }) => [st.sign, pressed && { backgroundColor: colors.primarySoft }]} accessibilityRole="button" accessibilityLabel={s} testID={`sign-${s}`}>
              <Text style={st.signText}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Sheet tools">
        <Tool icon="sliders" label={fmt === "general" ? "Format" : numFmts[fmt]} disabled={locked} onPress={() => setDialog("format")} testID="sheet-format" />
        <Tool icon="arrowDown" label="Fill down" disabled={locked} onPress={fill} testID="sheet-fill" />
        <Tool icon="sort" label="Sort" disabled={locked} onPress={() => setDialog("sort")} testID="sheet-sort" />
        <Tool icon="chart" label="Chart" disabled={locked} onPress={() => setDialog("chart")} testID="sheet-chart" />
        <Tool icon="grid" label="Select a range" on={extend} onPress={() => setExtend(!extend)} testID="sheet-range" />
        <Tool icon="trash" label="Clear" disabled={locked} onPress={() => change(cellsOf(range).reduce((b, c) => setCell(b, c, ""), book), `Cleared ${rangeName(range)}.`)} testID="sheet-clear" />
        <Tool icon="eye" label="Show formulas" on={formulas} onPress={() => setFormulas(!formulas)} testID="sheet-formulas" />
      </ScrollView>
      {extend ? <Text style={st.said} accessibilityLiveRegion="polite">{`Now tap the cell at the other corner of the range. It starts at ${anchor}.`}</Text> : null}
      <ScrollView horizontal keyboardShouldPersistTaps="always" style={st.scroll} accessibilityLabel="Worksheet">
        <View>
          <View style={st.row}>
            <View style={[st.head, st.corner]} />
            {cols.map((c) => <View key={c} style={[st.head, { width: CELL_W }, c >= range.c1 && c <= range.c2 && st.headOn]}><Text style={st.headText}>{columnName(c)}</Text></View>)}
          </View>
          {cells.map((row, r) => (
            <Row key={r} r={r} cells={row} anchorCol={at.row === r ? at.col : -1} from={r >= range.r1 && r <= range.r2 ? range.c1 : -1} to={r >= range.r1 && r <= range.r2 ? range.c2 : -1} onCell={onCell} />
          ))}
        </View>
      </ScrollView>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite" testID="sheet-said">{said}</Text> : null}
      {book.chart ? <ChartView book={book} chart={book.chart} /> : null}
      {dialog === "format" ? (
        <LabDialog title="Number format" description={`How the numbers in ${rangeName(range)} are shown. The cells keep the same numbers.`} confirmLabel="Close" onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)} testID="format-dialog">
          <DialogChoice label="Show as" value={fmt} testID="fmt" options={(Object.keys(numFmts) as NumFmt[]).map((f) => [f, numFmts[f]] as const)}
            onChange={(f) => { change(setFormat(book, range, f), `${rangeName(range)} is shown as ${numFmts[f]}. The cells still hold the same numbers.`); setDialog(null); }} />
        </LabDialog>
      ) : null}
      {dialog === "sort" ? <SortDialog book={book} range={many ? range : null} onCancel={() => setDialog(null)} onDone={(r, by, order) => {
        const next = sortRows(book, r, by, order);
        if (typeof next === "string") return next;
        change(next, `Sorted ${rangeName(r)} by column ${columnName(by)}, ${order === "asc" ? "smallest first" : "largest first"}.`);
        setDialog(null);
        return null;
      }} /> : null}
      {dialog === "chart" ? <ChartDialog book={book} range={many ? range : null} onCancel={() => setDialog(null)} onDone={(c) => {
        const next = setChart(book, c);
        if (typeof next === "string") return next;
        change(next, "The chart is under the sheet.");
        setDialog(null);
        return null;
      }} /> : null}
    </View>
  );
}

function Tool({ icon, label, onPress, disabled, on, testID }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; on?: boolean; testID: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!disabled, selected: !!on }}
      style={({ pressed }) => [st.tool, on && st.toolOn, disabled && { opacity: 0.5 }, pressed && { backgroundColor: colors.primarySoft }]}>
      <Icon name={icon} size={17} color={on ? colors.primary : colors.text} />
      <Text style={[st.toolText, on && { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

// One row of the grid. Typing in the bar changes one cell, so a row is
// drawn again only when what it shows, or how much of it is selected, changes.
const Row = memo(function Row({ r, cells, anchorCol, from, to, onCell }: { r: number; cells: Shown[]; anchorCol: number; from: number; to: number; onCell: (name: string) => void }) {
  const st = useSt();
  return (
    <View style={st.row}>
      <View style={[st.head, { width: HEAD_W, height: CELL_H }, from >= 0 && st.headOn]}><Text style={st.headText}>{r + 1}</Text></View>
      {cells.map((cell, c) => {
        const name = cellName(c, r);
        const selected = c >= from && c <= to;
        return (
          <Pressable key={c} onPress={() => onCell(name)} testID={`cell-${name}`} accessibilityRole="button" accessibilityLabel={cell.says} accessibilityState={{ selected }}
            style={[st.cell, selected && st.cellOn, c === anchorCol && st.cellAnchor]}>
            <Text style={[st.cellText, cell.num && st.num, cell.error && st.cellError]} numberOfLines={1}>{cell.text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}, (a, b) => a.anchorCol === b.anchorCol && a.from === b.from && a.to === b.to && a.onCell === b.onCell && a.cells.length === b.cells.length
  && a.cells.every((x, i) => { const y = b.cells[i] as Shown; return x.text === y.text && x.says === y.says && x.num === y.num && x.error === y.error; }));

function SortDialog({ book, range, onDone, onCancel }: { book: Book; range: Range | null; onDone: (r: Range, by: number, order: "asc" | "desc") => string | null; onCancel: () => void }) {
  const [text, setText] = useState(range ? rangeName(range) : "");
  const r = parseRange(text);
  const letters = r ? Array.from({ length: Math.min(r.c2, book.cols - 1) - r.c1 + 1 }, (_, i) => columnName(r.c1 + i)) : [];
  const [by, setBy] = useState("");
  const [order, setOrder] = useState<"asc" | "desc">("asc");
  const [fault, setFault] = useState("");
  const col = letters.includes(by) ? by : letters[0] ?? "";
  return (
    <LabDialog title="Sort" description="Give the whole block of data, without its headings: every column of a row moves together." confirmLabel="Sort" onCancel={onCancel} testID="sort-dialog"
      onConfirm={() => { if (!r || col === "") { setFault("Give the range to sort, such as A2:D6."); return; } setFault(onDone(r, r.c1 + letters.indexOf(col), order) ?? ""); }}>
      <DialogField label="Range to sort" error={fault || undefined} value={text} onChangeText={(v) => { setText(v); setFault(""); }} placeholder="A2:D6" autoCapitalize="characters" testID="sort-range" />
      {letters.length > 0 ? <DialogChoice label="Sort by column" value={col} onChange={setBy} testID="sort-by" options={letters.map((l) => [l, `Column ${l}`] as const)} /> : null}
      <DialogChoice label="Order" value={order} onChange={setOrder} testID="sort-order" options={[["asc", "Ascending: smallest first, A to Z"], ["desc", "Descending: largest first, Z to A"]]} />
    </LabDialog>
  );
}

function ChartDialog({ book, range, onDone, onCancel }: { book: Book; range: Range | null; onDone: (c: Chart) => string | null; onCancel: () => void }) {
  const was = book.chart;
  const col = (r: Range, c: number) => rangeName({ c1: c, c2: c, r1: r.r1, r2: r.r2 });
  const [kind, setKind] = useState<ChartKind>(was?.kind ?? "column");
  const [labels, setLabels] = useState(was?.labels ?? (range && range.c2 > range.c1 ? col(range, range.c1) : ""));
  const [values, setValues] = useState(was?.values ?? (range ? col(range, range.c2) : ""));
  const [title, setTitle] = useState(was?.title ?? "");
  const [fault, setFault] = useState("");
  return (
    <LabDialog title="Chart" description="A chart draws one range of numbers against one range of labels." confirmLabel="Draw the chart" onCancel={onCancel} testID="chart-dialog"
      onConfirm={() => setFault(onDone({ kind, labels, values, title }) ?? "")}>
      <DialogChoice label="Kind of chart" value={kind} onChange={setKind} testID="chart-kind" options={(Object.keys(chartKinds) as ChartKind[]).map((k) => [k, chartKinds[k]] as const)} />
      <DialogField label="Labels (range)" value={labels} onChangeText={(v) => { setLabels(v); setFault(""); }} placeholder="A2:A6" autoCapitalize="characters" testID="chart-labels" />
      <DialogField label="Values (range)" error={fault || undefined} value={values} onChangeText={(v) => { setValues(v); setFault(""); }} placeholder="D2:D6" autoCapitalize="characters" testID="chart-values" />
      <DialogField label="Chart title" value={title} onChangeText={setTitle} autoCorrect testID="chart-title" />
    </LabDialog>
  );
}

// The worksheet itself (the formula bar, the grid, the chart) is the pretend
// spreadsheet program and keeps a real program's light look in both schemes;
// the sign keys, the tools and what the sheet says are the phone's own
// controls and follow the theme.
const sheet = palettes.light;

const useSt = makeStyles((colors) => ({
  app: { gap: 8 },
  bar: { flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderColor: sheet.borderStrong, borderRadius: 10, backgroundColor: "#fafcfb", overflow: "hidden" },
  name: { minWidth: 52, paddingHorizontal: 8, textAlign: "center", color: sheet.text, fontWeight: "800", fontSize: 14, fontVariant: ["tabular-nums"] },
  fx: { color: sheet.subtle, fontStyle: "italic", fontSize: 14, paddingHorizontal: 6, borderLeftWidth: 1, borderLeftColor: sheet.line },
  input: { flex: 1, minHeight: 46, paddingHorizontal: 8, fontSize: 16, color: sheet.text, fontFamily: "monospace" },
  signs: { gap: 6, paddingVertical: 2 },
  sign: { minWidth: 40, height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  signText: { fontFamily: "monospace", fontSize: 17, fontWeight: "700", color: colors.text },
  tools: { gap: 6, paddingVertical: 2 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  toolText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  scroll: { borderWidth: 1, borderColor: sheet.borderStrong, borderRadius: 8, backgroundColor: sheet.card },
  row: { flexDirection: "row" },
  head: { height: 28, alignItems: "center", justifyContent: "center", backgroundColor: sheet.well, borderRightWidth: 1, borderBottomWidth: 1, borderColor: sheet.borderStrong },
  corner: { width: HEAD_W },
  headOn: { backgroundColor: sheet.primarySoft },
  headText: { color: sheet.muted, fontSize: 12.5, fontWeight: "700" },
  cell: { width: CELL_W, height: CELL_H, justifyContent: "center", paddingHorizontal: 6, borderRightWidth: 1, borderBottomWidth: 1, borderColor: sheet.border, backgroundColor: sheet.card },
  cellOn: { backgroundColor: sheet.primarySoft },
  cellAnchor: { borderWidth: 2, borderColor: sheet.primary, paddingHorizontal: 5 },
  cellText: { color: sheet.text, fontSize: 14 },
  cellError: { color: sheet.dangerFg },
  num: { textAlign: "right", fontVariant: ["tabular-nums"] },
  said: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
