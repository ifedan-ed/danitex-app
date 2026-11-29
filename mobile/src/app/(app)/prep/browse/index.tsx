// Browse (web/src/prep/BrowsePage.tsx): every subject with questions to
// practise and how many, each opening its topics, exams and years. The
// counts are the builder's own (objective questions; practicals have their
// own page), so a number here is what a practice from it deals.
import { useCallback, useMemo } from "react";
import { FlatList, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import type { Subject } from "@/api/prep";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Empty, ErrorBox, GroupItem, Loading, Row } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { counts, facetQuery, objectiveTypes } from "@/features/prep/startForm";
import { questionCount } from "@/features/prep/browse";

export default function Browse() {
  const b = useBrand();
  const subjects = useQuery({ queryKey: ["qbank", "subjects"], queryFn: () => api.get("/api/v1/qbank/subjects"), staleTime: 10 * 60_000 });
  const all = useQuery({
    queryKey: ["qbank", "facets", "objective", null], staleTime: 60_000,
    queryFn: () => api.get("/api/v1/qbank/questions/facets", { query: facetQuery(null, undefined, objectiveTypes) }),
  });
  // Kept while the data stands, so the rows' renderer does too.
  const n = useMemo(() => counts(all.data?.subject), [all.data]);
  const list = useMemo(() => (subjects.data ?? []).filter((s) => (n.get(String(s.id)) ?? 0) > 0), [subjects.data, n]);
  const wheel = usePullRefresh(subjects.isRefetching || all.isRefetching, () => { subjects.refetch(); all.refetch(); });
  const row = useCallback(({ item, index }: { item: Subject; index: number }) => (
    <GroupItem first={index === 0} last={index === list.length - 1}>
      <Row icon="book" title={item.name} sub={questionCount(n.get(String(item.id)) ?? 0)} last
        onPress={() => router.push(`/prep/browse/${item.id}` as never)} testID={`browse-${item.id}`} />
    </GroupItem>
  ), [list.length, n]);
  const error = subjects.error ?? all.error;

  return (
    <Screen title="Browse subjects" scroll={false}>
      {subjects.isPending || all.isPending ? <Loading /> : error ? <ErrorBox message={error.message} onRetry={() => { subjects.refetch(); all.refetch(); }} /> : (
        <FlatList data={list} keyExtractor={(s) => String(s.id)} renderItem={row} contentContainerStyle={{ paddingTop: 4, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />}
          ListEmptyComponent={<Empty icon="compass" title="No practice questions yet" />} />
      )}
    </Screen>
  );
}
