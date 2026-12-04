// One programme's page and its form, as the website's /s/<org>/<programme>
// (web/src/programmes/public/ProgrammePublicPage.tsx;
// docs/scholarship-programmes.md): who runs it, its standard sections under
// the organiser's own headings, the dates, the centres, then Register. The
// learner is signed in, so the form is the signed-in one: one account
// registers one candidate, the candidate types their own details (nothing
// is taken from the account), email or phone, and the organisers' own
// questions; nothing is asked by age (the owner, 2026-11-14). An account that
// has registered sees its application instead of the form: where it stands,
// its documents sent from here, and the way to the paper.
//
// There is no robot check on the form: Turnstile is for people who are not
// signed in (the owner, 2026-11-12), and the app is always signed in. The API
// asks no token of a registration.
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { DatePicker } from "@/components/DatePicker";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Empty, ErrorBox, Loading, Note, SectionTitle, useText } from "@/components/ui";
import { dateToDay } from "@/lib/dates";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { Mine } from "@/features/scholarships/Application";
import { Announcement, ChoiceField, Field, OrgMark } from "@/features/scholarships/parts";
import {
  ageProblem, ageRange, audienceText, awardKindLabel, listed, missingForRegister, modeLabel, naira, nigerianStates, registering, registrationFact, registrationText, windowText, words,
  type FormQuestion, type ProgrammeSection, type PublicProgramme, type RegisterFields,
} from "@/features/scholarships/rules";

export default function ProgrammePage() {
  const { org, programme } = useLocalSearchParams<{ org: string; programme: string }>();
  const params = { org: String(org), programme: String(programme) };
  const q = useQuery({ queryKey: ["programme", params.org, params.programme], queryFn: () => api.get("/api/v1/s/{org}/{programme}", { params }) });
  const p = q.data;
  return (
    <Screen title={p?.name ?? "Scholarship"} refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="programme">
      {q.isPending ? <Loading /> : q.error || !p ? (
        q.error && (q.error as { status?: number }).status !== 404
          ? <ErrorBox message={q.error.message} onRetry={() => q.refetch()} />
          : <Empty icon="award" title="No such programme" text="Check the address on the flyer, or look at the programmes open now." />
      ) : <Programme p={p} org={params.org} slug={params.programme} />}
    </Screen>
  );
}

function Programme({ p, org, slug }: { p: PublicProgramme; org: string; slug: string }) {
  const st = useSt();
  const text = useText();
  const colors = useColors();
  // Registration by its closing time too, not the status alone, so a screen
  // left open past the moment stops offering the form.
  const open = registering(p.status, p.registration_closes_at);
  const registration = registrationText(p.status, p.registration_closes_at);
  const facts = [modeLabel[p.mode] ?? p.mode, registrationFact(p.status, p.registration_closes_at)];
  if (p.selection) facts.push("By invitation");
  if (p.rules.min_age || p.rules.max_age) facts.push(ageRange(p.rules.min_age, p.rules.max_age));
  if ((p.levels ?? []).length > 0 || (p.states ?? []).length > 0) facts.push(audienceText(p.states, p.levels));
  const news = p.announcements ?? [];
  return (
    <>
      {/* The organisation opens its page of programmes, as the website's banner does. */}
      <Pressable style={st.hero} onPress={() => router.push(`/scholarships/${org}` as never)} accessibilityRole="link"
        accessibilityLabel={`${p.organisation.name}'s programmes`} testID="programme-org">
        <OrgMark logo={p.organisation.logo_url} name={p.organisation.name} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={text.small}>{p.organisation.name}</Text>
          {p.organisation.tagline ? <Text style={text.muted} numberOfLines={2}>{p.organisation.tagline}</Text> : null}
        </View>
        <Icon name="right" size={18} color={colors.subtle} />
      </Pressable>
      <View style={st.chips}>{facts.map((f) => <Text key={f} style={st.chip}>{f}</Text>)}</View>

      {p.winners_published ? (
        <Card style={st.card}>
          <Text style={st.h3}>The winners are announced</Text>
          <Text style={text.muted}>Congratulations to everyone chosen.</Text>
          <Button small kind="outline" icon="award" label="See the winners" style={st.left} onPress={() => router.push(`/scholarships/${org}/${slug}/winners` as never)} />
        </Card>
      ) : null}

      {news.length > 0 ? (
        <>
          <SectionTitle title="Announcements" />
          <Card style={st.card}>{news.slice(0, 5).map((a, i, all) => <Announcement key={a.id} a={a} last={i === all.length - 1} />)}</Card>
        </>
      ) : null}

      {p.intro ? <Card style={[st.card, { marginTop: 14 }]}><MathText text={p.intro} style={text.body} selectable /></Card> : null}

      {(p.sections ?? []).map((sec) => <SectionCard key={sec.key} sec={sec} p={p} />)}

      <SectionTitle title="When and where" />
      <Card style={[st.card, { gap: 12 }]}>
        {registration ? <Pair name="Registration" value={registration} /> : null}
        <Pair name="The exam" value={p.selection && !p.sits_from && !p.sits_until ? "The date comes with the invitation." : p.mode === "paper" ? paperDate(p.sits_from) : windowText(p.sits_from, p.sits_until)} />
        {p.mode === "paper" && (p.centres ?? []).length > 0 ? <Pair name="Centres" value={(p.centres ?? []).map((c) => [c.name, c.state].filter(Boolean).join(", ")).join(" · ")} /> : null}
        {p.mode === "online" && p.questions > 0 ? <Pair name="The paper" value={`${p.questions} questions, ${p.minutes} minutes, on screen with your reference and PIN`} /> : null}
        {p.selection ? <Pair name="Who sits it" value={`Not everyone who applies: applications are reviewed first, and the candidates chosen are invited by email${p.mode === "paper" ? ", with their centre" : ""}.`} /> : null}
      </Card>

      <Apply p={p} org={org} slug={slug} closed={open ? null : (
        <>
          <SectionTitle title="Registration has closed" />
          <Note tone="warn" style={st.card} testID="programme-closed"
            text={`${registration === "Registration has closed." ? "" : `${registration} `}${p.selection ? "Applications are being reviewed; those chosen are invited by email." : "Anyone registered can still sit the exam."}`} />
        </>
      )} />

    </>
  );
}

// One of the page's standard sections (the owner, 2026-11-14): its heading as
// the organiser named it and its text; the awards under the award section
// and the documents asked for under the documents one. With nothing to
// say it is left off.
function SectionCard({ sec, p }: { sec: ProgrammeSection; p: PublicProgramme }) {
  const st = useSt();
  const text = useText();
  const awards = sec.key === "award" ? (p.awards ?? []) : [];
  const docs = sec.key === "documents" ? (p.documents ?? []) : [];
  if (!sec.body && awards.length === 0 && docs.length === 0) return null;
  return (
    <>
      <SectionTitle title={sec.heading} />
      <Card style={[st.card, { gap: 8 }]} testID={`section-${sec.key}`}>
        {sec.body ? <MathText text={sec.body} style={text.body} selectable /> : null}
        {awards.map((a) => (
          <View key={a.title} style={st.award}>
            <View style={{ flex: 1 }}>
              <Text style={st.h3}>{a.title}</Text>
              <Text style={text.small}>{`${awardKindLabel[a.kind] ?? a.kind} · ${a.places > 1 ? `${a.places} places` : "1 place"}`}</Text>
            </View>
            {a.amount_kobo > 0 ? <Text style={st.amount}>{naira(a.amount_kobo)}</Text> : null}
          </View>
        ))}
        {docs.map((d) => <Text key={d.name} style={text.body}>{`• ${d.name}${d.required ? "" : " (if you have it)"}`}</Text>)}
      </Card>
    </>
  );
}

function Pair({ name, value }: { name: string; value: string }) {
  const text = useText();
  return <View style={{ gap: 2 }}><Text style={text.label}>{name}</Text><Text style={text.body}>{value}</Text></View>;
}

function paperDate(from: string | null | undefined): string {
  if (!from) return "The date will be announced.";
  return windowText(from, null).replace(/^Sit it from /, "On ").replace(/ \(Nigerian time\)\.$/, ", Nigerian time.");
}

// Registering, signed in: the account's application if it has one (with
// no reference and PIN asked: it is the account's), the form if not.
function Apply({ p, org, slug, closed }: { p: PublicProgramme; org: string; slug: string; closed: ReactNode }) {
  const qc = useQueryClient();
  const params = { org, programme: slug };
  const key = ["programme", org, slug, "applications"];
  const mine = useQuery({ queryKey: key, queryFn: () => api.get("/api/v1/s/{org}/{programme}/applications", { params }) });
  // Just registered: the reference (and a PIN shown once) stay on screen
  // whatever the refreshed list says.
  const [done, setDone] = useState<{ reference: string; pin?: string; emailedTo: string; first: string } | null>(null);
  if (mine.isPending) return <Loading />;
  if (mine.error) return <ErrorBox message={mine.error.message} onRetry={() => mine.refetch()} />;
  if (done) return <><SectionTitle title="Register" /><Registered p={p} r={done} onSeen={() => setDone(null)} /></>;
  const rows = mine.data ?? [];
  if (rows.length > 0) {
    return (
      <View testID="programme-registered">
        <SectionTitle title="Your application" />
        {rows.map((m) => (
          <Mine key={m.reference} m={m} org={org} programme={slug}
            onChange={(next) => qc.setQueryData(key, rows.map((r) => (r.reference === next.reference ? next : r)))}
            upload={(form, kind, renewal) => api.upload("/api/v1/s/{org}/{programme}/applications/{reference}/documents", form,
              { params: { org, programme: slug, reference: m.reference }, query: { kind, ...(renewal ? { renewal } : {}) } })} />
        ))}
      </View>
    );
  }
  if (closed) return <>{closed}</>;
  return <><SectionTitle title="Register" /><ApplyForm p={p} org={org} slug={slug} onDone={(r) => { setDone(r); qc.invalidateQueries({ queryKey: key }); qc.invalidateQueries({ queryKey: ["scholarships", "mine"] }); }} /></>;
}

const blank: RegisterFields = { first_name: "", last_name: "", date_of_birth: "", email: "", phone: "", school: "", state: "", centre: "" };

function ApplyForm({ p, org, slug, onDone }: {
  p: PublicProgramme; org: string; slug: string;
  onDone: (r: { reference: string; pin?: string; emailedTo: string; first: string }) => void;
}) {
  const st = useSt();
  const text = useText();
  const [f, setF] = useState<RegisterFields>(blank);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const set = (k: keyof RegisterFields) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const v = (k: keyof RegisterFields) => f[k].trim();
  const centres = p.mode === "paper" && !p.selection ? (p.centres ?? []) : [];
  const missing = missingForRegister(p, f, answers);
  // Outside the programme's ages: said at once, under the date.
  const outsideAges = ageProblem(p.rules, v("date_of_birth"));
  const register = useMutation({
    mutationFn: () => api.post("/api/v1/s/{org}/{programme}/register", {
      first_name: v("first_name"), last_name: v("last_name"), date_of_birth: v("date_of_birth"), email: v("email"), phone: v("phone"),
      school: v("school"), state: v("state"), answers,
      ...(centres.length > 0 && v("centre") ? { centre_id: Number(v("centre")) } : {}),
    }, { params: { org, programme: slug } }),
    onSuccess: (r) => onDone({ reference: r.reference, pin: r.pin, emailedTo: r.emailed_to ?? "", first: v("first_name") }),
  });
  const send = () => { setTried(true); if (missing.length === 0 && !outsideAges) register.mutate(); };
  return (
    <Card style={[st.card, { gap: 14 }]} testID="programme-form">
      <Text style={text.muted}>One account registers one candidate: the person the account is for. Type the candidate’s details as they should appear on the application.</Text>
      <Field label="First name" hint="The candidate’s own." value={f.first_name} onChangeText={set("first_name")} autoComplete="given-name" textContentType="givenName" />
      <Field label="Surname" value={f.last_name} onChangeText={set("last_name")} autoComplete="family-name" textContentType="familyName" />
      <DatePicker label="Date of birth" value={f.date_of_birth} onChange={set("date_of_birth")} max={dateToDay(new Date())} testID="register-dob" />
      {outsideAges ? <Note tone="warn" text={outsideAges} testID="register-age" /> : null}
      <Field label="Email" hint="Email or phone: one of the two. A parent’s is fine." value={f.email} onChangeText={set("email")}
        keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <Field label="Phone" hint="Such as 0803 123 4567." value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Field label="School" value={f.school} onChangeText={set("school")} />
      <ChoiceField label="State" value={f.state} onChange={set("state")} options={nigerianStates.map((s) => ({ value: s, label: s }))} />
      {centres.length > 0 ? (
        <ChoiceField label="Your centre" hint="Where the exam is sat." value={f.centre} onChange={set("centre")}
          options={centres.map((c) => ({ value: String(c.id), label: `${[c.name, c.state].filter(Boolean).join(", ")}${c.full ? " (full)" : ""}`, disabled: c.full }))} />
      ) : null}
      <FormQuestions questions={p.form ?? []} answers={answers} onChange={(k, val) => setAnswers((a) => ({ ...a, [k]: val }))} />
      {register.error ? <ErrorBox message={register.error.message} /> : null}
      {tried && missing.length > 0 ? <Note tone="warn" text={`Still to fill in: ${listed(missing)}.`} /> : null}
      <Button kind="primary" icon="check" label={register.isPending ? "Registering…" : "Register"} busy={register.isPending} onPress={send} testID="register-send" />
    </Card>
  );
}

/** The organisers' own questions: text, a choice, a date, a number or an
 * essay with its word limit (internal/forms), as the website's FormFields. */
function FormQuestions({ questions, answers, onChange }: { questions: readonly FormQuestion[]; answers: Record<string, string>; onChange: (key: string, v: string) => void }) {
  const text = useText();
  return (
    <>
      {questions.map((q) => {
        const value = answers[q.key] ?? "";
        const set = (v: string) => onChange(q.key, v);
        if (q.kind === "essay") {
          const n = words(value), max = q.max_words ?? 0;
          // The essay's own instructions above its box (the owner, 2026-11-14).
          return (
            <View key={q.key} style={{ gap: 6 }}>
              {q.instructions ? <MathText text={q.instructions} style={text.small} /> : null}
              <Field label={q.label} optional={!q.required} multiline value={value} onChangeText={set}
                hint={`${n.toLocaleString("en-GB")} of ${max.toLocaleString("en-GB")} words`}
                error={n > max ? `Over the limit by ${(n - max).toLocaleString("en-GB")} words` : undefined} />
            </View>
          );
        }
        if (q.kind === "choice") return <ChoiceField key={q.key} label={q.label} optional={!q.required} value={value} onChange={set} options={(q.choices ?? []).map((c) => ({ value: c, label: c }))} />;
        if (q.kind === "date") return <DatePicker key={q.key} label={q.label} value={value} onChange={set} clearable={!q.required} />;
        return <Field key={q.key} label={q.label} optional={!q.required} value={value} onChangeText={set} maxLength={500} keyboardType={q.kind === "number" ? "decimal-pad" : "default"} />;
      })}
    </>
  );
}

function Registered({ p, r, onSeen }: { p: PublicProgramme; r: { reference: string; pin?: string; emailedTo: string; first: string }; onSeen: () => void }) {
  const st = useSt();
  const text = useText();
  return (
    <Card style={[st.card, { gap: 10 }]} testID="programme-done">
      <Text style={st.h3}>{p.selection ? `${r.first}’s application is in` : `${r.first} is registered`}</Text>
      <View style={st.keep}>
        <Text style={text.label}>Keep this reference</Text>
        <Text style={st.bigRef} selectable>{r.reference}</Text>
        {r.pin ? (
          <>
            <Text style={text.label}>The PIN</Text>
            <Text style={st.bigRef} selectable>{r.pin}</Text>
            <Text style={text.body}>Write both down now: the PIN is shown only once. You need them to sit the exam.</Text>
          </>
        ) : (
          <Text style={text.body}>{`The PIN is on its way to ${r.emailedTo}. You need the reference and the PIN to sit the exam.`}</Text>
        )}
      </View>
      {p.selection
        ? <Text style={text.muted}>{`Applications are reviewed first; if chosen, the candidate is invited to the exam by email.${(p.documents ?? []).length > 0 ? " Send the documents from your application now." : ""}`}</Text>
        : p.mode === "paper" ? <Text style={text.muted}>Bring the reference to the centre on the day of the exam.</Text> : null}
      <Badge tone="ok" label="Listed under Your applications" />
      <Button kind="primary" label="Your application" onPress={onSeen} />
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  hero: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: gutter },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingHorizontal: gutter, marginTop: 12 },
  chip: { color: colors.muted, fontSize: 13, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: "hidden" },
  card: { marginHorizontal: gutter },
  h3: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  left: { alignSelf: "flex-start", marginTop: 10 },
  award: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  amount: { color: colors.primary, fontSize: 17, fontWeight: "800" },
  keep: { gap: 6, padding: 14, borderRadius: 12, backgroundColor: colors.okBg, borderWidth: 1, borderColor: colors.okBd },
  bigRef: { color: colors.okFg, fontSize: 24, fontWeight: "800", letterSpacing: 1, fontVariant: ["tabular-nums"] },
}));
