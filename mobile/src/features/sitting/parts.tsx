// The pieces of a paper being sat, shared by the scholarship paper
// (app/(app)/scholarships/sit.tsx) and a school's exam
// (features/exams/ExamPlayer.tsx), so the two look and work the same: the
// clock, the line that says where you are and opens the question grid, an
// option to tap, the bar at the foot, the grid of every question, and the
// question asked before submitting. Each paper keeps its own rules (how it
// saves, what its clock runs on); these only draw.
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/Modal";

import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button, ErrorBox, tap, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSidePadding } from "@/lib/page";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { useBottomRoom } from "@/lib/bottomRoom";
import { optionMaths } from "@/lib/math/option";

const LETTERS = "ABCDEFGHIJ";

/** The time left, in the screen's head. `tone` colours it as it runs low. */
export function ClockPill({ label, tone = "calm", spoken, testID }: { label: string; tone?: "calm" | "warning" | "danger"; spoken: string; testID?: string }) {
  const colors = useColors();
  const st = useSt();
  const fg = tone === "danger" ? colors.dangerFg : tone === "warning" ? colors.warnFg : colors.text;
  return (
    <View style={[st.clock, tone === "danger" && { backgroundColor: colors.dangerBg }, tone === "warning" && { backgroundColor: colors.warnBg }]} accessibilityLabel={spoken}>
      <Icon name="timer" size={16} color={fg} />
      <Text style={[st.clockText, { color: fg }]} testID={testID}>{label}</Text>
    </View>
  );
}

/** Under the head: the paper's name and "Question 3 of 40 · 12 answered".
 * A tap opens the grid of every question. */
export function WhereLine({ name, line, onPress, disabled }: { name: string; line: string; onPress: () => void; disabled?: boolean }) {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityState={{ disabled: !!disabled }}
      style={st.where} accessibilityRole="button" accessibilityLabel={`${line}. Show all the questions`}>
      <View style={{ flex: 1 }}>
        <Text style={st.paperName} numberOfLines={1}>{plainTitle(name)}</Text>
        <Text style={text.muted}>{line}</Text>
      </View>
      <Icon name="grid" size={18} color={colors.muted} />
    </Pressable>
  );
}

/** The options of a question to choose one of. `letters` puts A, B, C in
 * the mark, as an exam's answer sheet has them. */
export function ChoiceList({ options, value, onPick, disabled, letters, testIDPrefix }: {
  options: readonly string[]; value: string; onPick: (option: string) => void; disabled?: boolean; letters?: boolean; testIDPrefix: string;
}) {
  const b = useBrand();
  const st = useSt();
  return (
    <View style={{ gap: 10 }} accessibilityRole="radiogroup">
      {options.map((o, i) => {
        const on = value === o;
        return (
          <Pressable key={`${i}-${o}`} onPress={() => { tap(); onPick(o); }} disabled={disabled} style={[st.option, on && { borderColor: b.primary, backgroundColor: b.soft }]}
            accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !!disabled }} aria-checked={on} testID={`${testIDPrefix}-${i}`}>
            {letters ? (
              <View style={[st.letter, on && { backgroundColor: b.primary, borderColor: b.primary }]}>
                <Text style={[st.letterText, on && { color: b.onPrimary }]}>{LETTERS[i] ?? "•"}</Text>
              </View>
            ) : (
              <View style={[st.dot, on && { borderColor: b.primary }]}>{on ? <View style={[st.dotOn, { backgroundColor: b.primary }]} /> : null}</View>
            )}
            <View style={{ flex: 1 }}><MathText text={optionMaths(o)} style={st.optionText} /></View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The bar at the foot: Previous, whatever the paper puts in the middle
 * (an exam's Flag), and Next, which is Submit on the last question. */
export function PaperBar({ first, last, onPrevious, onNext, onSubmit, middle, submitLabel = "Submit", disabled, testIDPrefix }: {
  first: boolean; last: boolean; onPrevious: () => void; onNext: () => void; onSubmit: () => void; middle?: ReactNode; submitLabel?: string; disabled?: boolean; testIDPrefix: string;
}) {
  // Over the gesture bar, not under it (lib/bottomRoom).
  const bottom = useBottomRoom(12);
  const colors = useColors();
  const st = useSt();
  return (
    <View style={[st.bar, { paddingBottom: bottom }]} testID={`${testIDPrefix}-bar`}>
      {middle ? (
        // With something in the middle there is no room for the word on a
        // phone: Previous is its arrow.
        <Pressable onPress={onPrevious} disabled={first || disabled} accessibilityRole="button" accessibilityLabel="Previous question"
          accessibilityState={{ disabled: first || !!disabled }} style={[st.arrow, (first || disabled) && { opacity: 0.4 }]} testID={`${testIDPrefix}-previous`}>
          <Icon name="left" size={22} color={colors.text} />
        </Pressable>
      ) : <Button label="Previous" icon="left" disabled={first || disabled} onPress={onPrevious} style={{ flex: 1 }} testID={`${testIDPrefix}-previous`} />}
      {middle}
      {last
        ? <Button kind="primary" icon="check" label={submitLabel} disabled={disabled} onPress={onSubmit} style={{ flex: 1 }} testID={`${testIDPrefix}-submit`} />
        : <Button kind="primary" label="Next" disabled={disabled} onPress={onNext} style={{ flex: 1 }} testID={`${testIDPrefix}-next`} />}
    </View>
  );
}

export type GridCell = { key: number; number: number; answered: boolean; flagged?: boolean; label: string };

/** Every question as a square: answered tinted, flagged ringed in gold,
 * the one in hand ringed dark. A tap goes to it. */
export function QuestionGrid({ visible, onClose, cells, current, onGo, summary, groups, children }: {
  visible: boolean; onClose: () => void; cells: readonly GridCell[]; current: number; onGo: (index: number) => void; summary: string;
  /** A paper in sections: a grid under each section's name, as the numbers
   * start again in each (an exam's, docs/exams.md "Sections"). */
  groups?: readonly { title: string; start: number; count: number; answered: number }[];
  children?: ReactNode;
}) {
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const sides = useSidePadding(20);
  // One square, the same in a sectioned paper and a plain one. A flag is
  // drawn in the corner as well as the gold ring: the dark ring of the
  // question in hand replaced the gold one, so a flagged question you were
  // on showed no flag at all.
  const cell = (c: GridCell, i: number, testID: string) => (
    <Pressable key={c.key} onPress={() => onGo(i)} accessibilityRole="button" accessibilityLabel={c.label} testID={testID}
      style={[st.cell, c.answered && { backgroundColor: b.soft, borderColor: b.primary }, c.flagged && { borderWidth: 2, borderColor: colors.gold }, i === current && { borderWidth: 2, borderColor: colors.text }]}>
      <Text style={[st.cellText, c.answered && { color: b.primary }]}>{c.number}</Text>
      {c.flagged ? <View style={st.cellFlag} testID={`${testID}-flag`}><Icon name="flag" size={11} color={colors.goldInk} /></View> : null}
    </Pressable>
  );
  if (groups?.length) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={[st.scrim, sides]} onPress={onClose}>
          <Pressable style={st.dialog} onPress={() => {}}>
            <Text style={text.h2}>The questions</Text>
            <Text style={text.small}>{summary}</Text>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 12 }}>
              {groups.map((g) => (
                <View key={g.title} style={{ gap: 6 }}>
                  <View style={st.groupHead}>
                    <Text style={st.groupTitle} numberOfLines={1}>{g.title}</Text>
                    <Text style={st.groupCount}>{g.answered}/{g.count}</Text>
                  </View>
                  <View style={st.grid}>{cells.slice(g.start, g.start + g.count).map((c, k) => cell(c, g.start + k, `grid-at-${g.start + k}`))}</View>
                </View>
              ))}
            </ScrollView>
            {children}
            <Button label="Close" onPress={onClose} />
          </Pressable>
        </Pressable>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[st.scrim, sides]} onPress={onClose}>
        <Pressable style={st.dialog} onPress={() => {}}>
          <Text style={text.h2}>The questions</Text>
          <Text style={text.small}>{summary}</Text>
          <View style={st.grid}>
            {cells.map((c, i) => cell(c, i, `grid-${c.number}`))}
          </View>
          {children}
          <Button label="Close" onPress={onClose} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** "Submit your paper?": what is still open, then yes or keep going. */
export function ConfirmSubmit({ visible, title, message, busy, error, onConfirm, onCancel, confirmLabel = "Yes, submit", cancelLabel = "Keep going", children, testID }: {
  visible: boolean; title: string; message: string; busy: boolean; error?: string | null; onConfirm: () => void; onCancel: () => void;
  confirmLabel?: string; cancelLabel?: string; children?: ReactNode; testID: string;
}) {
  const text = useText();
  const st = useSt();
  const sides = useSidePadding(20);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[st.scrim, sides]}>
        <View style={st.dialog}>
          <Text style={text.h2}>{title}</Text>
          {children}
          <Text style={text.body}>{message}</Text>
          {error ? <ErrorBox message={error} /> : null}
          <Button kind="primary" label={busy ? "Submitting…" : confirmLabel} busy={busy} onPress={onConfirm} testID={testID} />
          <Button label={cancelLabel} disabled={busy} onPress={onCancel} />
        </View>
      </View>
    </Modal>
  );
}

const useSt = makeStyles((colors) => ({
  clock: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, height: 34, borderRadius: 17, backgroundColor: colors.well, marginRight: 8 },
  clockText: { fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  where: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  paperName: { color: colors.text, fontSize: 15, fontWeight: "700" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, padding: 12, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  optionText: { color: colors.text, fontSize: 16, lineHeight: 22 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  dotOn: { width: 11, height: 11, borderRadius: 6 },
  letter: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  letterText: { color: colors.muted, fontWeight: "800", fontSize: 14 },
  bar: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, paddingHorizontal: gutter, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  arrow: { width: 52, height: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  scrim: { flex: 1, backgroundColor: colors.scrim, justifyContent: "center", padding: 20 },
  dialog: { backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  cellText: { color: colors.text, fontWeight: "700", fontSize: 15 },
  cellFlag: { position: "absolute", top: 2, right: 2 },
  groupHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 8 },
  groupTitle: { flex: 1, color: colors.text, fontWeight: "700", fontSize: 15 },
  groupCount: { color: colors.muted, fontSize: 13, fontVariant: ["tabular-nums"] },
}));
