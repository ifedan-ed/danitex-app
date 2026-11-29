// Scholarships for a learner, as the website's signed-in page has them
// (web/src/scholarships/MyScholarships.tsx; docs/scholarship-programmes.md):
// the learner's own applications first, each with where it stands, its
// dates and the next thing to do (sit the paper, see the result); then the
// programmes open now, narrowed by state and level, each with Apply or,
// applied already, Registered; then the news of the programmes applied
// to. A learner with no applications yet sees every programme's latest
// news instead, so the screen is never only empty boxes. The PIN is never
// shown again (only its hash is kept): it went to the candidate's email or
// phone when they registered.
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Chip, Empty, ErrorBox, Loading, SectionTitle, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { Announcement, ChoiceField, Fact, OrgMark, openHelp } from "@/features/scholarships/parts";
import {
  examWhen, levelLabel, levels, modeLabel, nextStep, nigerianStates, programmeFacts, registering, registrationFact, stageLabel,
  type Level, type MyScholarship, type PublicScholarship,
} from "@/features/scholarships/rules";

const programmeRoute = (org: string, slug: string) => `/scholarships/${org}/${slug}`;

export default function Scholarships() {
  const st = useSt();
  const text = useText();
  const [state, setState] = useState("");
  const [level, setLevel] = useState<Level | "">("");
  const mine = useQuery({ queryKey: ["scholarships", "mine"], queryFn: () => api.get("/api/v1/me/scholarships") });
  const open = useQuery({
    queryKey: ["scholarships", "open", { state, level }],
    queryFn: () => api.get("/api/v1/scholarships", { query: { ...(state ? { state } : {}), ...(level ? { level } : {}) } }),
  });
  const regs = mine.data?.registrations ?? [];
  const news = useQuery({
    queryKey: ["scholarships", "announcements"],
    queryFn: () => api.get("/api/v1/scholarships/announcements"),
    enabled: mine.isSuccess && regs.length === 0,
  });
  const applied = new Map(regs.map((r) => [`${r.organisation_slug}/${r.programme_slug}`, r]));
  const rows = open.data ?? [];
  const refresh = () => { mine.refetch(); open.refetch(); if (news.isEnabled) news.refetch(); };
  const theirs = regs.length > 0 ? mine.data?.announcements ?? [] : news.data ?? [];

  return (
    <Screen title="Scholarships" refreshing={mine.isRefetching || open.isRefetching} onRefresh={refresh} testID="scholarships">
      <Text style={[text.muted, st.lead]}>Apply for the programmes open now and follow your applications: where each stands, its dates and the organisers’ news.</Text>
      <Button small kind="outline" icon="help" label="Help" onPress={openHelp} style={st.help} testID="scholarships-help" />

      <SectionTitle title="Your applications" />
      {mine.isPending ? <Loading /> : mine.error ? <ErrorBox message={mine.error.message} onRetry={() => mine.refetch()} /> : regs.length === 0 ? (
        <Card style={st.pad}><Empty icon="clipboard" title="No applications yet" text="Apply for a programme below: it is listed here with where it stands, its dates and what to do next." /></Card>
      ) : (
        <View style={st.list}>{regs.map((r) => <Application key={r.reference} r={r} />)}</View>
      )}

      <SectionTitle title="Open for applications" />
      <View style={st.filters}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: gutter }}>
          <Chip label="Any level" on={level === ""} onPress={() => setLevel("")} />
          {levels.map((l) => <Chip key={l} label={levelLabel[l]} on={level === l} onPress={() => setLevel(l)} />)}
        </ScrollView>
        <View style={st.pad}>
          <ChoiceField label="State" value={state} onChange={setState} placeholder="Anywhere" testID="scholarships-state"
            options={[{ value: "", label: "Anywhere" }, ...nigerianStates.map((s) => ({ value: s, label: s }))]} />
        </View>
      </View>
      {open.isPending ? <Loading /> : open.error ? <ErrorBox message={open.error.message} onRetry={() => open.refetch()} /> : rows.length === 0 ? (
        <Card style={st.pad}><Empty icon="award" title={state || level ? "None for that at the moment" : "None open at the moment"} text="When a scholarship is taking applications it is listed here." /></Card>
      ) : (
        <View style={st.list}>{rows.map((s) => <OpenProgramme key={s.id} s={s} applied={applied.get(`${s.organisation_slug}/${s.slug}`)} />)}</View>
      )}

      <SectionTitle title={regs.length > 0 ? "For your applications" : "Latest announcements"} />
      <Card style={st.pad}>
        {(regs.length > 0 ? mine.isPending : news.isPending && news.isEnabled) ? <Loading /> : theirs.length === 0 ? (
          <Empty icon="bell" title="No announcements yet" text={regs.length > 0
            ? "When the organisers of a programme you applied to post dates, a shortlist, a venue or results, they show here."
            : "Dates, shortlists, venues and results appear here as the organisers post them."} />
        ) : theirs.map((a, i) => (
          <Announcement key={a.id} a={a} last={i === theirs.length - 1} from={`${a.programme_name} · ${a.organisation_name}`}
            onFrom={() => router.push(programmeRoute(a.organisation_slug, a.programme_slug) as never)} />
        ))}
      </Card>

      <SectionTitle title="Sit a paper" />
      <Card style={st.pad}>
        <Text style={text.muted}>Invited to sit on screen? Open the exam with your reference and the PIN from your email or the screen you registered on.</Text>
        <Button label="Go to the exam" icon="clipboard" onPress={() => router.push("/scholarships/sit" as never)} style={{ marginTop: 12 }} testID="scholarships-sit" />
      </Card>
    </Screen>
  );
}

// One application: the programme, the reference, where it stands, the
// exam's date, and the next thing to do.
function Application({ r }: { r: MyScholarship }) {
  const st = useSt();
  const text = useText();
  const page = programmeRoute(r.organisation_slug, r.programme_slug);
  const next = nextStep(r);
  const tone = r.stage === "not_selected" ? "neutral" : r.stage === "applied" ? "info" : "ok";
  return (
    <Card testID={`application-${r.reference}`}>
      <View style={st.head}>
        <OrgMark logo={r.logo_url} name={r.organisation_name} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.name}>{r.programme_name}</Text>
          <Text style={text.small}>{r.organisation_name}</Text>
        </View>
        <Badge tone={tone} label={stageLabel[r.stage] ?? r.stage} />
      </View>
      <View style={st.facts}>
        <Fact name="Candidate">{`${r.first_name} ${r.last_name}`}</Fact>
        <Fact name="Reference"><Text style={[st.ref]} selectable>{r.reference}</Text></Fact>
        <Fact name="Registration">{registering(r.programme_status, r.registration_closes_at) ? (r.registration_closes_at ? registrationFact(r.programme_status, r.registration_closes_at).replace(/^Apply by/, "Open until") : "Still open") : "Closed"}</Fact>
        <Fact name="How it is sat">{modeLabel[r.mode] ?? r.mode}</Fact>
        <Fact name="The exam" wide>{r.candidate_status === "sat" ? "Sat" : examWhen(r)}</Fact>
      </View>
      <Text style={[text.small, { marginTop: 4 }]}>Your PIN went to the email you sign in with, or was shown when you registered; danitex keeps no copy of it. Lost it? <Text style={st.link} onPress={openHelp}>Ask for help</Text>.</Text>
      <View style={st.actions}>
        {next ? (
          <Button small kind="primary" icon={next === "result" ? "award" : "clipboard"} label={next === "result" ? "See my result" : "Sit the exam"}
            onPress={() => router.push({ pathname: "/scholarships/sit", params: { reference: r.reference } } as never)} />
        ) : null}
        {/* The programme's screen shows the application to the account
            it was made from (the owner, 2026-11-14). */}
        <Button small kind="outline" label="Where it stands" onPress={() => router.push(page as never)} />
      </View>
    </Card>
  );
}

function OpenProgramme({ s, applied }: { s: PublicScholarship; applied?: MyScholarship }) {
  const st = useSt();
  const text = useText();
  const colors = useColors();
  const page = programmeRoute(s.organisation_slug, s.slug);
  return (
    <Card onPress={() => router.push(page as never)} testID={`programme-${s.slug}`}>
      <View style={st.head}>
        <OrgMark logo={s.logo_url} name={s.organisation_name} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.name}>{s.name}</Text>
          <Text style={text.small}>{s.organisation_name}</Text>
        </View>
      </View>
      <View style={st.chips}>
        {programmeFacts(s).map((f) => <Text key={f} style={[st.factChip, f === "Registration closed" && { color: colors.dangerFg }]}>{f}</Text>)}
      </View>
      {applied ? (
        <View style={st.registered}><Badge tone="ok" label={`Registered · ${applied.reference}`} /></View>
      ) : (
        <Button small kind="primary" icon="pencil" label="Apply" onPress={() => router.push(page as never)} style={{ alignSelf: "flex-start", marginTop: 10 }} />
      )}
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  lead: { paddingHorizontal: gutter },
  pad: { marginHorizontal: gutter },
  list: { gap: 12, paddingHorizontal: gutter },
  filters: { gap: 12, marginBottom: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  name: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  facts: { flexDirection: "row", flexWrap: "wrap", marginTop: 10 },
  ref: { color: colors.text, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"], letterSpacing: 0.4 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  factChip: { color: colors.muted, fontSize: 13, backgroundColor: colors.well, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, overflow: "hidden" },
  registered: { marginTop: 10 },
  help: { alignSelf: "flex-start", marginHorizontal: gutter, marginTop: 10 },
  link: { color: colors.primary, fontWeight: "700" },
}));
