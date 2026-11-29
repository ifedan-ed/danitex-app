// One subject's lessons, as the website's subject page lists them
// (web/src/readings/ReadingsSubjectPage.tsx): a section per major topic, its
// subtopics under it, in the topic tree's order. Where the lessons are for
// class levels (JSS1, SS2…), chips choose a level, and a level with a
// scheme of work reads term by term, in week order ("Week 4: …"). A lesson's
// menu opens this screen at its level (?level=jss1).
//
// As on the website (ReadingList): a lesson of the school's own bank says
// "Your school", and one whose topic has danitex videos says how many. The
// head's menu lists the topics (or a level's terms) and scrolls to one, the
// phone's stand-in for the website's topic rail.
import { useCallback, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type ScrollView as Scroller } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Chip, Empty, ErrorBox, Group, Loading, Row, SectionTitle } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { plainTitle } from "@/features/shared/plainMath";
import { gutter, makeStyles } from "@/lib/theme";
import { inOrder, lessonLabel, sectionsByScheme, sectionsByTopic } from "@/features/learn/lessons";
import { useReadings, useReadingSubjects, useTopics } from "@/features/learn/queries";

export default function SubjectLessons() {
  const params = useLocalSearchParams<{ id: string; level?: string }>();
  const subjectId = Number(params.id);
  const subjects = useReadingSubjects();
  const subject = subjects.data?.subjects?.find((s) => s.id === subjectId);
  const levels = subject?.levels ?? [];
  // The level asked for by its slug, until a chip is chosen.
  const [chosen, setChosen] = useState<string | null>(params.level ?? null);
  const level = levels.find((l) => l.slug === chosen);
  const topics = useTopics(subjectId);
  // A level is asked for only once it is known, so ?level=jss1 never shows
  // every level's lessons first.
  const readings = useReadings(chosen && subjects.isPending ? 0 : subjectId, level?.target_id);
  const scheme = !!level && level.scheduled > 0;
  const sections = useMemo(() => {
    const list = readings.data?.readings ?? [];
    return scheme ? sectionsByScheme(topics.data ?? [], list) : sectionsByTopic(topics.data ?? [], list);
  }, [topics.data, readings.data, scheme]);
  const count = useMemo(() => inOrder(sections).length, [sections]);
  const error = topics.error ?? readings.error;
  const videos = (readings.data?.topic_videos ?? {}) as Record<string, number>;
  const b = useBrand();
  const st = useSt();
  const [menu, setMenu] = useState(false);
  // Where each section is drawn in the page, kept without drawing again.
  const scroller = useRef<Scroller>(null);
  const at = useRef(new Map<string, number>());
  const placeAt = useCallback((key: string, y: number) => { at.current.set(key, y); }, []);
  const goTo = (key: string) => {
    const y = at.current.get(key);
    if (y !== undefined) scroller.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  };
  const head = sections.length > 1 ? (
    <Pressable onPress={() => setMenu(true)} style={st.headBtn} accessibilityRole="button" accessibilityLabel={scheme ? "Terms" : "Topics"} hitSlop={4} testID="subject-menu-open">
      <Icon name="lists" size={22} />
    </Pressable>
  ) : undefined;

  return (
    <Screen title={level ? `${level.name} ${subject?.name ?? ""}`.trim() : subject?.name ?? "Lessons"} refreshing={readings.isRefetching} onRefresh={() => readings.refetch()}
      right={head} scrollRef={scroller}>
      {levels.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.levels}>
          <Chip label="All levels" on={!level} onPress={() => setChosen(null)} />
          {levels.map((l) => <Chip key={l.slug} label={l.name} count={l.readings} on={level?.slug === l.slug} onPress={() => setChosen(l.slug)} testID={`level-${l.slug}`} />)}
        </ScrollView>
      ) : null}
      {readings.isPending || topics.isPending ? <Loading /> : error ? <ErrorBox message={error.message} onRetry={() => readings.refetch()} /> : sections.length === 0 ? (
        <Empty icon="book" title="No lessons here yet" text="Practise this subject's questions in the meantime."
          action={<Button kind="primary" icon="play" label="Practise" testID="subject-practise"
            onPress={() => router.push({ pathname: "/prep/start", params: { subject: String(subjectId) } } as never)} />} />
      ) : sections.map((s) => (
        <View key={s.key} onLayout={(e) => placeAt(s.key, e.nativeEvent.layout.y)}>
          <SectionTitle title={s.title} />
          <View style={{ gap: 10 }}>
            {s.parts.map((p) => (
              <View key={p.key} style={{ gap: 6 }}>
                {p.title ? <Text style={st.part}>{p.title}</Text> : null}
                <Group>
                  {p.readings.map((r, i) => (
                    <Row key={r.id} icon="doc" title={scheme ? lessonLabel(r) : r.title} sub={r.summary || null} last={i === p.readings.length - 1}
                      right={<LessonBadges school={r.bank === "school"} videos={videos[String(r.topic_id)] ?? 0} />}
                      onPress={() => router.push(`/learn/lesson/${r.id}`)} testID={`lesson-${r.id}`} />
                  ))}
                </Group>
              </View>
            ))}
          </View>
        </View>
      ))}
      {count ? <Text style={st.foot}>{`${count} lesson${count === 1 ? "" : "s"}`}</Text> : null}
      <Sheet open={menu} title={scheme ? `${level?.name ?? ""} terms`.trim() : "Topics"} onClose={() => setMenu(false)} testID="subject-menu">
        {sections.map((s) => (
          <Pressable key={s.key} accessibilityRole="button" testID={`subject-menu-${s.key}`} style={({ pressed }) => [st.menuRow, pressed && { opacity: 0.6 }]}
            // The sheet closes first, then the page scrolls under it.
            onPress={() => { setMenu(false); setTimeout(() => goTo(s.key), 250); }}>
            <Text style={st.menuText} numberOfLines={2}>{plainTitle(s.title)}</Text>
            <Text style={[st.menuCount, { color: b.primary }]}>{s.parts.reduce((n, p) => n + p.readings.length, 0)}</Text>
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

/** The website's badges on a lesson row, stacked so the title keeps its room. */
function LessonBadges({ school, videos }: { school: boolean; videos: number }) {
  const st = useSt();
  if (!school && videos === 0) return null;
  return (
    <View style={st.badges}>
      {school ? <Badge tone="warn" label="Your school" /> : null}
      {videos > 0 ? <Badge tone="info" label={videos === 1 ? "Video" : `${videos} videos`} /> : null}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  levels: { gap: 8, paddingHorizontal: gutter, paddingVertical: 6 },
  part: { color: colors.muted, fontSize: 14, fontWeight: "700", paddingHorizontal: gutter + 4 },
  headBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", marginRight: 4 },
  badges: { alignItems: "flex-end", gap: 4 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  menuText: { flex: 1, color: colors.text, fontSize: 15.5, fontWeight: "600" },
  menuCount: { fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  foot: { color: colors.subtle, textAlign: "center", marginTop: 18, fontSize: 13 },
}));
