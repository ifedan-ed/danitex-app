// The Inbox (docs/push.md): every notice sent to this person, read here
// whether or not the phone showed it (report cards ready, notices, messages,
// work set, mentoring; danitex Prep's, at the platform, never school
// results, so its empty Inbox says so: emptyInboxText). Newest first, more as the list ends; a tap marks it
// read and opens what it is about; Mark all read clears the count.
import { useMemo } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import type { InboxNotice } from "@/api/learn";
import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { appRouteFor } from "@/lib/push";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { emptyInboxText, INBOX_PAGE, joinPages, kindIcon, nextBefore } from "@/features/shared/inbox";
import { VARIANT } from "@/lib/config";
import { when } from "@/features/shared/when";
import { plainExcerpt, plainTitle } from "@/features/shared/plainMath";

export default function Inbox() {
  const qc = useQueryClient();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const pages = useInfiniteQuery({
    queryKey: ["inbox"],
    queryFn: ({ pageParam }) => api.get("/api/v1/me/inbox", { query: { limit: INBOX_PAGE, ...(pageParam ? { before: pageParam } : {}) } }),
    initialPageParam: 0,
    getNextPageParam: (last) => nextBefore(last),
  });
  const notices = useMemo(() => joinPages(pages.data?.pages ?? []), [pages.data]);
  const unread = pages.data?.pages[0]?.unread ?? 0;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["inbox"] }); qc.invalidateQueries({ queryKey: ["inbox-unread"] }); };
  const readAll = useMutation({ mutationFn: () => api.post("/api/v1/me/inbox/read-all", undefined), onSuccess: refresh });
  const open = (n: InboxNotice) => {
    if (!n.read_at) api.post("/api/v1/me/inbox/{id}/read", undefined, { params: { id: n.id } }).then(refresh).catch(() => {});
    const to = appRouteFor(n.link);
    if (to !== "/inbox") router.push(to as never);
  };
  const wheel = usePullRefresh(pages.isRefetching, () => pages.refetch());
  return (
    <Screen title="Inbox" scroll={false}
      right={unread > 0 ? <Pressable onPress={() => readAll.mutate()} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 10 }}>
        <Text style={{ color: b.primary, fontWeight: "700" }}>Mark all read</Text></Pressable> : null}>
      {pages.isPending ? <Loading /> : pages.error ? <ErrorBox message={pages.error.message} onRetry={() => pages.refetch()} /> : (
        <FlatList data={notices} keyExtractor={(n) => String(n.id)} contentContainerStyle={{ paddingBottom: 40 }}
          // The wheel only for a pull: it stuck at the top when the list reloaded by itself.
          refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />}
          onEndReached={() => { if (pages.hasNextPage && !pages.isFetchingNextPage) pages.fetchNextPage(); }}
          ListEmptyComponent={<Empty icon="bell" title="Nothing here yet" text={emptyInboxText(VARIANT)} />}
          ListFooterComponent={pages.isFetchingNextPage ? <Loading /> : null}
          renderItem={({ item: n }) => (
            <Pressable onPress={() => open(n)} accessibilityRole="button" style={({ pressed }) => [st.item, !n.read_at && { backgroundColor: b.soft }, pressed && { opacity: 0.85 }]}>
              <View style={[st.icon, { backgroundColor: n.read_at ? colors.well : colors.card }]}><Icon name={kindIcon(n.kind)} size={20} color={n.read_at ? colors.muted : b.primary} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[st.title, !n.read_at && { fontWeight: "800" }]} numberOfLines={2}>{plainTitle(n.title)}</Text>
                {n.body ? <Text style={st.body} numberOfLines={3}>{plainExcerpt(n.body)}</Text> : null}
                <Text style={st.when}>{when(n.created_at)}</Text>
              </View>
              {!n.read_at ? <View style={[st.dot, { backgroundColor: b.primary }]} accessibilityLabel="Unread" /> : null}
            </Pressable>
          )} />
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  item: { flexDirection: "row", gap: 12, paddingHorizontal: gutter, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 15.5, fontWeight: "600" },
  body: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  when: { color: colors.subtle, fontSize: 12.5, marginTop: 2 },
  dot: { width: 9, height: 9, borderRadius: 5, marginTop: 6 },
}));
