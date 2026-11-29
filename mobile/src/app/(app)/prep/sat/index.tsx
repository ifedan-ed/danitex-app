// SAT practice (web/src/prep/sat/SatPage.tsx, on a phone): the digital SAT
// in brief, an SAT-style practice test (whole or one section, full or a
// quarter, the clock pausing or running on), practice by domain marked as
// you go, the SAT videos, and the tests sat so far with their estimated
// bands. The server
// deals, routes module 2 by how module 1 went, and scores; this only asks.
//
// SAT is the College Board's trademark; every band says it is an estimate,
// as the website does.
import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api, ApiError } from "@/api/client";
import { Icon, type IconName } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Group, Loading, Note, Row, SectionTitle, Segmented, useText } from "@/components/ui";
import { VideoCard } from "@/features/learn/VideoCard";
import { useStartSession } from "@/features/prep/hooks";
import {
  bandText, bluebookURL, chosenSections, domainLine, minutes, mockLink, notOfficial, plan, PRACTICE_COUNT, satVideoTitle, sectionName, trademark,
  type SatSetup, type SectionsChoice,
} from "@/features/prep/sat";
import { useBrand } from "@/lib/brand";
import { gutter, useColors } from "@/lib/theme";

export default function SatHome() {
  const text = useText();
  const setup = useQuery({ queryKey: ["prep", "sat", "setup"], queryFn: () => api.get("/api/v1/prep/sat/setup") });
  const mocks = useQuery({ queryKey: ["prep", "sat", "mocks"], queryFn: () => api.get("/api/v1/prep/sat/mocks", { query: { limit: 20 } }) });
  if (setup.isPending) return <Screen title="SAT practice"><Loading /></Screen>;
  if (setup.error) return <Screen title="SAT practice"><ErrorBox message={setup.error.message} onRetry={() => setup.refetch()} /></Screen>;
  const list = mocks.data ?? [];
  return (
    <Screen title="SAT practice" refreshing={mocks.isRefetching} onRefresh={() => { setup.refetch(); mocks.refetch(); }}>
      <View style={{ paddingHorizontal: gutter, gap: 10 }}>
        <Text style={text.muted}>Practise for the digital SAT the way it is sat: short texts with one question each, maths on a screen, two modules a section, the second harder or easier by how the first went.</Text>
      </View>
      <MockForm setup={setup.data} />
      <Brief setup={setup.data} />
      <Domains setup={setup.data} />
      <Videos />
      <SectionTitle title="Your SAT practice tests" />
      {list.length === 0 ? (
        <Empty icon="award" title="No practice tests yet" text="Your first test shows here once you start it." />
      ) : (
        <Group>
          {list.map((m, i) => {
            const link = mockLink(m);
            const bands = (m.bands ?? []).map((b) => `${b.name} ${bandText(b.band)}`).join(" · ");
            return (
              <Row key={m.id} icon="award" title={m.title} last={i === list.length - 1} testID={`sat-mock-${m.id}`}
                sub={bands ? `${bands} (estimates)` : new Date(m.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
                right={m.state === "module" ? <Badge label="In progress" tone="info" /> : m.state === "break" ? <Badge label="On the break" tone="warn" /> : null}
                onPress={() => router.push(link.to as never)} />
            );
          })}
        </Group>
      )}
      <Text style={[text.small, { paddingHorizontal: gutter, marginTop: 18 }]}>{`${trademark} The questions are danitex's own, written for practice, and no score here is an official one.`}</Text>
    </Screen>
  );
}

function MockForm({ setup }: { setup: SatSetup }) {
  const qc = useQueryClient();
  const colors = useColors();
  const text = useText();
  const [sections, setSections] = useState<SectionsChoice>("both");
  const [length, setLength] = useState<"full" | "short">("short");
  const [real, setReal] = useState(false);
  const chosen = chosenSections(sections);
  const start = useMutation({
    mutationFn: (allowFewer: boolean) => api.post("/api/v1/prep/sat/mocks", { sections: chosen, length, allow_fewer: allowFewer, pause_on_leave: !real }),
    onSuccess: (m) => {
      qc.setQueryData(["prep", "sat", "mock", m.id], m);
      qc.invalidateQueries({ queryKey: ["prep", "sat", "mocks"] });
      router.push(`/prep/sat/${m.id}`);
    },
  });
  // The bank is short for this test: say so, and offer what there is.
  const short = start.error instanceof ApiError && start.error.status === 422 && start.variables === false;
  const shape = plan(setup, chosen, length);
  return (
    <Card style={{ marginHorizontal: gutter, marginTop: 16, gap: 12 }}>
      <Text style={text.h2}>SAT-style practice test</Text>
      <Segmented value={sections} options={[["both", "Whole test"], ["rw", "Reading"], ["math", "Math"]]} onChange={(v) => { setSections(v); start.reset(); }} />
      <Segmented value={length} options={[["short", "Short (a quarter)"], ["full", "Full length"]]} onChange={(v) => { setLength(v); start.reset(); }} />
      <Segmented value={real ? "real" : "pause"} options={[["pause", "Clock pauses"], ["real", "Real test"]]} onChange={(v) => setReal(v === "real")} />
      <Text style={text.small}>{real
        ? "As on the day: once a module starts, its time runs out whether or not you are here."
        : "Leave the app or lose the connection and the module's clock stops until you come back."}</Text>
      <View style={{ gap: 6 }}>
        {shape.map((s, i) => (
          <View key={s.name}>
            {i > 0 ? <Text style={[text.small, { color: colors.goldInk, fontWeight: "700", marginBottom: 4 }]}>{`Break · ${minutes(setup.break_minutes)}`}</Text> : null}
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}>{s.name}</Text>
              <Text style={[text.small, { fontVariant: ["tabular-nums"] }]}>{`2 × ${s.questions} questions × ${minutes(s.minutes)}`}</Text>
            </View>
          </View>
        ))}
      </View>
      {short ? <Note tone="warn" text={(start.error as ApiError).message} /> : start.error ? <Note tone="warn" text={(start.error as Error).message} /> : null}
      <Button kind="primary" icon="play" label={short ? "Start with what there is" : "Start the test"} busy={start.isPending}
        onPress={() => start.mutate(short)} testID="sat-start" />
      <Text style={text.small}>{`Each section gets a band from 200 to 800, from the questions you got right and how hard they were. ${notOfficial}`}</Text>
    </Card>
  );
}

const FACTS: [IconName, string][] = [
  ["clock", "Reading and Writing first, then a break, then Math. Each section is scored from 200 to 800."],
  ["sliders", "Module 1 is a mix of easy, medium and hard. How you do on it decides module 2: a harder one, which can reach the top of the scale, or an easier one, which cannot."],
  ["book", "Every Reading and Writing question has its own short text: words in context, evidence, grammar and punctuation, using notes for a purpose."],
  ["calc", "Math is algebra, advanced maths, data and probability, and geometry with trigonometry. About a quarter of answers are typed, not chosen. A calculator is on every Math question."],
  ["check", "A wrong answer costs nothing: answer every question."],
];

function Brief({ setup }: { setup: SatSetup }) {
  const brand = useBrand();
  const colors = useColors();
  const text = useText();
  return (
    <>
      <SectionTitle title="The digital SAT in brief" />
      <Card style={{ marginHorizontal: gutter, gap: 12 }}>
        {(setup.sections ?? []).map((s) => (
          <View key={s.section}>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15.5 }}>{s.name}</Text>
            <Text style={[text.small, { fontVariant: ["tabular-nums"] }]}>{`2 modules, each ${s.full_questions} questions in ${minutes(s.minutes)}`}</Text>
          </View>
        ))}
        {FACTS.map(([icon, line]) => (
          <View key={line} style={{ flexDirection: "row", gap: 10 }}>
            <Icon name={icon} size={18} color={brand.primary} />
            <Text style={[text.muted, { flex: 1 }]}>{line}</Text>
          </View>
        ))}
        <Button small icon="external" label="The College Board's Bluebook tests" onPress={() => Linking.openURL(bluebookURL).catch(() => {})} />
      </Card>
    </>
  );
}

/** The videos marked as made for the SAT (videos.exam = "sat"), a row of
 * cards as an explanation's videos are (RevealExtras). They are filed
 * under the general Mathematics topics they teach; this gathers them. A
 * card opens the app's own player (learn/video/[id]). Nothing is drawn
 * until there is one, and a failed list is said, not hidden. */
function Videos() {
  const list = useQuery({
    queryKey: ["videos", "exam", "sat"],
    queryFn: () => api.get("/api/v1/videos/for-exam/{exam}", { params: { exam: "sat" } }),
    staleTime: 5 * 60_000,
  });
  const videos = list.data ?? [];
  if (!list.error && videos.length === 0) return null;
  return (
    <View testID="sat-videos">
      <SectionTitle title="SAT videos" />
      {list.error ? <View style={{ paddingHorizontal: gutter }}><ErrorBox message={list.error.message} onRetry={() => list.refetch()} /></View> : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: gutter }}>
          {videos.map((v) => <VideoCard key={v.id} video={{ ...v, title: satVideoTitle(v.title) }} width={240} />)}
        </ScrollView>
      )}
    </View>
  );
}

function Domains({ setup }: { setup: SatSetup }) {
  const start = useStartSession();
  const text = useText();
  const domains = setup.domains ?? [];
  return (
    <>
      <SectionTitle title="Practise by domain" />
      <Text style={[text.muted, { paddingHorizontal: gutter, marginBottom: 10 }]}>One domain at a time, marked as you go, with every step explained.</Text>
      {(["rw", "math"] as const).map((sec) => {
        const rows = domains.filter((d) => d.section === sec);
        if (!rows.length) return null;
        return (
          <View key={sec} style={{ marginBottom: 12 }}>
            <Text style={[text.label, { paddingHorizontal: gutter, marginBottom: 6 }]}>{sectionName(sec)}</Text>
            <Group>
              {rows.map((d, i) => {
                const n = d.available.total;
                const can = !!d.set_id && n > 0;
                return (
                  <Row key={d.key} title={d.name} sub={domainLine(d)} last={i === rows.length - 1} testID={`sat-domain-${d.key}`}
                    right={<Button small kind={can ? "outline" : "quiet"} label="Practise" disabled={!can || start.isPending}
                      onPress={() => d.set_id && start.mutate({ set_ids: [d.set_id], subject_id: d.subject_id ?? undefined, count: Math.min(PRACTICE_COUNT, n), title: `SAT ${sectionName(d.section)}: ${d.name}` })} />} />
                );
              })}
            </Group>
          </View>
        );
      })}
    </>
  );
}
