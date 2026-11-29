// A practical's sheet step on the phone (web/src/prep/SheetStep.tsx): a
// small worksheet, its given cells shaded, the cells to fill in outlined.
// A cell is chosen with a tap and typed in the bar above the grid, as on a
// desktop sheet; its value is worked out as it is typed by the computer
// lab's sheet engine (features/labs/computer/sheets/formula.ts, the
// website's own line for line, so a cell shows here what the marker will
// work out). A formula can be copied down, its references moving as a
// fill handle moves them, so $ matters here as on a real sheet. The
// marking is the server's.
//
// As in the computer lab's spreadsheet (SheetApp.tsx), whose sizes and
// keys this shares: = ( ) : $ and the arithmetic signs are a row of keys
// under the bar, since a phone's keyboard keeps them two layers down; a
// phone's curled quotation marks are kept straight; and while a formula is
// typed, a tap on a cell puts its name into it, as pointing does in Excel.
// In the review the same grid, locked, shows each target right or not.
import { memo, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";

import type { Practical } from "@/api/prep";
import { Icon } from "@/components/Icon";
import { Button, Chip, tap } from "@/components/ui";
import { inserted, straightened, type Selection } from "@/features/labs/computer/code/editor";
import { CELL_H, CELL_W, HEAD_W, pointing, signs } from "@/features/labs/computer/sheets/SheetApp";
import { cellName, columnName, isFormula, parseCellName, Sheet } from "@/features/labs/computer/sheets/formula";
import { makeStyles, useColors } from "@/lib/theme";
import { copiedDown, fillDownTo, shownValue } from "./work";

type SheetTask = NonNullable<NonNullable<Practical["steps"]>[number]["sheet"]>;

const mono = Platform.select({ ios: "Menlo", default: "monospace" });

interface Shown { text: string; says: string; given: boolean; target: boolean; mark: "" | "right" | "wrong"; num: boolean; error: boolean }

export function SheetStep({ sheet, cells, locked, onCells, right, label }: {
  sheet: SheetTask;
  cells: Record<string, string>;
  locked: boolean;
  onCells?: (cells: Record<string, string>) => void;
  /** The review: each target right or not, in order. */
  right?: boolean[];
  label: string;
}) {
  const colors = useColors();
  const st = useSt();
  const given = useMemo(() => sheet.cells ?? {}, [sheet.cells]);
  const targets = useMemo(() => sheet.targets ?? [], [sheet.targets]);
  const [sel, setSel] = useState<string>(targets[0]?.cell ?? "A1");
  const [formulas, setFormulas] = useState(false);
  const [toRow, setToRow] = useState("");
  // Whether the bar has the keyboard, and where its cursor is: what a tap
  // on a cell does depends on both (SheetApp's pointing).
  const [typing, setTyping] = useState(false);
  const [caret, setCaret] = useState<Selection>({ start: 0, end: 0 });
  const [placed, setPlaced] = useState<Selection | undefined>();
  const at = parseCellName(sel) ?? { col: 0, row: 0 };
  const selGiven = sel in given;
  const raw = selGiven ? given[sel] ?? "" : cells[sel] ?? "";
  const editable = !locked && !selGiven && !!onCells;

  // What every cell shows, worked out once for each state of the sheet.
  const grid = useMemo(() => {
    const book = new Sheet(sheet.columns, sheet.rows, cells, given);
    const targetAt = new Map(targets.map((t, i) => [t.cell, i]));
    return Array.from({ length: sheet.rows }, (_, r) => Array.from({ length: sheet.columns }, (_, c): Shown => {
      const name = cellName(c, r);
      const isGiven = name in given;
      const t = targetAt.get(name);
      const typed = isGiven ? given[name] ?? "" : cells[name] ?? "";
      const v = book.value(name);
      const text = typed.trim() === "" ? "" : formulas && isFormula(typed) ? typed : shownValue(v);
      const mark = t !== undefined && right ? (right[t] ? "right" : "wrong") : "";
      return {
        text, given: isGiven, target: t !== undefined, mark, num: !formulas && v.kind === "number", error: v.kind === "error" && typed !== "",
        says: `${name}${isGiven ? ", given" : ""}${t !== undefined ? ", to fill in" : ""}${mark ? (mark === "right" ? ", right" : ", not right") : ""}: ${text || "empty"}${isFormula(typed) && !formulas ? ` (${typed})` : ""}`,
      };
    }));
  }, [sheet.columns, sheet.rows, cells, given, targets, formulas, right]);

  // Copying down goes, unless told otherwise, as far as the data beside it.
  const suggested = fillDownTo(given, at.col, at.row);
  const copyTo = toRow.trim() === "" ? suggested + 1 : Number(toRow);
  const canCopy = editable && raw.trim() !== "" && Number.isInteger(copyTo) && copyTo - 1 > at.row && copyTo <= sheet.rows;

  const choose = (name: string) => {
    setSel(name);
    setToRow("");
    const end = (name in given ? given[name] ?? "" : cells[name] ?? "").length;
    setCaret({ start: end, end });
  };
  const type = (v: string) => {
    if (!editable) return;
    const next = { ...cells };
    if (v === "") delete next[sel];
    else next[sel] = v;
    onCells!(next);
  };
  const put = (text: string) => {
    if (!editable) return;
    const made = inserted(raw, caret, text);
    type(made.code);
    const c = { start: made.caret ?? 0, end: made.caret ?? 0 };
    setCaret(c);
    setPlaced(c);
  };
  const press = (name: string) => {
    if (editable && typing && name !== sel && pointing(raw, caret.start)) { put(name); return; }
    choose(name);
  };
  const filled = targets.filter((t) => (cells[t.cell] ?? "").trim() !== "").length;

  return (
    <View style={st.wrap}>
      <View style={st.bar}>
        <Text style={st.name} testID="sheet-step-name">{sel}</Text>
        <Text style={st.fx} accessibilityElementsHidden importantForAccessibility="no">fx</Text>
        <TextInput style={st.input} value={raw} editable={editable} placeholder={editable ? "a value, or =B2*C2" : ""} placeholderTextColor={colors.subtle}
          autoCapitalize="none" autoCorrect={false} spellCheck={false} autoComplete="off" submitBehavior="submit" returnKeyType="next"
          accessibilityLabel={`${label}: cell ${sel}${selGiven ? ", given" : ""}`}
          selection={placed} onSelectionChange={(e) => { setCaret(e.nativeEvent.selection); if (placed) setPlaced(undefined); }}
          onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
          onChangeText={(text) => type(straightened(text))}
          // Enter takes the entry and goes down a row, as on a desktop sheet.
          onSubmitEditing={() => choose(cellName(at.col, Math.min(sheet.rows - 1, at.row + 1)))} />
      </View>
      {!locked ? (
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.signs} accessibilityLabel="Signs for a formula">
          {signs.map((s) => (
            <Pressable key={s} disabled={!editable} onPress={() => { tap(); put(s); }} accessibilityRole="button" accessibilityLabel={s}
              style={({ pressed }) => [st.sign, !editable && { opacity: 0.45 }, pressed && { backgroundColor: colors.primarySoft }]}>
              <Text style={st.signText}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <ScrollView horizontal keyboardShouldPersistTaps="always" style={st.scroll} accessibilityLabel={label}>
        <View>
          <View style={st.row}>
            <View style={[st.head, { width: HEAD_W }]} />
            {grid[0]?.map((_, c) => (
              <View key={c} style={[st.head, { width: CELL_W }, c === at.col && st.headOn]}><Text style={st.headText}>{columnName(c)}</Text></View>
            ))}
          </View>
          {grid.map((row, r) => <GridRow key={r} r={r} cells={row} selCol={at.row === r ? at.col : -1} onCell={press} />)}
        </View>
      </ScrollView>
      <View style={st.tools}>
        <Chip label="Show formulas" icon="eye" on={formulas} onPress={() => setFormulas(!formulas)} />
        {!locked ? (
          <View style={st.copy}>
            <Text style={st.small}>{`Copy ${sel} down to row`}</Text>
            <TextInput value={toRow} onChangeText={setToRow} placeholder={String(suggested + 1)} placeholderTextColor={colors.subtle} keyboardType="number-pad"
              style={st.rowBox} accessibilityLabel={`Copy ${sel} down to row`} />
            <Button small label="Copy down" icon="arrowDown" disabled={!canCopy}
              onPress={() => canCopy && onCells?.(copiedDown(sheet, cells, at.col, at.row, copyTo))} />
          </View>
        ) : null}
      </View>
      <View style={st.targets}>
        {targets.map((t) => (
          <Pressable key={t.cell} onPress={() => choose(t.cell)} style={[st.chip, t.cell === sel && st.targetOn]} accessibilityRole="button"
            accessibilityLabel={`${t.cell}${t.formula ? ", a formula" : ""}`}>
            <Text style={st.targetText}>{t.cell}</Text>
            {t.formula ? <Icon name="sigma" size={13} color={colors.muted} /> : null}
          </Pressable>
        ))}
        {!right ? <Text style={st.small}>{`${filled} of ${targets.length} filled in`}</Text> : null}
      </View>
    </View>
  );
}

// One row of the grid: typing changes one cell, so a row is drawn again
// only when what it shows, or whether its chosen cell moved, changes.
const GridRow = memo(function GridRow({ r, cells, selCol, onCell }: { r: number; cells: Shown[]; selCol: number; onCell: (name: string) => void }) {
  const colors = useColors();
  const st = useSt();
  return (
    <View style={st.row}>
      <View style={[st.head, { width: HEAD_W, height: CELL_H }, selCol >= 0 && st.headOn]}><Text style={st.headText}>{r + 1}</Text></View>
      {cells.map((cell, c) => {
        const name = cellName(c, r);
        return (
          <Pressable key={c} onPress={() => onCell(name)} testID={`sheet-cell-${name}`} accessibilityRole="button" accessibilityLabel={cell.says} accessibilityState={{ selected: c === selCol }}
            style={[st.cell, cell.given && st.given, cell.target && st.target, cell.mark === "right" && st.right, cell.mark === "wrong" && st.wrong, c === selCol && st.sel]}>
            <Text style={[st.cellText, cell.given && { color: colors.muted }, cell.num && st.num, cell.error && { color: colors.dangerFg }]} numberOfLines={1}>{cell.text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}, (a, b) => a.selCol === b.selCol && a.onCell === b.onCell && a.cells.length === b.cells.length
  && a.cells.every((x, i) => { const y = b.cells[i] as Shown; return x.says === y.says && x.num === y.num && x.error === y.error && x.mark === y.mark && x.text === y.text; }));

const useSt = makeStyles((colors) => ({
  wrap: { gap: 8 },
  bar: { flexDirection: "row", alignItems: "center", borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, backgroundColor: colors.input, overflow: "hidden" },
  name: { minWidth: 48, paddingHorizontal: 8, textAlign: "center", color: colors.text, fontWeight: "800", fontSize: 14, fontVariant: ["tabular-nums"] },
  fx: { color: colors.subtle, fontStyle: "italic", fontSize: 14, paddingHorizontal: 6, borderLeftWidth: 1, borderLeftColor: colors.line },
  input: { flex: 1, minHeight: 46, paddingHorizontal: 8, fontSize: 16, color: colors.text, fontFamily: mono },
  signs: { gap: 6, paddingVertical: 2 },
  sign: { minWidth: 40, height: 40, borderRadius: 8, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  signText: { fontFamily: mono, fontSize: 17, fontWeight: "700", color: colors.text },
  scroll: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 8, backgroundColor: colors.card },
  row: { flexDirection: "row" },
  head: { height: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.well, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.borderStrong },
  headOn: { backgroundColor: colors.primarySoft },
  headText: { color: colors.muted, fontSize: 12.5, fontWeight: "700" },
  cell: { width: CELL_W, height: CELL_H, justifyContent: "center", paddingHorizontal: 6, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  given: { backgroundColor: colors.well },
  target: { borderWidth: 1.5, borderColor: colors.primaryLine, borderStyle: "dashed", paddingHorizontal: 5 },
  right: { backgroundColor: colors.okBg, borderColor: colors.okBd, borderStyle: "solid" },
  wrong: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBd, borderStyle: "solid" },
  sel: { borderWidth: 2, borderColor: colors.primary, borderStyle: "solid", paddingHorizontal: 5 },
  cellText: { color: colors.text, fontSize: 14 },
  num: { textAlign: "right", fontVariant: ["tabular-nums"] },
  tools: { gap: 8 },
  copy: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  rowBox: { width: 56, minHeight: 40, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 8, paddingHorizontal: 8, fontSize: 15, color: colors.text, backgroundColor: colors.input, textAlign: "center" },
  small: { color: colors.muted, fontSize: 13.5 },
  targets: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: colors.primaryLine, borderStyle: "dashed", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  targetOn: { borderStyle: "solid", borderColor: colors.primary, backgroundColor: colors.primarySoft },
  targetText: { color: colors.text, fontSize: 13.5, fontWeight: "700", fontVariant: ["tabular-nums"] },
}));
