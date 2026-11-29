// All of danitex's videos, newest first, with a search by words in the
// title, topic or subject (the same search the tutor's find_videos makes)
// and, as on the website (web/src/learn/WatchPage.tsx), a chip per subject
// that has a video, so a chip never leads to nothing.
//
// The list is a FlatList: forty cards drawn at once made the first scroll
// stutter on a cheap phone. The search box sits in the list's header and
// the list is always mounted, so the box keeps the keyboard while answers
// come in; the last answer stays on screen while the next is asked
// (keepPreviousData) rather than blinking away to a spinner.
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import type { VideoHit } from "@/api/learn";
import { Icon } from "@/components/Icon";
import { Screen, usePullRefresh } from "@/components/Screen";
import { Button, Chip, Empty, ErrorBox, Loading, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useDebounced } from "@/lib/useDebounced";
import { VideoCard } from "@/features/learn/VideoCard";
import { subjectsOf } from "@/features/learn/video";

// A row has no colour of its own (VideoCard takes the scheme itself), so its
// spacing is a plain sheet and the renderer stays one function for the list.
const renderVideo = ({ item }: { item: VideoHit }) => <View style={rows.item}><VideoCard video={item} /></View>;

export default function Videos() {
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const [typed, setTyped] = useState("");
  const q = useDebounced(typed);
  const [subject, setSubject] = useState<number | null>(null);
  // The newest videos, for the subject chips (and the list when nothing is chosen).
  const all = useQuery({ queryKey: ["videos", "search", "", 40, null], queryFn: () => api.get("/api/v1/videos/search", { query: { limit: 40 } }), staleTime: 60_000 });
  const narrowed = q !== "" || subject !== null;
  const found = useQuery({
    queryKey: ["videos", "search", q, 40, subject], enabled: narrowed, staleTime: 60_000, placeholderData: keepPreviousData,
    queryFn: () => api.get("/api/v1/videos/search", { query: { q: q || undefined, limit: 40, ...(subject ? { subject_id: subject } : {}) } }),
  });
  const results = narrowed ? found : all;
  const subjects = useMemo(() => subjectsOf(all.data ?? []), [all.data]);
  const wheel = usePullRefresh(results.isRefetching, () => results.refetch());
  const heading = q ? `Results for “${q}”` : subject !== null ? `${subjects.find(([id]) => id === subject)?.[1] ?? "Subject"} videos` : null;

  const head = (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <View style={st.search}>
        <Icon name="search" size={20} color={colors.subtle} />
        <TextInput value={typed} onChangeText={setTyped} placeholder="Search videos" placeholderTextColor={colors.subtle}
          style={st.input} returnKeyType="search" autoCorrect={false} accessibilityLabel="Search videos" testID="videos-search" />
        {typed ? <Pressable onPress={() => setTyped("")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear the search" testID="videos-clear"><Icon name="x" size={18} color={colors.muted} /></Pressable> : null}
      </View>
      {subjects.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }} keyboardShouldPersistTaps="handled">
          <Chip label="All" on={subject === null} onPress={() => setSubject(null)} />
          {subjects.map(([id, name]) => <Chip key={id} label={name} on={subject === id} onPress={() => setSubject(subject === id ? null : id)} testID={`videos-subject-${id}`} />)}
        </ScrollView>
      ) : null}
      {heading ? <Text style={[text.label, { paddingHorizontal: gutter }]}>{heading}</Text> : null}
    </View>
  );
  const empty = results.isPending ? <Loading /> : results.error ? <ErrorBox message={results.error.message} onRetry={() => results.refetch()} />
    : narrowed ? (
      // A search or a subject that finds nothing offers the way back to
      // every video, as the website's "Show all videos" does.
      <Empty icon="search" title={q ? `No videos match “${q}”` : "No videos in this subject yet"}
        action={<Button label="Show all videos" onPress={() => { setTyped(""); setSubject(null); }} testID="videos-show-all" />} />
    ) : <Empty icon="video" title="No videos yet" />;

  return (
    <Screen title="Videos" scroll={false}>
      <FlatList data={results.error ? [] : results.data ?? []} keyExtractor={(v) => String(v.id)} renderItem={renderVideo}
        ListHeaderComponent={head} ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ paddingBottom: 40 }}
        initialNumToRender={4} windowSize={5}
        refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} />} />
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  search: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: gutter, paddingHorizontal: 12, height: 48,
    borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.input },
  input: { flex: 1, fontSize: 16, color: colors.text, height: 46 },
}));

const rows = StyleSheet.create({
  item: { paddingHorizontal: gutter, paddingBottom: 14 },
});
