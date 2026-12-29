// Small pieces the benches share on the phone: the box a reading is typed
// into with its unit and Record key (the website's lab-reading row), a set
// of choices that wraps onto more lines (the website's Segmented, which on
// a phone cannot fit seven loads or eight tests in one row), and one answer
// picked from a long list in a sheet (the website's select).
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Modal } from "@/components/Modal";

import { Icon } from "@/components/Icon";
import { Button, Chip, tap } from "@/components/ui";
import { useSidePadding } from "@/lib/page";
import { makeStyles, palettes, useColors, useScheme } from "@/lib/theme";
import { Label } from "./kit";
import { Pointed } from "./Pointed";
import { doneBar } from "@/components/KeyboardDone";

/** A reading typed by the learner: never filled in for them, because what
 * they read off the scale is the experiment. */
export function ReadingEntry({ label, value, onChange, unit, onRecord, problem, disabled, pointed, note, testID, children }: {
  label: string; value: string; onChange: (v: string) => void; unit: string; onRecord: () => void;
  problem?: string; disabled?: boolean; pointed?: true; note?: string; testID?: string;
  /** More boxes on the same line (refraction's r and d), before the key. */
  children?: ReactNode;
}) {
  const en = useEn();
  return (
    <Pointed on={pointed}>
      <View style={en.box}>
        <Heading>{label}</Heading>
        <View style={en.row}>
          {children ?? <UnitBox value={value} onChange={onChange} unit={unit} invalid={!!problem} onSubmit={onRecord} label={label} testID={testID} />}
          <Button kind="primary" label="Record" disabled={disabled || (children ? false : value.trim() === "")} onPress={onRecord} testID={testID ? `${testID}-record` : undefined} />
        </View>
        {problem ? <Text style={en.problem} accessibilityRole="alert">{problem}</Text> : null}
        {note ? <Text style={en.note}>{note}</Text> : null}
      </View>
    </Pointed>
  );
}

/** A control's heading that names a quantity with its unit ("Pointer
 * reading for 100 g", "NaOH(aq) on W"): in sentence case, because the small
 * capitals of Label would make g a G and NaOH NAOH. */
export function Heading({ children }: { children: string }) {
  const en = useEn();
  return <Text style={en.heading}>{children}</Text>;
}

/** One number box with its unit after it. */
export function UnitBox({ value, onChange, unit, invalid, onSubmit, label, testID }: {
  value: string; onChange: (v: string) => void; unit: string; invalid?: boolean; onSubmit?: () => void; label: string; testID?: string;
}) {
  const en = useEn();
  const colors = useColors();
  const scheme = useScheme();
  return (
    <View style={en.unitBox}>
      <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" inputAccessoryViewID={doneBar} returnKeyType="done" onSubmitEditing={onSubmit}
        style={[en.input, invalid && { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg }]} accessibilityLabel={label} testID={testID}
        placeholderTextColor={colors.subtle} selectionColor={colors.primary} keyboardAppearance={scheme} />
      <Text style={en.unit}>{unit}</Text>
    </View>
  );
}

/** One choice of several, as chips that wrap; a tick marks a choice done. */
export function Choices<T extends string | number>({ label, value, options, onChange, pointed }: {
  label: string; value: T; options: { value: T; label: string; done?: boolean }[]; onChange: (v: T) => void; pointed?: true;
}) {
  const en = useEn();
  return (
    <Pointed on={pointed}>
      <View style={en.box}>
        <Label>{label}</Label>
        <View style={en.chips} accessibilityLabel={label}>
          {options.map((o) => (
            <Chip key={String(o.value)} label={o.label} on={o.value === value} icon={o.done ? "check" : undefined}
              onPress={() => { if (o.value !== value) onChange(o.value); }} />
          ))}
        </View>
      </View>
    </Pointed>
  );
}

/** One answer from a long list (the website's select): the choice shown in
 * a box, the list opened in a sheet over the bench. A phone has no room to
 * show thirty inferences as chips, and the app adds no native picker. */
export function ChoiceSheet({ label, value, options, onChange, testID }: {
  label: string; value: string; options: readonly string[]; onChange: (v: string) => void; testID?: string;
}) {
  const en = useEn();
  const sides = useSidePadding(16);
  const colors = useColors();
  const [open, setOpen] = useState(false);
  return (
    <View style={en.box}>
      <Label>{label}</Label>
      <Pressable onPress={() => { tap(); setOpen(true); }} style={({ pressed }) => [en.pick, pressed && { backgroundColor: colors.well }]}
        accessibilityRole="button" accessibilityLabel={`${label}: ${value || "not chosen"}`} testID={testID}>
        <Text style={[en.pickText, !value && { color: colors.subtle }]} numberOfLines={2}>{value || "Choose"}</Text>
        <Icon name="down" size={18} color={colors.subtle} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={en.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close">
          <Pressable style={[en.sheet, sides]} onPress={() => {}}>
            <Text style={en.sheetTitle}>{label}</Text>
            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ paddingBottom: 8 }}>
              {options.map((o) => (
                <Pressable key={o} onPress={() => { tap(); onChange(o); setOpen(false); }} accessibilityRole="button" accessibilityState={{ selected: o === value }}
                  style={({ pressed }) => [en.option, o === value && { backgroundColor: colors.primarySoft }, pressed && { backgroundColor: colors.well }]}>
                  <Text style={[en.optionText, o === value && { color: colors.primary, fontWeight: "700" }]}>{o}</Text>
                  {o === value ? <Icon name="check" size={18} color={colors.primary} /> : null}
                </Pressable>
              ))}
            </ScrollView>
            <Button label="Cancel" onPress={() => setOpen(false)} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

// In light the fields keep their near-white ground and the sheet its own
// scrim, value for value; dark takes the scheme's field ground and scrim.
const useEn = makeStyles((colors) => ({
  pick: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48,
    paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  pickText: { flex: 1, color: colors.text, fontSize: 15.5 },
  scrim: { flex: 1, backgroundColor: colors === palettes.light ? "rgba(14,26,20,0.45)" : colors.scrim, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, gap: 10, maxHeight: "85%" },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: "800" },
  option: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10 },
  optionText: { flex: 1, color: colors.text, fontSize: 15.5, lineHeight: 21 },
  box: { gap: 8 },
  heading: { color: colors.text, fontSize: 15, fontWeight: "700", lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" },
  // flex: 1 (a basis of 0) so the box and the Record key share a line; it still grows to fill it.
  unitBox: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 110 },
  input: { flex: 1, minWidth: 80, borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 46, paddingHorizontal: 12,
    fontSize: 17, color: colors.text, backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input, fontVariant: ["tabular-nums"] },
  unit: { color: colors.muted, fontSize: 15, fontWeight: "600" },
  problem: { color: colors.dangerFg, fontSize: 13.5 },
  note: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
