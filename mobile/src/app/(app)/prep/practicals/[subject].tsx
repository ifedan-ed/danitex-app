// One subject's practicals by topic (GET /prep/practicals/{subject_id}), as
// the website's PracticalSubjectPage: "Start a practical" and each topic
// open the session builder filled in (practicals only, the subject, the
// topic, as many as there are), so the learner still chooses practice or a
// mock and how many before it starts, rather than being dropped into one.
// "Start a practical" counts the subject's own number (passed from the
// list), so practicals filed under no topic are offered too, and it is
// offered even when no topic lists any (features/prep/practical
// practicalsToDeal); how many of them are under no topic is said under the
// topics, so the counts add up.
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Empty, ErrorBox, Group, Loading, Row, useText } from "@/components/ui";
import { practicalsToDeal } from "@/features/prep/practical";
import { startHref } from "@/features/prep/startForm";
import { gutter } from "@/lib/theme";

export default function PracticalTopics() {
  const text = useText();
  const p = useLocalSearchParams<{ subject: string; name?: string; count?: string }>();
  const id = Number(p.subject);
  const q = useQuery({ queryKey: ["prep", "practicals", id], queryFn: () => api.get("/api/v1/prep/practicals/{subject_id}", { params: { subject_id: id } }), enabled: id > 0 });
  const list = (q.data ?? []).filter((t) => t.practicals > 0);
  const total = practicalsToDeal(Number(p.count) || 0, list);
  const underTopics = list.reduce((n, t) => n + t.practicals, 0);
  // The topics' sum counts a practical under each topic it is filed under,
  // so it may pass the subject's own count: then nothing is said.
  const loose = Number(p.count) > 0 && list.length > 0 ? Math.max(0, Number(p.count) - underTopics) : 0;
  const open = (topic?: { topic_id: number; practicals: number }) => router.push(startHref({
    subjectId: id, kinds: "practical", count: topic ? topic.practicals : total, ...(topic ? { topicIds: [topic.topic_id] } : {}),
  }) as never);
  return (
    <Screen title={p.name ?? "Practicals"}>
      {q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : total === 0 ? (
        <Empty icon="flask" title="No practicals here yet" />
      ) : (
        <>
          <View style={{ paddingHorizontal: gutter, marginBottom: 14 }}>
            <Button kind="primary" icon="play" label="Start a practical" onPress={() => open()} testID="practicals-all" />
          </View>
          {list.length > 0 ? (
            <Group>
              {list.map((t, i) => (
                <Row key={t.topic_id} icon="flask" title={t.name} sub={(t.names ?? []).join(" · ") || null} last={i === list.length - 1}
                  right={<Badge label={`${t.practicals}`} />} onPress={() => open(t)} testID={`practicals-topic-${t.topic_id}`} />
              ))}
            </Group>
          ) : null}
          {loose > 0 ? (
            <Text style={[text.small, { paddingHorizontal: gutter, marginTop: 10 }]} testID="practicals-loose">{`${loose} not under a topic yet`}</Text>
          ) : null}
        </>
      )}
    </Screen>
  );
}
