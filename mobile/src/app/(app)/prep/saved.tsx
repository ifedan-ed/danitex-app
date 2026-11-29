// Saved questions (GET /prep/bookmarks): each with its answer and why,
// filtered by subject, and taken out with Remove. Read on the bus, with the
// cache keeping the last page on the phone.
//
// A FlatList, and the next page asked as the end comes near: each saved
// question is a whole question with its explanation, its videos and Ask
// about this, and drawing every one at once made a long list stutter.
// Changing the subject keeps the last list until the new one is in.
//
// As the website's: how many are saved (in the subject chosen), each
// question's subject beside when it was saved, and with none, Practise.
import { memo, useCallback, useState } from "react";
import { router } from "expo-router";
import { FlatList, RefreshControl, ScrollView, Text, View } from "react-native";
import { keepPreviousData, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";

import type { SavedQuestion } from "@/api/prep";
import { request, api } from "@/api/client";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Button, Chip, Empty, ErrorBox, Loading, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useSubjectName, useSubjects } from "@/features/prep/hooks";
import { QuestionView, RevealPanel } from "@/features/prep/QuestionView";
import { RevealExtras } from "@/features/prep/RevealExtras";
import { aboutQuestion } from "@/features/learn/ask";
import { gutter, makeStyles } from "@/lib/theme";

const PAGE = 20;

/** One saved question; drawn again only when it changes. */
/** The line over a saved question: its subject, when it was saved. */
export function savedLabel(subject: string, savedAt: string): string {
  const day = new Date(savedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return subject ? `${subject} · Saved ${day}` : `Saved ${day}`;
}

const Saved1 = memo(function Saved1({ it, i, subject, onRemove }: { it: SavedQuestion; i: number; subject: string; onRemove: (id: number) => void }) {
  const st = useSt();
  return (
    <View style={st.item}>
      <QuestionView question={it.question} label={savedLabel(subject, it.saved_at)}
        given={it.reveal.correct_answer} correct reveal={it.reveal} locked testID={`saved-${i}`} />
      <RevealPanel reveal={it.reveal} correct={null} given={null} about={aboutQuestion(it.question_id, it.question, null, it.reveal.correct_answer)} />
      <RevealExtras questionId={it.question_id} />
      <Button small kind="danger" label="Remove" icon="trash" onPress={() => onRemove(it.question_id)} style={{ alignSelf: "flex-start" }} />
    </View>
  );
});

export default function Saved() {
  const b = useBrand();
  const st = useSt();
  const [subject, setSubject] = useState<number | null>(null);
  const subjects = useSubjects();
  const subjectName = useSubjectName();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useInfiniteQuery({
    queryKey: ["prep", "saved", subject],
    queryFn: ({ pageParam }) => api.get("/api/v1/prep/bookmarks", { query: { limit: PAGE, offset: pageParam, ...(subject ? { subject_id: subject } : {}) } }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => { const got = all.reduce((n, p) => n + (p.items ?? []).length, 0); return got < last.total ? got : undefined; },
    placeholderData: keepPreviousData,
  });
  const items = (q.data?.pages ?? []).flatMap((p) => p.items ?? []);
  const total = q.data?.pages[0]?.total ?? 0;
  const remove = useCallback(async (id: number) => {
    try {
      await request({ method: "DELETE", path: `/api/v1/prep/bookmarks/${id}` });
      qc.invalidateQueries({ queryKey: ["prep", "saved"] });
      toast("Taken out of Saved questions");
    } catch (e) { toast((e as Error).message, { error: true }); }
  }, [qc, toast]);
  const row = useCallback(({ item, index }: { item: SavedQuestion; index: number }) => <Saved1 it={item} i={index} subject={subjectName(item.question.subject_id)} onRemove={remove} />, [remove, subjectName]);
  const wheel = usePullRefresh(q.isRefetching && !q.isFetchingNextPage, () => q.refetch());
  const chips = (
    <View style={{ paddingBottom: 12, gap: 6 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}>
        <Chip label="All" on={subject === null} onPress={() => setSubject(null)} />
        {(subjects.data ?? []).map((s) => <Chip key={s.id} label={s.name} on={subject === s.id} onPress={() => setSubject(s.id)} />)}
      </ScrollView>
      {q.data && total > 0 ? <Text style={st.count} testID="saved-count">{`${total.toLocaleString("en-GB")} saved`}</Text> : null}
    </View>
  );
  const empty = q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} />
    : <Empty icon="bookmark" title={subject ? "Nothing saved in this subject" : "Nothing saved yet"} text="Tap Save under a question's explanation to keep it here."
      action={<Button kind="primary" label="Practise" icon="play" onPress={() => router.push("/prep/start")} testID="saved-practise" />} />;
  return (
    <Screen title="Saved questions" scroll={false}>
      <FlatList data={q.error ? [] : items} keyExtractor={(it) => String(it.question_id)} renderItem={row}
        ListHeaderComponent={chips} ListEmptyComponent={empty} contentContainerStyle={{ paddingBottom: 40 }}
        initialNumToRender={3} windowSize={5}
        onEndReachedThreshold={1.5} onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage(); }}
        ListFooterComponent={q.isFetchingNextPage ? <Loading /> : null}
        refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />} />
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  item: { gap: 8, paddingHorizontal: gutter, paddingBottom: 22 },
  count: { color: colors.muted, fontSize: 13.5, fontWeight: "700", paddingHorizontal: gutter, fontVariant: ["tabular-nums"] },
}));
