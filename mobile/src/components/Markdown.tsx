// Markdown drawn natively: the tree lib/math/markdown.ts reads (the website's
// parser, GitHub-flavoured, maths in dollars) as React Native views, so a
// tutor answer, a question, a forum post or a help article shows its
// headings, lists, tables, quotes, code and maths on the phone as on the
// site, offline and without a web view.
//
// Wrapping and maths are as MathText always drew them: a paragraph without
// maths is one <Text> (bold, italic, struck-through, code and links nested in
// it), so it wraps as text does; a paragraph with maths is a wrapping row of
// words and formulas, each formula on the words' baseline.
//
// A table is always drawn as a table, fitted to the width it is given:
// when each column has room for its longest word, the columns fill that
// width, shared by how much each holds (a short "Option" column beside a
// long "Why it's wrong"); otherwise (a table of values, x | -2.0 | ... | 2.0)
// each column takes the width its cells need and the table scrolls
// sideways inside its own box, as a lesson's tables do, never widening the
// page or the chat bubble. While it scrolls, its first column (the row
// names: x, y) stays where it is, unless it is too wide to spare the room.
//
// Selection (`selectable`, components/ReadingText.tsx): a paragraph, a
// heading, a list item's words and a code block are each one block a
// learner may select part of. On the phones a paragraph with maths in it
// is one block too, its formulas drawn in its lines by the native text
// view (Selectable): selected across them, copied with each formula as
// text, read by VoiceOver and TalkBack. Tables, pictures and display maths
// stay as they are. Text that is not reading text (a label, an option row)
// and the web build keep the row of words and drawn formulas (Flow). Under
// an exam being sat (NoTextSelection) nothing is selectable, code included.
//
// Fast on long text: the text is parsed once per change, and each top-level
// block is drawn again only when its own source changes, so a streamed
// answer redraws its last paragraph, not all of it. Formulas are cached by
// lib/math/tex.ts.
import { memo, useMemo, useState, type ReactNode } from "react";
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Image } from "expo-image";

import { currentOrigin, headersFor, urlOf } from "@/api/client";
import { DisplayFormula, Formula } from "@/components/Formula";
import { Icon } from "@/components/Icon";
import { NATIVE_TEXT, ReadingParagraph, ReadingText, runStyle, useSelectable } from "@/components/ReadingText";
import { useBrand, type Brand } from "@/lib/brand";
import { openLink } from "@/lib/links";
import { formulaRun } from "@/lib/math/formulaRun";
import { parseMarkdown, runsText, type Align, type MdBlock, type MdInline } from "@/lib/math/markdown";
import { makeStyles, useColors, type Palette } from "@/lib/theme";

import type { RichRun } from "../../modules/rich-text";

/** Which picture addresses are fetched: the address to fetch, or null to
 * show the picture's description instead. */
export type PictureRule = (src: string) => string | null;

/** Pictures from danitex's own API (this address's, with the sign-in) or
 * written into the text itself; an address anywhere else is never fetched,
 * so a text cannot make the phone call out to a stranger's server. */
export const ownPictures: PictureRule = (src) => {
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src)) return src;
  if (src.startsWith("/api/")) return urlOf(src);
  const origin = currentOrigin();
  return origin && src.startsWith(`${origin}/api/`) ? src : null;
};

type Props = {
  text: string;
  /** The words' style: size and colour carry to the maths. */
  style: TextStyle;
  /** Space between blocks, in points. */
  gap?: number;
  /** Keep single line breaks (a chat message, the default) or read them as
   * spaces (a lesson's paragraphs). */
  breaks?: boolean;
  pictures?: PictureRule;
  /** A link's colour: the brand's by default; the words' own on a bubble
   * drawn in the brand's colour (the learner's own messages). */
  linkColour?: string;
  containerStyle?: StyleProp<ViewStyle>;
  testID?: string;
  /** Reading text: each block of words may be selected in part (lesson,
   * explanation, tutor answer, message). Off for labels and option rows. */
  selectable?: boolean;
  /** In a box that shrinks to its words (a chat bubble): each block of
   * reading text takes its words' width (ReadingText's `fit`). */
  fit?: boolean;
};

/** What every block of one text is drawn with; one object while the text's
 * style and the scheme stand, so unchanged blocks are skipped (and every
 * block is drawn again when the phone turns dark or light). */
type Ctx = { style: TextStyle; size: number; colour: string; gap: number; brand: Brand; link: string; pictures: PictureRule; c: Palette; st: Styles;
  /** The words' `selectable` (useSelectable): true, false under an exam, else unset. */
  sel: boolean | undefined;
  fit: boolean };

export function Markdown({ text, style, gap = 8, breaks = true, pictures = ownPictures, linkColour, containerStyle, testID, selectable, fit = false }: Props) {
  const brand = useBrand();
  const sel = useSelectable(selectable);
  const c = useColors();
  const st = useSt();
  const tops = useMemo(() => parseMarkdown(text, { breaks }), [text, breaks]);
  const ctx = useMemo<Ctx>(() => ({ style, size: style.fontSize ?? 16, colour: String(style.color ?? c.text), gap, brand,
    link: linkColour ?? brand.primary, pictures, c, st, sel, fit }), [style, gap, brand, linkColour, pictures, c, st, sel, fit]);
  return (
    <View style={[{ gap }, containerStyle]} testID={testID}>
      {tops.map((t, i) => <Top key={i} src={t.src} block={t.block} ctx={ctx} />)}
    </View>
  );
}

/** A top-level block, drawn again only when its source or the style does. */
const Top = memo(function Top({ block, ctx }: { src: string; block: MdBlock; ctx: Ctx }) {
  return <BlockView b={block} ctx={ctx} depth={0} />;
}, (a, b) => a.src !== "" && a.src === b.src && a.ctx === b.ctx);

const HEADING_SCALE = [1.45, 1.3, 1.17, 1.07, 1, 0.94];
const BULLETS = ["•", "◦", "▪"];

function BlockView({ b, ctx, depth }: { b: MdBlock; ctx: Ctx; depth: number }): ReactNode {
  switch (b.t) {
    case "para":
      return <Inlines parts={b.parts} style={ctx.style} ctx={ctx} />;
    case "heading": {
      const fontSize = ctx.size * HEADING_SCALE[Math.min(5, Math.max(0, b.level - 1))];
      const h: TextStyle = { ...ctx.style, fontSize, lineHeight: Math.round(fontSize * 1.3), fontWeight: "800",
        ...(b.level >= 6 ? { color: ctx.c.muted } : {}) };
      // The heading role on the words themselves (Inlines' `header`): on a
      // phone they are a native text view, which VoiceOver reads as its own
      // element, so a role on a View round it was never heard.
      return <Inlines parts={b.parts} style={h} ctx={ctx} header />;
    }
    case "list":
      return (
        <View style={{ gap: b.tight ? 4 : ctx.gap }}>
          {b.items.map((item, k) => (
            <View key={k} style={ctx.st.item}>
              {item.checked !== undefined ? (
                <View style={[ctx.st.box, item.checked && { backgroundColor: ctx.brand.primary, borderColor: ctx.brand.primary },
                  { marginTop: Math.max(0, ((ctx.style.lineHeight ?? ctx.size * 1.4) - 18) / 2) }]}
                  accessible accessibilityLabel={item.checked ? "Done" : "Not done"}>
                  {item.checked ? <Icon name="check" size={13} color={ctx.brand.onPrimary} /> : null}
                </View>
              ) : (
                <Text style={[ctx.style, ctx.st.marker, b.ordered && { minWidth: 22 }]}>
                  {b.ordered ? `${b.start + k}.` : BULLETS[depth % BULLETS.length]}
                </Text>
              )}
              <View style={{ flex: 1, gap: b.tight ? 4 : ctx.gap }}>
                {item.blocks.map((c, j) => <BlockView key={j} b={c} ctx={ctx} depth={c.t === "list" ? depth + 1 : depth} />)}
              </View>
            </View>
          ))}
        </View>
      );
    case "quote":
      return (
        <View style={[ctx.st.quote, { borderLeftColor: ctx.brand.primary, backgroundColor: ctx.brand.soft, gap: ctx.gap }]}>
          {b.blocks.map((c, j) => <BlockView key={j} b={c} ctx={ctx} depth={depth} />)}
        </View>
      );
    case "code":
      return (
        <ScrollView horizontal style={ctx.st.codeBlock} contentContainerStyle={{ padding: 10 }}>
          {/* Code was always selectable (copied into the computer labs);
              never under an exam. */}
          <ReadingText style={[ctx.st.codeText, { fontSize: Math.round(ctx.size * 0.85) }]} selectable={ctx.sel !== false} fit>{b.s}</ReadingText>
        </ScrollView>
      );
    case "rule":
      return <View style={ctx.st.rule} accessibilityRole="none" />;
    case "math":
      return <DisplayMaths tex={b.tex} ctx={ctx} />;
    case "table":
      // A table's cells are not selectable: tables stay as they are drawn
      // (under an exam they stay refused, as everything is).
      return <TableView head={b.head} rows={b.rows} align={b.align} ctx={ctx.sel ? { ...ctx, sel: undefined } : ctx} />;
  }
}

function DisplayMaths({ tex, ctx, size }: { tex: string; ctx: Ctx; size?: number }) {
  return <DisplayFormula tex={tex} size={size ?? ctx.size} colour={ctx.colour} />;
}

function pieceStyle(p: MdInline, ctx: Ctx): TextStyle | undefined {
  const link = ctx.link;
  if (p.t === "code") return { ...ctx.st.code, ...(p.href ? { color: link } : {}) };
  if (p.t !== "text") return undefined;
  const s: TextStyle = {};
  if (p.bold) s.fontWeight = "700";
  if (p.italic) s.fontStyle = "italic";
  // A link in the brand's colour, underlined, so it reads as tappable.
  if (p.href) s.color = link;
  const underline = p.href || p.underline;
  if (underline || p.strike) s.textDecorationLine = underline && p.strike ? "underline line-through" : underline ? "underline" : "line-through";
  return s;
}

/** A link's words open it (lib/links: a danitex page the app has opens that
 * screen; anything else the browser sheet). */
function tapProps(p: MdInline) {
  const href = p.t === "text" || p.t === "code" ? p.href : undefined;
  return href ? { onPress: () => openLink(href), accessibilityRole: "link" as const, suppressHighlighting: false } : {};
}

/** A paragraph's runs: one <Text> when it is only words, otherwise lines of
 * words and formulas with display maths and pictures between them. */
function Inlines({ parts, style, ctx, header = false }: { parts: MdInline[]; style: TextStyle; ctx: Ctx; header?: boolean }) {
  // A heading's role: on the block of words (ReadingText: React Native's
  // Text, or the native text view's own trait), or on the column of rows
  // when its words are cut into rows round display maths or a picture.
  const role = header ? ("header" as const) : undefined;
  if (!parts.some((p) => p.t === "math" || p.t === "display" || p.t === "image")) {
    // One block of words: selectable when the text is (ReadingText), its
    // runs nested in it so they select and wrap with the words.
    return (
      <ReadingText style={style} selectable={ctx.sel} fit={ctx.fit} accessibilityRole={role}>
        {parts.map((p, i) => (p.t === "break" ? "\n"
          : <ReadingText key={i} style={pieceStyle(p, ctx)} {...tapProps(p)}>{p.t === "text" || p.t === "code" ? p.s : ""}</ReadingText>))}
      </ReadingText>
    );
  }
  // Reading text on a phone: the words and formulas between display maths
  // and pictures are one selectable paragraph each, line breaks and all.
  if (NATIVE_TEXT && ctx.sel !== undefined) return <SelectableInlines parts={parts} style={style} ctx={ctx} header={header} />;
  // Cut into lines at each break, with display maths and pictures as lines
  // of their own.
  const rows: ({ k: "line"; parts: MdInline[] } | { k: "display"; tex: string } | { k: "image"; src: string; alt: string })[] = [];
  let line: MdInline[] = [];
  const end = () => { if (line.length) rows.push({ k: "line", parts: line }); line = []; };
  for (const p of parts) {
    if (p.t === "break") end();
    else if (p.t === "display") { end(); rows.push({ k: "display", tex: p.tex }); }
    else if (p.t === "image") { end(); rows.push({ k: "image", src: p.src, alt: p.alt }); }
    else line.push(p);
  }
  end();
  return (
    <View style={{ gap: 2 }} accessibilityRole={role}>
      {rows.map((r, i) => r.k === "display" ? <DisplayMaths key={i} tex={r.tex} ctx={ctx} size={style.fontSize} />
        : r.k === "image" ? <Picture key={i} src={r.src} alt={r.alt} ctx={ctx} />
          : <Flow key={i} parts={r.parts} style={style} ctx={ctx} />)}
    </View>
  );
}

/** A paragraph's runs for the native text view: words in their styles,
 * links by their address, formulas as pictures (lib/math/formulaRun.ts),
 * line breaks as line breaks. Display maths and pictures are not runs: the
 * caller draws them between paragraphs. */
export function mdRuns(parts: readonly MdInline[], style: TextStyle, ctx: Pick<Ctx, "size" | "link" | "st">): RichRun[] {
  const size = style.fontSize ?? ctx.size;
  const out: RichRun[] = [];
  for (const p of parts) {
    if (p.t === "math") out.push(formulaRun(p.tex, size, ctx.st.code));
    else if (p.t === "break") out.push({ text: "\n" });
    else if ((p.t === "text" || p.t === "code") && p.s) {
      out.push({ text: p.s, ...runStyle(pieceStyle(p, ctx as Ctx)), ...(p.href ? { link: p.href } : {}) });
    }
  }
  return out;
}

/** A paragraph with formulas as selectable paragraphs (ReadingParagraph),
 * cut only where display maths or a picture stands on a line of its own. */
function SelectableInlines({ parts, style, ctx, header }: { parts: MdInline[]; style: TextStyle; ctx: Ctx; header: boolean }) {
  const rows = useMemo(() => {
    const out: ({ k: "text"; runs: RichRun[] } | { k: "display"; tex: string } | { k: "image"; src: string; alt: string })[] = [];
    let line: MdInline[] = [];
    const end = () => {
      // A break where display maths or a picture follows is that row's own.
      while (line.length && line[line.length - 1].t === "break") line.pop();
      while (line.length && line[0].t === "break") line.shift();
      if (line.length) out.push({ k: "text", runs: mdRuns(line, style, ctx) });
      line = [];
    };
    for (const p of parts) {
      if (p.t === "display") { end(); out.push({ k: "display", tex: p.tex }); }
      else if (p.t === "image") { end(); out.push({ k: "image", src: p.src, alt: p.alt }); }
      else line.push(p);
    }
    end();
    return out;
  }, [parts, style, ctx]);
  const rowsOnly = rows.length === 1 && rows[0].k === "text";
  const drawn = rows.map((r, i) => r.k === "display" ? <DisplayMaths key={i} tex={r.tex} ctx={ctx} size={style.fontSize} />
    : r.k === "image" ? <Picture key={i} src={r.src} alt={r.alt} ctx={ctx} />
      : <ReadingParagraph key={i} runs={r.runs} style={style} selectable={ctx.sel === true} header={header} onLink={openLink} fit={ctx.fit} />);
  return rowsOnly ? drawn[0] : <View style={{ gap: 2 }}>{drawn}</View>;
}

/** One line of words and formulas, wrapping between words. */
function Flow({ parts, style, ctx }: { parts: MdInline[]; style: TextStyle; ctx: Ctx }) {
  const size = style.fontSize ?? ctx.size;
  const colour = String(style.color ?? ctx.colour);
  if (!parts.some((p) => p.t === "math")) {
    return (
      <ReadingText style={style} selectable={ctx.sel}>
        {parts.map((p, i) => <ReadingText key={i} style={pieceStyle(p, ctx)} {...tapProps(p)}>{p.t === "text" || p.t === "code" ? p.s : ""}</ReadingText>)}
      </ReadingText>
    );
  }
  // Each word is its own <Text> (with the space after it) so a line breaks
  // between words as text would. Not selectable: a word on its own is all a
  // hold could choose, and the formulas stay exactly as they are drawn. Every word gets the same line height; the
  // row lines words and formulas up on their baseline.
  const lineHeight = style.lineHeight ?? Math.round(size * 1.4);
  const lineStyle: TextStyle = { ...style, lineHeight };
  // Pieces with no space between them (a formula and the full stop after
  // it) are kept together in one unbreakable unit, so a line never breaks
  // between "x²" and its "." as text never would.
  const units: ReactNode[][] = [[]];
  let n = 0;
  parts.forEach((p, i) => {
    if (p.t === "math") {
      units[units.length - 1].push(<Formula key={`m${i}`} tex={p.tex} size={size} colour={colour} />);
      return;
    }
    if (p.t !== "text" && p.t !== "code") return;
    for (const w of p.s.split(/(\s+)/).filter((x) => x !== "")) {
      if (/^\s+$/.test(w)) {
        // The space ends the unit before it, so a broken line ends with the
        // space rather than the next one starting with it.
        units[units.length - 1].push(<Text key={`s${n++}`} style={lineStyle}> </Text>);
        units.push([]);
        continue;
      }
      units[units.length - 1].push(<Text key={`w${n++}`} style={[lineStyle, pieceStyle(p, ctx)]} {...tapProps(p)}>{w}</Text>);
    }
  });
  const items = units.filter((u) => u.length).map((u, i) => (u.length === 1 ? u[0] : <View key={`u${i}`} style={ctx.st.unit}>{u}</View>));
  return <View style={ctx.st.flow}>{items}</View>;
}

/** A picture written in the text: fetched only when the rule allows it (our own
 * storage), at its own shape once it has loaded; otherwise its words. */
function Picture({ src, alt, ctx }: { src: string; alt: string; ctx: Ctx }) {
  const uri = ctx.pictures(src);
  const [ratio, setRatio] = useState(4 / 3);
  if (!uri) return <Text style={ctx.st.missing}>{`Picture: ${alt || "not shown"}`}</Text>;
  return (
    <Image source={{ uri, headers: headersFor(uri) }} style={[ctx.st.picture, { aspectRatio: ratio }]} contentFit="contain"
      accessibilityLabel={alt || "A picture"} onLoad={(e) => { if (e.source.width && e.source.height) setRatio(e.source.width / e.source.height); }} />
  );
}

/** About how wide one letter is, as a share of the font size (a bold
 * system font's average): enough to keep a word whole, not a measurement. */
const LETTER = 0.62;
/** A cell's padding, both sides. */
const CELL_PAD = 16;

/** The width each column needs so that its longest word is never broken
 * ("Suspicio-us" in a column that was too narrow), bounded so that one long
 * address does not claim the whole table. */
export function columnNeeds(head: readonly MdInline[][], rows: readonly MdInline[][][], fontSize: number): number[] {
  return head.map((h, j) => {
    // A line may break after a hyphen ("Chisel-|shaped"), so a hyphenated
    // word needs only its longer half.
    const words = [h, ...rows.map((r) => r[j] ?? [])].flatMap((c) => runsText(c).split(/\s+|(?<=-)/));
    const longest = Math.max(0, ...words.map((w) => w.length));
    return Math.min(200, Math.max(56, Math.ceil(longest * fontSize * LETTER) + CELL_PAD));
  });
}

/** Side by side when every column has the room its words need. */
export function tableFits(needs: readonly number[], width: number): boolean {
  return needs.reduce((a, b) => a + b, 0) <= width;
}

/** Widest a column grows to in a table that scrolls; a longer cell wraps. */
const WIDE_MAX = 240;

/** Each column's width in a table that scrolls sideways: its longest cell
 * on one line, so a value never wraps, at least what its longest word
 * needs and at most WIDE_MAX. */
export function columnWidths(head: readonly MdInline[][], rows: readonly MdInline[][][], fontSize: number): number[] {
  const needs = columnNeeds(head, rows, fontSize);
  return head.map((h, j) => {
    const longest = Math.max(0, ...[h, ...rows.map((r) => r[j] ?? [])].map((c) => runsText(c).trim().length));
    // columnNeeds is at most 200, under WIDE_MAX, so the word always fits.
    return Math.min(WIDE_MAX, Math.max(needs[j] ?? 0, Math.ceil(longest * fontSize * LETTER) + CELL_PAD));
  });
}

/** Whether a scrolling table keeps its first column in place: only when
 * there is more than one column and the first takes at most 40% of the box,
 * so the columns that scroll still have room to be read. */
export function pinsFirstColumn(widths: readonly number[], box: number): boolean {
  return widths.length > 1 && (widths[0] ?? 0) <= box * 0.4;
}

/** Each column's share of what is left over, by how much its longest cell
 * holds (bounded, so one long cell does not squeeze the rest). */
export function columnShares(head: readonly MdInline[][], rows: readonly MdInline[][][]): number[] {
  return head.map((h, j) => {
    const longest = Math.max(runsText(h).length, ...rows.map((r) => runsText(r[j] ?? []).length));
    return Math.min(28, Math.max(4, longest));
  });
}

function TableView({ head, rows, align, ctx }: { head: MdInline[][]; rows: MdInline[][][]; align: Align[]; ctx: Ctx }) {
  // Until the table has been laid out, guess from the screen (a chat
  // bubble is most of it), so the first frame is not empty.
  const screen = useWindowDimensions().width;
  const [width, setWidth] = useState<number | null>(null);
  const size = Math.max(13, ctx.size - 1);
  const shares = useMemo(() => columnShares(head, rows), [head, rows]);
  const needs = useMemo(() => columnNeeds(head, rows, size), [head, rows, size]);
  const cellStyle: TextStyle = { ...ctx.style, fontSize: size, lineHeight: Math.round(size * 1.4) };
  const headStyle: TextStyle = { ...cellStyle, fontWeight: "700" };
  const fits = tableFits(needs, width ?? screen * 0.8);
  const onLayout = (e: { nativeEvent: { layout: { width: number } } }) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  if (!fits) return <WideTable head={head} rows={rows} align={align} ctx={ctx} box={width ?? screen * 0.8} cellStyle={cellStyle} headStyle={headStyle} onLayout={onLayout} key={width ?? 0} />;
  // Each column at least the width its words need; what is left shared out.
  const st = ctx.st;
  const cell = (j: number) => [st.td, { flex: shares[j], minWidth: needs[j] }, align[j] === "right" ? st.right : align[j] === "center" ? st.center : null];
  return (
    <View style={st.table} onLayout={onLayout} testID="md-table">
      <View style={[st.tr, { backgroundColor: ctx.c.well }]}>
        {head.map((h, j) => <View key={j} style={cell(j)}><Inlines parts={h} style={headStyle} ctx={ctx} /></View>)}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={[st.tr, r === rows.length - 1 && { borderBottomWidth: 0 }]}>
          {head.map((_, j) => <View key={j} style={cell(j)}><Inlines parts={row[j] ?? []} style={cellStyle} ctx={ctx} /></View>)}
        </View>
      ))}
    </View>
  );
}

/** A table too wide for its box: each column at the width its cells need,
 * scrolled sideways inside the box. The first column, when pinned, is drawn
 * apart from the rest, so each row's two halves are measured and given the
 * taller one's height (a wrapped cell in either half keeps the rows level).
 * Keyed by the box's width by its caller, so a new width measures afresh. */
function WideTable({ head, rows, align, ctx, box, cellStyle, headStyle, onLayout }: {
  head: MdInline[][]; rows: MdInline[][][]; align: Align[]; ctx: Ctx; box: number;
  cellStyle: TextStyle; headStyle: TextStyle; onLayout: (e: { nativeEvent: { layout: { width: number } } }) => void;
}) {
  const st = ctx.st;
  const widths = useMemo(() => columnWidths(head, rows, cellStyle.fontSize ?? 15), [head, rows, cellStyle.fontSize]);
  const pinned = pinsFirstColumn(widths, box);
  // Each row's height in the pinned half and in the scrolled half; the
  // header is row 0. Only needed when the halves are drawn apart.
  const [left, setLeft] = useState<number[]>([]);
  const [right, setRight] = useState<number[]>([]);
  const measure = (set: typeof setLeft, r: number) => (e: { nativeEvent: { layout: { height: number } } }) => {
    const h = e.nativeEvent.layout.height;
    set((was) => {
      if (Math.abs((was[r] ?? 0) - h) < 0.5) return was; // unchanged: no new draw
      const next = [...was];
      next[r] = h;
      return next;
    });
  };
  const height = (r: number) => (pinned ? Math.max(left[r] ?? 0, right[r] ?? 0) || undefined : undefined);
  const cols = (from: number) => head.map((_, j) => j).slice(from);
  const cell = (j: number) => [st.td, { width: widths[j] }, align[j] === "right" ? st.right : align[j] === "center" ? st.center : null];
  // One half of the table: its rows over the columns given.
  const half = (name: string, js: number[], set: typeof setLeft | null) => (
    <View>
      {[head, ...rows].map((row, r) => (
        <View key={r} style={[st.tr, r === 0 && { backgroundColor: ctx.c.well }, r === rows.length && { borderBottomWidth: 0 }, { minHeight: height(r) }]}
          onLayout={set ? measure(set, r) : undefined} testID={`${name}-${r}`}>
          {js.map((j) => <View key={j} style={cell(j)}><Inlines parts={row[j] ?? []} style={r === 0 ? headStyle : cellStyle} ctx={ctx} /></View>)}
        </View>
      ))}
    </View>
  );
  return (
    <View style={[st.table, st.wide]} onLayout={onLayout} testID="md-table-wide">
      {pinned ? <View style={st.pinned} testID="md-table-pinned">{half("md-pinned-row", [0], setLeft)}</View> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator style={{ flex: 1 }} testID="md-table-scroll">
        {half("md-row", cols(pinned ? 1 : 0), pinned ? setRight : null)}
      </ScrollView>
    </View>
  );
}

const mono = Platform.select({ ios: "Menlo", default: "monospace" });

const useSt = makeStyles((colors) => ({
  item: { flexDirection: "row", gap: 8 },
  marker: { minWidth: 14 },
  box: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  quote: { borderLeftWidth: 3, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  codeBlock: { backgroundColor: colors.well, borderRadius: 10 },
  codeText: { fontFamily: mono, color: colors.text },
  code: { fontFamily: mono, backgroundColor: colors.well, color: colors.text, fontSize: 14 },
  rule: { height: StyleSheet.hairlineWidth * 2, backgroundColor: colors.borderStrong, marginVertical: 6 },
  // Each line of words and formulas sits on one baseline (Formula says
  // where a formula's is), as text and inline maths do on the website.
  flow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline" },
  unit: { flexDirection: "row", alignItems: "baseline" },
  // A picture stays on white paper in both schemes, as the website's
  // --paper: drawings and scans are made dark on white, and a transparent
  // one would lose its lines on the dark page.
  picture: { width: "100%", borderRadius: 10, backgroundColor: colors.paper },
  missing: { color: colors.muted, fontStyle: "italic" },
  table: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: "hidden", backgroundColor: colors.card },
  tr: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  td: { paddingHorizontal: 8, paddingVertical: 7 },
  right: { alignItems: "flex-end" },
  center: { alignItems: "center" },
  wide: { flexDirection: "row" },
  pinned: { borderRightWidth: 1, borderRightColor: colors.border },
}));

type Styles = ReturnType<typeof useSt>;
