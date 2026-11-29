// The working of a conversion or a binary addition, set out as a learner
// would write it in an examination (web/src/complabs/bases/Working.tsx, as
// rows of the phone's own views; keep the two in step).
import { StyleSheet, Text, View } from "react-native";

import { makeStyles } from "@/lib/theme";
import { baseName, type Working as Work } from "./bases";

// A superscript power written with the Unicode digits, since a phone's Text
// has no <sup>: 2⁰, 16³.
const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export const sup = (n: number) => String(n).split("").map((d) => SUP[Number(d)]).join("");

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  const st = useSt();
  return (
    <View style={st.table}>
      <View style={[st.tr, st.thead]}>{head.map((h) => <Text key={h} style={[st.td, st.th]}>{h}</Text>)}</View>
      {rows.map((r, i) => <View key={i} style={st.tr}>{r.map((c, k) => <Text key={k} style={[st.td, k === r.length - 1 && st.strong]}>{c}</Text>)}</View>)}
    </View>
  );
}

export function Working({ work }: { work: Work }) {
  const st = useSt();
  if (work.method === "division") {
    return (
      <View style={st.box} accessibilityLabel="Working">
        <Text style={st.p}>{`Divide by ${work.base} again and again until the quotient is 0, writing down each remainder.`}</Text>
        <Table head={["Division", "Quotient", "Remainder"]}
          rows={work.steps.map((s) => [`${s.dividend} ÷ ${work.base}`, String(s.quotient), `${s.remainder}${s.digit !== String(s.remainder) ? ` (= ${s.digit})` : ""}`])} />
        <Text style={st.p}>Read the remainders from the last one up to the first: <Text style={st.answer}>{work.answer}</Text>.</Text>
      </View>
    );
  }
  if (work.method === "places") {
    const total = work.terms.reduce((n, x) => n + x.product, 0);
    return (
      <View style={st.box} accessibilityLabel="Working">
        <Text style={st.p}>{`Multiply each digit by its place value (a power of ${work.base}, starting from ${work.base}${sup(0)} = 1 on the right) and add.`}</Text>
        <Table head={["Digit", "Place value", "Digit × place"]}
          rows={work.terms.map((x) => [`${x.digit}${x.digit !== String(x.value) ? ` (= ${x.value})` : ""}`, `${work.base}${sup(x.power)} = ${x.weight}`, `${x.value} × ${x.weight} = ${x.product}`])} />
        <Text style={st.p}>{`${work.terms.map((x) => x.product).join(" + ")} = `}<Text style={st.answer}>{String(total)}</Text>.</Text>
      </View>
    );
  }
  if (work.method === "group" || work.method === "spread") {
    const to = work.size === 3 ? 8 : 16;
    return (
      <View style={st.box} accessibilityLabel="Working">
        <Text style={st.p}>
          {work.method === "group"
            ? `Split the bits into groups of ${work.size} from the right (fill the left group with zeros), and write each group as one ${baseName[to]} digit.`
            : `Write each ${baseName[to]} digit as ${work.size} bits, then drop any zeros at the far left.`}
        </Text>
        <View style={st.groups}>
          {work.groups.map((g, i) => (
            <View key={i} style={st.group}>
              <Text style={st.mono}>{work.method === "group" ? g.bits : g.digit}</Text>
              <Text style={st.arrow}>↓</Text>
              <Text style={[st.mono, st.strong]}>{work.method === "group" ? g.digit : g.bits}</Text>
            </View>
          ))}
        </View>
        <Text style={st.p}>Answer: <Text style={st.answer}>{work.answer}</Text>.</Text>
      </View>
    );
  }
  const width = work.answer.length;
  const pad = (s: string) => [...s.padStart(width, " ")];
  // The carry written above a column is the one coming into it; a carry out
  // of the leftmost column makes a new column of its own.
  const carryRow = [...(width > work.columns.length ? ["1"] : []), ...work.columns.map((c) => (c.carryIn ? "1" : " "))];
  return (
    <View style={st.box} accessibilityLabel="Working">
      <Text style={st.p}>Add column by column from the right. In binary 1 + 1 = 10: write 0, carry 1. And 1 + 1 + 1 = 11: write 1, carry 1.</Text>
      <View style={{ alignSelf: "flex-start" }}>
        <Row lead="Carry" cells={carryRow} style={st.carry} />
        <Row lead="" cells={pad(work.a)} />
        <Row lead="+" cells={pad(work.b)} />
        <View style={st.rule} />
        <Row lead="=" cells={[...work.answer]} style={st.strong} />
      </View>
    </View>
  );
}

// One line of the column sum: its label, then one digit a column.
function Row({ lead, cells, style }: { lead: string; cells: string[]; style?: object }) {
  const st = useSt();
  return (
    <View style={st.sumRow}>
      <Text style={st.sumLead}>{lead}</Text>
      {cells.map((c, i) => <Text key={i} style={[st.sumCell, style]}>{c}</Text>)}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  box: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.well },
  p: { color: colors.text, fontSize: 14.5, lineHeight: 21 },
  answer: { fontWeight: "800", fontFamily: "monospace" },
  table: { borderRadius: 8, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  tr: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  thead: { borderTopWidth: 0, backgroundColor: colors.pressed },
  td: { flex: 1, paddingVertical: 7, paddingHorizontal: 6, color: colors.text, fontSize: 14, fontVariant: ["tabular-nums"] },
  th: { fontWeight: "800", fontSize: 13 },
  strong: { fontWeight: "800" },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  group: { alignItems: "center", paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  mono: { fontFamily: "monospace", fontSize: 16, color: colors.text },
  arrow: { color: colors.subtle, fontSize: 13 },
  sumRow: { flexDirection: "row", alignItems: "center" },
  sumLead: { width: 50, color: colors.muted, fontSize: 13, fontWeight: "700" },
  sumCell: { width: 22, textAlign: "center", fontFamily: "monospace", fontSize: 18, color: colors.text },
  carry: { fontSize: 13, color: colors.primary },
  rule: { height: 1.5, backgroundColor: colors.text, marginLeft: 50, marginVertical: 2 },
}));
