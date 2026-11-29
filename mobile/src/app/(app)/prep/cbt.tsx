// JAMB CBT practice (web/src/prep/cbt/CbtSetupPage.tsx): choose the paper,
// see what the bank has for it before starting, start; below, the papers
// sat so far with their scores out of 400, and the full papers' scores over
// time as a chart and in words. The paper is sat in the player
// (features/prep/Player), whose CBT mode keeps JAMB's rules: one clock,
// subjects as tabs, an answer can be changed until it is submitted.
// Before the first paper "How the CBT works" is shown (features/prep/
// CbtTour.tsx), and the help button at the top opens it again at any time.
// As on the website: the last full paper's subjects come chosen, each
// subject says what the bank has for the paper (numbered in the order
// chosen, closed at three or when it has none), and the set texts of the
// subjects on the paper (a novel, a play) can be added.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, Chip, ErrorBox, Group, Loading, Note, Row, SectionTitle, Segmented, useText, useToast } from "@/components/ui";
import { CbtTour } from "@/features/prep/CbtTour";
import { rememberTour, tourSeen } from "@/features/prep/cbtTour";
import { cbtPlan, cbtRequest, describeTrend, hours, lastChoice, noCbtChoice, setTextsOn, subjectLine, toggleSubject, trendOf, trendPoints, type CbtChoice } from "@/features/prep/cbt";
import { BookRow, BookSheet } from "@/features/prep/BookPicker";
import type { CbtSubject } from "@/api/prep";
import { useBrand } from "@/lib/brand";
import { ScoreChart } from "@/features/prep/ScoreChart";
import { gutter, makeStyles, useColors } from "@/lib/theme";

export default function Cbt() {
  const qc = useQueryClient();
  const toast = useToast();
  // `c` is the paper being chosen here, so the palette is `colors`.
  const colors = useColors();
  const text = useText();
  const [chosen, setC] = useState<CbtChoice>(noCbtChoice);
  // The full paper's subjects the learner has picked, or null until the
  // first tap: until then they are the last full paper's (the website's
  // lastChoice), worked out from the setup as it arrives.
  const [picked, setPicked] = useState<number[] | null>(null);
  // The tour: shown before a first paper ("start"), or opened to read ("preview").
  const [tour, setTour] = useState<"closed" | "start" | "preview">("closed");
  const [fewer, setFewer] = useState(false);
  // The set texts chosen: the setup counts their questions into their
  // subjects' "available", so the plan below says what will really be dealt.
  const [include, setInclude] = useState<number[]>([]);
  const [booksOpen, setBooksOpen] = useState(false);
  const setup = useQuery({ queryKey: ["prep", "cbt", "setup", chosen.year, include], placeholderData: (p) => p,
    queryFn: () => api.get("/api/v1/prep/cbt/setup", { query: { ...(chosen.year ? { year: chosen.year } : {}), ...(include.length ? { include_set_ids: include } : {}) } }) });
  const c: CbtChoice = { ...chosen, subjects: picked ?? (setup.data ? lastChoice(setup.data) : []) };
  const attempts = useQuery({ queryKey: ["prep", "cbt", "attempts"], queryFn: () => api.get("/api/v1/prep/cbt/attempts", { query: { limit: 20 } }) });
  const start = useMutation({
    // Only the set texts of subjects still on the paper go (requestOf).
    mutationFn: (fewer: boolean) => api.post("/api/v1/prep/cbt", cbtRequest(c, fewer, include, setTextsOn(cbtPlan(setup.data!, c)))),
    onSuccess: (s) => {
      setTour("closed");
      qc.setQueryData(["prep", "session", s.id], s);
      qc.invalidateQueries({ queryKey: ["prep", "cbt", "attempts"] });
      router.push(`/prep/session/${s.id}`);
    },
    onError: (e) => { setTour("closed"); toast((e as Error).message, { error: true }); },
  });
  // Starting a paper: the tour first on a phone that has not been shown it
  // (kept as shown at once, so closing it is enough), else straight in.
  const begin = async (withFewer: boolean) => {
    if (await tourSeen()) { start.mutate(withFewer); return; }
    setFewer(withFewer);
    setTour("start");
    void rememberTour();
  };
  if (setup.isPending) return <Screen title="JAMB CBT"><Loading /></Screen>;
  if (setup.error) return <Screen title="JAMB CBT"><ErrorBox message={setup.error.message} onRetry={() => setup.refetch()} /></Screen>;
  const s = setup.data;
  const plan = cbtPlan(s, c);
  const set = ({ subjects, ...p }: Partial<CbtChoice>) => {
    if (subjects) setPicked(subjects);
    setC((x) => ({ ...x, ...p }));
  };
  const subjects = s.subjects ?? [];
  const singles = [...(s.english ? [s.english] : []), ...subjects];
  const list = attempts.data ?? [];
  const trend = trendOf(list);
  const texts = setTextsOn(plan);
  // The picker heads each subject's set texts with its name, in the paper's
  // order, and drops a book's subject prefix under it.
  const subjectNames = new Map(singles.map((o) => [o.id, o.name]));
  const paperOrder = plan.sections.map((x) => x.option.id);
  const chosenTexts = include.filter((id) => texts.some((t) => t.id === id));
  const outOf = 100 * Math.max(plan.sections.length, 1);
  const shortLine = plan.short.length === 1
    ? `${plan.short[0].option.name} has ${plan.short[0].have} of the ${plan.short[0].want} it needs.`
    : `${plan.short.length} subjects have fewer questions than the paper needs.`;

  return (
    <Screen title="JAMB CBT" refreshing={setup.isRefetching} onRefresh={() => { setup.refetch(); attempts.refetch(); }}
      right={
        <Pressable onPress={() => setTour("preview")} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          hitSlop={6} accessibilityRole="button" accessibilityLabel="How the CBT works" testID="cbt-tour-open">
          <Icon name="help" color={colors.muted} />
        </Pressable>
      }>
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        <Text style={text.muted}>A practice paper sat like JAMB’s: Use of English and three subjects, one clock, scored out of 400.</Text>
        <Segmented value={c.mode} options={[["full", "Full paper"], ["single", "One subject"]]} onChange={(mode) => set({ mode })} />
      </View>
      <SectionTitle title={c.mode === "full" ? "Choose three subjects" : "Choose a subject"}
        right={c.mode === "full" ? <Text style={text.small} testID="cbt-chosen">{`${c.subjects.length} of 3 chosen`}</Text> : undefined} />
      <Group>
        {(c.mode === "full" ? subjects : singles).map((o, i, all) => {
          const at = c.mode === "full" ? c.subjects.indexOf(o.id) : c.single === o.id ? 0 : -1;
          const on = at >= 0;
          // Closed, as the website's card is: a fourth subject, or one the
          // bank has nothing for. A chosen one always opens to be dropped.
          const closed = !on && (o.available === 0 || (c.mode === "full" && c.subjects.length >= 3));
          return <SubjectRow key={o.id} option={o} length={c.length} on={on} order={c.mode === "full" && on ? at + 1 : null} disabled={closed}
            last={i === all.length - 1}
            onPress={() => (c.mode === "full" ? set({ subjects: toggleSubject(c.subjects, o.id) }) : set({ single: on ? null : o.id }))} />;
        })}
      </Group>
      {c.mode === "full" && s.english ? <Text style={[text.small, { paddingHorizontal: gutter, marginTop: 8 }]}>Use of English is always on the paper.</Text> : null}
      {texts.length ? (
        <>
          <SectionTitle title="Set texts" />
          {/* Nothing chosen adds nothing: the paper as JAMB sets it. */}
          <Group>
            <BookRow label="Set texts" books={texts} chosen={chosenTexts} subjects={subjectNames} none="None" onPress={() => setBooksOpen(true)} last testID="pick-books" />
          </Group>
          <BookSheet open={booksOpen} title="Set texts" onClose={() => setBooksOpen(false)} testID="sheet-books"
            books={texts} chosen={chosenTexts} onChange={setInclude} subjects={subjectNames} subjectOrder={paperOrder} />
        </>
      ) : null}
      <SectionTitle title="Length" />
      <View style={{ paddingHorizontal: gutter }}>
        <Segmented value={c.length} options={[["full", `Full (${s.shape.full_questions})`], ["short", "Short"]]} onChange={(length) => set({ length })} />
      </View>
      {(s.years ?? []).length ? (
        <>
          <SectionTitle title="Year" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: gutter }}>
            <Chip label="Any year" on={c.year === null} onPress={() => set({ year: null })} />
            {(s.years ?? []).map((y) => <Chip key={y} label={String(y)} on={c.year === y} onPress={() => set({ year: y })} />)}
          </View>
        </>
      ) : null}
      <SectionTitle title="Clock" />
      <View style={{ paddingHorizontal: gutter }}>
        <Segmented<"pause" | "real"> value={c.clock ?? "pause"} options={[["pause", "Stops when I leave"], ["real", "Runs on, as JAMB's"]]} onChange={(clock) => set({ clock })} />
      </View>
      <Card style={{ margin: gutter, gap: 10 }}>
        <Text style={text.h2}>{plan.sections.length ? `${plan.questions} questions · ${hours(plan.minutes)}` : "Your paper"}</Text>
        {plan.sections.map((sec) => (
          <View key={sec.option.id} style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={text.body}>{sec.option.name}</Text>
            <Text style={[text.muted, sec.have < sec.want && { color: colors.warnFg }]}>{sec.have < sec.want ? `${sec.have} of ${sec.want}` : `${sec.want}`}</Text>
          </View>
        ))}
        {plan.missing ? <Note text={plan.missing} />
          : plan.short.length ? <Note tone="warn" text={`${shortLine} Sit what there is, with the time cut to match, or choose ${plan.short.length === 1 ? "another subject" : "other subjects"}.`} /> : null}
        <Button kind="primary" icon="play" label={plan.ready && plan.short.length ? `Start with ${plan.questions} questions` : "Start the test"} disabled={!plan.ready}
          busy={start.isPending} onPress={() => { void begin(plan.short.length > 0); }} testID="cbt-start" />
        <Text style={text.small} testID="cbt-practice-note">{`Practice only: scored out of ${outOf} the way JAMB scales a paper, but not JAMB's score and no prediction of it.`}</Text>
      </Card>
      {list.length ? (
        <>
          <SectionTitle title="Papers you sat" />
          {/* Full papers' scores over time, on the whole 400, and in words. */}
          <Card style={{ marginHorizontal: gutter, marginBottom: 12, gap: 8 }} testID="cbt-trend">
            {trend.length > 1 ? <ScoreChart points={trendPoints(trend)} outOf={400} /> : null}
            <Text style={text.muted}>{describeTrend(trend)}</Text>
          </Card>
          <Group>
            {list.map((a, i) => (
              <Row key={a.id} icon="calc" title={a.title} last={i === list.length - 1}
                // Each subject's score once marked, as the website's list shows them.
                sub={[new Date(a.finished_at ?? a.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
                  a.finished_at && (a.sections ?? []).some((x) => x.score !== null)
                    ? (a.sections ?? []).map((x) => (x.score !== null ? `${x.name} ${x.score}` : x.name)).join(" · ")
                    : `${a.answered} of ${a.questions} answered`].join(" · ")}
                right={a.score !== null ? <Badge tone="brand" label={`${a.score}/${a.max}`} /> : <Badge tone="warn" label="Carry on" />}
                onPress={() => router.push((a.finished_at ? `/prep/result/${a.id}` : `/prep/session/${a.id}`) as never)} />
            ))}
          </Group>
        </>
      ) : null}
      <CbtTour open={tour !== "closed"} preview={tour === "preview"} busy={start.isPending} clock={c.clock ?? "pause"}
        onStart={() => start.mutate(fewer)} onClose={() => setTour("closed")} />
    </Screen>
  );
}

/** One subject on the setup: its mark (the order chosen, a tick, or its
 * first letters), its name and what the bank has for this paper's length. */
function SubjectRow({ option, length, on, order, disabled, last, onPress }: {
  option: CbtSubject; length: "full" | "short"; on: boolean; order: number | null; disabled: boolean; last: boolean; onPress: () => void;
}) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const line = subjectLine(option, length);
  return (
    <Pressable onPress={onPress} disabled={disabled} testID={`cbt-subject-${option.id}`}
      accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }} accessibilityLabel={`${option.name}, ${line.text}`}
      style={({ pressed }) => [st.row, !last && st.rowLine, disabled && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}>
      <View style={[st.mark, on && { backgroundColor: b.primary, borderColor: b.primary }]}>
        {on && order === null ? <Icon name="check" size={16} color={b.onPrimary} />
          : <Text style={[st.markText, on && { color: b.onPrimary }]}>{on ? String(order) : option.name.slice(0, 2)}</Text>}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.name} numberOfLines={1}>{option.name}</Text>
        <Text style={[st.line, line.short && { color: colors.warnFg }]}>{line.text}</Text>
      </View>
    </Pressable>
  );
}

const useSt = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 60 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  mark: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  markText: { color: colors.muted, fontWeight: "800", fontSize: 13.5 },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
  line: { color: colors.muted, fontSize: 13.5, marginTop: 1, fontVariant: ["tabular-nums"] },
}));
