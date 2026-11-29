// Theory practice (docs/theory.md): the half of WAEC and NECO that multiple
// choice never trains. A subject opens one question at a time; the learner
// writes the answer and sees which of the marking guide's points they made.
// Offered only where answers are marked (on: false otherwise).
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Text, View } from "react-native";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Empty, ErrorBox, Group, Loading, Row, useText } from "@/components/ui";
import { TheoryNotYet } from "@/features/prep/TheoryNotYet";
import { gutter } from "@/lib/theme";

export default function Theory() {
  const text = useText();
  const q = useQuery({ queryKey: ["prep", "theory"], queryFn: () => api.get("/api/v1/prep/theory"), staleTime: 5 * 60_000 });
  const list = q.data?.subjects ?? [];
  return (
    <Screen title="Theory" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <View style={{ paddingHorizontal: gutter, marginBottom: 14 }}>
        <Text style={text.muted}>Write your answer as you would in the exam, then see which points you made, which you missed, and the model answer.</Text>
      </View>
      {q.isPending ? <Loading /> : q.error ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} /> : !q.data.on ? (
        <TheoryNotYet />
      ) : list.length === 0 ? (
        <Empty icon="pencil" title="No theory questions yet" text="Theory questions with marking guides are being added, subject by subject." />
      ) : (
        <Group>
          {list.map((s, i) => (
            <Row key={s.subject_id} icon="pencil" title={s.name} last={i === list.length - 1} right={<Badge label={`${s.questions}`} />}
              onPress={() => router.push({ pathname: "/prep/theory/[subject]", params: { subject: String(s.subject_id), name: s.name } })} />
          ))}
        </Group>
      )}
    </Screen>
  );
}
