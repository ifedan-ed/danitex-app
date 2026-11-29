// danitex Prep's Home (web/src/prep/PrepHomePage.tsx): a greeting, the
// session to carry on, one big Start practising, the learner's figures and
// their scores over time (answered, sessions finished, average, latest), the weakest topics with "Practise these", and the
// recent sessions. Honest by design: scores and topics, never streaks.
// A new learner, with nothing yet, sees what to start with instead of four
// zeros.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { api } from "@/api/client";
import { Icon, type IconName } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Bar, Button, Card, Group, Loading, SectionTitle, Stat, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { useFreshOnReturn } from "@/lib/useFreshOnReturn";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { useStartSession, useSubjectName, useTheoryOn } from "./hooks";
import { greeting, groupWeakest, practiseRequest, summaryOf } from "./progress";
import { ScoreChart } from "./ScoreChart";
import { SessionRow } from "./SessionRow";
import { plainTitle } from "@/features/shared/plainMath";
import { useLargeText } from "@/lib/largeText";

type Tile = { to: string; title: string; icon: IconName };

const TILES: Tile[] = [
  { to: "/prep/cbt", title: "JAMB CBT", icon: "calc" },
  { to: "/prep/mocks", title: "Mock exams", icon: "timer" },
  // SAT practice took Saved's place: six tiles fill two even rows on a
  // phone, and Saved is a tap away on Practice and More.
  { to: "/prep/sat", title: "SAT", icon: "award" },
  { to: "/prep/practicals", title: "Practicals", icon: "flask" },
  { to: "/prep/theory", title: "Theory", icon: "pencil" },
  { to: "/prep/packs", title: "Packs", icon: "pack" },
];

// Where Theory is not offered its tile gives way to Saved questions, so the
// six still fill two even rows.
const SAVED: Tile = { to: "/prep/saved", title: "Saved", icon: "bookmark" };

export function homeTiles(theoryOn: boolean): Tile[] {
  return theoryOn ? TILES : TILES.map((t) => (t.to === "/prep/theory" ? SAVED : t));
}

/** What Home asks again for on coming back to it (useFreshOnReturn). */
const RETURN_KEYS = [["prep", "progress"], ["prep", "sessions", "recent"]] as const;

export function PrepHome() {
  const brand = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => api.get("/api/v1/auth/me"), staleTime: 5 * 60_000 });
  const progress = useQuery({ queryKey: ["prep", "progress"], queryFn: () => api.get("/api/v1/prep/progress") });
  const recent = useQuery({ queryKey: ["prep", "sessions", "recent"], queryFn: () => api.get("/api/v1/prep/sessions", { query: { limit: 5 } }) });
  const subjectName = useSubjectName();
  const start = useStartSession();
  const tiles = homeTiles(useTheoryOn());
  const large = useLargeText();
  const sessions = recent.data ?? [];
  const open = sessions.find((s) => !s.finished_at);
  const sum = summaryOf(progress.data?.scores ?? []);
  const groups = groupWeakest(progress.data?.weakest ?? []);
  const begun = !!progress.data && (progress.data.answered > 0 || sessions.length > 0);
  const refresh = () => { progress.refetch(); recent.refetch(); };
  // Back from a session (or anywhere): the Carry on card and the figures
  // as they are now, not as Home first read them.
  useFreshOnReturn(RETURN_KEYS);

  return (
    <Screen back={false} refreshing={progress.isRefetching || recent.isRefetching} onRefresh={refresh} testID="prep-home">
      <View style={st.head}>
        <Text style={text.label}>danitex Prep</Text>
        <Text style={st.hello} testID="greeting">{greeting(new Date().getHours(), me.data?.name)}</Text>
      </View>

      {open ? (
        <Card style={[st.carry, { borderColor: brand.line }]} onPress={() => router.push(`/prep/session/${open.id}`)} testID="carry-on">
          <View style={[st.carryIcon, { backgroundColor: brand.soft }]}><Icon name="play" size={20} color={brand.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.carryLabel}>Carry on</Text>
            <Text style={st.carryTitle} numberOfLines={1}>{plainTitle(open.title)}</Text>
            <Text style={text.small}>{`${open.answered} of ${open.questions} answered`}</Text>
          </View>
          <Icon name="right" color={colors.subtle} />
        </Card>
      ) : null}

      <Pressable onPress={() => router.push("/prep/start")} style={({ pressed }) => [st.cta, { backgroundColor: brand.primary }, pressed && { opacity: 0.9 }]}
        accessibilityRole="button" testID="start-practising">
        <View style={{ flex: 1 }}>
          <Text style={[st.ctaTitle, { color: brand.onPrimary }]}>Start practising</Text>
          <Text style={[st.ctaText, { color: brand.onPrimary }]}>Past questions by subject, topic, exam and year</Text>
        </View>
        <View style={[st.ctaIcon, { backgroundColor: brand.onPrimary }]}><Icon name="right" size={22} color={brand.primary} strokeWidth={2.6} /></View>
      </Pressable>

      <View style={st.tiles}>
        {tiles.map((t) => (
          <Pressable key={t.to} onPress={() => router.push(t.to as never)} style={({ pressed }) => [st.tile, large && st.tileLarge, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <View style={[st.tileIcon, { backgroundColor: brand.soft }]}><Icon name={t.icon} size={20} color={brand.primary} /></View>
            {/* Whole on one line: two tiles a row when the phone's text is
                large ("JAMB C…" three a row at 200%), and a long title made
                a little smaller rather than cut. */}
            <Text style={st.tileText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t.title}</Text>
          </Pressable>
        ))}
      </View>

      {progress.isPending ? <Loading /> : begun && progress.data ? (
        <>
          <SectionTitle title="Your figures" />
          <View style={st.stats}>
            <Stat value={progress.data.answered.toLocaleString("en-GB")} label="Answered" style={st.stat} />
            <Stat value={`${sum.finished}`} label="Sessions finished" style={st.stat} />
            <Stat value={sum.average === null ? "–" : `${sum.average}%`} label="Average" style={st.stat} />
            <Stat value={sum.latest === null ? "–" : `${sum.latest}%`} label={sum.change === null ? "Latest" : sum.change === 0 ? "Latest, same" : `Latest, ${sum.change > 0 ? "up" : "down"} ${Math.abs(sum.change)}`}
              tone={sum.change !== null && sum.change > 0 ? colors.ok : undefined} style={st.stat} />
          </View>
          {(progress.data.scores ?? []).length > 1 ? (
            <Card style={{ marginHorizontal: gutter, marginTop: 10 }}><ScoreChart points={progress.data.scores ?? []} /></Card>
          ) : null}

          <SectionTitle title="Weakest topics" />
          {groups.length === 0 ? (
            <Text style={[text.muted, { paddingHorizontal: gutter }]}>Nothing stands out yet. A topic shows here once you have answered at least three of its questions in the last 90 days and missed some.</Text>
          ) : groups.map((g) => (
            <Card key={g.subjectId} style={{ marginHorizontal: gutter, marginBottom: 10, gap: 10 }}>
              <View style={st.weakHead}>
                <Text style={text.h2}>{subjectName(g.subjectId) || "Subject"}</Text>
                <Button small kind="outline" label="Practise these" icon="play" busy={start.isPending} onPress={() => start.mutate(practiseRequest(g))} />
              </View>
              {g.topics.map((t) => (
                <View key={t.topic_id} style={{ gap: 5 }}>
                  <View style={st.weakRow}><Text style={st.weakName} numberOfLines={1}>{t.name}</Text><Text style={st.weakVal}>{`${t.correct}/${t.answered}`}</Text></View>
                  <Bar value={t.answered ? t.correct / t.answered : 0} colour={t.percent < 50 ? colors.danger : colors.warn} />
                </View>
              ))}
            </Card>
          ))}
        </>
      ) : (
        <Card style={{ marginHorizontal: gutter, marginTop: 18 }}>
          <Text style={text.h2}>Welcome</Text>
          <Text style={[text.muted, { marginTop: 4 }]}>Pick a subject and answer a few questions. Your scores, and the topics to work on, show here as you go.</Text>
        </Card>
      )}

      {sessions.length ? (
        <>
          <SectionTitle title="Recent sessions" right={<Text style={[st.link, { color: brand.primary }]} onPress={() => router.push("/prep/history")}>All</Text>} />
          <Group>{sessions.map((s, i) => <SessionRow key={s.id} s={s} last={i === sessions.length - 1} />)}</Group>
        </>
      ) : null}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  head: { paddingHorizontal: gutter, paddingTop: 12, gap: 2 },
  hello: { color: colors.text, fontSize: 30, fontWeight: "800", letterSpacing: -0.6 },
  carry: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: gutter, marginTop: 16 },
  carryIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  carryLabel: { color: colors.goldInk, fontSize: 12.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6 },
  carryTitle: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  cta: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: gutter, marginTop: 16, borderRadius: 18, padding: 18, ...colors.shadow },
  ctaTitle: { fontSize: 21, fontWeight: "800" },
  ctaText: { fontSize: 14, opacity: 0.9, marginTop: 3 },
  // Its ground is the text colour on the brand (white for danitex green), so
  // the brand-coloured arrow on it reads in either scheme.
  ctaIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: gutter, marginTop: 14 },
  tile: { width: "31.2%", flexGrow: 1, alignItems: "center", gap: 8, paddingVertical: 14, backgroundColor: colors.card, borderRadius: 14, borderWidth: 1, borderColor: colors.line, ...colors.shadow },
  tileLarge: { width: "47%", paddingHorizontal: 8 },
  tileIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  tileText: { color: colors.text, fontSize: 13.5, fontWeight: "700" },
  // Four figures, two by two: a row of four leaves each too narrow for its label.
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: gutter },
  stat: { flexBasis: "45%", flexGrow: 1 },
  weakHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  weakRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  weakName: { flex: 1, color: colors.text, fontSize: 15 },
  weakVal: { color: colors.muted, fontSize: 13.5, fontWeight: "700" },
  link: { fontSize: 15, fontWeight: "700" },
}));
