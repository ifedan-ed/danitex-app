// The word processor on a phone (web/src/complabs/word/WordApp.tsx): a
// toolbar, the page, a status bar and its dialog boxes, on the website's
// document (doc.ts), so every command does what it does there and a task
// is checked by the same conditions.
//
// What a phone changes is where the typing happens. A desktop word
// processor (and the website) types in the page itself. React Native has
// no editable page of mixed formats that behaves the same on every phone,
// so the lab does as its spreadsheet does: a paragraph is chosen by a tap
// on the page and typed in a box over it, where the phone's own cursor
// and selection handles work as they do everywhere else on the phone. The
// page below shows the document exactly as formatted, with what is
// selected marked on it, so the result of each command is seen at once.
// Several paragraphs (the items of a list) are chosen with "More
// paragraphs" and a tap on the last, where a mouse would drag down them.
import { useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { tap } from "@/components/ui";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import type { Selection } from "../code/editor";
import { DialogChoice, DialogField, LabDialog } from "../Dialog";
import {
  collapsed, fileName, fileTypes, folders, fonts, format, formatAt, insertTable, marginCm, paraAt, print, reach, saveAs, setPage, setParas, sizes, textOf, toggle, toggleList, wordCount,
  MAX_COLS, MAX_ROWS, type Align, type Block, type Doc, type FileType, type Fmt, type Folder, type FontId, type Margins, type Mark, type PageSetup, type Para, type Sel, type Spacing, type Table,
} from "./doc";
import { joinBack, selectionOf, setTableCell, typedInPara } from "./edit";

type Open = null | "save" | "page" | "header" | "table" | "preview" | "font" | "size" | "spacing";

// The three fonts as a phone has them: Arial is its ordinary sans-serif.
const family: Record<FontId, string | undefined> = {
  arial: undefined,
  times: Platform.select({ ios: "Times New Roman", default: "serif" }),
  courier: Platform.select({ ios: "Courier New", default: "monospace" }),
};
// A point on the page, in the phone's points: 12 point text reads as the body text of the app does.
const PT = 1.25;
const fmtStyle = (f: Fmt, scale: number): TextStyle => ({
  fontFamily: family[f.font], fontSize: f.size * scale, fontWeight: f.bold ? "700" : "400", fontStyle: f.italic ? "italic" : "normal",
  textDecorationLine: f.underline ? "underline" : "none",
});
const alignOf: Record<Align, TextStyle["textAlign"]> = { left: "left", centre: "center", right: "right", justify: "justify" };

/** A paragraph's runs cut where a marked stretch (from `a` up to `z`) begins and ends. */
export function pieces(p: Para, a: number, z: number): { text: string; f: Fmt; on: boolean }[] {
  const out: { text: string; f: Fmt; on: boolean }[] = [];
  let at = 0;
  for (const r of p.runs) {
    const end = at + r.text.length;
    for (const [from, to, on] of [[at, Math.min(end, a), false], [Math.max(at, a), Math.min(end, z), true], [Math.max(at, z), end, false]] as const) {
      if (to > from) out.push({ text: r.text.slice(from - at, to - at), f: r, on });
    }
    at = end;
  }
  return out;
}

// The number of a numbered paragraph: one more than the numbered paragraphs straight before it.
function numberOf(blocks: readonly Block[], i: number): number {
  let n = 1;
  for (let j = i - 1; j >= 0; j--) {
    const b = blocks[j];
    if (b?.kind !== "para" || b.list !== "number") break;
    n++;
  }
  return n;
}

/** The document's blocks as they are formatted, at any scale: the page
 * being worked on, and the paper in Print preview. `mark` is the stretch
 * of one paragraph to show as selected; `chosen` are the paragraphs chosen
 * whole. */
function Blocks({ doc, scale, mark, chosen, onPara, onCell, current }: {
  doc: Doc; scale: number; mark?: { block: number; a: number; z: number; real: boolean }; chosen?: [number, number]; current?: number;
  onPara?: (i: number) => void; onCell?: (block: number, row: number, col: number, text: string, focus?: boolean) => void;
}) {
  return (
    <>
      {doc.blocks.map((b, i) => {
        if (b.kind === "table") return <TableView key={i} table={b} block={i} scale={scale} onCell={onCell} />;
        const size = Math.max(12, ...b.runs.map((r) => r.size));
        const whole = chosen !== undefined && i >= chosen[0] && i <= chosen[1];
        const parts = mark && mark.block === i ? pieces(b, mark.a, mark.z) : b.runs.map((r) => ({ text: r.text, f: r as Fmt, on: false }));
        const body = (
          <View style={[pg.para, { paddingLeft: b.list === "none" ? 0 : 14 * scale / PT }, onPara && pg.paraTap, i === current && pg.paraOn, whole && pg.paraChosen]}>
            <Text style={{ textAlign: alignOf[b.align], lineHeight: size * scale * 1.3 * b.spacing, color: "#16201b" }}>
              {b.list !== "none" ? <Text style={{ fontSize: 12 * scale }}>{b.list === "bullet" ? "•  " : `${numberOf(doc.blocks, i)}.  `}</Text> : null}
              {parts.map((x, k) => <Text key={k} style={[fmtStyle(x.f, scale), x.on && (mark?.real ? pg.selected : pg.word)]}>{x.text}</Text>)}
              {/* An empty paragraph still has a line's height, and somewhere to tap. */}
              {b.runs.length === 0 ? <Text style={{ fontSize: 12 * scale }}> </Text> : null}
            </Text>
          </View>
        );
        return onPara
          ? <Pressable key={i} onPress={() => onPara(i)} testID={`para-${i}`} accessibilityRole="button" accessibilityState={{ selected: i === current || whole }}
            accessibilityLabel={`Paragraph ${i + 1}: ${textOf(b) || "empty"}`}>{body}</Pressable>
          : <View key={i}>{body}</View>;
      })}
    </>
  );
}

function TableView({ table, block, scale, onCell }: { table: Table; block: number; scale: number; onCell?: (block: number, row: number, col: number, text: string, focus?: boolean) => void }) {
  const cell: TextStyle = { fontSize: 12 * scale, color: "#16201b", paddingHorizontal: 5 * scale / PT, paddingVertical: 3 * scale / PT };
  return (
    <View style={pg.table} accessibilityLabel={`A table of ${table.cells[0]?.length ?? 0} columns and ${table.cells.length} rows`}>
      {table.cells.map((row, r) => (
        <View key={r} style={pg.tableRow}>
          {row.map((text, c) => (
            <View key={c} style={pg.tableCell}>
              {onCell
                ? <TextInput value={text} onChangeText={(v) => onCell(block, r, c, v)} onFocus={() => onCell(block, r, c, text, true)} style={[cell, { minHeight: 40 }]}
                  accessibilityLabel={`Row ${r + 1}, column ${c + 1}`} testID={`cell-${block}-${r + 1}-${c + 1}`} />
                : <Text style={cell}>{text}</Text>}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function WordApp({ doc, onChange, locked }: { doc: Doc; onChange: (d: Doc) => void; locked?: boolean }) {
  // The block being worked on, the characters selected in its box, and the last of the paragraphs chosen with it (if more were).
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<Selection>({ start: 0, end: 0 });
  const [upTo, setUpTo] = useState<number | null>(null);
  const [more, setMore] = useState(false);
  // Where the box's cursor is put after the program itself moved it (a new paragraph, a paragraph tapped).
  const [placed, setPlaced] = useState<Selection | undefined>();
  const [open, setOpen] = useState<Open>(null);
  const [said, setSaid] = useState("");
  const box = useRef<TextInput>(null);
  const st = useSt();
  const colors = useColors();
  // The box is as tall as the paragraph in it: all of what is being typed
  // stays in sight, and nothing inside it scrolls. The height is taken from
  // the same text laid out unseen behind the box, which is exact on every
  // phone; asking the box for its own content's height is not (once the box
  // is taller than its text it answers with its own height).
  const [boxHeight, setBoxHeight] = useState(48);
  // A task started again has a new document: the block worked on is kept inside it.
  const cur = Math.min(at, doc.blocks.length - 1);
  const block = doc.blocks[cur];
  const text = block?.kind === "para" ? textOf(block) : "";
  const chosen = { start: Math.min(picked.start, text.length), end: Math.min(picked.end, text.length) };
  const range = upTo === null || upTo === cur ? null : ([Math.min(cur, upTo), Math.max(cur, upTo)] as [number, number]);
  const sel: Sel = selectionOf(doc, cur, chosen, range ? upTo : null);
  const fmt = formatAt(doc, sel);
  const p = paraAt(doc, sel);

  const go = (i: number, offset: number) => {
    setAt(i);
    setUpTo(null);
    const cursor = { start: offset, end: offset };
    setPicked(cursor);
    setPlaced(cursor);
  };
  // A command on the selection: the document changes and the selection is kept.
  const run = (f: (s: Sel) => Doc) => {
    if (locked) return;
    const next = f(sel);
    setSaid(next === doc ? "Put the cursor in a word, or select the text, then choose the format." : "");
    if (next !== doc) onChange(next);
  };
  const mark = (m: Mark) => run((s) => toggle(doc, s, m));
  const align = (a: Align) => run((s) => setParas(doc, s, { align: a }));
  const tapPara = (i: number) => {
    tap();
    if (more) { setUpTo(i); setMore(false); setSaid(""); return; }
    go(i, textOf(doc.blocks[i] as Para).length);
    if (!locked) box.current?.focus();
  };
  const typed = (value: string) => {
    if (locked || block?.kind !== "para") return;
    const r = typedInPara(doc, cur, value);
    onChange(r.doc);
    setSaid("");
    if (r.sel) go(r.sel.from.block, r.sel.from.offset);
  };
  // What is marked on the page: the selection, or the word a format would take when nothing is selected.
  const reached = block?.kind === "para" && !range ? reach(doc, sel) : null;
  const shown = reached && reached.to.offset > reached.from.offset ? { block: cur, a: reached.from.offset, z: reached.to.offset, real: !collapsed(sel) } : undefined;

  return (
    <View style={st.app} accessibilityLabel="Word processor">
      <View style={st.title}>
        <Icon name="doc" size={16} color={colors.muted} />
        <Text style={st.titleText} numberOfLines={1} testID="word-title">{`${doc.saved ? fileName(doc.saved) : "Document1"}${doc.dirty || !doc.saved ? " (not saved)" : ""}`}</Text>
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="File and page">
        <Tool icon="download" label="Save as" disabled={locked} onPress={() => setOpen("save")} testID="word-save" />
        <Tool icon="eye" label="Print preview" onPress={() => setOpen("preview")} testID="word-preview" />
        <Tool icon="doc" label="Page setup" disabled={locked} onPress={() => setOpen("page")} testID="word-page" />
        <Tool icon="menu" label="Header and footer" disabled={locked} onPress={() => setOpen("header")} testID="word-header" />
        <Tool icon="grid" label="Table" disabled={locked} onPress={() => setOpen("table")} testID="word-table" />
      </ScrollView>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Formatting">
        <Tool label={fmt.font ? fonts[fmt.font].name : "(mixed fonts)"} disabled={locked} onPress={() => setOpen("font")} testID="word-font" says="Font" />
        <Tool label={fmt.size ? String(fmt.size) : "–"} disabled={locked} onPress={() => setOpen("size")} testID="word-size" says="Font size" />
        <Tool glyph={<Text style={[st.glyph, { fontWeight: "900" }]}>B</Text>} says="Bold" on={fmt.bold} disabled={locked} onPress={() => mark("bold")} testID="word-bold" />
        <Tool glyph={<Text style={[st.glyph, { fontStyle: "italic", fontFamily: family.times }]}>I</Text>} says="Italic" on={fmt.italic} disabled={locked} onPress={() => mark("italic")} testID="word-italic" />
        <Tool glyph={<Text style={[st.glyph, { textDecorationLine: "underline" }]}>U</Text>} says="Underline" on={fmt.underline} disabled={locked} onPress={() => mark("underline")} testID="word-underline" />
        {(["left", "centre", "right", "justify"] as const).map((a) => (
          <Tool key={a} glyph={<Lines align={a} />} says={a === "left" ? "Align left" : a === "centre" ? "Centre" : a === "right" ? "Align right" : "Justify"} on={p?.align === a} disabled={locked}
            onPress={() => align(a)} testID={`word-align-${a}`} />
        ))}
        <Tool glyph={<Lines align="left" dots />} says="Bullets" on={p?.list === "bullet"} disabled={locked} onPress={() => run((s) => toggleList(doc, s, "bullet"))} testID="word-bullets" />
        <Tool glyph={<Text style={st.glyph}>1.</Text>} says="Numbering" on={p?.list === "number"} disabled={locked} onPress={() => run((s) => toggleList(doc, s, "number"))} testID="word-numbering" />
        <Tool label={p?.spacing === 2 ? "Double" : p?.spacing === 1.5 ? "1.5 lines" : "Single"} says="Line spacing" disabled={locked} onPress={() => setOpen("spacing")} testID="word-spacing" />
        <Tool label="More paragraphs" on={more || range !== null} disabled={locked || block?.kind !== "para"} testID="word-more"
          onPress={() => { if (range) { setUpTo(null); return; } setMore(!more); setSaid(more ? "" : "Now tap the last of the paragraphs you want. The first is the one you are in."); }} />
      </ScrollView>
      {block?.kind === "para" ? (
        <View style={st.boxWrap}>
          <Text style={[st.box, st.mirror]} accessibilityElementsHidden importantForAccessibility="no" onLayout={(e) => setBoxHeight(Math.max(48, Math.ceil(e.nativeEvent.layout.height)))}>{`${text}\u200b`}</Text>
          <Text style={st.boxLabel}>{range ? `Paragraphs ${range[0] + 1} to ${range[1] + 1} are chosen` : `Paragraph ${cur + 1}: type here; Enter starts a new paragraph`}</Text>
          <TextInput ref={box} value={text} editable={!locked} selectionColor={colors.primary} multiline scrollEnabled={false} autoCorrect={false} spellCheck={false} autoCapitalize="none" textAlignVertical="top"
            style={[st.box, { height: boxHeight }]} accessibilityLabel="The paragraph being typed" testID="word-input"
            onChangeText={typed} selection={placed}
            onSelectionChange={(e) => { setPicked(e.nativeEvent.selection); if (placed) setPlaced(undefined); }}
            // Backspace with the cursor before the first character joins this paragraph to the one above, as in the page of a desktop program.
            onKeyPress={(e) => {
              if (locked || e.nativeEvent.key !== "Backspace" || chosen.start !== 0 || chosen.end !== 0) return;
              const r = joinBack(doc, cur);
              if (r) { onChange(r.doc); go(r.sel.from.block, r.sel.from.offset); }
            }} />
        </View>
      ) : <Text style={st.boxLabel}>Type in the table’s cells. Tap a paragraph to go back to the text.</Text>}
      <View style={pg.desk}>
        <View style={pg.page} accessibilityLabel="The document" testID="word-page-view">
          <Blocks doc={doc} scale={PT} mark={shown} chosen={range ?? undefined} current={block?.kind === "para" ? cur : undefined} onPara={tapPara}
            onCell={locked ? undefined : (b, r, c, v, focus) => { if (focus) { setAt(b); setUpTo(null); } else onChange(setTableCell(doc, b, r, c, v)); }} />
        </View>
      </View>
      <View style={st.status}>
        <Text style={st.statusText}>{`${wordCount(doc)} words`}</Text>
        <Text style={st.statusText}>{`${doc.page.orientation === "portrait" ? "Portrait" : "Landscape"}, ${marginCm[doc.page.margins].says.split(":")[0]?.toLowerCase()} margins`}</Text>
        <Text style={st.statusText} testID="word-saved">{doc.saved ? `${doc.dirty ? "Changed since it was saved" : "Saved"}: ${doc.saved.folder}\\${fileName(doc.saved)}` : "Not saved yet"}</Text>
        {doc.printed ? <Text style={st.statusText}>{`Printed: ${doc.printed.copies} ${doc.printed.copies === 1 ? "copy" : "copies"}`}</Text> : null}
      </View>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite" testID="word-said">{said}</Text> : null}

      {open === "font" ? (
        <LabDialog title="Font" confirmLabel="Close" onCancel={() => setOpen(null)} onConfirm={() => setOpen(null)}>
          <DialogChoice label="Font" value={fmt.font ?? ("" as FontId)} testID="font" options={(Object.keys(fonts) as FontId[]).map((f) => [f, fonts[f].name] as const)}
            onChange={(f) => { run((s) => format(doc, s, { font: f })); setOpen(null); }} />
        </LabDialog>
      ) : null}
      {open === "size" ? (
        <LabDialog title="Font size" description="Size is measured in points: 12 is ordinary reading size; headings are larger." confirmLabel="Close" onCancel={() => setOpen(null)} onConfirm={() => setOpen(null)}>
          <DialogChoice label="Size" value={String(fmt.size ?? "")} testID="size" options={sizes.map((n) => [String(n), String(n)] as const)}
            onChange={(n) => { run((s) => format(doc, s, { size: Number(n) })); setOpen(null); }} />
        </LabDialog>
      ) : null}
      {open === "spacing" ? (
        <LabDialog title="Line spacing" confirmLabel="Close" onCancel={() => setOpen(null)} onConfirm={() => setOpen(null)}>
          <DialogChoice label="Spacing" value={String(p?.spacing ?? 1)} testID="spacing" options={[["1", "Single"], ["1.5", "1.5 lines"], ["2", "Double"]]}
            onChange={(n) => { run((s) => setParas(doc, s, { spacing: Number(n) as Spacing })); setOpen(null); }} />
        </LabDialog>
      ) : null}
      {open === "save" ? <SaveAs doc={doc} onCancel={() => setOpen(null)} onSaved={(d) => { onChange(d); setOpen(null); setSaid(`Saved as ${fileName(d.saved as NonNullable<Doc["saved"]>)} in ${d.saved?.folder}.`); }} /> : null}
      {open === "page" ? <PageDialog page={doc.page} onCancel={() => setOpen(null)} onDone={(patch) => { onChange(setPage(doc, patch)); setOpen(null); }} /> : null}
      {open === "header" ? <HeaderDialog page={doc.page} onCancel={() => setOpen(null)} onDone={(patch) => { onChange(setPage(doc, patch)); setOpen(null); }} /> : null}
      {open === "table" ? (
        <TableDialog onCancel={() => setOpen(null)} onDone={(rows, cols) => {
          // In an empty paragraph the table takes its place, and the paragraph follows it.
          const after = block?.kind === "para" && block.runs.length === 0 ? cur - 1 : cur;
          const next = insertTable(doc, after, rows, cols);
          if (typeof next === "string") return next;
          onChange(next);
          setAt(after + 1);
          setUpTo(null);
          setOpen(null);
          return null;
        }} />
      ) : null}
      {open === "preview" ? <Preview doc={doc} locked={locked} onCancel={() => setOpen(null)} onPrint={(copies) => {
        const next = print(doc, copies);
        if (typeof next === "string") return next;
        onChange(next);
        setOpen(null);
        setSaid(`${copies} ${copies === 1 ? "copy" : "copies"} sent to the printer.`);
        return null;
      }} /> : null}
    </View>
  );
}

function Tool({ icon, label, glyph, says, onPress, disabled, on, testID }: {
  icon?: IconName; label?: string; glyph?: ReactNode; says?: string; onPress: () => void; disabled?: boolean; on?: boolean; testID: string;
}) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} testID={testID} accessibilityRole="button" accessibilityLabel={says ?? label} accessibilityState={{ disabled: !!disabled, selected: !!on }}
      style={({ pressed }) => [st.tool, glyph ? st.toolGlyph : null, on && st.toolOn, disabled && { opacity: 0.5 }, pressed && { backgroundColor: colors.primarySoft }]}>
      {icon ? <Icon name={icon} size={17} color={colors.text} /> : null}
      {glyph}
      {label ? <Text style={[st.toolText, on && { color: colors.primary }]}>{label}</Text> : null}
    </Pressable>
  );
}

// The picture on an alignment button: four lines of text set that way (and, for bullets, their dots).
function Lines({ align, dots }: { align: Align; dots?: boolean }) {
  const colors = useColors();
  const widths = align === "justify" ? [18, 18, 18, 18] : [18, 11, 15, 8];
  return (
    <View style={{ width: dots ? 22 : 18, gap: 2.5, alignItems: align === "centre" ? "center" : align === "right" ? "flex-end" : "flex-start" }}>
      {(dots ? widths.slice(0, 3) : widths).map((w, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
          {dots ? <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.text }} /> : null}
          <View style={{ width: dots ? 15 : w, height: 2, borderRadius: 1, backgroundColor: colors.text }} />
        </View>
      ))}
    </View>
  );
}

function SaveAs({ doc, onSaved, onCancel }: { doc: Doc; onSaved: (d: Doc) => void; onCancel: () => void }) {
  const [name, setName] = useState(doc.saved?.name ?? "");
  const [folder, setFolder] = useState<Folder>(doc.saved?.folder ?? "Documents");
  const [type, setType] = useState<FileType>(doc.saved?.type ?? "docx");
  const [fault, setFault] = useState("");
  return (
    <LabDialog title="Save as" description="A file needs a name, a folder to be kept in, and a type." confirmLabel="Save" onCancel={onCancel} testID="save-dialog"
      onConfirm={() => { const r = saveAs(doc, name, folder, type); if (typeof r === "string") setFault(r); else onSaved(r); }}>
      <DialogChoice label="Save in" value={folder} onChange={setFolder} testID="save-folder" options={folders.map((f) => [f, f] as const)} />
      <DialogField label="File name" error={fault || undefined} value={name} onChangeText={(v) => { setName(v); setFault(""); }} testID="save-name" />
      <DialogChoice label="Save as type" value={type} onChange={setType} testID="save-type" options={(Object.keys(fileTypes) as FileType[]).map((x) => [x, fileTypes[x]] as const)} />
    </LabDialog>
  );
}

function PageDialog({ page, onDone, onCancel }: { page: PageSetup; onDone: (p: Partial<PageSetup>) => void; onCancel: () => void }) {
  const [orientation, setOrientation] = useState(page.orientation);
  const [margins, setMargins] = useState<Margins>(page.margins);
  return (
    <LabDialog title="Page setup" description="The paper is A4. Portrait is the tall way, landscape the wide way." confirmLabel="OK" onCancel={onCancel} onConfirm={() => onDone({ orientation, margins })} testID="page-dialog">
      <DialogChoice label="Orientation" value={orientation} onChange={setOrientation} testID="page-orientation" options={[["portrait", "Portrait"], ["landscape", "Landscape"]]} />
      <DialogChoice label="Margins" value={margins} onChange={setMargins} testID="page-margins" options={(Object.keys(marginCm) as Margins[]).map((m) => [m, marginCm[m].says] as const)} />
    </LabDialog>
  );
}

function HeaderDialog({ page, onDone, onCancel }: { page: PageSetup; onDone: (p: Partial<PageSetup>) => void; onCancel: () => void }) {
  const [header, setHeader] = useState(page.header);
  const [footer, setFooter] = useState(page.footer);
  const [numbers, setNumbers] = useState(page.numbers);
  return (
    <LabDialog title="Header and footer" description="The header is printed at the top of every page, the footer at the bottom." confirmLabel="OK" onCancel={onCancel} testID="header-dialog"
      onConfirm={() => onDone({ header: header.trim(), footer: footer.trim(), numbers })}>
      <DialogField label="Header" value={header} onChangeText={setHeader} testID="header-text" />
      <DialogField label="Footer" value={footer} onChangeText={setFooter} testID="footer-text" />
      <DialogChoice label="Page numbers" value={numbers} onChange={setNumbers} testID="page-numbers" options={[["none", "None"], ["top", "Top of the page"], ["bottom", "Bottom of the page"]]} />
    </LabDialog>
  );
}

function TableDialog({ onDone, onCancel }: { onDone: (rows: number, cols: number) => string | null; onCancel: () => void }) {
  const [cols, setCols] = useState("3");
  const [rows, setRows] = useState("2");
  const [fault, setFault] = useState("");
  return (
    <LabDialog title="Insert a table" description="A column runs down; a row runs across. The table goes in after the paragraph you are in." confirmLabel="Insert" onCancel={onCancel} testID="table-dialog"
      onConfirm={() => setFault(onDone(Number(rows), Number(cols)) ?? "")}>
      <DialogField label={`Number of columns (1 to ${MAX_COLS})`} keyboardType="number-pad" value={cols} onChangeText={setCols} testID="table-cols" />
      <DialogField label={`Number of rows (1 to ${MAX_ROWS})`} error={fault || undefined} keyboardType="number-pad" value={rows} onChangeText={setRows} testID="table-rows" />
    </LabDialog>
  );
}

// The width of A4 paper in the points text is set in (21 cm), and the paper's width in Print preview.
const A4_PT = 595;
const PAPER = 310;

/** The page as it will print: the paper's shape, its margins, the header,
 * the footer and the page number, in miniature. */
export function Paper({ doc }: { doc: Doc }) {
  const m = marginCm[doc.page.margins];
  const [w, h] = doc.page.orientation === "portrait" ? [21, 29.7] : [29.7, 21];
  const cm = PAPER / w;
  // Text on the paper is as much smaller as the paper is than the real sheet.
  const scale = PAPER / (A4_PT * (w / 21));
  const edge: TextStyle = { fontSize: 10 * scale * 1.2, color: "#4a5560" };
  return (
    <View style={{ alignItems: "center" }}>
      <View style={[pg.paper, { width: PAPER, height: h * cm }]} accessibilityLabel={`The page as it will print: A4 ${doc.page.orientation}, ${m.says.toLowerCase()}`} testID="paper">
        <View style={[pg.paperEdge, { height: m.tb * cm, paddingHorizontal: m.lr * cm, alignItems: "flex-end" }]}>
          <Text style={edge} testID="paper-header">{doc.page.header}</Text>{doc.page.numbers === "top" ? <Text style={edge}>1</Text> : null}
        </View>
        <View style={{ flex: 1, paddingHorizontal: m.lr * cm, overflow: "hidden" }}><Blocks doc={doc} scale={scale} /></View>
        <View style={[pg.paperEdge, { height: m.tb * cm, paddingHorizontal: m.lr * cm, alignItems: "flex-start" }]}>
          <Text style={edge} testID="paper-footer">{doc.page.footer}</Text>{doc.page.numbers === "bottom" ? <Text style={edge} testID="paper-number">1</Text> : null}
        </View>
      </View>
    </View>
  );
}

function Preview({ doc, locked, onPrint, onCancel }: { doc: Doc; locked?: boolean; onPrint: (copies: number) => string | null; onCancel: () => void }) {
  const [copies, setCopies] = useState("1");
  const [fault, setFault] = useState("");
  return (
    <LabDialog title="Print preview" description="This is the page as the printer will make it. Check it here before using paper." confirmLabel={locked ? "Close" : "Print"} onCancel={onCancel} testID="preview-dialog"
      onConfirm={locked ? onCancel : () => setFault(onPrint(Number(copies)) ?? "")}>
      <Paper doc={doc} />
      {locked ? null : <DialogField label="Number of copies" error={fault || undefined} keyboardType="number-pad" value={copies} onChangeText={setCopies} testID="print-copies" />}
    </LabDialog>
  );
}

// The phone's own controls round the program (its title, toolbars, the box
// typed in, its status line) follow the theme.
const useSt = makeStyles((colors) => ({
  app: { gap: 8 },
  title: { flexDirection: "row", alignItems: "center", gap: 6 },
  titleText: { color: colors.muted, fontSize: 13.5, fontWeight: "600", flex: 1 },
  tools: { gap: 6, paddingVertical: 2, alignItems: "center" },
  tool: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 40, minWidth: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolGlyph: { paddingHorizontal: 0, width: 42, borderRadius: 10 },
  toolOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  toolText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  glyph: { color: colors.text, fontSize: 17 },
  boxWrap: { gap: 4 },
  boxLabel: { color: colors.subtle, fontSize: 12.5, lineHeight: 17 },
  box: { borderWidth: 1.5, borderColor: colors.primary, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, lineHeight: 22, color: colors.text, backgroundColor: colors.input },
  mirror: { position: "absolute", left: 0, right: 0, opacity: 0, minHeight: 0, borderColor: "transparent" },
  status: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 2 },
  statusText: { color: colors.subtle, fontSize: 12.5 },
  said: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));

// The desk and the page are the pretend word processor's document: a white
// sheet with dark text, as a real word processor shows it in both schemes
// (its literals are that program's own light greys and selection blues).
const page = palettes.light;
const pg = StyleSheet.create({
  desk: { backgroundColor: "#dfe5e9", borderRadius: 10, padding: 8 },
  page: { backgroundColor: "#ffffff", borderRadius: 2, paddingHorizontal: 14, paddingVertical: 16, borderWidth: 1, borderColor: "#c9d2d8", gap: 2 },
  para: { paddingVertical: 3, paddingRight: 2 },
  // A paragraph is a finger's target, so it has a finger's height even when it is one short line.
  paraTap: { minHeight: 32, justifyContent: "center", borderLeftWidth: 3, borderLeftColor: "transparent", marginLeft: -8, paddingHorizontal: 5 },
  paraOn: { borderLeftColor: page.primary },
  paraChosen: { backgroundColor: "#dcebf9" },
  selected: { backgroundColor: "#b9d7f5" },
  word: { backgroundColor: "#eef3f7" },
  table: { borderTopWidth: 1, borderLeftWidth: 1, borderColor: "#7c8a94", marginVertical: 6 },
  tableRow: { flexDirection: "row" },
  tableCell: { flex: 1, borderRightWidth: 1, borderBottomWidth: 1, borderColor: "#7c8a94" },
  paper: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#aab4bb", elevation: 3 },
  paperEdge: { flexDirection: "row", justifyContent: "space-between" },
});
