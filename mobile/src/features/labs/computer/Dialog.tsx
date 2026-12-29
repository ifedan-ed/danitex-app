// The dialog boxes of the labs' programs (Sort, Chart, Save As, Page
// setup, Insert table): on a phone a sheet that comes up from the bottom,
// over the program, with the fields of the desktop program's box and its
// two buttons. The keyboard pushes it up, so the field being typed in
// stays in sight.
import type { ComponentProps, ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Modal } from "@/components/Modal";

import { Button, Chip } from "@/components/ui";
import { useSidePadding } from "@/lib/page";
import { makeStyles, useColors } from "@/lib/theme";

export function LabDialog({ title, description, confirmLabel, onConfirm, onCancel, children, testID }: {
  title: string; description?: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void; children: ReactNode; testID?: string;
}) {
  const st = useSt();
  const sides = useSidePadding(16);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <Pressable style={st.scrim} onPress={onCancel} accessibilityLabel="Close">
          {/* A press inside the sheet is not a press on the scrim behind it. */}
          <Pressable style={[st.sheet, sides]} onPress={() => {}} testID={testID} accessibilityViewIsModal>
            <Text style={st.title} accessibilityRole="header">{title}</Text>
            {description ? <Text style={st.description}>{description}</Text> : null}
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>{children}</ScrollView>
            <View style={st.buttons}>
              <Button label="Cancel" onPress={onCancel} style={{ flex: 1 }} testID="dialog-cancel" />
              <Button kind="primary" label={confirmLabel} onPress={onConfirm} style={{ flex: 1 }} testID="dialog-confirm" />
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** A labelled box to type in, with what is wrong with it underneath. */
export function DialogField({ label, error, ...props }: ComponentProps<typeof TextInput> & { label: string; error?: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={{ gap: 4 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.subtle} selectionColor={colors.primary} autoCorrect={false} spellCheck={false} accessibilityLabel={label} {...props} style={[st.input, error ? { borderColor: colors.danger } : null, props.style]} />
      {error ? <Text style={st.error} accessibilityRole="alert">{error}</Text> : null}
    </View>
  );
}

/** One of a few choices (a desktop box's drop-down list), all in sight. */
export function DialogChoice<T extends string>({ label, value, options, onChange, testID }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; testID?: string;
}) {
  const st = useSt();
  return (
    <View style={{ gap: 6 }} accessibilityLabel={label}>
      <Text style={st.label}>{label}</Text>
      <View style={st.choices}>
        {options.map(([v, says]) => <Chip key={v} label={says} on={v === value} onPress={() => onChange(v)} testID={testID ? `${testID}-${v}` : undefined} />)}
      </View>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  scrim: { flex: 1, backgroundColor: colors.scrim, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 16, gap: 12, maxHeight: "88%" },
  title: { color: colors.text, fontSize: 18, fontWeight: "800" },
  description: { color: colors.muted, fontSize: 14.5, lineHeight: 20 },
  buttons: { flexDirection: "row", gap: 10 },
  label: { color: colors.text, fontSize: 14, fontWeight: "700" },
  input: { borderWidth: 1.5, borderColor: colors.borderStrong, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, fontSize: 15.5, color: colors.text, backgroundColor: colors.input },
  error: { color: colors.dangerFg, fontSize: 13.5, lineHeight: 18 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));
