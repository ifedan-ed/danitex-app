// The "Report a problem" sheet, the same on a mentoring conversation, a
// meeting, its notes and a parent's thread with the school. It says who
// will see the report, and that the person it is about is not told, before
// anything is sent: that is what makes a child willing to press Send.
// A question's report (features/prep/QuestionReport.tsx) is the same sheet
// with the question bank's own reasons.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import { useMutation } from "@tanstack/react-query";
import { SafeAreaView } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { Button, Note, tap, useText, useToast } from "@/components/ui";
import { Field } from "@/features/scholarships/parts";
import { MAX_NOTE, REASONS, reportReady, type Reason } from "@/features/shared/report";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, radius, useColors } from "@/lib/theme";

export type ReportBody<R extends string = Reason> = { reason: R; note?: string };

/** A quiet link that opens the sheet. */
export function ReportLink({ label = "Report a problem", onPress, testID }: { label?: string; onPress: () => void; testID?: string }) {
  const colors = useColors();
  const st = useSt();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" testID={testID} style={st.link}>
      <Icon name="flag" size={15} color={colors.muted} />
      <Text style={st.linkText}>{label}</Text>
    </Pressable>
  );
}

export function ReportProblem<R extends string = Reason>({ open, title, about, who, send, onClose, reasons, ready, testID }: {
  open: boolean; title: string;
  /** The reasons to pick from, and when a report may go; a person's report's by default. */
  reasons?: [R, string][]; ready?: (reason: R | null, note: string) => boolean; testID?: string;
  /** What it is about, as the sheet's first line ("Your conversation with Ada Nwosu"). */
  about: string;
  /** Who will see it, and that the person it is about is not told. */
  who: string;
  send: (body: ReportBody<R>) => Promise<{ message: string }>;
  onClose: () => void;
}) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const toast = useToast();
  const list = reasons ?? (REASONS as [R, string][]);
  const canSend = ready ?? (reportReady as (r: R | null, n: string) => boolean);
  const [reason, setReason] = useState<R | null>(null);
  const [note, setNote] = useState("");
  const done = () => { setReason(null); setNote(""); onClose(); };
  const go = useMutation({
    mutationFn: () => send({ reason: reason!, ...(note.trim() ? { note: note.trim() } : {}) }),
    onSuccess: (r) => { toast(r.message); done(); },
    onError: (e) => toast((e as Error).message, { error: true }),
  });
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={done}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top", "bottom", "left", "right"]} testID={testID}>
        <View style={st.head}>
          <Text style={st.title} accessibilityRole="header">{title}</Text>
          <Pressable onPress={done} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"><Icon name="x" size={24} color={colors.muted} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: gutter, gap: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={text.muted}>{about}</Text>
          <Text style={text.label}>What is the problem?</Text>
          <View style={st.reasons} accessibilityRole="radiogroup">
            {list.map(([r, label]) => {
              const on = reason === r;
              return (
                <Pressable key={r} onPress={() => { tap(); setReason(r); }} accessibilityRole="radio" accessibilityState={{ checked: on }} testID={`report-${r}`}
                  style={[st.reason, on && { borderColor: b.primary, backgroundColor: b.soft }]}>
                  <Icon name={on ? "tickFill" : "tick"} size={22} color={on ? b.primary : colors.borderStrong} />
                  <Text style={st.reasonText}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Field label="What happened" optional={reason !== "other"} multiline value={note} onChangeText={setNote} maxLength={MAX_NOTE}
            placeholder="In your own words" testID="report-note" />
          <Note text={who} />
          <Button kind="primary" icon="send" label="Send the report" disabled={!canSend(reason, note)} busy={go.isPending} onPress={() => go.mutate()} testID="report-send" />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const useSt = makeStyles((colors) => ({
  link: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 6 },
  linkText: { color: colors.muted, fontSize: 14, fontWeight: "600" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter, paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 19, fontWeight: "800" },
  reasons: { gap: 8 },
  reason: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: colors.border, borderRadius: radius, padding: 12,
    backgroundColor: colors.card, minHeight: 52 },
  reasonText: { color: colors.text, fontSize: 15.5, flex: 1 },
}));
