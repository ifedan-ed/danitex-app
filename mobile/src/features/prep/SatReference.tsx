// The SAT reference sheet, on every Math question as on the day: the
// website's own formulas (web/src/prep/sat/reference.ts), in a sheet from
// the foot of the screen so the question stays where it was.
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { MathText } from "@/components/MathText";
import { Sheet } from "@/components/Sheet";
import { gutter, makeStyles } from "@/lib/theme";
import { referenceFacts, referenceRows } from "../../../../web/src/prep/sat/reference";

export function SatReference({ open, onClose }: { open: boolean; onClose: () => void }) {
  const st = useSt();
  return (
    <Sheet open={open} title="Reference" onClose={onClose} testID="sat-reference">
      <ScrollView contentContainerStyle={st.body}>
        {referenceRows.map((r) => (
          <View key={r.name} style={st.row}>
            <Text style={st.name}>{r.name}</Text>
            <MathText text={r.formula} style={st.formula} />
          </View>
        ))}
        {referenceFacts.map((f) => <MathText key={f} text={f} style={st.fact} />)}
      </ScrollView>
    </Sheet>
  );
}

const useSt = makeStyles((colors) => ({
  body: { paddingHorizontal: gutter, paddingBottom: 16, gap: 12 },
  row: { gap: 4, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  name: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  formula: { color: colors.text, fontSize: 17 },
  fact: { color: colors.text, fontSize: 15, lineHeight: 22 },
}));
