// The forums' notifications (web/src/forum/NotificationsPage.tsx): replies,
// quotes, mentions, accepted answers and study groups, newest first, thirty
// at a time as the list scrolls. Tapping one marks it read and opens its
// thread or group; Mark all read clears the lot. Pull to refresh only on a
// pull (usePullRefresh), never by itself.
import { useCallback } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import type { components } from "@/api/schema";
import { api } from "@/api/client";
import { Icon, type IconName } from "@/components/Icon";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Empty, ErrorBox, Loading } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { notificationLine } from "@/features/learn/forum";
import { plainTitle } from "@/features/shared/plainMath";
import { when } from "@/features/shared/when";

type Note = components["schemas"]["ForumNotification"];
const PAGE = 30;
const ICONS: Record<Note["kind"], IconName> = { reply: "chat", quote: "chat", mention: "user", accepted: "check", group_request: "users", group_joined: "users" };

export default function ForumNotifications() {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const qc = useQueryClient();
  const list = useInfiniteQuery({
    queryKey: ["forums", "notifications"],
    queryFn: ({ pageParam }) => api.get("/api/v1/forums/notifications", { query: pageParam ? { before_id: pageParam } : {} }),
    initialPageParam: 0,
    getNextPageParam: (last) => ((last ?? []).length === PAGE ? (last ?? [])[PAGE - 1]?.id : undefined),
  });
  const read = useMutation({
    mutationFn: (body: { ids?: number[]; all?: boolean }) => api.post("/api/v1/forums/notifications/read", body),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["forums", "notifications"] }); qc.invalidateQueries({ queryKey: ["forums", "me"] }); },
  });
  const all = (list.data?.pages ?? []).flatMap((p) => p ?? []);
  const unread = all.some((n) => !n.read_at);
  const wheel = usePullRefresh(list.isRefetching, () => list.refetch());
  const open = useCallback((n: Note) => {
    if (!n.read_at) read.mutate({ ids: [n.id] });
    router.push(notificationLine(n).route as never);
  }, [read]);
  const row = useCallback(({ item: n }: { item: Note }) => (
    <Pressable onPress={() => open(n)} accessibilityRole="button" testID={`forum-note-${n.id}`}
      style={({ pressed }) => [st.item, !n.read_at && { backgroundColor: b.soft }, pressed && { opacity: 0.85 }]}>
      <View style={[st.icon, { backgroundColor: n.read_at ? colors.well : colors.card }]}><Icon name={ICONS[n.kind] ?? "chat"} size={19} color={n.read_at ? colors.muted : b.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[st.title, !n.read_at && { fontWeight: "800" }]} numberOfLines={3}>{plainTitle(notificationLine(n).text)}</Text>
        <Text style={st.when}>{when(n.created_at)}</Text>
      </View>
      {!n.read_at ? <View style={[st.dot, { backgroundColor: b.primary }]} accessibilityLabel="Unread" /> : null}
    </Pressable>
  ), [b, colors, st, open]);
  return (
    <Screen title="Notifications" scroll={false}
      right={unread ? <Pressable onPress={() => read.mutate({ all: true })} hitSlop={8} accessibilityRole="button" style={{ paddingHorizontal: 10 }} testID="forum-notes-all">
        <Text style={{ color: b.primary, fontWeight: "700" }}>Mark all read</Text></Pressable> : null}>
      {list.isPending ? <Loading /> : list.error ? <ErrorBox message={list.error.message} onRetry={() => list.refetch()} /> : (
        <FlatList data={all} keyExtractor={(n) => String(n.id)} renderItem={row} contentContainerStyle={{ paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />}
          onEndReached={() => { if (list.hasNextPage && !list.isFetchingNextPage) list.fetchNextPage(); }}
          ListEmptyComponent={<Empty icon="bell" title="Nothing yet" text="When someone replies to you, mentions you or accepts your answer, it shows here." />}
          ListFooterComponent={list.isFetchingNextPage ? <Loading /> : null} />
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: gutter, paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 15.5 },
  when: { color: colors.subtle, fontSize: 12.5 },
  dot: { width: 9, height: 9, borderRadius: 5 },
}));
