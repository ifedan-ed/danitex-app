// The science labs: every practical in the bank with a bench, by subject
// (GET /api/v1/prep/labs, so only labs a learner could sit are listed), one
// compact row each, as the website's Virtual labs page lists them as cards.
// A tap starts a practice of that one practical (POST /prep/sessions with
// practical_id) and opens it in the player, where its bench is drawn
// (features/labs/bench). Written practicals with no bench are under
// Practicals, as on the website.
//
// Beside each lab whose practical has a topic, its lesson, as the website's
// Lesson button: the topic's reading (GET /readings/for-topic), opened at
// its Practical work section (at=practical-work; a lesson without one opens
// at its top). Found when pressed, not for every lab on the screen; a topic
// with no lesson says so on the button and is not asked again.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Button, Empty, ErrorBox, Group, Loading, tap, useText } from "@/components/ui";
import { LabKindArt } from "@/features/labs/bench/LabKindArt";
import { labsBySubject } from "@/features/labs/kinds";
import { useStartSession } from "@/features/prep/hooks";
import { gutter, makeStyles, palettes, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";

export default function ScienceLabs() {
  const query = useQuery({ queryKey: ["prep", "labs"], queryFn: () => api.get("/api/v1/prep/labs"), staleTime: 5 * 60_000 });
  const start = useStartSession();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const groups = labsBySubject(query.data ?? []);
  const [noLesson, setNoLesson] = useState<Set<number>>(new Set());
  const lesson = useMutation({
    mutationFn: (topicId: number) => api.get("/api/v1/readings/for-topic", { query: { topic_id: topicId } }),
    onSuccess: (r, topicId) => {
      if (r.reading) router.push({ pathname: "/learn/lesson/[id]", params: { id: String(r.reading.id), at: "practical-work" } });
      else setNoLesson((x) => new Set(x).add(topicId));
    },
  });
  return (
    <Screen title="Science labs" refreshing={query.isRefetching} onRefresh={() => query.refetch()} testID="science-labs">
      <Text style={[text.muted, st.lead]}>
        Real practicals with the apparatus on a bench: set it up, take every reading yourself, fill the table and be marked as the practical paper marks.
      </Text>
      {query.isPending ? <Loading /> : query.error ? <ErrorBox message={query.error.message} onRetry={() => query.refetch()} /> : groups.length === 0 ? (
        <Empty icon="flask" title="No science labs yet" text="The written practicals are under Practicals." />
      ) : groups.map((g) => (
        <View key={g.subjectId} style={{ gap: 8, marginBottom: 14 }}>
          <Text style={st.subject}>{`${g.subject}  ·  ${g.labs.length}`}</Text>
          <Group>
            {g.labs.map(({ lab, title }, i) => {
              const opening = start.isPending && start.variables?.practical_id === lab.question_id;
              return (
                <Pressable key={lab.question_id} disabled={start.isPending} onPress={() => { tap(); start.mutate({ practical_id: lab.question_id }); }}
                  style={({ pressed }) => [st.lab, i < g.labs.length - 1 && st.labLine, pressed && { backgroundColor: colors.well }]}
                  accessibilityRole="button" accessibilityLabel={`Open the bench: ${plainTitle(title)}`} testID={`lab-open-${lab.question_id}`}>
                  <View style={st.art}><LabKindArt kind={lab.kind} size={44} /></View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={st.labTitle}>{plainTitle(title)}</Text>
                    <MathText text={lab.name} style={st.labAim} />
                    {lab.topic ? <Text style={text.small}>{lab.topic}</Text> : null}
                  </View>
                  {lab.topic_id ? (
                    <Pressable onPress={() => { tap(); lesson.mutate(lab.topic_id!); }} disabled={lesson.isPending || noLesson.has(lab.topic_id)} hitSlop={6}
                      style={({ pressed }) => [st.lesson, pressed && { opacity: 0.6 }]} accessibilityRole="button"
                      accessibilityLabel={noLesson.has(lab.topic_id) ? "No lesson yet" : `The lesson: ${plainTitle(title)}`} testID={`lab-lesson-${lab.question_id}`}>
                      {lesson.isPending && lesson.variables === lab.topic_id ? <ActivityIndicator color={colors.primary} />
                        : noLesson.has(lab.topic_id) ? <Text style={st.none}>No lesson yet</Text>
                          : <Icon name="book" size={19} color={colors.primary} />}
                    </Pressable>
                  ) : null}
                  {opening ? <ActivityIndicator color={colors.primary} /> : <Icon name="play" size={18} color={colors.primary} />}
                </Pressable>
              );
            })}
          </Group>
        </View>
      ))}
      <Button label="All practicals" icon="right" onPress={() => router.push("/prep/practicals")} style={{ alignSelf: "flex-start", marginHorizontal: gutter }} />
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  lead: { paddingHorizontal: gutter, marginBottom: 10, lineHeight: 21 },
  subject: { color: colors.subtle, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: gutter },
  lab: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 64 },
  labLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  // The apparatus is drawn in dark ink, as on the website's light stage: in
  // dark it sits on a paper tile, as a picture does (light keeps its well).
  art: { width: 48, height: 48, borderRadius: 10, backgroundColor: colors === palettes.light ? colors.well : colors.paper, alignItems: "center", justifyContent: "center" },
  labTitle: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  lesson: { minWidth: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.well, paddingHorizontal: 8 },
  none: { color: colors.subtle, fontSize: 12, fontWeight: "700" },
  labAim: { color: colors.muted, fontSize: 13, lineHeight: 18 },
}));
