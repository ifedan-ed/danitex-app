// One subject in Browse (web/src/prep/BrowsePage.tsx, SubjectPage): practise
// the whole subject or sit a mock, an exam's past questions by year, and
// each topic with everything under it. Every tap opens the builder filled
// in (startHref), so the learner sees what they are about to start and
// can change it. The exams come first on the phone: a year's paper is what
// a candidate reaches for most, and the topic list can be long, so it is
// the FlatList's rows and only those on screen are drawn.
import { useCallback, useMemo } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useQueries, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Button, Card, Empty, ErrorBox, GroupItem, Loading, Row, SectionTitle, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { questionCount, yearsOf } from "@/features/prep/browse";
import { counts, facetQuery, objectiveTypes, startHref } from "@/features/prep/startForm";
import { buildTree, walk, type TopicNode } from "@/features/prep/topicTree";

const TEN_MIN = 10 * 60_000;

export default function BrowseSubject() {
  const id = Number(useLocalSearchParams<{ subject: string }>().subject);
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const subjects = useQuery({ queryKey: ["qbank", "subjects"], queryFn: () => api.get("/api/v1/qbank/subjects"), staleTime: TEN_MIN });
  const topics = useQuery({ queryKey: ["qbank", "topics", id], queryFn: () => api.get("/api/v1/qbank/topics", { query: { subject_id: id } }), enabled: id > 0, staleTime: TEN_MIN });
  const targets = useQuery({ queryKey: ["qbank", "targets"], queryFn: () => api.get("/api/v1/qbank/targets"), staleTime: TEN_MIN });
  const facets = useQuery({
    queryKey: ["qbank", "facets", "objective", id], enabled: id > 0, staleTime: 60_000,
    queryFn: () => api.get("/api/v1/qbank/questions/facets", { query: facetQuery(id, undefined, objectiveTypes) }),
  });
  const byExam = useMemo(() => counts(facets.data?.target), [facets.data]);
  const exams = useMemo(() => (targets.data ?? []).filter((t) => t.kind === "exam" && (byExam.get(String(t.id)) ?? 0) > 0), [targets.data, byExam]);
  // Each exam's years: one small request each, as the website asks them.
  const years = useQueries({
    queries: exams.map((t) => ({
      queryKey: ["qbank", "facets", "objective", id, t.id], staleTime: 60_000,
      queryFn: () => api.get("/api/v1/qbank/questions/facets", { query: facetQuery(id, t.id, objectiveTypes) }),
    })),
  });
  const rows = useMemo(() => walk(buildTree(topics.data ?? [], counts(facets.data?.topic))), [topics.data, facets.data]);
  const wheel = usePullRefresh(facets.isRefetching || topics.isRefetching, () => { facets.refetch(); topics.refetch(); });

  const topicRow = useCallback(({ item, index }: { item: TopicNode; index: number }) => (
    <GroupItem first={index === 0} last={index === rows.length - 1}>
      <View style={{ paddingLeft: item.trail.length * 16 }}>
        <Row title={item.name} right={<Text style={st.count}>{item.count.toLocaleString("en-GB")}</Text>} last
          onPress={() => router.push(startHref({ subjectId: id, topicIds: walk([item]).map((x) => x.id) }) as never)} testID={`browse-topic-${item.id}`} />
      </View>
    </GroupItem>
  ), [id, rows.length, st]);

  const subject = (subjects.data ?? []).find((s) => s.id === id);
  if (subjects.isPending || topics.isPending || targets.isPending || facets.isPending) return <Screen title="Subject"><Loading /></Screen>;
  const error = subjects.error ?? topics.error ?? targets.error ?? facets.error;
  if (error) return <Screen title="Subject"><ErrorBox message={error.message} onRetry={() => { subjects.refetch(); topics.refetch(); targets.refetch(); facets.refetch(); }} /></Screen>;
  if (!subject) return <Screen title="Subject"><Empty icon="compass" title="No such subject" text="It may have been renamed or removed." /></Screen>;

  const head = (
    <>
      <View style={st.actions}>
        <Button kind="primary" icon="play" label={`Practise ${subject.name}`} style={{ flex: 1.4 }} testID="browse-practise"
          onPress={() => router.push(startHref({ subjectId: id }) as never)} />
        <Button icon="timer" label="Mock" style={{ flex: 1 }} testID="browse-mock"
          onPress={() => router.push(startHref({ subjectId: id, mode: "mock" }) as never)} />
      </View>
      <SectionTitle title="Exams and years" />
      {exams.length === 0 ? (
        <Text style={[text.muted, { paddingHorizontal: gutter }]}>{`No questions in ${subject.name} are tagged with an exam yet.`}</Text>
      ) : (
        <View style={{ gap: 10, paddingHorizontal: gutter }}>
          {exams.map((t, i) => {
            const ys = yearsOf(years[i]?.data?.year);
            return (
              <Card key={t.id} style={{ gap: 10 }}>
                <Pressable onPress={() => router.push(startHref({ subjectId: id, exam: t.slug }) as never)} accessibilityRole="button"
                  style={st.examHead} testID={`browse-exam-${t.slug}`}>
                  <Text style={[text.h2, { flex: 1 }]}>{t.name}</Text>
                  <Text style={st.count}>{questionCount(byExam.get(String(t.id)) ?? 0)}</Text>
                </Pressable>
                {ys.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    {ys.map((y) => (
                      <Pressable key={y.year} onPress={() => router.push(startHref({ subjectId: id, exam: t.slug, years: [y.year] }) as never)}
                        accessibilityRole="button" accessibilityLabel={`${t.name} ${y.year}, ${questionCount(y.count)}`} testID={`browse-year-${t.slug}-${y.year}`}
                        style={({ pressed }) => [st.year, { borderColor: b.line, backgroundColor: pressed ? b.soft : colors.card }]}>
                        <Text style={[st.yearText, { color: b.primary }]}>{y.year}</Text>
                        <Text style={st.yearCount}>{y.count}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
      <SectionTitle title="Topics" />
      {rows.length === 0 ? <Text style={[text.muted, { paddingHorizontal: gutter }]}>No topics with questions yet.</Text> : null}
    </>
  );

  return (
    <Screen title={subject.name} scroll={false}>
      <FlatList data={rows} keyExtractor={(t) => String(t.id)} renderItem={topicRow} ListHeaderComponent={head}
        contentContainerStyle={{ paddingTop: 4, paddingBottom: 40 }} initialNumToRender={14} windowSize={7}
        refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />} />
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  actions: { flexDirection: "row", gap: 10, paddingHorizontal: gutter, paddingTop: 4 },
  examHead: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 },
  count: { color: colors.muted, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  year: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8, alignItems: "center", minWidth: 70 },
  yearText: { fontSize: 16, fontWeight: "800", fontVariant: ["tabular-nums"] },
  yearCount: { color: colors.muted, fontSize: 12, fontVariant: ["tabular-nums"] },
}));
