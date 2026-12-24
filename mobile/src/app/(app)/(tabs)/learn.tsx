// Learn: everything a learner reads or watches, as the website's Learn page
// gathers it: lessons by subject (with a search across every lesson, as
// the website's Lessons page has), danitex's videos, and the library. Each
// section shows a few and opens its own full list. A subject whose lessons
// follow a level's scheme of work offers its levels as chips on its tile
// (the website's way in by class level: a JSS1 learner goes straight to
// JSS1's lessons, term by term), and the foot has the website's "Alongside
// your lessons": a practical, a topic to practise, the tutor.
import { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { api } from "@/api/client";
import { Badge, Card, Empty, ErrorBox, Group, Loading, Row, SectionTitle, useText } from "@/components/ui";
import { useColumns } from "@/lib/grid";
import { useDebounced } from "@/lib/useDebounced";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { BookCover } from "@/features/learn/BookCover";
import { useLibrary, useReadingSubjects, useVideoSearch } from "@/features/learn/queries";
import { VideoCard } from "@/features/learn/VideoCard";

export default function Learn() {
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const subjects = useReadingSubjects();
  const videos = useVideoSearch("", 6);
  const library = useLibrary("");
  // Two subjects a row that meet both margins on any width (lib/grid.ts).
  const cols = useColumns(2, GAP, gutter);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([subjects.refetch(), videos.refetch(), library.refetch()]);
    setRefreshing(false);
  };
  const withLessons = (subjects.data?.subjects ?? []).filter((s) => s.readings > 0);
  // A search across every lesson: asked once typing pauses, best match first.
  const [typed, setTyped] = useState("");
  const q = useDebounced(typed);
  const searching = q.length >= 2;
  const found = useQuery({
    queryKey: ["readings", "search", q], enabled: searching, staleTime: 60_000, placeholderData: keepPreviousData,
    queryFn: () => api.get("/api/v1/readings", { query: { q, limit: 30 } }),
  });
  const hits = found.data?.readings ?? [];
  // The search box gives up the keyboard whenever Learn is left (a lesson
  // opened, another tab): an iPhone gives a field that still held it the
  // keyboard back on return, over the tab bar (iPhone test, 2026-11-21).
  const search = useRef<TextInput>(null);
  useFocusEffect(useCallback(() => () => search.current?.blur(), []));
  const subjectName = (id: number) => (subjects.data?.subjects ?? []).find((x) => x.id === id)?.name;

  return (
    <Screen title="Learn" back={false} refreshing={refreshing} onRefresh={refresh}>
      {/* One way into everything worked on the screen, as the website's
          Learn page has one Virtual labs card for its five sections. */}
      <Card style={st.labs} onPress={() => router.push("/learn/labs" as never)} testID="learn-labs">
        <View style={st.labsHead}>
          <View style={[st.subjectIcon, { backgroundColor: b.soft, marginBottom: 0 }]}><Icon name="flask" size={20} color={b.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.subjectName}>Virtual labs</Text>
            <Text style={text.small}>Science benches, photosynthesis, electricity, computer labs and the Body atlas</Text>
          </View>
          <Icon name="right" size={18} color={colors.subtle} />
        </View>
        <View style={st.labsRow}>
          {(["flask", "leaf", "zap", "monitor", "pulse"] as const).map((n) => (
            <View key={n} style={[st.labsDot, { backgroundColor: b.soft }]}><Icon name={n} size={16} color={b.primary} /></View>
          ))}
        </View>
      </Card>
      <SectionTitle title="Lessons" />
      <View style={st.search}>
        <Icon name="search" size={20} color={colors.subtle} />
        <TextInput ref={search} value={typed} maxLength={200} onChangeText={setTyped} placeholder="Search lessons" placeholderTextColor={colors.subtle} style={st.input}
          returnKeyType="search" autoCorrect={false} accessibilityLabel="Search lessons" testID="lessons-search" />
        {typed ? <Pressable onPress={() => setTyped("")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear the search"><Icon name="x" size={18} color={colors.muted} /></Pressable> : null}
      </View>
      {searching ? (
        found.isPending ? <Loading /> : found.error ? <ErrorBox message={found.error.message} onRetry={() => found.refetch()} /> : hits.length === 0 ? (
          <Empty icon="search" title={`No lessons match “${q}”`} text="Try fewer or other words." />
        ) : (
          <Group>
            {hits.map((r, i) => {
              const count = found.data?.topic_videos?.[String(r.topic_id)] ?? 0;
              return (
                <Row key={r.id} icon="doc" title={r.title} sub={[subjectName(r.subject_id), r.summary].filter(Boolean).join(" · ") || null} last={i === hits.length - 1}
                  right={count > 0 ? <Badge tone="info" label={count === 1 ? "Video" : `${count} videos`} /> : null}
                  onPress={() => { search.current?.blur(); router.push(`/learn/lesson/${r.id}`); }} testID={`lesson-hit-${r.id}`} />
              );
            })}
          </Group>
        )
      ) : subjects.isPending ? <Loading /> : subjects.error ? <ErrorBox message={subjects.error.message} onRetry={() => subjects.refetch()} /> : withLessons.length === 0 ? (
        <Empty icon="book" title="No lessons yet" text="Lessons appear here as danitex publishes them." />
      ) : (
        <View style={st.grid} onLayout={cols.onLayout}>
          {withLessons.map((s) => (
            <Card key={s.id} style={[st.subject, { width: cols.itemWidth }]} onPress={() => router.push(`/learn/subject/${s.id}`)} testID={`subject-${s.id}`}>
              <View style={[st.subjectIcon, { backgroundColor: b.soft }]}><Icon name="book" size={20} color={b.primary} /></View>
              <Text style={st.subjectName} numberOfLines={2}>{s.name}</Text>
              <Text style={text.small}>{`${s.readings} lesson${s.readings === 1 ? "" : "s"}`}</Text>
              {(s.levels ?? []).some((l) => l.scheduled > 0) ? (
                <View style={st.levels}>
                  {(s.levels ?? []).filter((l) => l.scheduled > 0).map((l) => (
                    <Pressable key={l.slug} onPress={() => router.push({ pathname: "/learn/subject/[id]", params: { id: String(s.id), level: l.slug } })}
                      style={({ pressed }) => [st.level, { backgroundColor: b.soft }, pressed && { opacity: 0.6 }]} hitSlop={4}
                      accessibilityRole="button" accessibilityLabel={`${s.name}, ${l.name}: ${l.readings} lessons`} testID={`subject-${s.id}-level-${l.slug}`}>
                      <Text style={[st.levelText, { color: b.primary }]}>{l.name}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      )}

      <SectionTitle title="Videos" right={<SeeAll onPress={() => router.push("/learn/videos")} />} />
      {videos.isPending ? <Loading /> : (videos.data ?? []).length === 0 ? (
        <Text style={[text.muted, { paddingHorizontal: gutter }]}>No videos yet.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, gap: 12 }}>
          {(videos.data ?? []).map((v) => <VideoCard key={v.id} video={v} width={240} />)}
        </ScrollView>
      )}

      <SectionTitle title="Library" right={<SeeAll onPress={() => router.push("/learn/library")} />} />
      {library.isPending ? <Loading /> : (library.data ?? []).length === 0 ? (
        <Text style={[text.muted, { paddingHorizontal: gutter }]}>No books on the shelf yet.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: gutter, gap: 14 }}>
          {(library.data ?? []).slice(0, 10).map((t) => (
            <Pressable key={t.slug} onPress={() => router.push(`/learn/book/${t.slug}`)} style={{ width: 112 }} accessibilityRole="button" accessibilityLabel={t.title}>
              <BookCover title={t} width={112} />
              <Text style={st.bookTitle} numberOfLines={2}>{t.title}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <SectionTitle title="Alongside your lessons" />
      <Group>
        <Row icon="flask" title="Do a practical" onPress={() => router.push("/prep/practicals")} testID="learn-practical" />
        <Row icon="target" title="Practise a topic" onPress={() => router.push("/prep/start")} testID="learn-practise" />
        <Row icon="sparkles" title="Ask the AI tutor" last onPress={() => router.navigate("/tutor")} testID="learn-tutor" />
      </Group>
    </Screen>
  );
}

function SeeAll({ onPress }: { onPress: () => void }) {
  const b = useBrand();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <Text style={{ color: b.primary, fontWeight: "700", fontSize: 15 }}>See all</Text>
      <Icon name="right" size={16} color={b.primary} />
    </Pressable>
  );
}

const GAP = 12;

const useSt = makeStyles((colors) => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: gutter },
  // Two tiles a row, their width set from the row (useColumns); a lone
  // subject stays a tile rather than a full-width bar.
  subject: { gap: 6, paddingVertical: 16 },
  subjectIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  subjectName: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  labs: { marginHorizontal: gutter, gap: 12 },
  labsHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  labsRow: { flexDirection: "row", gap: 8, paddingLeft: 50 },
  labsDot: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: gutter, marginBottom: 12, paddingHorizontal: 12, minHeight: 48,
    borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  // At least the box's height, never a fixed one: at the phone's largest
  // text "Search lessons" was cut at the top.
  input: { flex: 1, fontSize: 16, color: colors.text, minHeight: 46, paddingVertical: 8 },
  levels: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  level: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  levelText: { fontSize: 12.5, fontWeight: "700" },
  bookTitle: { color: colors.text, fontSize: 13.5, fontWeight: "600", marginTop: 6 },
}));
