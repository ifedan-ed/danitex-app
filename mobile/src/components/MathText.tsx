// Text with its maths, drawn natively: question stems, options,
// explanations, lessons, tutor answers, forum posts, help articles. Text is
// Markdown with maths in dollars, drawn by components/Markdown.tsx (the
// website's parser and rules, GitHub-flavoured: headings, lists, tables,
// quotes, code, links, pictures); each formula is drawn by MathJax as SVG
// on the phone (lib/math/tex.ts), so it works offline and needs no web view.
// Plain text (most options) is one <Text>, drawn cheaply.
//
// With `marks` (a library chapter: lib/math/marks.ts) stretches of the text
// are drawn differently and answer a tap or a long press: the reader's
// highlights, the sentence being read aloud, a selection. That text is read
// by lib/math/parse.ts, whose runs the highlights count in (a chapter's
// tables, quotes and code are split out before it gets here, by
// features/learn/reading.ts). Each run of text is then cut into nested
// <Text> pieces, which changes no line: a nested <Text> is a span of its
// paragraph, not a view. A block is drawn again only when the stretches that
// touch it change, so the read-along moving from one sentence to the next
// redraws two paragraphs, not the chapter.
//
// With `selectable` (reading text: a lesson, a question being practised, an
// explanation, a tutor answer, a message or notice) each paragraph may be
// selected in part with the phone's own long press, formulas and all
// (components/ReadingText.tsx). Labels and option rows leave it off; a
// chapter with marks keeps its own selection for highlights; an exam being
// sat (NoTextSelection) turns it off whatever is asked.
import { memo, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Platform, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";

import { DisplayFormula, Formula } from "@/components/Formula";
import { Markdown, type PictureRule } from "@/components/Markdown";
import { ReadingText, useSelectable } from "@/components/ReadingText";
import { useBrand } from "@/lib/brand";
import { openLink } from "@/lib/links";
import { pieces, sameStretches, touching, type Marks, type Stretch } from "@/lib/math/marks";
import { drawnText, isPlain, parseBlocks, type Block, type Inline } from "@/lib/math/parse";
import { splitTextStyle } from "@/lib/math/textStyle";
import { makeStyles } from "@/lib/theme";

import { tidyBlankLines } from "../../../web/src/text/blankLines";

type Props = {
  text: string;
  /** The words' style: size and colour carry to the maths. */
  style?: StyleProp<TextStyle>;
  /** Space between blocks (paragraphs, list items), in points. */
  gap?: number;
  containerStyle?: StyleProp<ViewStyle>;
  testID?: string;
  /** Stretches of the text to draw differently and make pressable. */
  marks?: Marks;
  /** Keep single line breaks (the default: a chat message, a question) or
   * read them as spaces (a lesson's paragraphs, as the website's documents). */
  breaks?: boolean;
  /** Which written pictures are fetched (default: danitex's own storage). */
  pictures?: PictureRule;
  /** A link's colour, where the brand's would not show (a bubble in it). */
  linkColour?: string;
  /** Reading text: its paragraphs may be selected in part. Not with marks. */
  selectable?: boolean;
  /** In a box that shrinks to its words (a chat bubble): the reading text's
   * paragraphs take their words' width (ReadingText's `fit`). */
  fit?: boolean;
};

/** One block's share of the marks: its parts' places in the text the
 * stretches count in, and the stretches that touch it. */
type BlockMarks = Omit<Marks, "base" | "stretches"> & { at: readonly number[]; stretches: readonly Stretch[] };

function MathTextInner({ text, style, gap = 8, containerStyle, testID, marks, breaks, pictures, linkColour, selectable, fit }: Props) {
  const st = useSt();
  const sel = useSelectable(selectable);
  // A new `flat` when the scheme changes, so every block below is drawn again.
  const flat = useMemo(() => StyleSheet.flatten([st.base, style]) as TextStyle, [st, style]);
  // Text with maths is drawn word by word (Line, Markdown's Flow): the words
  // take only the style's text keys, and its layout (a caller's `flex: 1`,
  // margins, padding, a background) goes on the box around the whole text.
  // Copied onto each word, `flex: 1` stood every word on a line of its own.
  const split = useMemo(() => splitTextStyle(flat), [flat]);
  const words = split.words;
  const box = useMemo(() => (split.box ? [split.box, containerStyle] : containerStyle), [split.box, containerStyle]);
  const size = flat.fontSize ?? 16;
  const colour = String(flat.color ?? st.base.color);
  const marked = !!marks;
  // Marked text is always read into blocks: its runs have to be the ones
  // drawnText counted, plain or not.
  const blocks = useMemo(() => (marked ? parseBlocks(text) : null), [text, marked]);
  const drawn = useMemo(() => (marked && blocks ? drawnText(blocks) : null), [blocks, marked]);
  // Blank lines tidied first (web/src/text/blankLines.ts): text drawn as it
  // is would otherwise show every CRLF and empty line as a gap. Not marked
  // text, whose stretches count in the text as given.
  const tidy = useMemo(() => (marked ? text : tidyBlankLines(String(text ?? ""))), [text, marked]);
  if (!marked) {
    // Plain words are one <Text>, which takes the whole style as a <Text>
    // always has. They keep the container's padding and margins too:
    // dropped here, an event's description ran to the screen's very edges.
    if (isPlain(tidy)) return containerStyle
      ? <View style={containerStyle} testID={testID}><ReadingText style={flat} selectable={sel} fit={fit}>{tidy}</ReadingText></View>
      : <ReadingText style={flat} testID={testID} selectable={sel} fit={fit}>{tidy}</ReadingText>;
    return <Markdown text={tidy} style={words} gap={gap} breaks={breaks} pictures={pictures} linkColour={linkColour} containerStyle={box} testID={testID} selectable={sel} fit={fit} />;
  }
  if (!blocks) return null;
  return (
    <View style={[{ gap }, box]} testID={testID}>
      {blocks.map((b, i) => {
        if (!marks || !drawn) return <BlockView key={i} b={b} style={words} size={size} colour={colour} />;
        const [from, to] = drawn.spans[i];
        return (
          <BlockView key={i} b={b} style={words} size={size} colour={colour} base={marks.base} at={drawn.starts[i]}
            stretches={touching(marks.stretches, marks.base + from, marks.base + to)}
            cuts={marks.cuts} onPress={marks.onPress} pressAll={marks.pressAll} onLongPress={marks.onLongPress}
            watch={marks.watch} onWatched={marks.onWatched} />
        );
      })}
    </View>
  );
}

export const MathText = memo(MathTextInner);

type BlockProps = { b: Block; style: TextStyle; size: number; colour: string; base?: number } & Partial<BlockMarks>;

const BlockView = memo(function BlockView({ b, style, size, colour, base = 0, at, stretches, cuts, onPress, pressAll, onLongPress, watch, onWatched }: BlockProps) {
  const box = useRef<View>(null);
  const m = useMemo<BlockMarks | undefined>(() => (at && stretches && cuts
    ? { at: at.map((x) => base + x), stretches, cuts, onPress, pressAll, onLongPress } : undefined),
  [at, base, stretches, cuts, onPress, pressAll, onLongPress]);
  // The watched stretch (the sentence being read aloud) has come to this
  // block or moved within it: say where the block is on the screen.
  const watched = !!watch && !!stretches?.some((x) => x.name === watch);
  useEffect(() => {
    if (watched && onWatched) box.current?.measure((_x, _y, _w, h, _px, py) => onWatched(py, h));
  }, [watched, stretches, onWatched]);
  const drawn = blockBody(b, style, size, colour, m);
  // collapsable={false}: Android drops a view that only wraps, and a
  // dropped view cannot be measured.
  return m ? <View ref={box} collapsable={false}>{drawn}</View> : drawn;
}, (was, now) => {
  // The stretches are a new list on every draw of the text; what matters is
  // whether this block's are the same ones.
  const { stretches: a, ...rest } = was;
  const { stretches: z, ...other } = now;
  const keys = Object.keys(rest) as (keyof typeof rest)[];
  return sameStretches(a, z) && keys.length === Object.keys(other).length && keys.every((k) => rest[k] === other[k]);
});

function blockBody(b: Block, style: TextStyle, size: number, colour: string, m: BlockMarks | undefined) {
  switch (b.t) {
    case "display":
      // Scrolls sideways when wider than the phone, as in a lesson.
      return <DisplayFormula tex={b.tex} size={size} colour={colour} />;
    case "heading": {
      const h = { ...style, fontSize: size * (b.level <= 2 ? 1.25 : 1.1), fontWeight: "800" as const };
      return <Line parts={b.parts} style={h} size={h.fontSize} colour={colour} m={m} />;
    }
    case "item":
      return (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Text style={[style, { minWidth: 16 }]}>{b.marker}</Text>
          <View style={{ flex: 1 }}><Line parts={b.parts} style={style} size={size} colour={colour} m={m} /></View>
        </View>
      );
    default:
      return <Line parts={b.parts} style={style} size={size} colour={colour} m={m} />;
  }
}

/** A run of text starting at `at`, as its pieces: each drawn in its
 * stretches' style and answering a press with where it is. A link's words
 * still open the link unless every word is being asked for (a selection). */
function runs(at: number, s: string, m: BlockMarks, link?: () => void): ReactNode[] {
  return pieces(at, s, m.stretches, m.cuts).map((p) => {
    const press = m.onPress && (m.pressAll || p.id !== undefined) ? () => m.onPress!(p.at, p.id) : link;
    return (
      <Text key={p.at} style={p.style} testID={p.name} onPress={press}
        onLongPress={m.onLongPress ? () => m.onLongPress!(p.at) : undefined}>{p.s}</Text>
    );
  });
}

function pieceStyle(p: Inline, st: Styles, link?: string): TextStyle | undefined {
  if (p.t === "code") return st.code;
  // A link in the brand's colour, underlined, so it reads as tappable.
  if (p.t === "link") return { color: link, textDecorationLine: "underline" };
  if (p.t === "text" && (p.bold || p.italic)) return { ...(p.bold ? { fontWeight: "700" } : {}), ...(p.italic ? { fontStyle: "italic" } : {}) };
  return undefined;
}

/** One paragraph's pieces. */
function Line({ parts, style, size, colour, m }: { parts: Inline[]; style: TextStyle; size: number; colour: string; m?: BlockMarks }) {
  const brand = useBrand();
  const st = useSt();
  // A link's words open it (lib/links: a danitex page the app has opens
  // that screen; anything else the browser sheet).
  const tapProps = (p: Inline) => (p.t === "link"
    ? { onPress: () => openLink(p.href), accessibilityRole: "link" as const, suppressHighlighting: false }
    : {});
  if (!parts.some((p) => p.t === "math")) {
    return (
      <Text style={style}>
        {parts.map((p, i) => (
          <Text key={i} style={pieceStyle(p, st, brand.primary)} {...tapProps(p)}>
            {p.t === "math" ? "" : m ? runs(m.at[i], p.s, m, tapProps(p).onPress) : p.s}
          </Text>
        ))}
      </Text>
    );
  }
  // Words and formulas in a wrapping row. Each word is its own <Text> (with
  // the space after it) so a line breaks between words as text would. Every
  // word gets the same line height, so a line of words alone keeps the
  // text's spacing; the row lines words and formulas up on their baseline.
  const line = style.lineHeight ?? Math.round(size * 1.4);
  const lineStyle: TextStyle = { ...style, lineHeight: line };
  // Pieces with no space between them (a formula and the full stop after
  // it, a bracket before one) are kept together in one unbreakable unit, so
  // a line never breaks between "x²" and its "." as text never would.
  const units: React.ReactNode[][] = [[]];
  let n = 0;
  parts.forEach((p, i) => {
    if (p.t === "math") {
      units[units.length - 1].push(<Formula key={`m${i}`} tex={p.tex} size={size} colour={colour} />);
      return;
    }
    // Where this word is in the text the marks count in.
    let at = m ? m.at[i] : 0;
    for (const w of p.s.split(/(\s+)/).filter((x) => x !== "")) {
      const here = at;
      at += w.length;
      if (/\n/.test(w)) {
        // A hard break in the text (lib/math/parse.ts, hardBreak): what
        // follows starts a new line. A full-width piece of no height ends
        // the wrapping row's line there; the break still counts in `at`,
        // as drawnText counts it.
        units.push([<View key={`b${n++}`} style={st.lineBreak} />], []);
        continue;
      }
      if (/^\s+$/.test(w)) {
        // The space ends the unit before it, so a line that breaks there
        // ends with the space instead of the next line starting with one
        // (" with its vertex" sat indented under a formula).
        // The space is drawn in its stretch's style, so a highlight runs
        // unbroken from word to word; nested, as a word's pieces are, so
        // its wash is the height of the words' and not of the whole line.
        const space = m ? pieces(here, w, m.stretches, [])[0] : undefined;
        units[units.length - 1].push(
          <Text key={`s${n++}`} style={lineStyle}>{space?.style ? <Text style={space.style} testID={space.name}> </Text> : " "}</Text>,
        );
        units.push([]);
        continue;
      }
      units[units.length - 1].push(
        <Text key={`w${n++}`} style={[lineStyle, pieceStyle(p, st, brand.primary)]} {...tapProps(p)}>
          {m ? runs(here, w, m, tapProps(p).onPress) : w}
        </Text>,
      );
    }
  });
  const items = units.filter((u) => u.length).map((u, i) => (u.length === 1 ? u[0] : <View key={`u${i}`} style={st.unit}>{u}</View>));
  return <View style={st.flow}>{items}</View>;
}

const useSt = makeStyles((colors) => ({
  base: { color: colors.text, fontSize: 16, lineHeight: 23 },
  // Each line of words and formulas sits on one baseline (Formula says
  // where a formula's is), as text and inline maths do on the website.
  flow: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline" },
  unit: { flexDirection: "row", alignItems: "baseline" },
  lineBreak: { width: "100%", height: 0 },
  code: { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), backgroundColor: colors.well, color: colors.text, fontSize: 14 },
}));

type Styles = ReturnType<typeof useSt>;
