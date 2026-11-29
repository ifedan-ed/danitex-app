// The pieces the lab's Ubuntu screens are built from on the phone: the
// machine's own colours (its Light and Dark style, set in its Settings),
// a GNOME-like button, switch, field and choice row, and a dialog box drawn
// over the screen. The website draws these in linux.css; here they are
// shared so every app of the simulated computer looks alike.
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";

import { tap } from "@/components/ui";
import type { Settings } from "./machine";

export const ACCENT = "#e95420";
export const TERM_BG = "#300a24";

export interface Look { bg: string; fg: string; head: string; side: string; border: string; sel: string; field: string; dim: string; card: string; btn: string }
const light: Look = { bg: "#fafafa", fg: "#2e3436", head: "#ebebeb", side: "#f2f2f2", border: "#d0cfcc", sel: "#fbd9cb", field: "#ffffff", dim: "#6e6d6a", card: "#ffffff", btn: "#e4e3e1" };
const dark: Look = { bg: "#242424", fg: "#f6f5f4", head: "#303030", side: "#2c2c2c", border: "#464646", sel: "#5b2a18", field: "#1e1e1e", dim: "#b0afac", card: "#303030", btn: "#3a3a3a" };
export const lookOf = (s: Settings): Look => (s.style === "dark" ? dark : light);

export function Btn({ label, onPress, look, kind, disabled, testID, small, accessibilityLabel }: {
  label: string; onPress: () => void; look: Look; kind?: "suggested" | "destructive" | "flat"; disabled?: boolean; testID?: string; small?: boolean; accessibilityLabel?: string;
}) {
  const bg = kind === "suggested" ? ACCENT : kind === "destructive" ? "#c01c28" : kind === "flat" ? "transparent" : look.btn;
  const fg = kind === "suggested" || kind === "destructive" ? "#fff" : look.fg;
  return (
    <Pressable onPress={() => { if (!disabled) { tap(); onPress(); } }} disabled={disabled} testID={testID} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => [st.btn, small && st.small, { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }]}>
      <Text style={[st.btnText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function Toggle({ on, label, onChange, disabled, testID }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean; testID?: string }) {
  return (
    <Pressable onPress={() => { if (!disabled) onChange(!on); }} disabled={disabled} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on, disabled: !!disabled }}
      testID={testID} style={[st.toggle, { backgroundColor: on ? ACCENT : "#c0bfbc", opacity: disabled ? 0.5 : 1 }]}>
      <View style={[st.knob, { left: on ? 23 : 3 }]} />
    </Pressable>
  );
}

export function Field({ label, look, ...props }: TextInputProps & { label: string; look: Look }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={[st.label, { color: look.dim }]}>{label}</Text>
      <TextInput autoCorrect={false} spellCheck={false} autoCapitalize="none" accessibilityLabel={label} placeholderTextColor={look.dim} {...props}
        style={[st.input, { borderColor: look.border, backgroundColor: look.field, color: look.fg }]} />
    </View>
  );
}

/** One of a few choices, all in sight: the desktop's drop-down list. */
export function Options<T extends string | number>({ label, value, options, onChange, look, disabled, testID }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; look: Look; disabled?: boolean; testID?: string;
}) {
  return (
    <View style={{ gap: 6 }} accessibilityLabel={label}>
      <Text style={[st.label, { color: look.dim }]}>{label}</Text>
      <View style={st.opts}>
        {options.map(([v, says]) => (
          <Pressable key={String(v)} disabled={disabled} onPress={() => { tap(); onChange(v); }} accessibilityRole="radio" accessibilityState={{ checked: v === value }}
            testID={testID ? `${testID}-${v}` : undefined} style={[st.opt, { borderColor: v === value ? ACCENT : look.border, backgroundColor: v === value ? look.sel : look.card, opacity: disabled ? 0.5 : 1 }]}>
            <Text style={[st.optText, { color: look.fg }]}>{says}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** A dialog box over the computer's screen (not the phone's): the
 * computer's dialogs belong to it, so they stay inside its frame. */
export function Box({ title, look, children, testID, label }: { title: string; look: Look; children: ReactNode; testID?: string; label?: string }) {
  return (
    <View style={st.scrim} testID={testID}>
      <View style={[st.box, { backgroundColor: look.card }]} accessibilityLabel={label ?? title} accessibilityViewIsModal>
        <Text style={[st.boxTitle, { color: look.fg }]} accessibilityRole="header">{title}</Text>
        {children}
      </View>
    </View>
  );
}

export const Row = ({ label, look, children, style }: { label: string; look: Look; children?: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[st.row, { backgroundColor: look.card }, style]}><Text style={[st.rowText, { color: look.fg }]}>{label}</Text>{children}</View>
);

export const kit = StyleSheet.create({
  buttons: { flexDirection: "row", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" },
  err: { color: "#e01b24", fontSize: 13.5 },
  mono: { fontFamily: "monospace" },
});

const st = StyleSheet.create({
  btn: { minHeight: 38, paddingHorizontal: 14, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  small: { minHeight: 34, paddingHorizontal: 10 },
  btnText: { fontSize: 14, fontWeight: "700" },
  toggle: { width: 46, height: 26, borderRadius: 13 },
  knob: { position: "absolute", top: 3, width: 20, height: 20, borderRadius: 10, backgroundColor: "#fff" },
  label: { fontSize: 13 },
  input: { minHeight: 40, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 15 },
  opts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  opt: { minHeight: 36, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1.5, justifyContent: "center" },
  optText: { fontSize: 14 },
  scrim: { ...StyleSheet.absoluteFill, zIndex: 80, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 14 },
  box: { borderRadius: 14, padding: 16, gap: 10 },
  boxTitle: { fontSize: 16, fontWeight: "800", textAlign: "center" },
  row: { minHeight: 48, paddingHorizontal: 12, paddingVertical: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  rowText: { fontSize: 15, flexShrink: 1 },
});
