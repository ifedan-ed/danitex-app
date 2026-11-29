// An SAT-style test's result (web/src/prep/sat/SatResultPage.tsx): each
// section's estimated band, the total's, which module 2 the learner was
// given and why, each module's score with its review, each domain's share
// right, and the weakest domains to practise next. Every band says it is an
// estimate, never an official SAT score.
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Redirect, router, useLocalSearchParams } from "expo-router";

import { api, ApiError } from "@/api/client";
import type { components } from "@/api/schema";
import { Screen } from "@/components/Screen";
import { Bar, Button, Card, ErrorBox, Loading, SectionTitle, useText } from "@/components/ui";
import { useStartSession } from "@/features/prep/hooks";
import { clockLabel } from "@/features/prep/player";
import { bandText, notOfficial, sectionName, trademark } from "@/features/prep/sat";
import { useBrand } from "@/lib/brand";
import { gutter, useColors } from "@/lib/theme";

type SectionResult = components["schemas"]["SatSectionResult"];

export default function SatResultScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const brand = useBrand();
  const colors = useColors();
  const text = useText();
  const result = useQuery({ queryKey: ["prep", "sat", "result", id], queryFn: () => api.get("/api/v1/prep/sat/mocks/{id}/result", { params: { id } }), enabled: id > 0, retry: false });
  // Not finished yet (409): back to the test.
  if (result.error instanceof ApiError && result.error.status === 409) return <Redirect href={`/prep/sat/${id}`} />;
  if (result.isPending) return <Screen title="Result"><Loading /></Screen>;
  if (result.error) return <Screen title="Result"><ErrorBox message={result.error.message} onRetry={() => result.refetch()} /></Screen>;
  const r = result.data;
  const sections = r.sections ?? [];
  return (
    <Screen title="SAT practice result">
      {/* The bands sit on the brand's deep ground, which is dark in both
          schemes (brandFrom), so its white text and rule stay as they are. */}
      <View style={{ marginHorizontal: gutter, borderRadius: 20, padding: 20, backgroundColor: brand.deep, gap: 14 }}>
        <Text style={{ color: "#ffffffcc", fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" }}>{r.title}</Text>
        {sections.map((s) => (
          <View key={s.section}>
            <Text style={{ color: "#ffffffcc", fontSize: 14.5 }}>{`Estimated ${sectionName(s.section)}`}</Text>
            <Text style={{ color: "#fff", fontSize: 34, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{bandText(s.band)}</Text>
            <Text style={{ color: "#ffffffaa", fontSize: 13 }}>on the 200 to 800 scale</Text>
          </View>
        ))}
        {r.total ? (
          <View style={{ borderTopWidth: 1, borderTopColor: "#ffffff33", paddingTop: 12 }}>
            <Text style={{ color: "#ffffffcc", fontSize: 14.5 }}>Estimated total, on the 400 to 1600 scale</Text>
            <Text style={{ color: colors.gold, fontSize: 40, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{bandText(r.total)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[text.small, { paddingHorizontal: gutter, marginTop: 10 }]}>{`${notOfficial} The band comes from the questions you got right, the harder counting for more; on the easier route it cannot go as high, as on the real test. ${trademark}`}</Text>
      {sections.map((s) => <SectionCard key={s.section} s={s} />)}
      <View style={{ paddingHorizontal: gutter, marginTop: 18 }}>
        <Button kind="primary" icon="play" label="Sit another" onPress={() => router.replace("/prep/sat")} />
      </View>
    </Screen>
  );
}

function SectionCard({ s }: { s: SectionResult }) {
  const start = useStartSession();
  const colors = useColors();
  const text = useText();
  const modules = s.modules ?? [];
  const first = modules.find((m) => m.module === 1);
  const second = modules.find((m) => m.module === 2);
  return (
    <>
      <SectionTitle title={sectionName(s.section)} />
      <Card style={{ marginHorizontal: gutter, gap: 12 }}>
        {first && second ? (
          <Text style={text.muted}>{`Module 1: ${first.correct} of ${first.questions} right, so module 2 was the ${second.route} one${second.route_threshold !== null ? ` (${second.route === "harder" ? "at or above" : "below"} ${second.route_threshold}%)` : ""}.`}</Text>
        ) : null}
        {modules.map((m) => (
          <View key={m.module} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15.5 }}>{`Module ${m.module}${m.route ? ` (${m.route})` : ""}`}</Text>
              <Text style={[text.small, { fontVariant: ["tabular-nums"] }]}>{`${m.correct} of ${m.questions} right · ${m.answered} answered · ${clockLabel(m.seconds_used)} of ${clockLabel(m.seconds_allowed)}`}</Text>
            </View>
            <Button small label="Review" icon="lists" onPress={() => router.push(`/prep/review/${m.session_id}`)} />
          </View>
        ))}
        {(s.domains ?? []).length ? <Text style={[text.label, { marginTop: 4 }]}>By domain</Text> : null}
        {(s.domains ?? []).map((d) => (
          <View key={d.key} style={{ gap: 4 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ color: colors.text, fontSize: 14.5, flex: 1 }}>{d.name}</Text>
              <Text style={[text.small, { fontVariant: ["tabular-nums"] }]}>{`${d.correct} of ${d.questions}`}</Text>
            </View>
            <Bar value={d.questions ? d.correct / d.questions : 0} />
          </View>
        ))}
        {(s.weakest ?? []).length ? (
          <>
            <Text style={[text.label, { marginTop: 4 }]}>Practise next</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {(s.weakest ?? []).map((d) => (
                <Button key={d.key} small kind="outline" icon="play" label={d.name} disabled={!d.set_id || start.isPending}
                  onPress={() => d.set_id && start.mutate({ set_ids: [d.set_id], count: 10, title: `SAT ${sectionName(s.section)}: ${d.name}` })} />
              ))}
            </View>
          </>
        ) : null}
      </Card>
    </>
  );
}
