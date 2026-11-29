// A calculator's grid of keys: the scientific and basic pads (CalcSheet.tsx)
// and the maths keys a graph line is typed with (MathKeys.tsx), so all of
// them look and feel the same: the same sizes, the brand's colour on the
// operators, the light tick under the finger left to the caller.
import { Pressable, Text, View } from "react-native";

import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import type { PadKey } from "./logic";

// A grid of keys, a row at a time so every key in a row is the same width
// (flex-wrap with percentages leaves the last row ragged).
export function Pad<K extends string>({ keys, columns, onKey, armed = null, small = false, testPrefix = "calc" }: {
  keys: PadKey<K>[]; columns: number; onKey: (k: K) => void; armed?: string | null; small?: boolean;
  // Each key's testID is `${testPrefix}-${key}`.
  testPrefix?: string;
}) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const rows: PadKey<K>[][] = [];
  let row: PadKey<K>[] = [];
  let used = 0;
  for (const k of keys) {
    row.push(k);
    used += k.wide ? 2 : 1;
    if (used >= columns) { rows.push(row); row = []; used = 0; }
  }
  if (row.length) rows.push(row);
  return (
    <View style={st.pad}>
      {rows.map((r, i) => (
        <View key={i} style={st.row}>
          {r.map((k) => (
            <Pressable key={k.key} accessibilityRole="button" accessibilityLabel={k.name} testID={`${testPrefix}-${k.key}`} onPress={() => onKey(k.key)}
              style={({ pressed }) => [st.key, small && st.keySmall, { flex: k.wide ? 2 : 1 },
                k.kind === "op" && { backgroundColor: armed === k.key ? b.primary : b.soft },
                k.kind === "eq" && { backgroundColor: b.primary },
                (k.kind === "fn" || k.kind === "edit") && { backgroundColor: colors.well }, pressed && { opacity: 0.7 }]}>
              <Text style={[st.keyText, small && st.keyTextSmall, k.kind === "op" && { color: armed === k.key ? b.onPrimary : b.primary },
                k.kind === "eq" && { color: b.onPrimary }, (k.kind === "fn" || k.kind === "edit") && !small && { fontSize: 17 }]}
                numberOfLines={1} adjustsFontSizeToFit>{k.label}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  pad: { gap: 6 },
  row: { flexDirection: "row", gap: 6 },
  key: { height: 40, borderRadius: 11, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 2 },
  keySmall: { height: 30, borderRadius: 9 },
  keyText: { color: colors.text, fontSize: 20, fontWeight: "700" },
  keyTextSmall: { fontSize: 14, fontWeight: "600", color: colors.muted },
}));
