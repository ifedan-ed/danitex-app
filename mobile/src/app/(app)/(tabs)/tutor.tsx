// The AI tutor's front page, as the website's (web/src/tutor/TutorPage.tsx):
// start a conversation (a subject so the tutor keeps to it, and up to three
// exams being prepared for), or go back to one. The tutor itself is not
// redesigned here: the owner calls it perfect; the phone shows it natively.
import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Bar, Button, Card, Chip, Empty, ErrorBox, Group, Loading, Row, SectionTitle, useText } from "@/components/ui";
import { gutter, useColors } from "@/lib/theme";
import { when } from "@/features/shared/when";

export default function Tutor() {
  const colors = useColors();
  const text = useText();
  const qc = useQueryClient();
  const status = useQuery({ queryKey: ["tutor", "status"], queryFn: () => api.get("/api/v1/tutor") });
  const list = useQuery({ queryKey: ["tutor", "conversations"], queryFn: () => api.get("/api/v1/tutor/conversations") });
  const subjects = useQuery({ queryKey: ["qbank", "subjects"], queryFn: () => api.get("/api/v1/qbank/subjects"), staleTime: 10 * 60_000 });
  const targets = useQuery({ queryKey: ["qbank", "targets"], queryFn: () => api.get("/api/v1/qbank/targets"), staleTime: 10 * 60_000 });
  const exams = useMemo(() => (targets.data ?? []).filter((t) => t.kind === "exam"), [targets.data]);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const start = useMutation({
    mutationFn: () => api.post("/api/v1/tutor/conversations", { subject_id: subjectId ?? undefined, targets: chosen }),
    onSuccess: (c) => { qc.invalidateQueries({ queryKey: ["tutor", "conversations"] }); router.push(`/tutor/${c.id}`); },
  });
  const subjectName = (id: number | null | undefined) => (subjects.data ?? []).find((s) => s.id === id)?.name ?? "Any subject";

  if (status.isPending) return <Screen title="Tutor" back={false}><Loading /></Screen>;
  if (status.error) return <Screen title="Tutor" back={false}><ErrorBox message={status.error.message} onRetry={() => status.refetch()} /></Screen>;
  if (!status.data.enabled) {
    return <Screen title="Tutor" back={false}><Empty icon="sparkles" title="The tutor is not available yet" text="Practice and mock exams are open as always."
      action={<Button kind="primary" label="Go to Prep" onPress={() => router.navigate("/")} testID="tutor-go-prep" />} /></Screen>;
  }
  const used = status.data.used_today;
  const allowance = status.data.daily_tokens;

  return (
    <Screen title="Tutor" back={false} refreshing={list.isRefetching} onRefresh={() => { list.refetch(); status.refetch(); }}>
      <Text style={[text.muted, { paddingHorizontal: gutter }]}>
        Ask about anything in your subject: it works through examples step by step, checks your working, draws graphs and builds quizzes for you.
      </Text>
      {status.data.sitting_exam ? <ErrorBox message="The tutor is closed while you are sitting an exam." /> : null}
      <Card style={{ marginHorizontal: gutter, marginTop: 16, gap: 12 }}>
        <Text style={text.h2}>New conversation</Text>
        <Text style={text.label}>Subject</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="Any subject" on={subjectId === null} onPress={() => setSubjectId(null)} />
          {(subjects.data ?? []).map((s) => <Chip key={s.id} label={s.name} on={subjectId === s.id} onPress={() => setSubjectId(s.id)} />)}
        </ScrollView>
        {exams.length ? (
          <>
            <Text style={text.label}>Exams you are preparing for (up to 3)</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {exams.map((t) => (
                <Chip key={t.slug} label={t.name} on={chosen.includes(t.slug)}
                  onPress={() => setChosen((c) => (c.includes(t.slug) ? c.filter((x) => x !== t.slug) : [...c, t.slug].slice(0, 3)))} />
              ))}
            </View>
          </>
        ) : null}
        {start.error ? <Text style={{ color: colors.dangerFg }}>{start.error.message}</Text> : null}
        <Button kind="primary" icon="sparkles" label="Start" busy={start.isPending} disabled={status.data.sitting_exam} onPress={() => start.mutate()} testID="tutor-start" />
        {allowance > 0 ? (
          <View style={{ gap: 6 }}>
            <Bar value={used / allowance} />
            <Text style={text.small}>{`Today: ${Math.min(100, Math.round((used / allowance) * 100))}% of your daily allowance used`}</Text>
          </View>
        ) : null}
      </Card>
      <SectionTitle title="Your conversations" />
      {list.isPending ? <Loading /> : list.error ? <ErrorBox message={list.error.message} onRetry={() => list.refetch()} /> : (list.data ?? []).length === 0 ? (
        <Empty icon="chat" title="No conversations yet" text="Start one above. They stay here to come back to." />
      ) : (
        <Group>
          {(list.data ?? []).map((c, i, all) => (
            <Row key={c.id} icon="chat" title={c.title || "New conversation"} last={i === all.length - 1}
              sub={`${subjectName(c.subject_id)} · ${c.messages} message${c.messages === 1 ? "" : "s"} · ${when(c.updated_at)}`}
              onPress={() => router.push(`/tutor/${c.id}`)} />
          ))}
        </Group>
      )}
    </Screen>
  );
}

