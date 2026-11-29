// Every session, newest first (GET /prep/sessions, paged by before_id):
// finished ones open their result, unfinished ones carry on. A FlatList,
// with the next page asked as the end comes near: a learner who practises
// daily has hundreds, and only the rows on screen are drawn. With none yet,
// Build a session, as the website's empty state offers.
import { useCallback } from "react";
import { router } from "expo-router";
import { FlatList, RefreshControl } from "react-native";
import { useInfiniteQuery } from "@tanstack/react-query";

import type { SessionItem } from "@/api/prep";
import { api } from "@/api/client";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Button, Empty, ErrorBox, GroupItem, Loading } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { SessionRow } from "@/features/prep/SessionRow";

const PAGE = 30;

export default function History() {
  const b = useBrand();
  const q = useInfiniteQuery({
    queryKey: ["prep", "sessions", "history"],
    queryFn: ({ pageParam }) => api.get("/api/v1/prep/sessions", { query: { limit: PAGE, ...(pageParam ? { before_id: pageParam } : {}) } }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last && last.length === PAGE ? last[last.length - 1].id : undefined),
  });
  const rows = (q.data?.pages ?? []).flatMap((p) => p ?? []);
  const wheel = usePullRefresh(q.isRefetching && !q.isFetchingNextPage, () => q.refetch());
  // The last row's rounded foot moves as pages arrive, so `rows.length` is a dependency.
  const row = useCallback(({ item, index }: { item: SessionItem; index: number }) => (
    <GroupItem first={index === 0} last={index === rows.length - 1}><SessionRow s={item} last /></GroupItem>
  ), [rows.length]);
  return (
    <Screen title="History" scroll={false}>
      {q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : (
        <FlatList data={rows} keyExtractor={(s) => String(s.id)} renderItem={row} contentContainerStyle={{ paddingTop: 4, paddingBottom: 40 }}
          onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage(); }}
          ListFooterComponent={q.isFetchingNextPage ? <Loading /> : null}
          ListEmptyComponent={<Empty icon="history" title="No sessions yet"
            action={<Button kind="primary" label="Build a session" icon="play" onPress={() => router.push("/prep/start")} testID="history-build" />} />}
          refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />} />
      )}
    </Screen>
  );
}
