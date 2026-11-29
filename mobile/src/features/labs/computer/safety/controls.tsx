// The settings of the workstation and the room on a phone
// (web/src/complabs/safety/controls.tsx): a number has − and + for one step
// at a time, since a slider under a finger cannot land on an exact
// centimetre; a choice is a row of chips, all in sight; on or off is a
// switch. Each carries a test id built from its own, for the screen tests.
import type { ReactNode } from "react";
import { Switch, Text, View } from "react-native";

import { Button, Chip } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { useLabText } from "../LabFrame";

// The drawings' own colours: the website's --sf-* tokens (safety.css), light theme.
export const sf = {
  wall: "#eef1f3", floor: "#d9dee2", wood: "#c9a46b", woodEdge: "#9c7a45", skin: "#b9825a", shirt: "#3b78c4", trousers: "#35414a",
  chair: "#2c343a", glass: "#bfe0f2", frame: "#8f9ba3", sun: "#f6c445", cloth: "#9aa6ad", red: "#d64545", cool: "#5aa7d6",
};

export function NumberRow({ label, value, unit, min, max, step = 1, onChange, disabled, testID }: {
  label: string; value: number; unit: string; min: number; max: number; step?: number; onChange: (v: number) => void; disabled?: boolean; testID: string;
}) {
  const st = useSt();
  return (
    <View style={st.row}>
      <Text style={st.label}>{label}</Text>
      <View style={st.stepper}>
        <Button small label="−" accessibilityLabel={`${label}: less`} disabled={disabled || value <= min} onPress={() => onChange(value - step)} testID={`${testID}-less`} />
        <Text style={st.value} testID={`${testID}-value`}>{`${value}${unit}`}</Text>
        <Button small label="+" accessibilityLabel={`${label}: more`} disabled={disabled || value >= max} onPress={() => onChange(value + step)} testID={`${testID}-more`} />
      </View>
    </View>
  );
}

export function ChoiceRow<T extends string>({ label, value, options, onChange, disabled, testID }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; disabled?: boolean; testID: string;
}) {
  const st = useSt();
  return (
    <View style={{ gap: 6 }} accessibilityLabel={label}>
      <Text style={st.label}>{label}</Text>
      <View style={st.chips}>
        {options.map(([v, says]) => <Chip key={v} label={says} on={v === value} onPress={disabled ? undefined : () => onChange(v)} testID={`${testID}-${v}`} />)}
      </View>
    </View>
  );
}

export function SwitchRow({ label, value, onChange, disabled, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; testID: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={st.row}>
      <Text style={[st.label, { flex: 1 }]}>{label}</Text>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} testID={testID}
        // A white knob, as a switch has in either scheme.
        trackColor={{ true: colors.primary, false: colors.borderStrong }} thumbColor="#ffffff" />
    </View>
  );
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  const st = useSt();
  const t = useLabText();
  return <View style={st.group}><Text style={t.micro}>{title}</Text>{children}</View>;
}

// What is wrong now, numbered as on the drawing, each with its harm.
export function FaultList({ items }: { items: readonly { says: string; harm: string }[] }) {
  const st = useSt();
  const t = useLabText();
  const colors = useColors();
  if (!items.length) return <Text style={[t.body, { color: colors.okFg, fontWeight: "600" }]} testID="faults-none">Nothing is wrong: every rule is met.</Text>;
  return (
    <View style={{ gap: 8 }} accessibilityLabel="What is wrong" testID="faults">
      {items.map((f, i) => (
        <View key={f.says} style={st.fault}>
          <View style={st.n}><Text style={st.nText}>{i + 1}</Text></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={t.body}>{f.says}</Text>
            <Text style={[t.muted, { color: colors.dangerFg }]}>{f.harm}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 44 },
  label: { color: colors.text, fontSize: 15, fontWeight: "600" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  value: { minWidth: 62, textAlign: "center", color: colors.text, fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  group: { gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  fault: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  n: { width: 22, height: 22, borderRadius: 11, backgroundColor: sf.red, alignItems: "center", justifyContent: "center", marginTop: 1 },
  // White on the scene's red, as the numbered marks on the drawings.
  nText: { color: "#fff", fontSize: 12, fontWeight: "800" },
}));
