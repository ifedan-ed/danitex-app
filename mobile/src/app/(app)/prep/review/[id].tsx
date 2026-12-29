// Reviewing a finished session question by question (web/src/prep/
// ReviewPlayerPage.tsx): each question with the learner's answer marked
// against the right one and the explanation, through the questions a
// filter keeps (all, wrong, unanswered, flagged) and, on a CBT paper, a
// subject. A practical shows its marks, each part marked as on the website
// (PracticalMarks: the table, the graph or chart, every step, the
// precautions, the self-checks), the model answer and the marking guide,
// and the learner marks the rubric's points herself (SelfMarks), all in the
// PracticalSelfMark block the player shares, with the real run under it. The score
// and whether it counts as right follow from the server. Every question can
// be saved to Saved questions or reported (QuestionMeta.tsx). ?q=<n> opens
// at question n (a result's "Open in the review") and ?show= a filter, as
// the website's links do.
//
// Positions are the question's own place in the paper, as on the website,
// so the grid can jump to any question, a filter or subject only chooses
// what Previous and Next step through (review.ts's step, the website's own
// rules), and a question outside them stays open until the learner moves.
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { Badge, Button, Chip, ErrorBox, Loading, tap } from "@/components/ui";
import { reviewState, type ReviewFilter } from "@/features/prep/player";
import type { Session } from "@/api/prep";
import { resultPathOf } from "@/features/prep/result";
import { workingFrom } from "@/features/prep/practical";
import { PracticalSelfMark } from "@/features/prep/PracticalSelfMark";
import { WatchRunButton } from "@/features/prep/RunPlayer";
import { QuestionActions } from "@/features/prep/QuestionMeta";
import { QuestionView, RevealPanel } from "@/features/prep/QuestionView";
import { RevealExtras } from "@/features/prep/RevealExtras";
import { aboutQuestion } from "@/features/learn/ask";
import { useBrand } from "@/lib/brand";
import { useRoomWidth } from "@/lib/page";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { sectionsOf } from "../../../../../../web/src/prep/cbt/cbt";
import { filterOf, keptIndexes, openAt, step } from "../../../../../../web/src/prep/review";

const FILTERS: [ReviewFilter, string][] = [["all", "All"], ["wrong", "Wrong"], ["unanswered", "Not answered"], ["flagged", "Flagged"]];

// The review is almost always opened from its result, so going back is the
// way there (the header's back arrow is the website's "Back to the result"); a link from outside (a notification, the website) has none
// behind it and is replaced by the result instead.
function toResult(path: string) {
  if (router.canGoBack()) router.back();
  else router.replace(path as never);
}

export default function ReviewScreen() {
  const params = useLocalSearchParams<{ id: string; q?: string; show?: string }>();
  const id = Number(params.id);
  const q = useQuery({ queryKey: ["prep", "session", id], queryFn: () => api.get("/api/v1/prep/sessions/{id}", { params: { id } }), enabled: id > 0 });
  if (q.isPending) return <Screen title="Review"><Loading /></Screen>;
  if (q.error) return <Screen title="Review"><ErrorBox message={q.error.message} onRetry={() => q.refetch()} /></Screen>;
  return <Review session={q.data} asked={Number(params.q)} show={params.show ?? null} />;
}

function Review({ session, asked, show }: { session: Session; asked: number; show: string | null }) {
  const id = session.id;
  const qc = useQueryClient();
  const brand = useBrand();
  const colors = useColors();
  const st = useSt();
  const body = useRef<ScrollView>(null);
  const questions = useMemo(() => session.questions ?? [], [session.questions]);
  // A CBT paper's subjects, by where their questions sit; one subject (or
  // none) needs no choice, as the website's Subject select shows only for two or more.
  const sections = useMemo(() => (session.kind === "cbt" ? sectionsOf(session) : []), [session]);
  const [filter, setFilter] = useState<ReviewFilter>(() => filterOf(show));
  const [subject, setSubject] = useState(-1);
  const [grid, setGrid] = useState(false);
  const width = useRoomWidth();
  const insets = useSafeAreaInsets();
  const sec = subject >= 0 ? sections[subject] : undefined;
  const from = sec?.start ?? 0;
  const to = sec ? sec.start + sec.count : questions.length;
  const kept = useMemo(() => keptIndexes(questions, filter, from, to), [questions, filter, from, to]);
  const [index, setIndex] = useState(() => openAt(asked, keptIndexes(questions, filterOf(show)), questions.length));
  const counts = useMemo(() => Object.fromEntries(FILTERS.map(([f]) => [f, keptIndexes(questions, f, from, to).length])) as Record<ReviewFilter, number>,
    [questions, from, to]);
  const go = (i: number | null) => {
    if (i === null) return;
    setIndex(i);
    body.current?.scrollTo?.({ y: 0, animated: false });
  };
  // Choosing a filter or a subject opens its first question, as the
  // website's does; with none kept the question on screen stays.
  const narrow = (f: ReviewFilter, sub: number) => {
    setFilter(f); setSubject(sub);
    const s = sub >= 0 ? sections[sub] : undefined;
    const first = keptIndexes(questions, f, s?.start ?? 0, s ? s.start + s.count : questions.length)[0];
    if (first !== undefined) go(first);
  };
  const cur = questions[index];
  if (!cur) return <Screen title="Review"><ErrorBox message="This session has no questions to review." /></Screen>;
  const state = reviewState(cur);
  const inSection = sections.find((s) => index >= s.start && index < s.start + s.count);
  const number = inSection && sections.length > 1 ? `${inSection.name} · Question ${index - inSection.start + 1} of ${inSection.count}` : `Question ${index + 1} of ${questions.length}`;
  const prev = step(kept, index, -1);
  const next = step(kept, index, 1);
  const shownAt = kept.indexOf(index);
  const resultPath = resultPathOf(session);
  // At iPhone widths "Previous" does not fit beside the grid and Next
  // ("Previ…"), so it is its arrow alone there; Next and Done keep words.
  const tight = width < NARROW;
  return (
    <Screen title="Review" scroll={false}
      footer={(
        // Clear of the home indicator and Android's gesture bar, as the
        // builder's footer is: the bar sits at the screen's very bottom.
        <View style={[st.foot, { paddingBottom: Math.max(insets.bottom, gutter) }]}>
          <Button label="Previous" icon="left" iconOnly={tight} disabled={prev === null} onPress={() => go(prev)} style={tight ? st.prevNarrow : { flex: 1 }} testID="review-prev" />
          <Pressable onPress={() => { tap(); setGrid(true); }} style={st.gridBtn} accessibilityRole="button" accessibilityLabel="All questions" testID="review-grid">
            <Icon name="grid" size={20} color={colors.muted} />
            <Text style={st.pos}>{shownAt >= 0 ? `${shownAt + 1} / ${kept.length}` : `– / ${kept.length}`}</Text>
          </Pressable>
          {next !== null ? <Button kind="primary" label="Next" onPress={() => go(next)} style={{ flex: 1 }} testID="review-next" />
            : <Button kind="primary" label="Done" icon="check" onPress={() => toResult(resultPath)} style={{ flex: 1 }} testID="review-done" />}
        </View>
      )}>
      {/* The chip rows keep their height (flexShrink 0): otherwise the body's
          ScrollView below squeezes them and cuts the chips off at the bottom. */}
      {sections.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filters} style={{ flexGrow: 0, flexShrink: 0 }} testID="review-subjects">
          <Chip label="All subjects" on={subject < 0} onPress={() => narrow(filter, -1)} />
          {sections.map((s, i) => <Chip key={`${s.name}-${i}`} label={s.name} on={subject === i} onPress={() => narrow(filter, i)} />)}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filters} style={{ flexGrow: 0, flexShrink: 0 }}>
        {FILTERS.map(([f, label]) => <Chip key={f} label={label} count={counts[f]} on={filter === f} onPress={() => narrow(f, subject)} testID={`review-filter-${f}`} />)}
      </ScrollView>
      <ScrollView ref={body} contentContainerStyle={st.body}>
        <View style={st.verdict}>
          <Badge label={{ right: "Right", wrong: "Wrong", open: "Not answered" }[state]} tone={state === "right" ? "ok" : state === "wrong" ? "danger" : "neutral"} />
          {cur.flagged ? <Badge label="Flagged" tone="warn" /> : null}
          {kept.length === 0 ? <Text style={st.hint}>{`No questions are ${FILTER_WORDS[filter]} here.`}</Text>
            : shownAt < 0 ? <Text style={st.hint}>{`Not among the ${FILTER_WORDS[filter]} ones.`}</Text> : null}
        </View>
        <QuestionView key={cur.id} question={cur.question} label={number}
          given={cur.answer ?? ""} correct={cur.answer ? cur.correct : null} reveal={cur.reveal} locked
        />
        {cur.reveal?.practical ? (() => {
          const save = async (marks: number[]) => {
            await api.put("/api/v1/prep/sessions/{id}/answers/{question_id}/self-marks", { marks }, { params: { id, question_id: cur.id } });
            await Promise.all([qc.invalidateQueries({ queryKey: ["prep", "session", id] }), qc.invalidateQueries({ queryKey: ["prep", "result", id] })]);
          };
          const task = cur.question.practical;
          // The one marked-practical block the player and result use too
          // (PracticalSelfMark), keyed by question so the rubric's choices
          // never carry over; the real run sits under it, as on the website.
          return (
            <>
              <PracticalSelfMark key={cur.id} task={task} reveal={cur.reveal.practical} answer={cur.answer} onSelfMark={save} />
              {task?.run ? <WatchRunButton run={task.run} columns={task.table?.columns} given={task.table?.rows} mine={workingFrom(task, cur.answer).table} /> : null}
            </>
          );
        })() : cur.reveal ? <><RevealPanel reveal={cur.reveal} correct={cur.answer ? cur.correct : null} given={cur.answer}
          about={aboutQuestion(cur.id, cur.question, cur.answer, cur.reveal.correct_answer)} /><RevealExtras questionId={cur.id} /></> : null}
        <QuestionActions key={`a${cur.id}`} questionId={cur.id} saved={cur.bookmarked} sessionId={id} />
      </ScrollView>

      <Sheet open={grid} title="Questions" onClose={() => setGrid(false)} testID="review-grid-sheet">
        <ScrollView contentContainerStyle={st.gridBody}>
          {(sections.length > 1 ? sections : [{ name: "", start: 0, count: questions.length }]).map((s) => (
            <View key={`${s.name}-${s.start}`} style={{ gap: 8 }}>
              {s.name ? <Text style={st.label}>{s.name}</Text> : null}
              <View style={st.grid}>
                {questions.slice(s.start, s.start + s.count).map((g, k) => {
                  const i = s.start + k;
                  const gs = reviewState(g);
                  const tone = gs === "right" ? colors.ok : gs === "wrong" ? colors.danger : null;
                  const said = gs === "right" ? "right" : gs === "wrong" ? "wrong" : "not answered";
                  return (
                    <Pressable key={g.id} onPress={() => { tap(); setGrid(false); go(i); }} testID={`review-cell-${i + 1}`}
                      style={[st.cell, tone ? { backgroundColor: tone, borderColor: tone } : null, g.flagged && st.cellFlag, i === index && { borderColor: brand.primary, borderWidth: 3 },
                        !kept.includes(i) && { opacity: 0.4 }]}
                      accessibilityRole="button" accessibilityState={{ selected: i === index }} accessibilityLabel={`Question ${k + 1}, ${said}${g.flagged ? ", flagged" : ""}`}>
                      {/* The number is cut out of the filled cell in the card's colour:
                          white in light as before, near-black on dark's lighter green and red. */}
                      <Text style={[st.cellText, tone ? { color: colors.card } : null]}>{k + 1}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
          <View style={st.legend}>
            {([["Right", colors.ok, null], ["Wrong", colors.danger, null], ["Not answered", null, null], ["Flagged", null, colors.gold]] as const).map(([l, fill, ring]) => (
              <View key={l} style={st.legendItem}>
                <View style={[st.legendDot, fill ? { backgroundColor: fill, borderColor: fill } : null, ring ? { borderColor: ring, borderWidth: 2.5 } : null]} />
                <Text style={st.legendText}>{l}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </Sheet>
    </Screen>
  );
}

// "No questions are wrong here", as the website's count line words it.
const FILTER_WORDS: Record<ReviewFilter, string> = { all: "", wrong: "wrong", unanswered: "not answered", flagged: "flagged" };

// Below this width (a 390-pt iPhone and smaller) Previous is an arrow alone.
const NARROW = 400;

const useSt = makeStyles((colors) => ({
  prevNarrow: { width: 56, paddingHorizontal: 0 },
  filters: { gap: 8, paddingHorizontal: gutter, paddingBottom: 8 },
  body: { padding: gutter, gap: 12, paddingBottom: 30 },
  foot: { flexDirection: "row", alignItems: "center", gap: 10, padding: gutter, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, backgroundColor: colors.card },
  pos: { color: colors.text, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  gridBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 50, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  verdict: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  hint: { color: colors.muted, fontSize: 13.5 },
  gridBody: { paddingHorizontal: 20, paddingBottom: 16, gap: 16 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { width: 46, height: 46, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center", backgroundColor: colors.card },
  cellFlag: { borderColor: colors.gold, borderWidth: 3 },
  cellText: { color: colors.text, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 16, height: 16, borderRadius: 5, borderWidth: 1.5, borderColor: colors.border },
  legendText: { color: colors.muted, fontSize: 13.5 },
  label: { color: colors.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
}));
