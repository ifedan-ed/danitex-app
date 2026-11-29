// Results for a student or a parent (GET /results/mine): each child, and
// each term whose report card is released, newest first. A term opens the
// report card on the phone (ReportCard below) with its PDF one tap away.
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Group, Loading, Row, SectionTitle, Stat, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles } from "@/lib/theme";
import { useBottomRoom } from "@/lib/bottomRoom";
import { shortDate } from "./calendar";
import { errText } from "./hooks";
import { openPdf } from "./pdf";
import { useState } from "react";

export function Results() {
  const st = useSt();
  const q = useQuery({ queryKey: ["school", "results", "mine"], queryFn: () => api.get("/api/v1/results/mine") });
  // School exams whose results are out (released, whatever the exam's
  // policy), each child's beside their report cards.
  const ex = useQuery({ queryKey: ["school", "exam-results", "mine"], queryFn: () => api.get("/api/v1/exam-results/mine") });
  const people = q.data ?? [];
  const examsOf = new Map((ex.data ?? []).map((s) => [s.student_id, s.exams ?? []]));
  return (
    <Screen title="Results" back={false} refreshing={q.isRefetching || ex.isRefetching} onRefresh={() => { void q.refetch(); void ex.refetch(); }} testID="results">
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !people.length ? <Empty icon="award" title="No results yet" /> : null}
      {people.map((p) => (
        <View key={p.student_id}>
          <SectionTitle title={p.name} right={<Text style={st.adm}>{p.admission_no}</Text>} />
          {(p.terms ?? []).length ? (
            <Group>
              {(p.terms ?? []).map((t, i, all) => (
                <Row key={t.term_id} icon="award" title={t.term} sub={t.session} last={i === all.length - 1} testID={`term-${p.student_id}-${t.term_id}`}
                  onPress={() => router.push({ pathname: "/school/report/[student]", params: { student: String(p.student_id), term: String(t.term_id), name: p.name } })} />
              ))}
            </Group>
          ) : <Text style={st.none}>No report card released yet.</Text>}
          {(examsOf.get(p.student_id) ?? []).length ? (
            // Apart from the terms' card above: it sat glued under it.
            <Group style={{ marginTop: 12 }}>
              {(examsOf.get(p.student_id) ?? []).map((e, i, all) => (
                <Row key={e.exam_id} icon="clipboard" title={e.title} sub={e.subject_name} last={i === all.length - 1} testID={`exam-${p.student_id}-${e.exam_id}`}
                  right={<Text style={st.examScore}>{examLine(e)}</Text>} />
              ))}
            </Group>
          ) : null}
        </View>
      ))}
    </Screen>
  );
}

/** "18/20 · 90% · Distinction", or why there is no score yet. */
export function examLine(e: { pending: number; score: number; max: number; percent: number; grade: string | null; passed: boolean | null }): string {
  if (e.pending > 0) return "Being marked";
  const verdict = e.grade ?? (e.passed === true ? "Pass" : e.passed === false ? "Fail" : null);
  return `${e.score}/${e.max} · ${e.percent}%${verdict ? ` · ${verdict}` : ""}`;
}

/** Days at school: present, and late too, since a pupil who came late
 * came. The PDF card and the website count the same (Attendance.Attended in
 * internal/results/card.go); present alone put 62 where the PDF had 64. */
export function attended(a: { present: number; late: number }): number {
  return a.present + a.late;
}

/** One report card, as a phone reads it best: the average, position and
 * attendance on top, then each subject's total and grade, then the
 * remarks. The full A4 card in the school's colours is the PDF. */
export function ReportCard({ studentId, termId, name }: { studentId: number; termId: number; name: string }) {
  const st = useSt();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  const b = useBrand();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["school", "report", studentId, termId], queryFn: () => api.get("/api/v1/results/report-cards/{id}", { params: { id: studentId }, query: { term_id: termId } }) });
  const card = q.data?.card;
  const pdf = async () => {
    setBusy(true);
    try { await openPdf(`/api/v1/results/report-cards/${studentId}/pdf?term_id=${termId}`, `${name} ${card?.term.name ?? "report"}.pdf`); }
    catch (e) { toast(errText(e), { error: true }); }
    setBusy(false);
  };
  return (
    <Screen title={card ? `${card.term.name}` : "Report card"} refreshing={q.isRefetching} onRefresh={() => q.refetch()}
      footer={card ? <View style={[st.foot, { paddingBottom: footBottom }]}><Button kind="primary" icon="download" label="The full report card (PDF)" busy={busy} onPress={pdf} /></View> : undefined}>
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {card ? (
        <>
          <Text style={st.who}>{`${name} · ${card.class.level} ${card.class.arm} · ${card.term.session}`}</Text>
          <View style={st.stats}>
            <Stat value={`${Math.round(card.average * 10) / 10}`} label="Average" tone={b.primary} />
            {card.position ? <Stat value={`${card.position}`} label={`Position of ${card.ranked || card.class.size}`} /> : null}
            <Stat value={`${attended(card.attendance)}/${card.attendance.days_opened}`} label="Days present" />
          </View>
          <SectionTitle title="Subjects" />
          <Group>
            {(card.subjects ?? []).map((s, i, all) => (
              <View key={s.class_subject_id} style={[st.subj, i < all.length - 1 && st.line]}>
                <View style={{ flex: 1 }}>
                  <Text style={st.subjName}>{s.name}</Text>
                  <Text style={st.adm}>{(s.components ?? []).map((c) => `${c.name} ${c.score ?? "–"}`).join(" · ")}</Text>
                </View>
                <Text style={st.total}>{s.total}</Text>
                <Badge label={s.grade || "–"} tone={/^[AB]/.test(s.grade) ? "ok" : /^F/.test(s.grade) ? "danger" : "neutral"} style={{ minWidth: 40, alignItems: "center", alignSelf: "center" }} />
              </View>
            ))}
          </Group>
          {card.teacher_remark || card.principal_remark ? (
            <>
              <SectionTitle title="Remarks" />
              <Card style={{ marginHorizontal: gutter, gap: 10 }}>
                {card.teacher_remark ? <Text style={st.remark}><Text style={st.bold}>Form teacher: </Text>{card.teacher_remark}</Text> : null}
                {card.principal_remark ? <Text style={st.remark}><Text style={st.bold}>{`${card.school.principal_title || "Principal"}: `}</Text>{card.principal_remark}</Text> : null}
              </Card>
            </>
          ) : null}
          {/* "28 Sept 2026", as every other date in the app, not the API's 2026-09-28. */}
          {card.term.resumes_on ? <Text style={[st.none, { marginTop: 14 }]}>{`Next term begins ${shortDate(card.term.resumes_on)}.`}</Text> : null}
        </>
      ) : null}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  adm: { color: colors.subtle, fontSize: 13 },
  examScore: { color: colors.text, fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  none: { color: colors.muted, fontSize: 14.5, paddingHorizontal: gutter },
  who: { color: colors.muted, fontSize: 14.5, paddingHorizontal: gutter, marginBottom: 12 },
  stats: { flexDirection: "row", gap: 10, paddingHorizontal: gutter },
  subj: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 11 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  subjName: { color: colors.text, fontSize: 15.5, fontWeight: "600" },
  total: { color: colors.text, fontSize: 17, fontWeight: "800", fontVariant: ["tabular-nums"], minWidth: 34, textAlign: "right" },
  remark: { color: colors.text, fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: "700" },
  foot: { padding: gutter, paddingBottom: 24, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
