// Pixels and resolution on the phone (web/src/complabs/graphics/Resolution.tsx):
// a bitmap and a vector circle enlarged side by side, the facts the
// examination asks for, a file size worked out as it is typed, and rounds
// of questions marked with their working (resolution.ts).
import { useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Circle, Rect } from "react-native-svg";

import { Button, Chip, Segmented } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { makeStyles, useColors } from "@/lib/theme";
import { Callout, Choices, Panel, useLabText } from "../LabFrame";
import { blank, type Bitmap } from "./bitmap";
import { hex } from "./colours";
import { ask, choicesOf, coloursOf, formats, mark, num, practiceRound, unitOf, working, type Format, type Marked, type Question } from "./resolution";

const R = 7;
const disc: Bitmap = (() => {
  const b = blank(16, 16);
  return { ...b, px: b.px.map((_, i) => ((i % 16) + 0.5 - 8) ** 2 + (Math.floor(i / 16) + 0.5 - 8) ** 2 <= R * R ? "red" : "white") };
})();
// Four times is enough: beyond it the view holds too few pixels to show a staircase.
type Zoom = "1" | "2" | "3" | "4";

/** The same picture as 16 × 16 pixels and as one circle, enlarged on the disc's edge. */
export function ZoomCompare() {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [zoom, setZoom] = useState<Zoom>("1");
  const [width, setWidth] = useState(300);
  const z = Number(zoom);
  const side = 16 / z;
  const x0 = Math.min(16 - side, Math.max(0, 12.95 - side / 2));
  const y0 = Math.min(16 - side, Math.max(0, 3.05 - side / 2));
  const size = Math.floor((width - 12) / 2);
  // The bitmap's pixels inside the view, each a square: enlarged, they are blocks.
  const cells = disc.px.map((c, i) => ({ c, x: i % 16, y: Math.floor(i / 16) })).filter((p) => p.x + 1 > x0 && p.x < x0 + side && p.y + 1 > y0 && p.y < y0 + side);
  return (
    <Panel title="Enlarge them">
      <Segmented value={zoom} onChange={setZoom} options={[["1", "1×"], ["2", "2×"], ["3", "3×"], ["4", "4×"]]} />
      <View style={st.pair} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={st.figure}>
          <Svg width={size} height={size} viewBox={`${x0} ${y0} ${side} ${side}`} accessibilityLabel={`The bitmap at ${z} times`} testID="zoom-bitmap">
            {cells.map((p) => <Rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width={1.02} height={1.02} fill={hex[p.c]} />)}
          </Svg>
          <Text style={st.caption}>Bitmap: 16 × 16 pixels</Text>
        </View>
        <View style={st.figure}>
          <Svg width={size} height={size} viewBox={`${x0} ${y0} ${side} ${side}`} accessibilityLabel={`The vector circle at ${z} times`}>
            {/* The vector picture's own white ground, as the bitmap's white pixels: a picture on paper in both schemes. */}
            <Rect width={16} height={16} fill={colors.paper} />
            <Circle cx={8} cy={8} r={R} fill={hex.red} />
          </Svg>
          <Text style={st.caption}>Vector: one circle, centre (8, 8), radius 7</Text>
        </View>
      </View>
      <Text style={t.muted}>
        {z === 1 ? "At their own size the two look alike." : `At ${z}×, each pixel of the bitmap is ${z} times as wide: the edge is a staircase of blocks (pixelation). The vector circle is worked out again from its centre and radius, so its edge stays smooth.`}
      </Text>
    </Panel>
  );
}

const rows: readonly [string, string, string][] = [
  ["Kept as", "A grid of pixels, the colour of each", "Objects: each shape’s position, size and colours"],
  ["Enlarged", "Pixels show as blocks; edges go jagged", "Redrawn sharp at any size"],
  ["File size grows with", "The number of pixels and the colour depth", "The number of objects, not the size"],
  ["Best for", "Photographs, scanned pictures", "Logos, diagrams, maps, lettering"],
  ["Edited", "Pixel by pixel: paint, erase, fill", "Object by object: move, resize, recolour"],
  ["Packages", "Paint, Adobe Photoshop, GIMP", "CorelDRAW, Adobe Illustrator, Inkscape"],
  ["Formats", "BMP, JPEG, PNG, GIF", "SVG; also CorelDRAW’s CDR, EPS"],
];
const terms: readonly [string, string][] = [
  ["Pixel", "Picture element: the smallest dot of a bitmap, one colour."],
  ["Resolution", "The number of pixels, width × height (1920 × 1080), or how closely they are packed: pixels per inch (ppi) for a screen or a scan, dots per inch (dpi) for a printer. More pixels, more detail, a larger file."],
  ["Colour depth", "The bits that store each pixel’s colour. With n bits there are 2^n colours: 1 bit, 2 (black and white); 8 bits, 256; 24 bits, 16,777,216 (true colour)."],
  ["File size", "Uncompressed: width × height × colour depth gives bits; ÷ 8 gives bytes; ÷ 1024 gives KB; ÷ 1024 again gives MB."],
  ["Compression", "Lossless makes a file smaller and opens it again exactly as it was. Lossy throws some detail away for good to make it smaller still."],
];

/** What the examination asks about bitmaps, vectors, resolution and formats. */
export function Facts() {
  const st = useSt();
  const t = useLabText();
  return (
    <>
      <Panel title="Bitmap and vector">
        {rows.map(([what, bitmap, vector]) => (
          <View key={what} style={st.fact}>
            <Text style={st.factHead}>{what}</Text>
            <Text style={t.body}><Text style={st.factSide}>Bitmap: </Text>{bitmap}</Text>
            <Text style={t.body}><Text style={st.factSide}>Vector: </Text>{vector}</Text>
          </View>
        ))}
      </Panel>
      <Panel title="Resolution and colour depth">
        {terms.map(([term, says]) => <View key={term} style={st.fact}><Text style={st.factHead}>{term}</Text><Text style={t.body}>{says}</Text></View>)}
      </Panel>
      <Panel title="File formats">
        {(Object.keys(formats) as Format[]).map((f) => (
          <View key={f} style={st.fact}>
            <Text style={st.factHead}>{`${f}  ${formats[f].ext}`}</Text>
            <Text style={t.body}>{`Compression: ${formats[f].compression}.`}</Text>
            <Text style={t.muted}>{`Used for ${formats[f].for}.`}</Text>
          </View>
        ))}
      </Panel>
    </>
  );
}

const depths = [1, 2, 4, 8, 16, 24, 32] as const;

/** Any image's size worked out as its numbers are typed in. */
export function SizeCalculator() {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  const [w, setW] = useState("640");
  const [h, setH] = useState("480");
  const [depth, setDepth] = useState(24);
  const W = Number(w);
  const H = Number(h);
  const okay = Number.isInteger(W) && Number.isInteger(H) && W > 0 && H > 0 && W <= 20000 && H <= 20000;
  return (
    <Panel title="Work out a file size">
      <View style={st.pair}>
        <View style={{ flex: 1, gap: 4 }}><Text style={st.label}>Width in pixels</Text><TextInput style={st.input} value={w} onChangeText={setW} keyboardType="number-pad" accessibilityLabel="Width in pixels" testID="calc-w" /></View>
        <View style={{ flex: 1, gap: 4 }}><Text style={st.label}>Height in pixels</Text><TextInput style={st.input} value={h} onChangeText={setH} keyboardType="number-pad" accessibilityLabel="Height in pixels" testID="calc-h" /></View>
      </View>
      <Text style={st.label}>Colour depth, bits per pixel</Text>
      <View style={st.chips}>{depths.map((d) => <Chip key={d} label={String(d)} on={depth === d} onPress={() => setDepth(d)} testID={`calc-depth-${d}`} />)}</View>
      {okay ? (
        <View style={st.working} accessibilityLabel="Working" testID="calc-working">
          <Text style={t.body}>{`${depth} bits per pixel: 2^${depth} = ${num(coloursOf(depth))} colours.`}</Text>
          {working({ kind: "size", w: W, h: H, depth, unit: "MB" }).map((l) => <Text key={l} style={[t.body, t.mono]}>{l}</Text>)}
        </View>
      ) : <Text style={{ color: colors.dangerFg }}>Width and height are whole numbers of pixels, from 1 to 20,000.</Text>}
    </Panel>
  );
}

export function Working({ q }: { q: Question }) {
  const st = useSt();
  const t = useLabText();
  const words = q.kind === "format" || q.kind === "lossy";
  return <View style={st.working} accessibilityLabel="Working">{working(q).map((l) => <Text key={l} style={[t.body, !words && t.mono]}>{l}</Text>)}</View>;
}

/** A number typed in, or one of a few choices. */
export function AnswerForm({ q, onAnswer, disabled }: { q: Question; onAnswer: (typed: string) => void; disabled?: boolean }) {
  const st = useSt();
  const [typed, setTyped] = useState("");
  const choices = choicesOf(q);
  const send = () => { if (typed.trim() !== "") onAnswer(typed); };
  return (
    <View style={{ gap: 10 }}>
      {choices
        ? <Choices label="Your answer" options={choices.map((c) => ({ value: c, label: c }))} chosen={typed || undefined} onChoose={setTyped} disabled={disabled} />
        : (
          <View style={{ gap: 4 }}>
            <Text style={st.label}>{`Your answer, in ${unitOf(q)}`}</Text>
            <TextInput style={st.input} value={typed} onChangeText={setTyped} editable={!disabled} keyboardType="decimal-pad" onSubmitEditing={send} accessibilityLabel="Your answer" testID="answer-input" />
          </View>
        )}
      <Button kind="primary" label={choices ? "Answer" : "Check"} disabled={disabled || typed.trim() === ""} onPress={send} testID="answer-check" />
    </View>
  );
}

/** Practice: a round of questions, each marked at once with its working. */
export function QuestionRound({ seed }: { seed: number }) {
  const { record } = computerProgress.use();
  const t = useLabText();
  const [turn, setTurn] = useState(0);
  const questions = useMemo(() => practiceRound(seed + turn * 31), [seed, turn]);
  const [at, setAt] = useState(0);
  const [marked, setMarked] = useState<Marked | null>(null);
  const [shown, setShown] = useState(false);
  const [score, setScore] = useState(0);
  const q = questions[at];
  if (!q) {
    return (
      <Panel title={`${score} of ${questions.length} right`}>
        <Text style={t.muted}>{score === questions.length ? "A clean round." : "Go again: each round has new numbers."}</Text>
        <Button kind="primary" label="Another round" onPress={() => { setTurn((x) => x + 1); setAt(0); setScore(0); setMarked(null); setShown(false); }} />
      </Panel>
    );
  }
  const next = () => {
    if (at + 1 >= questions.length) record("graphics", { kind: "practice" });
    setAt(at + 1);
    setMarked(null);
    setShown(false);
  };
  return (
    <Panel label={`Question ${at + 1} of ${questions.length}`}>
      <Text style={t.ask}>{ask(q)}</Text>
      <AnswerForm key={`${turn}-${at}`} q={q} disabled={marked !== null} onAnswer={(typed) => { const m = mark(q, typed); setMarked(m); if (m.right) setScore((s) => s + 1); }} />
      {marked === null && !shown ? <Button icon="bulb" label="Show me the method" onPress={() => setShown(true)} /> : null}
      {marked ? <Callout tone={marked.right ? "success" : "danger"} title={marked.right ? "Right." : `Not quite. ${marked.why}`} /> : null}
      {marked || shown ? <Working q={q} /> : null}
      {marked ? <Button kind="primary" icon="right" label={at + 1 >= questions.length ? "See my round" : "Next question"} onPress={next} testID="practise-next" /> : null}
    </Panel>
  );
}

const useSt = makeStyles((colors) => ({
  pair: { flexDirection: "row", gap: 12 },
  figure: { gap: 4, flex: 1 },
  caption: { color: colors.muted, fontSize: 13 },
  fact: { gap: 2, paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  factHead: { color: colors.text, fontSize: 15, fontWeight: "700" },
  factSide: { color: colors.muted, fontWeight: "700" },
  label: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 18, color: colors.text, backgroundColor: colors.input },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  working: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.well, borderWidth: 1, borderColor: colors.border },
}));
