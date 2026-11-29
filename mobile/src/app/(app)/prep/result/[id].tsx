// A finished session's result (web/src/prep/PrepResultPage.tsx): the score
// against the last one, time used, each topic's score and the weakest to
// work on with its lesson ("Read the lesson", readings/for-topic), then the
// missed questions with their explanations, each to save, report or open
// in the review; Review answers, Practise again, My sessions and My Prep, as
// the website's header offers them.
//
// A CBT's result (web/src/prep/cbt/CbtResultPage.tsx) is the same screen:
// the score out of 400, each subject out of 100 with its weakest topics and
// "Practise my weak topics", what each subject's bank could fill, the time
// allowed; Sit another and Saved questions. Its every question is in the
// review (with the website's subject choice), so it has no missed list here
// (a paper of 180 would be a very long screen).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Bar, Button, Card, Empty, ErrorBox, Loading, SectionTitle, Stat, useText } from "@/components/ui";
import { useStartSession } from "@/features/prep/hooks";
import { clockLabel, passageFor } from "@/features/prep/player";
import { PassageCard } from "@/features/prep/Player";
import { QuestionActions } from "@/features/prep/QuestionMeta";
import { QuestionView, RevealPanel } from "@/features/prep/QuestionView";
import { MISSED_PAGE, missedOf, sectionLine, weakStart } from "@/features/prep/result";
import { aboutQuestion } from "@/features/learn/ask";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";

export default function ResultScreen() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const brand = useBrand();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const start = useStartSession();
  const r = useQuery({ queryKey: ["prep", "result", id], queryFn: () => api.get("/api/v1/prep/sessions/{id}/result", { params: { id } }), enabled: id > 0 });
  // The session's subject, for "Practise <weakest topic>" (the result names
  // the topic but not its subject, which a start needs).
  const session = useQuery({ queryKey: ["prep", "session", id], queryFn: () => api.get("/api/v1/prep/sessions/{id}", { params: { id } }), enabled: id > 0 });
  const subjectId = session.data?.questions?.[0]?.question.subject_id;
  // The weakest topic's lesson, when there is one; it never holds the
  // result back (the button simply comes when it is known).
  const weakest = r.data && !r.data.cbt ? r.data.weakest?.topic_id ?? 0 : 0;
  const reading = useQuery({
    queryKey: ["readings", "for-topic", weakest],
    queryFn: () => api.get("/api/v1/readings/for-topic", { query: { topic_id: weakest } }),
    enabled: weakest > 0, staleTime: 10 * 60_000,
  });
  const lesson = reading.data?.reading ?? null;
  const missed = useMemo(() => missedOf(r.data?.cbt ? [] : r.data?.missed, session.data?.questions ?? []), [r.data, session.data]);
  // Practicals whose rubric the learner has still to mark herself: neither
  // right nor missed until she does (the API's to_mark), each a link to its
  // marking in the review.
  const toMark = useMemo(() => missedOf(r.data?.cbt ? [] : r.data?.to_mark, session.data?.questions ?? []), [r.data, session.data]);
  const [shown, setShown] = useState(MISSED_PAGE);
  if (r.isPending) return <Screen title="Result"><Loading /></Screen>;
  if (r.error) return <Screen title="Result"><ErrorBox message={r.error.message} onRetry={() => r.refetch()} /></Screen>;
  const d = r.data;
  const cbt = d.cbt;
  const sessionData = session.data;
  const change = d.previous_percent === null ? null : d.percent - d.previous_percent;
  const tone = d.percent >= 70 ? colors.ok : d.percent >= 50 ? colors.warn : colors.danger;
  // Every question waits on her marking (a practical opened on its own): no
  // score to show yet, so no 0% in red either.
  const waiting = !cbt && toMark.length > 0 && toMark.length === d.questions;
  return (
    <Screen title="Result" back>
      <View style={st.hero}>
        {waiting ? (
          <Text style={[st.waiting, { color: colors.text }]} testID="result-waiting">Waiting for your marking</Text>
        ) : (
          <>
            <Text style={[st.big, { color: tone }]} testID="result-score">{cbt ? `${cbt.score}` : `${d.percent}%`}</Text>
            <Text style={st.heroSub}>{cbt ? `out of ${cbt.max}${cbt.time_up ? " · time ran out" : ""}` : `${d.correct} of ${d.questions} right`}</Text>
          </>
        )}
        <Text style={st.heroTitle} numberOfLines={2}>{plainTitle(d.title)}</Text>
        {change !== null && !waiting ? <Text style={[st.change, { color: change > 0 ? colors.ok : change < 0 ? colors.danger : colors.muted }]}>
          {change === 0 ? "The same as last time" : `${change > 0 ? "Up" : "Down"} ${Math.abs(change)} on last time`}</Text> : null}
      </View>
      {cbt ? (
        // Two by two: four in a row left each tile too narrow for its
        // label, and "Answered" broke as "Answere / d".
        <View style={[st.stats, st.wrap]} testID="cbt-stats">
          <Stat value={`${d.correct}/${d.questions}`} label="Right" style={st.half} />
          <Stat value={`${d.answered}`} label="Answered" style={st.half} />
          <Stat value={clockLabel(cbt.seconds_used)} label="Time used" style={st.half} />
          <Stat value={clockLabel(cbt.seconds_allowed)} label="Time allowed" style={st.half} />
        </View>
      ) : (
        <View style={st.stats}>
          <Stat value={`${d.answered}/${d.questions}`} label="Answered" />
          <Stat value={clockLabel(d.time_used_seconds || d.seconds)} label="Time used" />
          <Stat value={d.seconds_per_answer ? `${d.seconds_per_answer}s` : "–"} label="Per answer" />
        </View>
      )}
      {cbt ? (
        <>
          <SectionTitle title="By subject" />
          <Card style={{ marginHorizontal: gutter, gap: 14 }}>
            {(cbt.sections ?? []).map((s) => (
              <View key={s.name} style={{ gap: 6 }}>
                <View style={st.row}><Text style={st.rowName}>{s.name}</Text><Text style={st.rowVal}>{`${s.score} / 100`}</Text></View>
                <Bar value={s.score / 100} colour={s.score < 50 ? colors.danger : brand.primary} />
                <Text style={text.small}>{sectionLine(s)}</Text>
                <WeakTopics section={s} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      {(d.topics ?? []).length ? (
        <>
          <SectionTitle title="By topic" />
          <Card style={{ marginHorizontal: gutter, gap: 14 }}>
            {(d.topics ?? []).map((t) => (
              <View key={t.topic_id} style={{ gap: 6 }}>
                <View style={st.row}><Text style={st.rowName} numberOfLines={2}>{t.name}</Text><Text style={st.rowVal}>{`${t.correct}/${t.total}`}</Text></View>
                <Bar value={t.total ? t.correct / t.total : 0} colour={t.total && t.correct / t.total < 0.5 ? colors.danger : brand.primary} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
      {d.weakest && d.weakest.total > 0 ? (
        <Card style={{ marginHorizontal: gutter, marginTop: 14, backgroundColor: colors.warnBg, borderColor: colors.warnBd }}>
          <Text style={[text.label, { color: colors.warnFg }]}>Work on next</Text>
          <Text style={[text.h2, { marginTop: 4 }]}>{d.weakest.name}</Text>
          <Text style={text.muted}>{`${d.weakest.correct} of ${d.weakest.total} right in this session.`}</Text>
          {lesson ? <Button small label={`Read the lesson: ${lesson.title}`} icon="book" style={{ marginTop: 10, alignSelf: "flex-start", maxWidth: "100%" }}
            onPress={() => router.push(`/learn/lesson/${lesson.id}`)} testID="weak-lesson" /> : null}
        </Card>
      ) : null}
      {toMark.length > 0 ? (
        <>
          <SectionTitle title={`To mark · ${toMark.length}`} />
          <View style={{ gap: 10, paddingHorizontal: gutter }} testID="to-mark">
            {toMark.map(({ q, n }) => (
              <Button key={q.id} kind="primary" icon="check" label={d.questions === 1 ? "Mark my practical" : `Mark question ${n}`}
                onPress={() => router.push(`/prep/review/${id}?q=${n}`)} testID={`mark-${n}`} />
            ))}
          </View>
        </>
      ) : null}
      {/* Nothing missed but something to mark: the list waits on her marking too. */}
      {!cbt && sessionData && (missed.length > 0 || toMark.length === 0) ? (
        <>
          <SectionTitle title={`Missed questions · ${missed.length}`} />
          {missed.length === 0 && toMark.length === 0 ? (
            <Empty icon="check" title="None. Every question right."
              action={<Button kind="primary" label="Build another" onPress={() => router.push("/prep/start")} testID="build-another" />} />
          ) : (
            <View style={{ gap: 18, paddingHorizontal: gutter }}>
              {missed.slice(0, shown).map(({ q, n }) => {
                const passage = passageFor(sessionData.groups, q.group);
                return (
                  <View key={q.id} style={{ gap: 10 }} testID={`missed-${q.id}`}>
                    {passage ? <PassageCard title={passage.title} content={passage.content} imageKey={passage.image_key} imageSize={passage.image_size} /> : null}
                    <QuestionView question={q.question} label={`Question ${n}`} given={q.answer ?? ""} correct={q.answer ? false : null} reveal={q.reveal} locked />
                    {/* A practical's marking, model answer and self-marking are the review's.
                        A question left unanswered says "The answer", not "Not quite", as the review does. */}
                    {q.reveal && !q.reveal.practical ? <RevealPanel reveal={q.reveal} correct={q.answer ? false : null} given={q.answer}
                      about={aboutQuestion(q.id, q.question, q.answer, q.reveal.correct_answer)} /> : null}
                    <QuestionActions questionId={q.id} saved={q.bookmarked} sessionId={id} />
                    <Button small icon="eye" label="Open in the review" style={{ alignSelf: "flex-start" }}
                      onPress={() => router.push(`/prep/review/${id}?q=${n}`)} testID={`open-review-${n}`} />
                  </View>
                );
              })}
              {missed.length > shown ? <Button label={`Show more · ${missed.length - shown}`} onPress={() => setShown(shown + MISSED_PAGE)} /> : null}
            </View>
          )}
        </>
      ) : null}
      <View style={{ gap: 10, paddingHorizontal: gutter, marginTop: 22 }}>
        <Button kind="primary" label="Review answers" icon="eye" onPress={() => router.push(`/prep/review/${id}`)} testID="review" />
        {d.weakest && d.weakest.topic_id && subjectId && !cbt ? (
          <Button label={`Practise ${d.weakest.name}`} icon="target" busy={start.isPending}
            onPress={() => start.mutate({ mode: "practice", subject_id: subjectId, topic_ids: [d.weakest.topic_id], count: 10, title: `Practice: ${d.weakest.name}` })} />
        ) : null}
        {cbt ? (
          <>
            <Button label="Sit another" icon="play" onPress={() => router.push("/prep/cbt")} testID="sit-another" />
            <Button label="Saved questions" icon="bookmark" onPress={() => router.push("/prep/saved")} testID="saved" />
          </>
        ) : (
          <>
            <Button label="Practise again" icon="reset" onPress={() => router.push("/prep/start")} testID="practise-again" />
            <View style={st.pair}>
              <Button label="My sessions" icon="history" onPress={() => router.push("/prep/history")} style={{ flex: 1 }} testID="my-sessions" />
              <Button label="My Prep" icon="home" onPress={() => router.replace("/")} style={{ flex: 1 }} testID="my-prep" />
            </View>
          </>
        )}
      </View>
    </Screen>
  );
}

/** A CBT subject's weakest topics and the way to practise them (the
 * builder, filled in with them and JAMB, as the website's link). */
function WeakTopics({ section }: { section: Parameters<typeof weakStart>[0] }) {
  const text = useText();
  const link = weakStart(section);
  if (!link) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text style={text.muted}>{`Weakest: ${(section.weak ?? []).map((t) => `${t.name} ${t.correct}/${t.total}`).join(" · ")}`}</Text>
      <Button small icon="target" label="Practise my weak topics" style={{ alignSelf: "flex-start" }} onPress={() => router.push(link)} />
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  hero: { alignItems: "center", paddingVertical: 18, paddingHorizontal: gutter },
  big: { fontSize: 64, fontWeight: "900", letterSpacing: -2 },
  waiting: { fontSize: 26, fontWeight: "800", textAlign: "center", paddingVertical: 12 },
  heroSub: { color: colors.muted, fontSize: 16, fontWeight: "600" },
  heroTitle: { color: colors.text, fontSize: 17, fontWeight: "700", marginTop: 10, textAlign: "center" },
  change: { fontSize: 14.5, fontWeight: "700", marginTop: 4 },
  stats: { flexDirection: "row", gap: 10, paddingHorizontal: gutter },
  wrap: { flexWrap: "wrap" },
  half: { flexBasis: "45%", flexGrow: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  pair: { flexDirection: "row", gap: 10 },
  rowName: { flex: 1, color: colors.text, fontSize: 15.5, fontWeight: "600" },
  rowVal: { color: colors.muted, fontSize: 14.5, fontWeight: "700", fontVariant: ["tabular-nums"] },
}));
