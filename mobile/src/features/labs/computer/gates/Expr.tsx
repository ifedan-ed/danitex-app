// A Boolean expression as it is written (web/src/complabs/gates/Expr.tsx):
// a dot for AND, a plus for OR, a bar over what is inverted. React Native's
// text has no overline, so each barred part is a box with a top border
// around its text; a screen reader is given the expression in words.
import type { ReactNode } from "react";
import { Text, View } from "react-native";

import { makeStyles } from "@/lib/theme";
import { expressionText, type Circuit } from "./logic";

const barred = (c: Circuit) => typeof c !== "string" && (c.gate === "NOT" || c.gate === "NAND" || c.gate === "NOR" || c.gate === "XNOR");
const sign = { AND: "·", NAND: "·", OR: "+", NOR: "+", XOR: "⊕", XNOR: "⊕" } as const;

function T({ children }: { children: string }) {
  const st = useSt();
  return <Text style={st.t}>{children}</Text>;
}
function Bar({ children }: { children: ReactNode }) {
  const st = useSt();
  return <View style={st.bar}>{children}</View>;
}

function inner(c: Circuit, top: boolean): ReactNode {
  if (typeof c === "string") return <T>{c}</T>;
  if (c.gate === "NOT") return <Bar>{inner(c.in[0] as Circuit, true)}</Bar>;
  const [a, b] = c.in as [Circuit, Circuit];
  const body = <>{inner(a, false)}<T>{` ${sign[c.gate]} `}</T>{inner(b, false)}</>;
  if (barred(c)) return <Bar>{body}</Bar>;
  return top ? body : <><T>(</T>{body}<T>)</T></>;
}

export function Expr({ circuit, output = "X", lead }: { circuit: Circuit; output?: string; lead?: string }) {
  const st = useSt();
  return (
    <View style={st.line} accessible accessibilityLabel={`${lead ? `${lead} ` : ""}${output} = ${expressionText(circuit)}`}>
      {lead ? <Text style={st.lead}>{`${lead} `}</Text> : null}
      <T>{`${output} = `}</T>
      {inner(circuit, true)}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", paddingTop: 4 },
  lead: { color: colors.muted, fontSize: 15 },
  t: { color: colors.text, fontSize: 18, fontWeight: "600", fontFamily: "serif" },
  bar: { flexDirection: "row", alignItems: "flex-end", borderTopWidth: 1.8, borderTopColor: colors.text, paddingTop: 2, marginHorizontal: 1 },
}));
