// Controls the benches share on the phone, where the website uses its own
// Button, Segmented, Select and Input: a bench's actions are sentences
// ("Rinse in propanone and dry"), so its buttons wrap rather than cut a
// word off at 390 points; its choices (a row of the table, a bath's
// temperature) can be many, so they wrap as chips rather than squeeze into
// one segmented bar; and a reading is typed with its unit beside it.
import type { ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { tap } from "@/components/ui";
import { makeStyles, palettes, useColors, useScheme } from "@/lib/theme";
import { doneBar } from "@/components/KeyboardDone";

type Kind = "primary" | "outline" | "ghost" | "danger";

/** A bench action: a wrapping button, primary for the next thing to do. */
export function Act({ label, icon, kind = "outline", onPress, disabled, testID }: {
  label: string; icon?: IconName; kind?: Kind; onPress: () => void; disabled?: boolean; testID?: string;
}) {
  const c = useSt();
  const colors = useColors();
  const fg = kind === "primary" ? colors.primaryFg : kind === "danger" ? colors.dangerFg : colors.text;
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }}
      disabled={disabled} onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [c.act, c[kind], disabled && { opacity: 0.5 }, pressed && { opacity: 0.85 }]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={[c.actText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** One of a few or many, as chips that wrap; `done` puts a tick on the
 * options already recorded (a row of the table filled in). */
export function Pick<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string; done?: boolean }[]; onChange: (v: T) => void; label: string;
}) {
  const c = useSt();
  const colors = useColors();
  return (
    <View style={c.pick} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => { if (!on) { tap(); onChange(o.value); } }} style={[c.chip, on && c.chipOn]}
            accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${o.label}${o.done ? ", recorded" : ""}`}>
            <Text style={[c.chipText, on && { color: colors.primary }]}>{o.label}</Text>
            {o.done ? <Icon name="check" size={15} color={colors.ok} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A reading typed in, with its unit after it: the number pad on a phone. */
export function Reading({ value, onChange, unit, label, invalid, disabled, onSubmit }: {
  value: string; onChange: (v: string) => void; unit?: string; label: string; invalid?: boolean; disabled?: boolean; onSubmit?: () => void;
}) {
  const c = useSt();
  const colors = useColors();
  const scheme = useScheme();
  return (
    <View style={c.reading}>
      <TextInput value={value} onChangeText={onChange} editable={!disabled} keyboardType="decimal-pad" inputAccessoryViewID={doneBar} autoCorrect={false}
        accessibilityLabel={label} returnKeyType="done" onSubmitEditing={onSubmit}
        placeholderTextColor={colors.subtle} selectionColor={colors.primary} keyboardAppearance={scheme}
        style={[c.input, invalid && { borderColor: colors.danger }, disabled && { opacity: 0.5 }]} />
      {unit ? <Text style={c.unit}>{unit}</Text> : null}
    </View>
  );
}

/** A group of controls under its small caps name, as the website's lab-control. */
export function Control({ label, children }: { label?: string; children: ReactNode }) {
  const c = useSt();
  return (
    <View style={c.control}>
      {label ? <Text style={c.label}>{label}</Text> : null}
      {children}
    </View>
  );
}

/** What is seen, said in words under the drawing. */
export function Seen({ text, testID }: { text: string; testID?: string }) {
  const c = useSt();
  return <Text style={c.seen} testID={testID}>{text}</Text>;
}

/** What was just recorded, or a problem with what was typed. */
export function Said({ text, problem }: { text?: string; problem?: string }) {
  const c = useSt();
  if (problem) return <Text style={c.problem} accessibilityRole="alert">{problem}</Text>;
  return text ? <Text style={c.said} accessibilityLiveRegion="polite">{text}</Text> : null;
}

export const row = { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" } as const;

const useSt = makeStyles((colors) => ({
  act: { alignSelf: "flex-start", minHeight: 44, borderRadius: 11, borderWidth: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 13, paddingVertical: 9, flexShrink: 1, maxWidth: "100%" },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  outline: { backgroundColor: colors.card, borderColor: colors.borderStrong },
  ghost: { backgroundColor: "transparent", borderColor: "transparent" },
  danger: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBd },
  actText: { fontSize: 15, fontWeight: "700", flexShrink: 1 },
  pick: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipText: { color: colors.muted, fontWeight: "700", fontSize: 14 },
  reading: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { width: 110, height: 46, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, paddingHorizontal: 10, fontSize: 17, color: colors.text, // The field's near-white ground stays in light; dark uses its field ground.
    backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  unit: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  control: { gap: 8 },
  label: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  seen: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: "500" },
  said: { color: colors.okFg, fontSize: 14.5, lineHeight: 20, fontWeight: "600" },
  problem: { color: colors.dangerFg, fontSize: 14, lineHeight: 20 },
}));
