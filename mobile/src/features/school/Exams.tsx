// A student's exams (GET /exams/mine), as the website's My exams lists
// them (web/src/exams/MyExamsPage.tsx): what can be sat now first, then
// what is coming, then what is over. Each is sat in the app
// (features/exams): the attempt is bound to this phone as it would be to a
// computer.
//
// Two kinds the app does not run: an exam set for Safe Exam Browser, and
// one that uses the camera (a remotely supervised exam is sat in a web
// browser on a computer; the owner, 2026-11-12). Its card says so and why, and
// offers no Start (features/exams/sitting.ts notInApp).
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { Icon, type IconName } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Loading, SectionTitle } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { examKeys, exams } from "@/features/exams/api";
import { myExamAction, myExamGroup, notInApp, windowText, type MyExam, type MyExamGroup } from "@/features/exams/sitting";
import { errText } from "./hooks";

// Headings only: the cards say the rest (UI text kept to labels).
const GROUPS: { key: MyExamGroup; title: string; icon: IconName }[] = [
  { key: "now", title: "Open now", icon: "play" },
  { key: "soon", title: "Coming up", icon: "calendar" },
  { key: "done", title: "Done", icon: "tick" },
];

export function Exams() {
  // Asked again each minute, as the website does: an exam opens on the
  // server's clock, and Start should appear without a pull.
  const q = useQuery({ queryKey: examKeys.mine, queryFn: exams.mine, refetchInterval: 60_000 });
  const rows = q.data ?? [];
  return (
    <Screen title="My exams" refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="exams">
      {q.isPending ? <Loading /> : null}
      {q.error ? <ErrorBox message={errText(q.error)} onRetry={() => q.refetch()} /> : null}
      {q.data && !rows.length ? <Empty icon="timer" title="No exams yet" /> : null}
      {GROUPS.map((g) => {
        // What can be started here first; what the app does not run
        // (Safe Exam Browser's, the camera's) after them.
        const mine = rows.filter((e) => myExamGroup(e) === g.key).sort((a, b) => Number(notInApp(a) !== null) - Number(notInApp(b) !== null));
        if (!mine.length) return null;
        return (
          <View key={g.key}>
            <SectionTitle title={`${g.title} (${mine.length})`} />
            {mine.map((e) => <ExamCard key={e.id} exam={e} icon={g.icon} live={g.key === "now"} />)}
          </View>
        );
      })}
    </Screen>
  );
}

function ExamCard({ exam: e, icon, live }: { exam: MyExam; icon: IconName; live: boolean }) {
  const colors = useColors();
  const st = useSt();
  const act = myExamAction(e);
  const not = notInApp(e);
  // What the app does not run stops a start or a continue here, never a
  // result.
  const blocked = not !== null && act.to === "sit";
  const open = () => router.push((act.to === "result" ? `/school/exam/${e.id}/result` : `/school/exam/${e.id}`) as never);
  return (
    <Card style={[st.card, live && !blocked && st.live]} testID={`exam-${e.id}`}>
      <View style={st.head}>
        <View style={[st.icon, live && !blocked && { backgroundColor: colors.okBg }]}><Icon name={blocked ? (not.why === "seb" ? "shield" : "camera") : icon} size={18} color={blocked ? colors.warnFg : live ? colors.ok : colors.muted} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.title}>{e.title}</Text>
          <Text style={st.meta}>{`${e.subject_name} · ${e.duration_minutes} min`}</Text>
        </View>
        {!act.to ? <Badge label={act.label} tone={act.tone === "wait" ? "info" : "neutral"} /> : null}
      </View>
      <Text style={st.meta}>{windowText(e.opens_at, e.closes_at)}</Text>
      {blocked ? (
        <View style={st.not} testID={`exam-${e.id}-${not.why}`}>
          {/* The heading says it ("Not in this app: sit it on a computer");
              the exam's own page keeps the longer reason. */}
          <Text style={st.notTitle}>{not.title}</Text>
        </View>
      ) : act.to ? (
        <Button kind={act.tone === "go" ? "primary" : "quiet"} icon={act.to === "result" ? "chart" : "play"} label={act.label} onPress={open}
          accessibilityLabel={`${act.label}: ${e.title}`} testID={`exam-${e.id}-open`} />
      ) : null}
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  card: { marginHorizontal: gutter, marginBottom: 12, gap: 8 },
  live: { borderColor: colors.okBd, borderWidth: 1.5 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  title: { color: colors.text, fontSize: 16.5, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 14 },
  not: { gap: 4, padding: 12, borderRadius: 12, backgroundColor: colors.warnBg, borderWidth: 1, borderColor: colors.warnBd },
  notTitle: { color: colors.warnFg, fontSize: 14.5, fontWeight: "800" },
}));
