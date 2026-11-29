// Build a practice or a mock: every choice the website's builder has
// (web/src/prep/PrepStartPage.tsx), laid out for a phone in the manner of
// PedsHub's session builder. What to practise is one short card of rows
// (source, subject, books, topics, exams and years), each saying
// what is chosen and opening a sheet to change it, so a long list of
// subjects or topics never fills the screen. How to be asked (kinds,
// difficulty, which questions, how many, the clock) sits on a second card.
// The decision sits in the bar at the foot: what the session will be, how
// many questions it is drawn from, and Start.
//
// A search at the top finds a topic or a subject across every subject, as
// PedsHub's builder does ("E.g. cardiology, seizures, jaundice"): tapping a
// topic chooses its subject and the topic, which then show in the rows.
//
// As the learner chooses, the API counts what a session would be drawn from
// (POST /prep/sessions/available, a moment after the last change), so nobody
// starts a session that cannot be dealt, and the Start button says how many
// it deals. Every count beside a choice (a subject, a topic with everything
// under it, a difficulty, an exam, a year) comes from POST
// /prep/sessions/facets: what a session would draw from with that one value
// chosen and the learner's other choices kept, never the bank's raw totals. Opened from elsewhere with ?mode=,
// ?subject=, ?topic=, ?exam=, ?year=, ?set=, ?kinds=, ?count=, ?school= it
// starts filled in, as the website's links fill its builder.
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { Stepper } from "@/components/Stepper";
import { Button, Chip, Empty, ErrorBox, Group, Loading, Segmented, tap } from "@/components/ui";
import { BookRow, BookSheet } from "@/features/prep/BookPicker";
import { CheckRow, PickRow, SearchBox, SettingRow, TopicBranch } from "@/features/prep/BuilderParts";
import { useStartSession, useSubjects, useTargets } from "@/features/prep/hooks";
import {
  buildRequest, choicesFromParams, counts, countRequest, facetsRequest, maxQuestions, startDefaults, startLabel, toggle,
  type StartChoices,
} from "@/features/prep/startForm";
import { buildTree, checkedOf, removeNode, searchAll, searchTopics, subtreeIds, summarise, toggleNode } from "@/features/prep/topicTree";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";

const n = (v: number) => v.toLocaleString("en-GB");
const difficulties = [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]] as const;
const TITLE = "Build a session";

/** The value after the user stops changing it for `ms`: the count is asked
 * once a run of taps ends, not on every one. */
function useSettled<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  const key = JSON.stringify(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [key, ms]); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

type Panel = "source" | "subject" | "books" | "topics" | "exams";

// What the builder needs before it can start: the deployment's defaults
// (GET /site) seed its first choices, so it waits for them rather than
// starting at guessed numbers and jumping.
export default function StartScreen() {
  const subjects = useSubjects();
  const targets = useTargets();
  const site = useQuery({ queryKey: ["site"], queryFn: () => api.get("/api/v1/site"), staleTime: 60 * 60_000 });
  // My school's questions: offered to a school's students and their parents
  // while the school shares something they may practise (docs/prep.md).
  const schools = useQuery({ queryKey: ["prep", "schools"], queryFn: () => api.get("/api/v1/prep/schools"), staleTime: 60_000 });
  if (subjects.isPending || targets.isPending || site.isPending || schools.isPending) return <Screen title={TITLE}><Loading /></Screen>;
  const err = subjects.error ?? targets.error ?? site.error;
  if (err) return <Screen title={TITLE}><ErrorBox message={err.message} onRetry={() => { subjects.refetch(); targets.refetch(); site.refetch(); }} /></Screen>;
  return <Builder base={startDefaults(site.data!.limits)} subjects={subjects.data ?? []} exams={(targets.data ?? []).filter((t) => t.kind === "exam")}
    levels={(targets.data ?? []).filter((t) => t.kind === "level")} mySchools={schools.data ?? []} />;
}

function Builder({ base, subjects, exams, levels, mySchools }: {
  base: StartChoices;
  subjects: { id: number; name: string }[];
  exams: { id: number; slug: string; name: string }[];
  /** The class levels (JSS1 to SS3), offered as Class where questions are filed under one. */
  levels: { id: number; slug: string; name: string }[];
  mySchools: { id: number; name: string; questions: number }[];
}) {
  const brand = useBrand();
  // `c` is the learner's choices here, so the palette is `colors`.
  const colors = useColors();
  const st = useSt();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const [c, setC] = useState<StartChoices>(() => choicesFromParams(params, base));
  const [problem, setProblem] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [query, setQuery] = useState("");
  const set = (patch: Partial<StartChoices>) => { setC((x) => ({ ...x, ...patch })); setProblem(null); };
  const open = (p: Panel) => { setQuery(""); setPanel(p); };
  const close = () => setPanel(null);

  // A ?school= this person may not practise falls back to danitex's bank.
  const school = c.schoolId && mySchools.some((x) => x.id === c.schoolId) ? c.schoolId : null;
  const dealable = (body: ReturnType<typeof facetsRequest>) => api.post("/api/v1/prep/sessions/facets", body);
  // The subjects with anything to practise (objective or practical), from
  // danitex's bank or the school's shared questions.
  const offeredQ = useQuery({
    queryKey: ["prep", "facets", "offered", school],
    queryFn: () => dealable(facetsRequest({ ...base, kinds: "both", schoolId: school })), staleTime: 60_000,
  });
  // Every count beside a choice, with the learner's other choices as they are.
  const facetBody = useSettled(facetsRequest({ ...c, schoolId: school }), 300);
  const facets = useQuery({
    queryKey: ["prep", "facets", facetBody], queryFn: () => dealable(facetBody), staleTime: 60_000, placeholderData: keepPreviousData,
  });
  // What choosing a subject (from its sheet or the search) would give: the
  // choices a subject keeps (difficulty, exams and years, which) applied, and
  // the ones it starts afresh (topics, set, set texts, kinds back to
  // objective) as they will be. Every subject's topics are counted too, for
  // the search.
  const [find, setFind] = useState("");
  const searching = find.trim().length >= 2;
  const searchBody = facetsRequest({ ...c, kinds: "objective", subjectId: null, topicIds: [], setIds: [], includeSetIds: [], schoolId: school });
  const searchFacets = useQuery({
    queryKey: ["prep", "facets", searchBody], queryFn: () => dealable(searchBody), enabled: searching || panel === "subject",
    staleTime: 60_000, placeholderData: keepPreviousData,
  });
  const allTopics = useQuery({ queryKey: ["qbank", "topics", 0], queryFn: () => api.get("/api/v1/qbank/topics", { query: { subject_id: 0 } }), enabled: searching, staleTime: 600_000 });
  const topics = useQuery({ queryKey: ["qbank", "topics", c.subjectId], queryFn: () => api.get("/api/v1/qbank/topics", { query: { subject_id: c.subjectId ?? 0 } }), enabled: c.subjectId !== null, staleTime: 600_000 });
  const wanted = countRequest({ ...c, schoolId: school });
  const filters = useSettled(wanted, 300);
  const available = useQuery({
    queryKey: ["prep", "available", filters],
    queryFn: () => api.post("/api/v1/prep/sessions/available", filters!),
    enabled: filters !== null, staleTime: 30_000, placeholderData: keepPreviousData,
  });
  // How many practicals could really be dealt: the bank's count includes
  // practicals with nothing to mark, which Prep never deals, so Prep is asked.
  const practicalFilters = filters === null ? null : { ...filters, types: ["practical" as const] };
  const practicalCount = useQuery({
    queryKey: ["prep", "available", "practicals", practicalFilters],
    queryFn: () => api.post("/api/v1/prep/sessions/available", practicalFilters!),
    enabled: practicalFilters !== null, staleTime: 30_000, placeholderData: keepPreviousData,
  });
  // The book picker's list (docs/prep.md#sets): practice may be dealt from
  // any of the subject's sets (set_ids), a mock adds only set texts, the
  // sets kept out of general practice (include_set_ids). A school's shared
  // questions have neither.
  const practising = c.mode === "practice";
  const books = useQuery({
    queryKey: ["prep", "set-texts", c.subjectId, practising ? "all" : "texts"],
    queryFn: () => api.get("/api/v1/prep/set-texts", { query: { subject_id: c.subjectId ?? 0, ...(practising ? { all: true } : {}) } }),
    enabled: c.subjectId !== null && !school, staleTime: 60_000,
  });
  const start = useStartSession();
  const topicData = topics.data;
  const topicFacet = facets.data?.topic;
  // Counts only once they are this subject's (not a previous subject's, kept while the next is asked).
  const subjectCounted = facets.data !== undefined && (facetBody.subject_id ?? null) === c.subjectId;
  const tree = useMemo(() => buildTree(topicData ?? [], new Map(), subjectCounted ? counts(topicFacet) : new Map()), [topicData, topicFacet, subjectCounted]);
  const hits = useMemo(() => (searching && allTopics.data && searchFacets.data
    ? searchAll(find, subjects, allTopics.data, { subject: counts(searchFacets.data.subject), topic: counts(searchFacets.data.topic) })
    : []), [searching, find, subjects, allTopics.data, searchFacets.data]);

  if (offeredQ.isPending) return <Screen title={TITLE}><Loading /></Screen>;
  if (offeredQ.error) return <Screen title={TITLE}><ErrorBox message={offeredQ.error.message} onRetry={() => offeredQ.refetch()} /></Screen>;
  const anyKind = counts(offeredQ.data?.subject);
  const bySubject = counts(searchFacets.data?.subject);
  const offered = subjects.filter((s) => (anyKind.get(String(s.id)) ?? 0) > 0);
  if (!offered.length) return <Screen title={TITLE}><Empty icon="search" title="No practice questions yet" /></Screen>;

  const subjectName = offered.find((s) => s.id === c.subjectId)?.name;
  const bookList = school ? [] : books.data ?? [];
  const bookNames = new Map(subjects.map((x) => [x.id, x.name]));
  const chosenBooks = practising ? c.setIds : c.includeSetIds;
  const chosenTopics = summarise(tree, new Set(c.topicIds));
  const byTarget = counts(facets.data?.target);
  const byDifficulty = counts(facets.data?.difficulty);
  const years = (facets.data?.year ?? []).map((f) => ({ year: Number(f.value), count: f.count })).filter((y) => y.year > 0).sort((a, b) => b.year - a.year);
  const examNames = c.targets.map((slug) => exams.find((t) => t.slug === slug)?.name ?? slug);
  // The classes with questions here (the subject's, or every subject's
  // before one is chosen, so a JSS1 learner may pick the class first), each
  // counted in place of the exam or class chosen, as the facets count a target.
  const classes = levels.filter((t) => (byTarget.get(String(t.id)) ?? 0) > 0 || c.level === t.slug);
  const practicals = practicalCount.data?.available ?? 0;
  const sourceName = school ? (mySchools.length === 1 ? "My school" : mySchools.find((x) => x.id === school)?.name ?? "") : "danitex";

  const total = wanted !== null && available.data ? available.data.available : null;
  const counting = wanted !== null && (JSON.stringify(wanted) !== JSON.stringify(filters) || available.isFetching);
  const nothing = total === 0 && !counting;
  // Never more than there is: 20 beside "of 8" reads as a mistake. The
  // learner's own number is kept, so widening the filters brings it back.
  const take = total ? Math.min(c.count, total) : c.count;
  const touched = school !== null || c.subjectId !== null || c.targets.length > 0 || c.level !== "" || c.difficulty !== "" || c.which !== "all"
    || c.kinds !== base.kinds || c.count !== base.count || c.timeLimitMinutes !== base.timeLimitMinutes || !!c.realClock || c.setIds.length > 0 || c.includeSetIds.length > 0;

  const submit = () => {
    const built = buildRequest({ ...c, count: take, schoolId: school });
    if (!built.ok) { setProblem(built.message); return; }
    start.mutate(built.request);
  };

  const summary = subjectName ?? null;
  const status = problem ?? (wanted === null ? (c.years.length && !c.targets.length ? "Choose an exam for the years." : "Choose a subject")
    : available.error ? available.error.message
    : total === null ? "Counting…"
    : nothing ? "No questions match. Remove a filter."
    : `${n(total)} to draw from`);
  const bad = !!problem || nothing || !!available.error;

  const fromSchool = (id: number | null) => set({ schoolId: id, subjectId: null, topicIds: [], targets: [], years: [], level: "", kinds: "objective", difficulty: "", setIds: [], includeSetIds: [] });
  // A subject chosen, here or from the search, starts its own topics, set,
  // set texts and kinds afresh, and keeps the rest, so the count beside it
  // in the sheet or the search is what choosing it gives.
  const chooseSubject = (subjectId: number, topicIds: number[] = []) =>
    set({ subjectId, topicIds, kinds: "objective", setIds: [], includeSetIds: [] });

  return (
    <Screen title={TITLE} contentStyle={{ paddingBottom: 24 }}
      right={touched ? (
        <Pressable onPress={() => { tap(); set({ ...base, mode: c.mode }); }} style={st.reset} accessibilityRole="button" accessibilityLabel="Reset" testID="reset">
          <Text style={[st.resetText, { color: brand.primary }]}>Reset</Text>
        </Pressable>
      ) : null}
      footer={
        <View style={[st.foot, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={st.footText}>
            {summary ? <Text style={st.summary} numberOfLines={1} testID="summary">{summary}</Text> : null}
            <Text style={[st.status, bad && { color: colors.danger }, counting && { opacity: 0.6 }]} numberOfLines={2} testID="available">{status}</Text>
          </View>
          <Button kind="primary" label={startLabel(c, total && !counting ? take : null)} icon="play" busy={start.isPending}
            // Not while the count is being worked out: the number on the
            // button is always the number the session deals.
            disabled={wanted === null || nothing || counting} onPress={submit} testID="start" style={st.startBtn} />
        </View>
      }>
      <View style={st.pad}>
        <Segmented value={c.mode} options={[["practice", "Practice"], ["mock", "Timed mock"]]} onChange={(mode) => set({ mode })} />
      </View>

      <Text style={st.label}>Questions</Text>
      <View style={st.find}>
        <SearchBox value={find} onChange={setFind} placeholder="E.g. photosynthesis, quadratic equations" testID="find" />
      </View>
      {searching ? (
        <Group style={{ marginBottom: 12 }}>
          {!searchFacets.data || !allTopics.data ? <Loading /> : hits.length ? hits.map((h, i) => (
            <CheckRow key={`${h.kind}${h.id}`} label={h.name} count={h.count} testID={`find-${h.kind}-${h.id}`}
              sub={h.kind === "subject" ? "Subject" : [h.subjectName, ...h.trail].join(" › ")}
              on={h.kind === "subject" ? c.subjectId === h.id && !c.topicIds.length : c.subjectId === h.subjectId && c.topicIds.includes(h.id)}
              onPress={() => {
                if (h.kind === "subject") chooseSubject(h.id);
                else chooseSubject(h.subjectId, subtreeIds(allTopics.data ?? [], h.id));
                setFind("");
              }} />
          )) : <Text style={st.none}>{`Nothing matches “${find.trim()}”`}</Text>}
        </Group>
      ) : null}
      <Group>
        {mySchools.length ? <PickRow label="From" chosen={[sourceName]} none="" onPress={() => open("source")} testID="pick-source" /> : null}
        <PickRow label="Subject" chosen={subjectName ? [subjectName] : []} none="Choose" onPress={() => open("subject")} testID="pick-subject" />
        {classes.length ? (
          <View style={[st.block, st.line]}>
            <Text style={st.blockLabel}>Class</Text>
            {/* A class takes the place of the exams chosen (startForm.ts,
                StartChoices.level): JSS2 with BECE would be all of BECE. */}
            <View style={st.chips}>
              <Chip label="Any" on={c.level === ""} onPress={() => set({ level: "" })} testID="class-any" />
              {classes.map((t) => {
                const k = byTarget.get(String(t.id)) ?? 0;
                const empty = k === 0 && c.level !== t.slug;
                return (
                  <View key={t.slug} style={empty && { opacity: 0.4 }} pointerEvents={empty ? "none" : "auto"}>
                    <Chip label={t.name} count={k} on={c.level === t.slug} onPress={() => set({ level: t.slug, targets: [], years: [] })} testID={`class-${t.slug}`} />
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
        {/* Practice: only the books chosen, or general practice. A mock:
            general questions, and the set texts chosen as well. */}
        {bookList.length ? (
          <BookRow label={practising ? "Books and sets" : "Set texts"} books={bookList} chosen={chosenBooks} subjects={bookNames}
            none={practising ? "General practice" : "None"} onPress={() => open("books")} testID="pick-books" />
        ) : null}
        <PickRow label="Topics" chosen={chosenTopics.map((t) => t.name)} none={c.subjectId !== null && topics.isSuccess && !tree.length ? "None yet" : "All"}
          disabled={c.subjectId === null || !tree.length} onPress={() => open("topics")} testID="pick-topics" last={!exams.length} />
        {exams.length ? <PickRow label="Exams and years" chosen={[...examNames, ...c.years.map(String)]} none="Any" onPress={() => open("exams")} testID="pick-exams" last /> : null}
      </Group>

      <Text style={st.label}>Options</Text>
      <Group>
        {practicals > 0 ? (
          <View style={[st.block, st.line]}>
            <Text style={st.blockLabel}>Kinds</Text>
            <Segmented value={c.kinds} options={[["objective", "Objective"], ["practical", `Practicals ${n(practicals)}`], ["both", "Both"]]} onChange={(kinds) => set({ kinds })} />
          </View>
        ) : null}
        <View style={[st.block, st.line]}>
          <Text style={st.blockLabel}>Difficulty</Text>
          <View style={st.chips}>
            <Chip label="Any" on={c.difficulty === ""} onPress={() => set({ difficulty: "" })} testID="difficulty-any" />
            {difficulties.map(([d, label]) => {
              const k = byDifficulty.get(d) ?? 0;
              // None of that difficulty here: offered greyed, as the website does.
              const empty = c.subjectId !== null && k === 0 && c.difficulty !== d;
              return (
                <View key={d} style={empty && { opacity: 0.4 }} pointerEvents={empty ? "none" : "auto"}>
                  <Chip label={label} count={c.subjectId !== null ? k : undefined} on={c.difficulty === d} onPress={() => set({ difficulty: d })} testID={`difficulty-${d}`} />
                </View>
              );
            })}
          </View>
        </View>
        <View style={[st.block, st.line]}>
          <Text style={st.blockLabel}>Which questions</Text>
          <Segmented value={c.which} options={[["all", "All"], ["unseen", "Not seen"], ["missed", "Got wrong"]]} onChange={(which) => set({ which })} />
        </View>
        <SettingRow label="Questions" last={c.mode !== "mock"}>
          <View style={st.countRow}>
            {total ? <Text style={st.of}>of {n(total)}</Text> : null}
            <Stepper value={take} min={1} max={total ? Math.min(maxQuestions, total) : maxQuestions} step={5} label="Number of questions"
              onChange={(count) => set({ count })} testID="count" />
          </View>
        </SettingRow>
        {c.mode === "mock" ? (
          <>
            <SettingRow label="Time limit" last={c.timeLimitMinutes === null}>
              <Switch value={c.timeLimitMinutes !== null} testID="timed" accessibilityLabel="Time limit"
                onValueChange={(on) => { tap(); set({ timeLimitMinutes: on ? base.timeLimitMinutes ?? 30 : null, realClock: false }); }}
                trackColor={{ true: brand.primary, false: colors.border }} />
            </SettingRow>
            {c.timeLimitMinutes !== null ? (
              <>
                <SettingRow label="Minutes">
                  <Stepper value={c.timeLimitMinutes} min={1} max={300} step={5} label="Minutes" onChange={(t) => set({ timeLimitMinutes: t })} testID="minutes" />
                </SettingRow>
                <SettingRow label="Clock runs while away" last>
                  <Switch value={!!c.realClock} testID="real-clock" accessibilityLabel="Clock runs while away"
                    onValueChange={(on) => { tap(); set({ realClock: on }); }} trackColor={{ true: brand.primary, false: colors.border }} />
                </SettingRow>
              </>
            ) : null}
          </>
        ) : null}
      </Group>

      <Sheet open={panel === "source"} title="Questions from" onClose={close} testID="sheet-source">
        <ScrollView keyboardShouldPersistTaps="handled">
          <CheckRow radio label="danitex" on={!school} onPress={() => { fromSchool(null); close(); }} testID="from-danitex" />
          {mySchools.map((x) => (
            <CheckRow key={x.id} radio label={mySchools.length === 1 ? "My school’s questions" : x.name} count={x.questions} on={school === x.id}
              onPress={() => { fromSchool(x.id); close(); }} testID={`from-school-${x.id}`} />
          ))}
        </ScrollView>
      </Sheet>

      <Sheet open={panel === "subject"} title="Subject" onClose={close} tall testID="sheet-subject">
        <SearchBox value={query} onChange={setQuery} placeholder="Find a subject" testID="subject-search" />
        <ScrollView keyboardShouldPersistTaps="handled">
          {offered.filter((s) => s.name.toLowerCase().includes(query.trim().toLowerCase())).map((s) => (
            <CheckRow key={s.id} radio label={s.name} count={(bySubject.get(String(s.id)) ?? 0) || undefined} on={c.subjectId === s.id} testID={`subject-${s.id}`}
              onPress={() => { chooseSubject(s.id); close(); }} />
          ))}
        </ScrollView>
      </Sheet>

      <BookSheet open={panel === "books"} title={practising ? "Books and sets" : "Set texts"} onClose={close} testID="sheet-books"
        books={bookList} chosen={chosenBooks} subjects={bookNames} general={practising}
        onChange={(ids) => set(practising ? { setIds: ids } : { includeSetIds: ids })} />

      <Sheet open={panel === "topics"} title={subjectName ? `${subjectName} topics` : "Topics"} onClose={close} tall testID="sheet-topics"
        footer={<>
          <Button label="Reset" onPress={() => set({ topicIds: [] })} disabled={!c.topicIds.length} style={{ flex: 1 }} />
          <Button kind="primary" label={chosenTopics.length ? `Done (${chosenTopics.length})` : "Done"} onPress={close} style={{ flex: 1 }} testID="topics-done" />
        </>}>
        <SearchBox value={query} onChange={setQuery} placeholder="Find a topic" testID="topic-search" />
        {/* What is chosen, each taken off with a tap, as the website's chips:
            a choice deep in a long tree is otherwise out of sight. */}
        {chosenTopics.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}
            contentContainerStyle={st.chosen} testID="chosen-topics">
            {chosenTopics.map((t) => <Chip key={t.id} label={t.name} icon="x" on testID={`chosen-${t.id}`} onPress={() => set({ topicIds: removeNode(t, c.topicIds) })} />)}
          </ScrollView>
        ) : null}
        <ScrollView keyboardShouldPersistTaps="handled">
          {query.trim() ? (() => {
            // Typing turns the tree into the matching topics, each with the
            // path to it, as the website's search does; one more than shown
            // is asked for, to know whether to say there are more.
            const hits = searchTopics(tree, query, TOPIC_HITS + 1);
            if (!hits.length) return <Text style={st.none} testID="topic-none">{`No topic has “${query.trim()}” in its name.`}</Text>;
            return (
              <>
                {hits.slice(0, TOPIC_HITS).map((t) => {
                  const ch = checkedOf(t, new Set(c.topicIds));
                  return (
                    <CheckRow key={t.id} label={t.name} sub={t.trail.join(" › ") || undefined} count={t.count} on={ch === "on"} some={ch === "some"}
                      testID={`hit-${t.id}`} onPress={() => set({ topicIds: toggleNode(t, c.topicIds) })} />
                  );
                })}
                {hits.length > TOPIC_HITS ? <Text style={st.none}>Keep typing to narrow these down.</Text> : null}
              </>
            );
          })() : <TopicBranch nodes={tree} chosen={c.topicIds} onChange={(topicIds) => set({ topicIds })} />}
        </ScrollView>
      </Sheet>

      <Sheet open={panel === "exams"} title="Exams and years" onClose={close} tall testID="sheet-exams"
        footer={<>
          <Button label="Reset" onPress={() => set({ targets: [], years: [] })} disabled={!c.targets.length} style={{ flex: 1 }} />
          <Button kind="primary" label="Done" onPress={close} style={{ flex: 1 }} testID="exams-done" />
        </>}>
        <ScrollView keyboardShouldPersistTaps="handled">
          {/* With a subject, only the exams it has questions from (or already chosen). */}
          {exams.filter((e) => c.subjectId === null || !subjectCounted || (byTarget.get(String(e.id)) ?? 0) > 0 || c.targets.includes(e.slug)).map((e) => (
            <CheckRow key={e.id} label={e.name} count={c.subjectId !== null ? byTarget.get(String(e.id)) ?? 0 : undefined} on={c.targets.includes(e.slug)} testID={`exam-${e.slug}`}
              // An exam takes the place of a class (see Class above).
              onPress={() => { const t = toggle(c.targets, e.slug); set({ targets: t, years: t.length ? c.years : [], level: "" }); }} />
          ))}
          {/* Years apply to the exams chosen, so they wait for one. */}
          {/* With no subject, or none of its questions dated, a short line
              says why there are no years, as the website's notes do. */}
          {c.targets.length ? (
            <>
              <Text style={st.sheetLabel}>Years</Text>
              {c.subjectId === null ? <Text style={st.none} testID="years-note">Choose a subject to see its years.</Text>
                : !years.length ? (facets.isSuccess ? <Text style={st.none} testID="years-note">No question here says which year it is from.</Text> : <Loading />) : (
                  <View style={[st.chips, { paddingHorizontal: 14, paddingBottom: 14 }]}>
                    {years.map((y) => <Chip key={y.year} label={String(y.year)} count={y.count} on={c.years.includes(y.year)} testID={`year-${y.year}`} onPress={() => set({ years: toggle(c.years, y.year) })} />)}
                  </View>
                )}
            </>
          ) : null}
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

// The topic search's matches shown at once, as the website's (tree.ts search).
const TOPIC_HITS = 40;

const useSt = makeStyles((colors) => ({
  pad: { paddingHorizontal: gutter, paddingTop: 4 },
  label: { color: colors.text, fontSize: 17, fontWeight: "800", paddingHorizontal: gutter, marginTop: 22, marginBottom: 10 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  block: { paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  blockLabel: { color: colors.text, fontSize: 15.5, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  countRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  of: { color: colors.subtle, fontSize: 13.5, fontVariant: ["tabular-nums"] },
  reset: { paddingHorizontal: 12, height: 40, justifyContent: "center" },
  resetText: { fontSize: 15, fontWeight: "700" },
  chosen: { gap: 8, paddingHorizontal: 14, paddingBottom: 10 },
  sheetLabel: { color: colors.text, fontSize: 15.5, fontWeight: "800", paddingHorizontal: 14, paddingTop: 18, paddingBottom: 10 },
  foot: { gap: 8, paddingHorizontal: gutter, paddingVertical: 12, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  footText: { flexDirection: "row", gap: 8, alignItems: "baseline", minWidth: 0 },
  startBtn: { alignSelf: "stretch" },
  find: { marginHorizontal: gutter - 12, marginTop: -12 },
  none: { color: colors.muted, fontSize: 14.5, padding: 14 },
  summary: { color: colors.text, fontSize: 15, fontWeight: "700" },
  status: { color: colors.muted, fontSize: 13.5, marginTop: 1 },
}));
