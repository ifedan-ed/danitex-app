// A lesson's place in its subject, as the website's lesson page shows it
// beside the lesson (web/src/readings/ReadingPage.tsx, useLessonMenu): the
// subject's other lessons as sections (a class level's scheme of work term
// by term when the lesson is in one, else the subject's topics) with this
// lesson marked, and the lessons before and after it. On the phone the menu
// is a sheet opened from the lesson's head, which also holds the lesson's
// own contents, so the reader can jump from deep inside a long lesson.
import { useMemo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import type { Reading } from "@/api/learn";
import { Sheet } from "@/components/Sheet";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { useTargets } from "@/features/prep/hooks";
import { lessonLabel, lessonLevel, neighbours, sectionsByScheme, sectionsByTopic, type LessonSection } from "./lessons";
import { topicPath } from "./reading";
import { useReadings, useReadingSubjects, useTopics } from "./queries";

export type LessonPlace = {
  /** "JSS1 Physics", or the subject's name. */
  title: string;
  sections: LessonSection[];
  prev: { id: number; title: string } | null;
  next: { id: number; title: string } | null;
  /** The lesson's topic, "Motion › Kinematics", and its exams and levels. */
  topic: string | null;
  tags: string[];
  /** The subject's screen, at the lesson's level when it has one. */
  subjectRoute: string;
};

/** Everything the lesson needs to place itself, from the reads the subject's
 * screen and Prep already make (the same cache keys), so opening a lesson
 * from its subject asks for nothing new but the lesson. */
export function useLessonPlace(r: Reading | undefined): LessonPlace | null {
  const subjectId = r?.subject_id ?? 0;
  const subjects = useReadingSubjects();
  const topics = useTopics(subjectId);
  const targets = useTargets();
  const level = r ? lessonLevel(r, targets.data ?? []) : undefined;
  // A lesson in a scheme waits for the levels, so it never fetches the
  // whole subject first and its level's lessons a moment later.
  const ready = !!r && (!r.term || targets.isSuccess);
  const others = useReadings(ready ? subjectId : 0, level?.id);
  return useMemo(() => {
    if (!r) return null;
    const subject = subjects.data?.subjects?.find((s) => s.id === r.subject_id);
    const name = subject?.name ?? "Lessons";
    const list = others.data?.readings ?? [];
    const sections = level ? sectionsByScheme(topics.data ?? [], list) : sectionsByTopic(topics.data ?? [], list);
    const near = neighbours(sections, r.id);
    const t = (topics.data ?? []).find((x) => x.id === r.topic_id);
    const tags = (r.target_ids ?? []).map((id) => (targets.data ?? []).find((x) => x.id === id)?.name).filter((n): n is string => !!n);
    const slug = subject?.levels?.find((l) => l.target_id === level?.id)?.slug;
    return {
      title: level ? `${level.name} ${subject?.name ?? ""}`.trim() : name,
      sections,
      prev: near.prev ? { id: near.prev.id, title: near.prev.title } : null,
      next: near.next ? { id: near.next.id, title: near.next.title } : null,
      topic: t ? topicPath(t, topics.data ?? []) : null,
      tags,
      subjectRoute: `/learn/subject/${r.subject_id}${slug ? `?level=${encodeURIComponent(slug)}` : ""}`,
    };
  }, [r, subjects.data, topics.data, targets.data, others.data, level]);
}

/** One entry of the sheet: the one being read is marked, as on the website. */
function Entry({ label, current, sub, onPress }: { label: string; current?: boolean; sub?: boolean; onPress: () => void }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!current }}
      style={({ pressed }) => [st.entry, sub && { paddingLeft: 30 }, current && { backgroundColor: b.soft }, pressed && { backgroundColor: colors.well }]}>
      {current ? <View style={[st.mark, { backgroundColor: b.primary }]} /> : null}
      <Text style={[st.entryText, sub && { fontSize: 14.5, color: colors.muted }, current && { color: b.primary, fontWeight: "700" }]} numberOfLines={2}>
        {plainTitle(label)}
      </Text>
    </Pressable>
  );
}

export function LessonMenu({ open, onClose, place, current, contents, onContents, onLesson, onSubject }: {
  open: boolean; onClose: () => void; place: LessonPlace | null; current: number;
  /** The lesson's own headings (and its worked problems), to jump to. */
  contents: { key: string; label: string; sub?: boolean }[];
  onContents: (key: string) => void; onLesson: (id: number) => void; onSubject: () => void;
}) {
  const st = useSt();
  return (
    <Sheet open={open} title={place?.title ?? "Lessons"} onClose={onClose} tall testID="lesson-menu">
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {contents.length > 1 ? (
          <>
            <Text style={st.group}>In this lesson</Text>
            {contents.map((c) => <Entry key={c.key} label={c.label} sub={c.sub} onPress={() => onContents(c.key)} />)}
          </>
        ) : null}
        {(place?.sections ?? []).map((s) => (
          <View key={s.key}>
            <Text style={st.group}>{plainTitle(s.title)}</Text>
            {s.parts.flatMap((p) => p.readings).map((r) => (
              <Entry key={r.id} label={lessonLabel(r)} current={r.id === current} onPress={() => onLesson(r.id)} />
            ))}
          </View>
        ))}
        {place ? <Entry label="All lessons" onPress={onSubject} /> : null}
      </ScrollView>
    </Sheet>
  );
}

const useSt = makeStyles((colors) => ({
  group: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: 18, paddingTop: 18, paddingBottom: 6 },
  entry: { flexDirection: "row", alignItems: "center", minHeight: 44, paddingHorizontal: 18, paddingVertical: 8 },
  mark: { position: "absolute", left: 0, top: 8, bottom: 8, width: 4, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  entryText: { flex: 1, color: colors.text, fontSize: 15.5 },
}));
