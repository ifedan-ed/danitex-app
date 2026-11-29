// A programme's winners, once published (web/src/programmes/public/
// WinnersPublicPage.tsx): named as the programme chose, a child by first
// name and initial unless a parent agreed to more; never a date of birth,
// phone, email or address. Grouped by award.
import { StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Card, Empty, Loading, SectionTitle, useText } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { byAward } from "@/features/scholarships/rules";

export default function Winners() {
  const st = useSt();
  const text = useText();
  const p = useLocalSearchParams<{ org: string; programme: string }>();
  const params = { org: String(p.org), programme: String(p.programme) };
  const q = useQuery({ queryKey: ["programme", params.org, params.programme, "winners"], queryFn: () => api.get("/api/v1/s/{org}/{programme}/winners", { params }) });
  const w = q.data;
  return (
    <Screen title="The winners" refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.isPending ? <Loading /> : q.error || !w ? (
        <Empty icon="award" title="Not announced yet" text="The winners are published here once the organisers have chosen them." />
      ) : (
        <>
          <Text style={[text.muted, st.pad]}>{`${w.name} · ${w.organisation.name}`}</Text>
          {(w.winners ?? []).length === 0 ? <Text style={[text.muted, st.pad, { marginTop: 12 }]}>No winners are listed.</Text> : byAward(w.winners ?? []).map((g) => (
            <View key={g.award}>
              <SectionTitle title={g.award} />
              <Card style={{ marginHorizontal: gutter }}>
                {g.winners.map((x, i) => (
                  <View key={`${x.name}-${i}`} style={[st.row, i > 0 && st.line]}>
                    <Text style={st.name}>{x.name}</Text>
                    <Text style={text.small}>{[x.school, x.state].filter(Boolean).join(", ")}</Text>
                  </View>
                ))}
              </Card>
            </View>
          ))}
          <Text style={[text.small, st.pad, { marginTop: 16 }]}>Congratulations to every winner.</Text>
        </>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  pad: { paddingHorizontal: gutter },
  row: { paddingVertical: 10, gap: 2 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
}));
