// A practical's self-checks (web/src/prep/PracticalRun.tsx CheckYourself):
// short questions a learner asks of her own answer, under a step or the
// whole practical. Folded away while she works, so they help when wanted
// and do not crowd the card; open in the review under what was not right.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { makeStyles, useColors } from "@/lib/theme";

export function CheckYourself({ checks, open: startOpen = false, title = "Check yourself" }: { checks: readonly string[] | null | undefined; open?: boolean; title?: string }) {
  const colors = useColors();
  const st = useSt();
  const [open, setOpen] = useState(startOpen);
  const list = checks ?? [];
  if (list.length === 0) return null;
  return (
    <View style={st.box}>
      <Pressable onPress={() => setOpen(!open)} style={st.head} testID="check-yourself-head" accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Icon name={open ? "down" : "right"} size={16} color={colors.muted} />
        <Text style={st.title}>{title}</Text>
      </Pressable>
      {open ? list.map((c, i) => (
        <View key={i} style={st.item}>
          <Text style={st.bullet}>•</Text>
          {/* MathText lays its pieces out in a row of its own: in a view
              that takes the rest of the line and may shrink, it wraps
              inside the box instead of running past its right edge. */}
          <View style={st.words} testID="check-yourself-words"><MathText text={c} style={st.text} /></View>
        </View>
      )) : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  box: { borderWidth: 1, borderColor: colors.infoBd, backgroundColor: colors.infoBg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, gap: 6 },
  // 44 tall: a thumb's target (Apple's and Android's guidance), not just the line.
  head: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  title: { color: colors.infoFg, fontSize: 14, fontWeight: "700" },
  item: { flexDirection: "row", gap: 8, paddingRight: 4 },
  bullet: { color: colors.infoFg, fontSize: 15, lineHeight: 21 },
  words: { flex: 1, minWidth: 0 },
  text: { color: colors.text, fontSize: 14.5, lineHeight: 21 },
}));
