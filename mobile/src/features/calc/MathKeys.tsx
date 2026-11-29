// The maths keys (mathKeys.ts) under the calculator while a graph line is
// typed in, where the phone's keyboard would have been: the calculator's
// own keys (Pad.tsx), so they are the app's and not a web page's. The
// pages switch with a tab, as the scientific mode's Deg and Rad do; the
// arrow at the end puts the keys away (the line keeps what was typed).
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "@/components/Icon";
import type { MathFieldHandle } from "@/components/mathfield/MathField";
import { Segmented, tap } from "@/components/ui";
import { useColors } from "@/lib/theme";
import { mathPages, press, type MathPage } from "./mathKeys";
import { Pad } from "./Pad";

export function MathKeys({ field, onEnter, onHide }: { field: MathFieldHandle; onEnter: () => void; onHide: () => void }) {
  const colors = useColors();
  const [page, setPage] = useState<MathPage>("123");
  const shown = mathPages.find((p) => p.id === page) ?? mathPages[0]!;
  return (
    <View style={st.keys} testID="math-keys">
      <View style={st.bar}>
        <View style={{ flex: 1 }}>
          <Segmented value={page} options={mathPages.map((p) => [p.id, p.label] as [MathPage, string])} onChange={setPage} />
        </View>
        <Pressable onPress={() => { tap(); onHide(); }} hitSlop={8} style={st.hide} accessibilityRole="button" accessibilityLabel="Hide keys" testID="math-keys-hide">
          <Icon name="down" size={20} color={colors.muted} />
        </Pressable>
      </View>
      <Pad keys={shown.keys} columns={shown.columns} testPrefix="mathkey"
        onKey={(k) => {
          tap();
          const key = shown.keys.find((m) => m.key === k);
          if (key) press(field, key, onEnter);
        }} />
    </View>
  );
}

const st = StyleSheet.create({
  keys: { gap: 8 },
  bar: { flexDirection: "row", alignItems: "center", gap: 8 },
  hide: { width: 36, height: 32, alignItems: "center", justifyContent: "center" },
});
