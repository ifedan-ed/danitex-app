// A number with − and + either side that can also be typed: the session
// builder's question count and a mock's minutes.
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { useBrand } from "@/lib/brand";
import { makeStyles } from "@/lib/theme";
import { tap } from "./ui";

export function Stepper({ value, min, max, step, label, onChange, testID }: {
  value: number; min: number; max: number; step: number; label: string; onChange: (v: number) => void; testID?: string;
}) {
  const b = useBrand();
  const st = useSt();
  const [typed, setTyped] = useState<string | null>(null);
  const digits = String(max).length;
  // Each number counts as it is typed: an iPhone's number pad has no return
  // key, so Start pressed with the keys still up would otherwise read the
  // count before the field let go, and the number typed would be lost.
  const type = (t: string) => {
    const clean = t.replace(/\D/g, "").slice(0, digits);
    setTyped(clean);
    const v = parseInt(clean, 10);
    if (!Number.isNaN(v) && v >= min) onChange(Math.min(max, v));
  };
  const settle = () => {
    if (typed == null) return;
    const v = parseInt(typed, 10);
    if (!Number.isNaN(v)) onChange(Math.min(max, Math.max(min, v)));
    setTyped(null);
  };
  // − and + move to the next whole step, so 23 goes to 20 or 25, not 18 or 28.
  const down = () => { tap(); onChange(Math.max(min, value % step ? value - (value % step) : value - step)); };
  const up = () => { tap(); onChange(Math.min(max, value - (value % step) + step)); };
  return (
    <View style={st.box}>
      <Pressable style={st.step} onPress={down} disabled={value <= min} accessibilityRole="button" accessibilityLabel={`Fewer: ${label}`} testID={testID && `${testID}-down`}>
        <Text style={[st.sign, { color: b.primary }, value <= min && { opacity: 0.35 }]}>−</Text>
      </Pressable>
      {/* A width of its own, room for the longest number: a text box with
          none takes the web's 20-character default and pushed + off the
          screen. */}
      <TextInput style={[st.value, { width: Math.max(58, digits * 13 + 20) }]} value={typed ?? String(value)} onChangeText={type} onBlur={settle} onSubmitEditing={settle}
        keyboardType="number-pad" returnKeyType="done" selectTextOnFocus maxLength={digits} accessibilityLabel={label} testID={testID} />
      <Pressable style={st.step} onPress={up} disabled={value >= max} accessibilityRole="button" accessibilityLabel={`More: ${label}`} testID={testID && `${testID}-up`}>
        <Text style={[st.sign, { color: b.primary }, value >= max && { opacity: 0.35 }]}>+</Text>
      </Pressable>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  box: { flexDirection: "row", alignItems: "center", borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  step: { width: 46, height: 44, alignItems: "center", justifyContent: "center" },
  sign: { fontSize: 22, fontWeight: "700" },
  value: { paddingHorizontal: 6, height: 44, padding: 0, textAlign: "center", color: colors.text, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"], borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border },
}));
