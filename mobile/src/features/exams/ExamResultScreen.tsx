// A student's result (the website's web/src/exams/MyExamResultPage.tsx), as
// the school chose to show it: never, once the exam closes, or straight
// away. Until then the screen says the exam was received.
import { StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { ApiError } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Bar, Button, Card, Empty, ErrorBox, Loading, Note, Stat } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { deadlineNote, receiptText } from "../../../../web/src/exams/receipt";
import { examKeys, exams } from "./api";
import { deviceKey } from "./device";
import type { ExamResult } from "./sitting";

/** Why there is no score to show, for the two refusals that are answers. */
export function noResultText(status: number, message: string): string | null {
  if (status === 403) return "Your school does not show results for this exam here.";
  if (status === 409) return message;
  return null;
}

/** The grade (Distinction, Credit…), pass or fail, or still with the
 * teacher: nothing when the exam has no grades. */
export function verdict(r: Pick<ExamResult, "pass_mark" | "passed" | "pending" | "grade">): { label: string; tone: "ok" | "danger" | "warn" | "neutral" } | null {
  if (r.pending > 0) return r.pass_mark !== null || r.grade !== null ? { label: "Waiting for marking", tone: "warn" } : null;
  if (r.passed === null) return r.grade ? { label: r.grade, tone: "neutral" } : null;
  return { label: r.grade ?? (r.passed ? "Pass" : "Fail"), tone: r.passed ? "ok" : "danger" };
}

export function ExamResultScreen({ id }: { id: number }) {
  const st = useSt();
  const colors = useColors();
  const q = useQuery({ queryKey: examKeys.result(id), queryFn: () => exams.result(id), enabled: id > 0, retry: false, meta: { noPersist: true } });
  // The player can unmount before this screen opens. Its private paper
  // expires at once, so subscribe here and fetch the receipt when needed.
  const receipt = useQuery({
    queryKey: examKeys.paper(id), queryFn: async () => exams.paper(id, await deviceKey()),
    enabled: id > 0, retry: false, staleTime: Infinity, gcTime: 0, meta: { noPersist: true },
  });
  const closed = receipt.data?.status === "in_progress" ? undefined : receipt.data;
  const received = receiptText(closed?.receipt);
  const timedOut = closed?.status === "auto_submitted";
  const ended = closed?.end_reason;
  const endedNote = ended ? <Note tone="warn" text={`Ended by the invigilator. ${ended}`} testID="exam-ended" /> : null;
  // The result took the paper's place on the way here, so Back is the
  // list; opened from a notice there is nothing behind it.
  const back = <Button icon="left" label="Back to my exams" onPress={() => (router.canGoBack() ? router.back() : router.replace("/school/exams" as never))} testID="exam-result-back" />;
  if (q.isPending) return <Screen title="Your result"><Loading label="Loading your result…" /></Screen>;
  if (q.error) {
    const none = noResultText(q.error instanceof ApiError ? q.error.status : 0, q.error.message);
    return (
      <Screen title="Your result" testID="exam-result">
        {endedNote ? <View style={{ marginHorizontal: gutter }}>{endedNote}</View> : null}
        {none && timedOut ? <Note tone="warn" style={st.receipt} text={deadlineNote} /> : null}
        {none && received ? <Note style={st.receipt} text={received} /> : null}
        {none ? <Empty icon={closed && !timedOut ? "tick" : "clock"} title={closed ? "Exam submitted" : "No result yet"} text={none} action={back} /> : <ErrorBox message={q.error.message} onRetry={() => q.refetch()} />}
      </Screen>
    );
  }
  const r = q.data;
  const pct = Math.max(0, Math.min(100, r.percent));
  const v = verdict(r);
  const colour = r.passed === true ? colors.ok : r.passed === false ? colors.danger : undefined;
  return (
    <Screen title="Your result" testID="exam-result">
      <Card style={st.card}>
        <Text style={st.sub}>{r.status === "auto_submitted" ? deadlineNote : "Your exam was received."}</Text>
        {endedNote}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}>
          <Text style={[st.percent, colour ? { color: colour } : null]} accessibilityLabel={`Score ${r.percent} percent`}>{`${r.percent}%`}</Text>
          {v ? <Badge label={v.label} tone={v.tone} style={{ marginBottom: 10 }} /> : null}
        </View>
        <Bar value={pct / 100} colour={colour} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Stat value={`${r.score} of ${r.max}`} label="Score" style={{ flex: 1 }} />
          <Stat value={String(r.answered)} label="Answered" style={{ flex: 1 }} />
          {r.pass_mark !== null ? <Stat value={`${r.pass_mark}%`} label="Pass mark" style={{ flex: 1 }} /> : null}
        </View>
        {(r.sections ?? []).length > 0 ? (
          // An exam in sections: each section's score under the total.
          <View testID="exam-result-sections">
            {(r.sections ?? []).map((sec) => (
              <View key={sec.title} style={st.sectionRow}>
                <Text style={st.sectionTitle} numberOfLines={2}>{sec.title}</Text>
                <Text style={st.sectionScore}>{`${sec.score} / ${sec.max}`}</Text>
                <Text style={st.sectionPct}>{sec.pending > 0 ? "–" : `${sec.percent}%`}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {r.pending > 0 ? <Note text={`${r.pending} answer${r.pending === 1 ? " is" : "s are"} still to be marked by your teacher; the score may go up.`} /> : null}
        {back}
      </Card>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  card: { marginHorizontal: gutter, gap: 14 },
  receipt: { marginHorizontal: gutter, marginBottom: 8 },
  sub: { color: colors.muted, fontSize: 15 },
  percent: { color: colors.text, fontSize: 52, fontWeight: "800", letterSpacing: -1.5 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  sectionTitle: { flex: 1, color: colors.text, fontSize: 15.5 },
  sectionScore: { color: colors.text, fontSize: 15.5, fontWeight: "700", fontVariant: ["tabular-nums"] },
  sectionPct: { width: 48, textAlign: "right", color: colors.muted, fontSize: 14, fontVariant: ["tabular-nums"] },
}));
