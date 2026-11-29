// The few kinds of writing the lessons are made of, drawn natively: the
// website's el-prose paragraphs and lists, its formula boxes, its pairs of
// terms (dl), its tables, and the goal a step sets. One place for their
// look, so the lesson text (LearnSteps.tsx) stays text.
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { makeStyles, palettes, useColors } from "@/lib/theme";

export function P({ children }: { children: ReactNode }) {
  const st = useSt();
  return <Text style={st.p}>{children}</Text>;
}

/** A word in bold or italic inside a paragraph. */
export const B = ({ children }: { children: ReactNode }) => <Text style={{ fontWeight: "800" }}>{children}</Text>;
export const I = ({ children }: { children: ReactNode }) => <Text style={{ fontStyle: "italic" }}>{children}</Text>;

/** A formula, with what its letters mean under it. */
export function F({ children, says }: { children: ReactNode; says?: string }) {
  const st = useSt();
  return (
    <View style={st.formula}>
      <Text style={st.formulaText}>{children}</Text>
      {says ? <Text style={st.formulaSays}>{says}</Text> : null}
    </View>
  );
}

export function Ul({ items }: { items: readonly ReactNode[] }) {
  const st = useSt();
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => (
        <View key={i} style={st.li}>
          <Text style={st.bullet}>•</Text>
          <Text style={[st.p, { flex: 1 }]}>{it}</Text>
        </View>
      ))}
    </View>
  );
}

export function Ol({ items }: { items: readonly ReactNode[] }) {
  const st = useSt();
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => (
        <View key={i} style={st.li}>
          <Text style={st.num}>{`${i + 1}.`}</Text>
          <Text style={[st.p, { flex: 1 }]}>{it}</Text>
        </View>
      ))}
    </View>
  );
}

/** Terms and what they mean (the website's dl), one under the other. */
export function Pairs({ pairs }: { pairs: readonly [string, string][] }) {
  const st = useSt();
  return (
    <View style={st.pairs}>
      {pairs.map(([t, d], i) => (
        <View key={t} style={[st.pair, i > 0 && st.pairLine]}>
          <Text style={st.pairTerm}>{t}</Text>
          <Text style={st.pairDef}>{d}</Text>
        </View>
      ))}
    </View>
  );
}

/** A small table: a header row and rows of cells. Numbers on the right. */
export function Table({ head, rows, numeric = [], foot, label }: {
  head: readonly string[]; rows: readonly (readonly ReactNode[])[]; numeric?: readonly number[]; foot?: readonly ReactNode[]; label?: string;
}) {
  const st = useSt();
  const cell = (c: ReactNode, j: number, style: object) => (
    <View key={j} style={[st.td, { flex: j === 0 ? 1.4 : 1 }]}>
      {typeof c === "string" || typeof c === "number"
        ? <Text style={[style, numeric.includes(j) && { textAlign: "right" }]}>{c}</Text>
        : c}
    </View>
  );
  return (
    <View style={st.table} accessibilityLabel={label}>
      <View style={[st.tr, st.thead]}>{head.map((h, j) => cell(h, j, st.th))}</View>
      {rows.map((r, i) => <View key={i} style={[st.tr, i > 0 && st.trLine]}>{r.map((c, j) => cell(c, j, st.tdText))}</View>)}
      {foot ? <View style={[st.tr, st.tfoot]}>{foot.map((c, j) => cell(c, j, st.th))}</View> : null}
    </View>
  );
}

/** What a step asks the learner to do on the board, ticked when done. */
export function Goal({ done, children }: { done: boolean; children: ReactNode }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={[st.goal, done && st.goalDone]} accessibilityLabel={`${typeof children === "string" ? children : "Goal"}${done ? " (done)" : " (not yet done)"}`}>
      <Icon name={done ? "tickFill" : "target"} size={20} color={done ? colors.ok : colors.primary} />
      <Text style={[st.p, { flex: 1, fontWeight: "600" }]}>{children}</Text>
    </View>
  );
}

/** What has just been seen on the board, explained once it has happened. */
export function After({ children }: { children: ReactNode }) {
  const st = useSt();
  return <View style={st.after} accessibilityLabel="What you have just seen" accessibilityLiveRegion="polite">{children}</View>;
}

export const prose = StyleSheet.create({ gap: { gap: 12 } });

const useSt = makeStyles((colors) => ({
  p: { color: colors.text, fontSize: 16, lineHeight: 24 },
  formula: { borderLeftWidth: 4, borderLeftColor: colors.primary, backgroundColor: colors.primarySoft, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 12, gap: 4 },
  // The deep green reads on the soft green in light; in dark both are dark
  // greens, so the formula is in the text colour there.
  formulaText: { color: colors === palettes.light ? colors.primaryDeep : colors.text, fontSize: 17, fontWeight: "800", lineHeight: 24 },
  formulaSays: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  li: { flexDirection: "row", gap: 8 },
  bullet: { color: colors.primary, fontSize: 16, lineHeight: 24, fontWeight: "900" },
  num: { color: colors.primary, fontSize: 15, lineHeight: 24, fontWeight: "800", minWidth: 18 },
  pairs: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  pair: { paddingHorizontal: 12, paddingVertical: 9, gap: 2 },
  pairLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  pairTerm: { color: colors.text, fontSize: 15, fontWeight: "800" },
  pairDef: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  table: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: "hidden" },
  tr: { flexDirection: "row", alignItems: "center" },
  trLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  thead: { backgroundColor: colors.well },
  tfoot: { backgroundColor: colors.well, borderTopWidth: 1, borderTopColor: colors.border },
  td: { paddingHorizontal: 8, paddingVertical: 8 },
  th: { color: colors.text, fontSize: 13.5, fontWeight: "800" },
  tdText: { color: colors.text, fontSize: 14.5, lineHeight: 20, fontVariant: ["tabular-nums"] },
  goal: { flexDirection: "row", gap: 10, alignItems: "flex-start", padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: colors.primaryLine, backgroundColor: colors.card },
  goalDone: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  after: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.okBg, borderWidth: 1, borderColor: colors.okBd },
}));
