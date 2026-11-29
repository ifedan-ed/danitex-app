// The session builder's pieces (app/(app)/prep/start.tsx): a row that says
// what is chosen and opens its sheet, a row to tick or pick in a sheet, a
// search box, the topic tree and a setting row with its control at the
// right. Kept apart from the screen so the screen holds only the choices
// and the API calls.
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Icon } from "@/components/Icon";
import { tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import { checkedOf, toggleNode, type TopicNode } from "./topicTree";

const n = (v: number) => v.toLocaleString("en-GB");

/** A row on the builder's card, as PedsHub's: a "+" before its label, and at
 * the right what is chosen (the first name, then +N for the rest), or the
 * word for nothing chosen ("All"). */
export function PickRow({ label, chosen, none, onPress, disabled, last, testID }: {
  label: string; chosen: string[]; none: string; onPress: () => void; disabled?: boolean; last?: boolean; testID?: string;
}) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const set = chosen.length > 0;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} testID={testID}
      style={({ pressed }) => [st.pick, !last && st.line, pressed && { backgroundColor: colors.well }, disabled && { opacity: 0.45 }]}
      accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={`${label}: ${set ? chosen.join(", ") : none}`}>
      <Icon name="plus" size={18} color={b.primary} />
      <Text style={st.pickLabel}>{label}</Text>
      <View style={st.pickValue}>
        <Text style={[st.value, set && [st.chip, { color: b.primary, backgroundColor: b.soft }]]} numberOfLines={1}>{set ? chosen[0] : none}</Text>
        {chosen.length > 1 ? <Text style={[st.chip, st.more, { color: b.primary, backgroundColor: b.soft }]}>+{chosen.length - 1}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A choice in a sheet: a tick box (several may be chosen) or a radio mark
 * (one), its name, a line under it and its question count. */
export function CheckRow({ label, sub, count, on, some, radio, onPress, depth = 0, right, testID }: {
  label: string; sub?: string; count?: number; on: boolean; some?: boolean; radio?: boolean; onPress: () => void;
  depth?: number; right?: ReactNode; testID?: string;
}) {
  const b = useBrand();
  const st = useSt();
  const lit = on || some;
  return (
    <View style={[st.check, { paddingLeft: 14 + depth * 20 }]}>
      <Pressable onPress={() => { tap(); onPress(); }} style={st.checkHit} testID={testID}
        accessibilityRole={radio ? "radio" : "checkbox"} accessibilityState={radio ? { selected: on } : { checked: some ? "mixed" : on }} accessibilityLabel={label}>
        <View style={[radio ? st.radio : st.box, lit && { borderColor: b.primary }, lit && !radio && { backgroundColor: b.primary }]}>
          {radio ? (on ? <View style={[st.dot, { backgroundColor: b.primary }]} /> : null)
            : on ? <Icon name="check" size={14} color={b.onPrimary} strokeWidth={3} />
            : some ? <View style={[st.dash, { backgroundColor: b.onPrimary }]} /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.checkText} numberOfLines={2}>{label}</Text>
          {sub ? <Text style={st.sub} numberOfLines={1}>{sub}</Text> : null}
        </View>
        {count != null ? <Text style={st.count}>{n(count)}</Text> : null}
      </Pressable>
      {right}
    </View>
  );
}

export function SearchBox({ value, onChange, placeholder, testID }: { value: string; onChange: (v: string) => void; placeholder: string; testID?: string }) {
  const colors = useColors();
  const st = useSt();
  return (
    <View style={st.search}>
      <Icon name="search" size={18} color={colors.subtle} />
      <TextInput style={st.searchInput} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.subtle}
        autoCorrect={false} autoCapitalize="none" returnKeyType="search" accessibilityLabel={placeholder} testID={testID} />
      {value ? (
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
          <Icon name="x" size={16} color={colors.subtle} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A level of the topic tree: the chevron opens a branch (one at a time on
 * each level, as on the website, so a long syllabus stays short), the box
 * chooses the topic with everything under it. */
export function TopicBranch({ nodes, chosen, onChange, depth = 0 }: {
  nodes: readonly TopicNode[]; chosen: readonly number[]; onChange: (next: number[]) => void; depth?: number;
}) {
  const colors = useColors();
  const st = useSt();
  const [open, setOpen] = useState<number | null>(null);
  const set = new Set(chosen);
  return (
    <>
      {nodes.map((t) => {
        const c = checkedOf(t, set);
        const isOpen = open === t.id;
        return (
          <View key={t.id}>
            <CheckRow label={t.name} count={t.count} on={c === "on"} some={c === "some"} depth={depth} testID={`topic-${t.id}`}
              onPress={() => onChange(toggleNode(t, chosen))}
              right={t.children.length ? (
                <Pressable onPress={() => { tap(); setOpen(isOpen ? null : t.id); }} style={st.twist} hitSlop={4} testID={`open-topic-${t.id}`}
                  accessibilityRole="button" accessibilityState={{ expanded: isOpen }} accessibilityLabel={`${isOpen ? "Close" : "Open"} ${t.name}`}>
                  <Icon name={isOpen ? "up" : "down"} size={18} color={colors.muted} />
                </Pressable>
              ) : <View style={st.twist} />} />
            {isOpen ? <TopicBranch nodes={t.children} chosen={chosen} onChange={onChange} depth={depth + 1} /> : null}
          </View>
        );
      })}
    </>
  );
}

/** A setting on the builder's card: its label and, at the right, its control. */
export function SettingRow({ label, children, last }: { label: string; children: ReactNode; last?: boolean }) {
  const st = useSt();
  return (
    <View style={[st.setting, !last && st.line]}>
      <Text style={st.pickLabel}>{label}</Text>
      {children}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pick: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, paddingHorizontal: 14 },
  pickLabel: { color: colors.text, fontSize: 15.5, fontWeight: "600", flexShrink: 0 },
  pickValue: { flex: 1, flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 6, minWidth: 0 },
  value: { color: colors.muted, fontSize: 14.5, flexShrink: 1 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, overflow: "hidden", fontWeight: "700", fontSize: 14 },
  more: { fontSize: 12.5, paddingHorizontal: 7, flexShrink: 0 },
  check: { flexDirection: "row", alignItems: "center", paddingRight: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  checkHit: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingVertical: 8, paddingRight: 8 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5 },
  dash: { width: 10, height: 2.5, borderRadius: 2 },
  checkText: { color: colors.text, fontSize: 15.5 },
  sub: { color: colors.subtle, fontSize: 12.5, marginTop: 1 },
  count: { color: colors.subtle, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  twist: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 8, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, paddingHorizontal: 12, margin: 12 },
  searchInput: { flex: 1, height: 42, color: colors.text, fontSize: 15.5, padding: 0 },
  setting: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 6 },
}));
