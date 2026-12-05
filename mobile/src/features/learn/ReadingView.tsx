// A lesson's (reading's) text on the phone: what MathText draws (paragraphs,
// headings, lists, maths) plus what a lesson has beyond it, each drawn
// natively: tables (scrolling sideways when wider than the phone, maths in
// the cells), quotes (a lesson's "Sample" or "Remember" box), the lesson's
// own pictures (a tap opens one large), and code as written. The library's
// chapters are Markdown too and use the same reader, with `marks`: the
// reader's highlights, the sentence being read aloud and a selection,
// painted over the words and pressable (features/learn/marking.ts). A
// lesson passes onHeadingAt and learns where each heading is drawn, so its
// contents scroll to them.
//
// Without marks (a lesson, a help article) every paragraph, heading, list
// and quote may be selected in part with the phone's long press
// (components/ReadingText.tsx; the owner, 2026-12-04). The tables, pictures
// and formulas stay as they are. A chapter with marks keeps its own long
// press, which selects words to highlight.
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle,
} from "react-native";
import { Image } from "expo-image";

import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { ReadingText } from "@/components/ReadingText";
import { plainMath } from "@/features/shared/plainMath";
import { drawTex, EX_PER_EM } from "@/lib/math/tex";
import { useBrand } from "@/lib/brand";
import type { Marks } from "@/lib/math/marks";
import { makeStyles, useColors } from "@/lib/theme";
import type { DrawnStart } from "./marking";
import { atHeadings, readingKey, segments, type Segment } from "./reading";
import { ZoomView, type Zoomed } from "./ZoomView";

/** What is painted over the text: the stretches count in the whole
 * reading's drawn text, and `starts` says where each piece of it begins
 * (marking.ts, drawnReading). */
export type ReadingMarks = Omit<Marks, "base"> & { starts: readonly DrawnStart[] };

type Props = {
  body: string;
  /** The lesson's pictures: stored key → address (ReadingOut.images). */
  images?: Record<string, string>;
  /** Stored sizes, so a picture holds its place before it loads. */
  sizes?: Record<string, { width?: number; height?: number }>;
  /** Text size: 17 reads comfortably on a phone; the reader can enlarge it. */
  size?: number;
  /** Which picture keys may be shown: a lesson's own uploads by default; the
   * help centre passes its own rule (its articles' pictures/<name>). */
  trusted?: (key: string) => boolean;
  marks?: ReadingMarks;
  /** Where heading k (in headings() order) is drawn, down from the top of
   * the reading, as it is laid out. Not with marks: they count the pieces
   * as segments() gives them. */
  onHeadingAt?: (k: number, y: number) => void;
};

function ReadingViewInner({ body, images, sizes, size = 17, trusted = readingKey, marks, onHeadingAt }: Props) {
  const measured = !!onHeadingAt && !marks;
  // With headings measured, each heading starts a piece of its own, which
  // is laid out (and so measured) by itself; `heading` says which it is.
  const { parts, heading } = useMemo(() => {
    const base = segments(body);
    if (!measured) return { parts: base, heading: new Map<number, number>() };
    const split = atHeadings(base);
    return { parts: split.parts, heading: new Map(split.starts.map((at, k) => [at, k])) };
  }, [body, measured]);
  const [zoom, setZoom] = useState<Zoomed | null>(null);
  const colors = useColors();
  // One object while the size and scheme stand, so a paragraph whose marks
  // did not change is not drawn again (MathText).
  const text = useMemo(() => ({ fontSize: size, lineHeight: Math.round(size * 1.55), color: colors.text }), [size, colors.text]);
  return (
    <View style={{ gap: 14 }}>
      {parts.map((p, i) => {
        const piece = (
          <Piece key={i} p={p} text={text} images={images} sizes={sizes} trusted={trusted} onZoom={setZoom}
            marks={marks} start={marks ? marks.starts[i] ?? null : null} />
        );
        const k = heading.get(i);
        return k === undefined ? piece : <View key={i} onLayout={(e) => onHeadingAt?.(k, e.nativeEvent.layout.y)}>{piece}</View>;
      })}
      <ZoomView zoom={zoom} onClose={() => setZoom(null)} />
    </View>
  );
}

export const ReadingView = memo(ReadingViewInner);

function Piece({ p, text, images, sizes, trusted, onZoom, marks, start }: {
  p: Segment; trusted: (key: string) => boolean; text: { fontSize: number; lineHeight: number; color: string }; images?: Record<string, string>;
  sizes?: Props["sizes"]; onZoom: (z: Zoomed) => void; marks?: ReadingMarks; start: DrawnStart;
}) {
  const b = useBrand();
  const st = useSt();
  // The marks for the text that begins at an offset of the drawn reading.
  const at = (base: number | undefined): Marks | undefined => (marks && base !== undefined ? { ...marks, base } : undefined);
  const whole = typeof start === "number" ? at(start) : undefined;
  const cell = (row: number, col: number) => (Array.isArray(start) ? at(start[row]?.[col]) : undefined);
  switch (p.t) {
    case "text":
      // Links are drawn tappable by MathText (lib/links decides where they open).
      // A lesson's single line breaks are spaces, as on the website's lesson page.
      // Selectable unless the reader paints marks (whole) over it.
      return <MathText text={p.s} style={text} gap={12} marks={whole} breaks={false} selectable={!marks} />;
    case "quote":
      return (
        <View style={[st.quote, { borderLeftColor: b.primary, backgroundColor: b.soft }]}>
          <MathText text={p.s} style={{ ...text, fontSize: text.fontSize - 1 }} gap={8} marks={whole} breaks={false} selectable={!marks} />
        </View>
      );
    case "code":
      return (
        <ScrollView horizontal style={st.code} contentContainerStyle={{ padding: 12 }}>
          {/* A text view on the phones, so part of the code can be chosen;
              as wide as its longest line, which scrolls sideways (fit). */}
          <ReadingText style={st.codeText} selectable fit>{p.s}</ReadingText>
        </ScrollView>
      );
    case "picture": {
      // Only the lesson's own uploaded pictures; any other address is never
      // fetched (the website's rule), and a missing one says so.
      const uri = trusted(p.key) ? images?.[p.key] : undefined;
      if (!uri) return <Text style={st.missing} accessibilityLabel={p.alt || undefined}>Picture not available</Text>;
      const sz = sizes?.[p.key];
      const ratio = sz?.width && sz?.height ? sz.width / sz.height : 4 / 3;
      return (
        // The description is the screen reader's (accessibilityLabel); on
        // screen, as on the website, a picture has no caption unless the
        // lesson gives a short one of its own.
        <Pressable onPress={() => onZoom({ uri, alt: p.alt, caption: p.caption })} accessibilityRole="imagebutton" accessibilityLabel={`${p.alt || "A picture"}. Open large`}>
          <Image source={{ uri }} style={[st.picture, { aspectRatio: ratio }]} contentFit="contain" transition={150} accessible={false} />
          {p.caption ? <Text style={st.caption}>{p.caption}</Text> : null}
        </Pressable>
      );
    }
    case "table":
      return <LessonTable head={p.head} rows={p.rows} text={text} cell={cell} />;
  }
}

/** About how wide a letter is, as a share of the font size (a bold system
 * font's average, as Markdown.tsx's tables take it): enough to keep a word
 * whole, not a measurement. */
const LETTER = 0.62;
/** A cell's padding, both sides (st.td). */
const CELL_PAD = 24;
const COLUMN_LEAST = 72;
const COLUMN_MOST = 260;

/** Each lesson table column's widths: `need`, its longest word kept whole
 * and its widest formula (a fraction cannot wrap: drawn wider than its
 * column, it lay over the next column's words, Android cloud test
 * 2026-11-21), and `wide`, its longest cell on one line, from `need` up to
 * COLUMN_MOST, for a table that scrolls. `fontSize` is the cells' size as
 * drawn (the phone's text size included). Pure, for the tests. */
export function tableColumns(head: readonly string[], rows: readonly (readonly string[])[], fontSize: number): { need: number; wide: number }[] {
  return head.map((h, j) => {
    const cells = [h, ...rows.map((r) => r[j] ?? "")];
    // The words outside the maths; a line may break after a hyphen, so a
    // hyphenated word needs only its longer half.
    const words = cells.flatMap((c) => c.replace(MATHS, " ").split(/\s+|(?<=-)/));
    const longest = Math.max(0, ...words.map((w) => [...w].length));
    const formula = Math.max(0, ...cells.flatMap((c) => [...c.matchAll(MATHS)].map((m) => drawTex(m[1] ?? m[2] ?? "", false).width * fontSize * EX_PER_EM)));
    const need = Math.max(COLUMN_LEAST, Math.ceil(longest * fontSize * LETTER) + CELL_PAD, Math.ceil(formula) + CELL_PAD);
    const line = Math.max(0, ...cells.map((c) => [...plainMath(c).trim()].length));
    return { need, wide: Math.max(need, Math.min(COLUMN_MOST, Math.ceil(line * fontSize * LETTER) + CELL_PAD)) };
  });
}

/** Maths in a cell: $$…$$ or $…$. */
const MATHS = /\$\$([^$]+)\$\$|\$([^$]+)\$/g;

/** Side by side across the reading when every column has the room its
 * longest word needs; otherwise each column at its `wide` width, scrolling
 * sideways. Pure. */
export function tableFits(columns: readonly { need: number }[], width: number): boolean {
  return columns.reduce((sum, c) => sum + c.need, 0) <= width;
}

/** A lesson's table. Its words are never broken ("Characteristi/c" at 390
 * points): it fits the reading's width when its columns' longest words
 * allow, sharing what is left, and otherwise scrolls sideways with a cue
 * (WideRow). Maths in the cells is drawn as in the text. */
function LessonTable({ head, rows, text, cell }: {
  head: string[]; rows: string[][]; text: { fontSize: number; lineHeight: number; color: string };
  cell: (row: number, col: number) => Marks | undefined;
}) {
  const colors = useColors();
  const st = useSt();
  const { width: screen, fontScale } = useWindowDimensions();
  // Measured once laid out; until then the screen less the reading's margins.
  const [box, setBox] = useState<number | null>(null);
  const size = text.fontSize - 2;
  const columns = useMemo(() => tableColumns(head, rows, size * fontScale), [head, rows, size, fontScale]);
  const fits = tableFits(columns, (box ?? screen - 32) - 2);
  const width = (j: number) => (fits ? { flex: 1, minWidth: columns[j]!.need } : { width: columns[j]!.wide });
  const body = (
    <View style={fits ? undefined : { flexDirection: "column" }}>
      <View style={[st.tr, { backgroundColor: colors.well }]}>
        {head.map((c, j) => (
          <View key={j} style={[st.td, width(j)]}><MathText text={c} style={{ ...text, fontSize: size, fontWeight: "700" }} marks={cell(0, j)} /></View>
        ))}
      </View>
      {rows.map((row, r) => (
        <View key={r} style={[st.tr, r === rows.length - 1 && { borderBottomWidth: 0 }]}>
          {head.map((_, j) => (
            <View key={j} style={[st.td, width(j)]}><MathText text={row[j] ?? ""} style={{ ...text, fontSize: size }} marks={cell(r + 1, j)} /></View>
          ))}
        </View>
      ))}
    </View>
  );
  const measure = (e: LayoutChangeEvent) => { const w = Math.round(e.nativeEvent.layout.width); if (w !== box) setBox(w); };
  return fits
    ? <View style={st.tableWrap} onLayout={measure} testID="lesson-table">{body}</View>
    : <WideRow style={st.tableWrap} onLayout={measure} testID="lesson-table">{body}</WideRow>;
}

/** A row that scrolls sideways when what it holds is wider than it, and
 * then says so: the scroll bar stays (flashed once on iPhone, kept on
 * Android) and a shaded edge with an arrow sits at the side there is more
 * on, until the reader reaches the end. A row that fits shows nothing. */
function WideRow({ style, testID, onLayout, children }: { style?: StyleProp<ViewStyle>; testID?: string; onLayout?: (e: LayoutChangeEvent) => void; children: ReactNode }) {
  const colors = useColors();
  const scroller = useRef<ScrollView>(null);
  const [row, setRow] = useState(0);
  const [content, setContent] = useState(0);
  const [x, setX] = useState(0);
  const wide = row > 0 && content > row + 1;
  useEffect(() => { if (wide) scroller.current?.flashScrollIndicators(); }, [wide]);
  const more = wide && x < content - row - 2;
  return (
    <View style={style} onLayout={onLayout}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={wide} persistentScrollbar={wide} scrollEventThrottle={32}
        onLayout={(e) => setRow(e.nativeEvent.layout.width)} onContentSizeChange={(w) => setContent(w)}
        onScroll={(e) => setX(e.nativeEvent.contentOffset.x)} contentContainerStyle={{ minWidth: "100%" }}
        testID={wide ? `${testID}-wide` : testID}>
        {children}
      </ScrollView>
      {more ? (
        <View pointerEvents="none" style={[edge.more, { backgroundColor: colors.card, borderLeftColor: colors.border }]} testID="scrolls-more">
          <Icon name="right" size={16} color={colors.muted} />
        </View>
      ) : null}
    </View>
  );
}

const edge = StyleSheet.create({
  // Over the table's right edge, half see-through so the cut cell shows under it.
  more: { position: "absolute", right: 0, top: 0, bottom: 0, width: 26, opacity: 0.92, borderLeftWidth: StyleSheet.hairlineWidth,
    alignItems: "center", justifyContent: "center", borderTopRightRadius: 10, borderBottomRightRadius: 10 },
});

const useSt = makeStyles((colors) => ({
  quote: { borderLeftWidth: 4, borderRadius: 10, padding: 12 },
  code: { backgroundColor: colors.well, borderRadius: 10 },
  codeText: { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), fontSize: 14, color: colors.text },
  // A lesson's pictures are drawn for white paper (transparent diagrams with
  // dark lines), so they stay on paper in dark too, as on the website.
  picture: { width: "100%", borderRadius: 12, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.border },
  caption: { color: colors.muted, fontSize: 13.5, textAlign: "center", marginTop: 6 },
  missing: { color: colors.muted, fontStyle: "italic", padding: 12, backgroundColor: colors.well, borderRadius: 10 },
  tableWrap: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card, overflow: "hidden" },
  tr: { flexDirection: "row", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  // Each cell's width is LessonTable's (tableColumns): shared out when the
  // table fits, fixed when it scrolls.
  td: { paddingHorizontal: 12, paddingVertical: 9 },
}));
