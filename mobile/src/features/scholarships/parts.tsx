// The scholarship screens' shared pieces: a programme's mark (its
// organisation's logo, or its initials), an announcement, a labelled field,
// a choice from a list in a sheet (Nigeria's 37 states do not fit a row of
// chips), a tick box, and a fact pair. Styled as the app's other forms
// (account/password.tsx, SignInParts) so a scholarship looks like the rest
// of danitex Prep.
import { useState, type ComponentProps, type ReactNode } from "react";
import { FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Modal } from "@/components/Modal";
import { MathText } from "@/components/MathText";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { urlOf } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Badge, tap, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSidePadding } from "@/lib/page";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { BASE_DOMAIN, originOf } from "@/lib/config";
import { announcementLabel, announcementTone, helpURL, initials, postedOn } from "./rules";

/** Opens the help centre on danitex's own address: a lost PIN, or anything
 * else, goes to the help desk from there. */
export function openHelp() {
  Linking.openURL(helpURL(originOf(BASE_DOMAIN))).catch(() => {});
}

/** The organisation's logo, or its initials on the brand's soft ground. */
export function OrgMark({ logo, name, size = 44 }: { logo: string; name: string; size?: number }) {
  const st = useSt();
  const b = useBrand();
  const box = { width: size, height: size, borderRadius: size * 0.27 };
  if (logo) {
    // A logo is a public picture; a relative address is on the app's own origin.
    const uri = /^https?:/.test(logo) ? logo : urlOf(logo);
    return <Image source={{ uri }} style={[box, st.logo]} contentFit="contain" accessible={false} />;
  }
  return (
    <View style={[box, st.mark, { backgroundColor: b.soft }]} accessible={false}>
      <Text style={[st.markText, { color: b.primary, fontSize: size * 0.36 }]}>{initials(name)}</Text>
    </View>
  );
}

/** One announcement: its kind and day, its title and words; `from` says
 * which programme when several programmes' news is in one list. */
export function Announcement({ a, from, onFrom, last }: {
  a: { kind: string; title: string; body: string; posted_at: string; updated_at?: string | null };
  from?: string; onFrom?: () => void; last?: boolean;
}) {
  const st = useSt();
  const tx = useText();
  const b = useBrand();
  const tone = announcementTone[a.kind] ?? "neutral";
  return (
    <View style={[st.news, last && { borderBottomWidth: 0 }]}>
      {from ? (
        <Pressable onPress={onFrom} disabled={!onFrom} accessibilityRole={onFrom ? "link" : undefined} hitSlop={6}>
          <Text style={[st.newsFrom, { color: b.primary }]} numberOfLines={2}>{from}</Text>
        </Pressable>
      ) : null}
      <View style={st.newsMeta}>
        <Badge tone={tone} label={announcementLabel[a.kind] ?? a.kind} />
        <Text style={tx.small}>{`${postedOn(a.posted_at)}${a.updated_at ? " · updated" : ""}`}</Text>
      </View>
      <Text style={st.newsTitle}>{a.title}</Text>
      {/* Written by the programme, in Markdown as on the website. */}
      {a.body ? <MathText text={a.body} style={tx.body} selectable /> : null}
    </View>
  );
}

/** A label over a text box, with a hint or an error under it. */
export function Field({ label, hint, error, optional, multiline, ...props }: ComponentProps<typeof TextInput> & {
  label: string; hint?: string; error?: string; optional?: boolean;
}) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  return (
    <View style={st.field}>
      <Text style={tx.label}>{label}{optional ? <Text style={st.optional}>{"  optional"}</Text> : null}</Text>
      <TextInput placeholderTextColor={colors.subtle} accessibilityLabel={label} multiline={multiline}
        style={[st.input, multiline && st.area, error ? { borderColor: colors.danger } : null]} {...props} />
      {error ? <Text style={st.error}>{error}</Text> : hint ? <Text style={tx.small}>{hint}</Text> : null}
    </View>
  );
}

/** A choice from a list: a field that opens the list in a sheet. */
export function ChoiceField({ label, value, options, onChange, placeholder = "Choose…", optional, hint, testID }: {
  label: string; value: string; options: readonly { value: string; label: string; disabled?: boolean }[];
  onChange: (v: string) => void; placeholder?: string; optional?: boolean; hint?: string; testID?: string;
}) {
  const st = useSt();
  const colors = useColors();
  const tx = useText();
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const sides = useSidePadding(8);
  const shown = options.find((o) => o.value === value)?.label;
  return (
    <View style={st.field}>
      <Text style={tx.label}>{label}{optional ? <Text style={st.optional}>{"  optional"}</Text> : null}</Text>
      <Pressable onPress={() => { tap(); setOpen(true); }} style={[st.input, st.choice]} accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown ?? "not chosen"}`} testID={testID}>
        <Text style={[st.choiceText, !shown && { color: colors.subtle }]} numberOfLines={1}>{shown ?? placeholder}</Text>
        <Icon name="down" size={18} color={colors.subtle} />
      </Pressable>
      {hint ? <Text style={tx.small}>{hint}</Text> : null}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={st.scrim} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 12) }, sides]}>
          <View style={st.sheetHead}>
            <Text style={tx.h2}>{label}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"><Icon name="x" size={22} /></Pressable>
          </View>
          <FlatList data={options} keyExtractor={(o) => o.value || "none"} style={{ maxHeight: 460 }}
            renderItem={({ item: o }) => (
              <Pressable disabled={o.disabled} onPress={() => { tap(); onChange(o.value); setOpen(false); }}
                style={({ pressed }) => [st.option, pressed && { backgroundColor: colors.well }, o.disabled && { opacity: 0.45 }]}
                accessibilityRole="button" accessibilityState={{ selected: o.value === value, disabled: !!o.disabled }}>
                <Text style={st.optionText}>{o.label}</Text>
                {o.value === value ? <Icon name="check" size={20} color={colors.primary} /> : null}
              </Pressable>
            )} />
        </View>
      </Modal>
    </View>
  );
}

/** A tick box with what it means under it. */
export function Tick({ label, sub, on, onChange, disabled }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const st = useSt();
  const tx = useText();
  const b = useBrand();
  return (
    <Pressable onPress={() => { tap(); onChange(!on); }} disabled={disabled} style={[st.tick, disabled && { opacity: 0.55 }]}
      accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !!disabled }} accessibilityLabel={label}>
      <View style={[st.box, on && { backgroundColor: b.primary, borderColor: b.primary }]}>{on ? <Icon name="check" size={16} color={b.onPrimary} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={st.tickLabel}>{label}</Text>
        {sub ? <Text style={tx.small}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A fact and its value, in a two-column list; `wide` takes the whole row
 * (a sentence such as the exam's window would wrap to five lines in half). */
export function Fact({ name, children, wide }: { name: string; children: ReactNode; wide?: boolean }) {
  const st = useSt();
  return (
    <View style={[st.fact, wide && { width: "100%" }]}>
      <Text style={st.factName}>{name}</Text>
      {typeof children === "string" ? <Text style={st.factValue}>{children}</Text> : children}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  // A logo is a picture made for white paper, so it keeps a white ground in dark too.
  logo: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  mark: { alignItems: "center", justifyContent: "center" },
  markText: { fontWeight: "800" },
  news: { gap: 6, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  newsFrom: { fontSize: 13.5, fontWeight: "700" },
  newsMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
  newsTitle: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  field: { gap: 6 },
  optional: { color: colors.subtle, fontWeight: "600", textTransform: "none", letterSpacing: 0 },
  input: { borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 14, minHeight: 50, fontSize: 16, color: colors.text, backgroundColor: colors.input },
  area: { minHeight: 130, paddingTop: 12, paddingBottom: 12, textAlignVertical: "top" },
  error: { color: colors.dangerFg, fontSize: 13 },
  choice: { flexDirection: "row", alignItems: "center", gap: 8 },
  choiceText: { flex: 1, fontSize: 16, color: colors.text },
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: 8 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 14 },
  option: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 50, paddingHorizontal: 14, borderRadius: 10 },
  optionText: { color: colors.text, fontSize: 16 },
  tick: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 6 },
  box: { width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center", backgroundColor: colors.input },
  tickLabel: { color: colors.text, fontSize: 15.5, fontWeight: "600" },
  fact: { width: "50%", paddingVertical: 6, paddingRight: 8, gap: 2 },
  factName: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" },
  factValue: { color: colors.text, fontSize: 15 },
  pad: { paddingHorizontal: gutter },
}));
