// A lesson (a reading), read on the phone, as the website's lesson page
// (web/src/readings/ReadingPage.tsx) has it: its title and summary, its
// topic and exams, how long it takes, its contents (a tap scrolls to the
// heading), its first video playable inline before the notes and any others
// as small cards (the "N videos" badge jumps to them), the text drawn natively
// (ReadingView; a long press selects words, and "Ask about this" under it
// asks the tutor about the lesson), its worked problems, then
// "Practise this topic" with the questions the topic really has, and the
// lessons before and after it. The head's menu opens the subject's lessons
// (a level's scheme of work, term by term, when the lesson is in one) with
// this lesson marked, and the lesson's contents, from anywhere in it.
//
// Text size can be made larger (A−/A+), kept for the next lesson: a small
// phone in a bright classroom reads better at 19 than at 17. The reader
// stays at the same place in the text as it grows or shrinks.
//
// `at` opens the lesson at a heading, by the website's anchor for it (a
// science lab's Lesson opens at=practical-work, as the website's
// #practical-work does); a lesson without that heading opens at its top.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View, type ScrollView } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Badge, Button, Card, ErrorBox, Loading, SectionTitle, useText } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { useStartSession } from "@/features/prep/hooks";
import { LessonMenu, useLessonPlace } from "@/features/learn/LessonMenu";
import { headingIndex, placeAt, PRACTISE_COUNT, practiseOffer, practiseRequest, yOfPlace, type ReadingPlace } from "@/features/learn/lessons";
import { useReading } from "@/features/learn/queries";
import { headings, readingMinutes } from "@/features/learn/reading";
import { ReadingView } from "@/features/learn/ReadingView";
import { AskButton } from "@/features/learn/askControls";
import { LessonVideos } from "@/features/learn/LessonVideos";
import { QuestionImage } from "@/features/prep/QuestionImage";
import { answerLine, optionLetter } from "../../../../../../web/src/readings/worked";
import { optionMaths } from "@/lib/math/option";

const SIZE_KEY = "dx:reading-size";
const SIZES = [15, 17, 19, 22];
const WORKED = "worked";
const VIDEOS = "videos";

export default function Lesson() {
  const params = useLocalSearchParams<{ id: string; at?: string }>();
  const id = Number(params.id);
  const reading = useReading(id);
  const b = useBrand();
  const text = useText();
  const st = useSt();
  const [size, setSize] = useState(17);
  const [menu, setMenu] = useState(false);
  useEffect(() => { AsyncStorage.getItem(SIZE_KEY).then((v) => { if (v && SIZES.includes(Number(v))) setSize(Number(v)); }).catch(() => {}); }, []);
  const step = (dir: 1 | -1) => {
    const next = SIZES[Math.min(SIZES.length - 1, Math.max(0, SIZES.indexOf(size) + dir))];
    if (next === size) return;
    // The reader's place in the text, put back once it is laid out at the
    // new size (keepPlace), so larger text does not jump back a section.
    keep.current = placeNow();
    setSize(next);
    AsyncStorage.setItem(SIZE_KEY, String(next)).catch(() => {});
  };
  const r = reading.data;
  const place = useLessonPlace(r);

  // The contents: the ## headings (k is the heading's place among all the
  // headings, which is how ReadingView reports where each is drawn), and the
  // worked problems, each a section of the lesson like any other. The video
  // has no entry: it is drawn just above the contents, so a link to it would
  // jump a few lines.
  const contents = useMemo(() => {
    if (!r) return [];
    const list = headings(r.body).map((h, k) => ({ key: String(k), label: h.text, level: h.level })).filter((h) => h.level === 2);
    return [
      ...list,
      ...(r.worked_problems?.length ? [{ key: WORKED, label: "Worked problems", level: 2 as const }] : []),
    ];
  }, [r]);

  // Where things are drawn, kept without drawing again: the body's place in
  // the page, the videos' and the reader's in the body, each heading's in
  // the reader, and the worked problems' in the page.
  const scroller = useRef<ScrollView>(null);
  const at = useRef({ body: 0, videos: 0, reader: 0, readerH: 0, worked: 0, heads: new Map<number, number>() });
  // How far down the page is scrolled, and a place to go back to after the
  // text size changes (null when there is none).
  const scrollY = useRef(0);
  const keep = useRef<ReadingPlace | null>(null);
  const headYs = () => [...at.current.heads.entries()].sort((x, y) => x[0] - y[0]).map(([, y]) => y);
  // Where the top of the screen is in the reading; null above it (the
  // title, the videos and the contents do not change with the text size).
  const placeNow = (): ReadingPlace | null => {
    const y = scrollY.current - at.current.body - at.current.reader;
    return y > 0 ? placeAt(y, headYs(), at.current.readerH) : null;
  };
  // The reading laid out again: back to the place kept, a moment later so
  // its headings' own new places have come in too.
  const keepPlace = (height: number) => {
    at.current.readerH = height;
    if (!keep.current) return;
    const place = keep.current;
    setTimeout(() => {
      if (keep.current !== place) return;
      keep.current = null;
      const y = at.current.body + at.current.reader + yOfPlace(place, headYs(), at.current.readerH);
      scroller.current?.scrollTo({ y, animated: false });
    }, 60);
  };
  // Reads only the places above, so it is made once and safe to call later.
  const goTo = useCallback((key: string) => {
    const a = at.current;
    const y = key === WORKED ? a.worked : key === VIDEOS ? a.body + a.videos : a.body + a.reader + (a.heads.get(Number(key)) ?? -1);
    if (y >= 0) scroller.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
  }, []);
  // The heading `at` names, by its place among all the headings (as
  // ReadingView reports them); -1 when there is none to open at.
  const target = useMemo(() => (r ? headingIndex(r.body, params.at) : -1), [params.at, r]);
  const opened = useRef(false);
  const onHeadingAt = useCallback((k: number, y: number) => {
    at.current.heads.set(k, y);
    // Once, when its heading is first placed; a moment later, so the
    // body's and the reader's own places (laid out around it) are known.
    if (k === target && !opened.current) { opened.current = true; setTimeout(() => goTo(String(k)), 120); }
  }, [target, goTo]);
  // Lesson to lesson replaces the lesson: walking a scheme of work week by
  // week should not leave twenty lessons for Back to climb through.
  const openLesson = (other: number) => { setMenu(false); if (other !== id) router.replace(`/learn/lesson/${other}`); };

  const head = (
    <View style={st.head}>
      <Pressable onPress={() => step(-1)} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Smaller text" hitSlop={4}><Text style={[st.sizeA, { fontSize: 14 }]}>A</Text></Pressable>
      <Pressable onPress={() => step(1)} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Larger text" hitSlop={4}><Text style={[st.sizeA, { fontSize: 19 }]}>A</Text></Pressable>
      {r ? (
        <Pressable onPress={() => setMenu(true)} style={st.headBtn} accessibilityRole="button" accessibilityLabel="Lessons and contents" hitSlop={4} testID="lesson-menu-open">
          <Icon name="lists" size={22} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <Screen title="Lesson" right={head} refreshing={reading.isRefetching} onRefresh={() => reading.refetch()} scrollRef={scroller}
      onScrollY={(y) => { scrollY.current = y; }}>
      {reading.isPending ? <Loading /> : reading.error || !r ? <ErrorBox message={reading.error?.message ?? "This lesson could not be opened."} onRetry={() => reading.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 16 }} onLayout={(e) => { at.current.body = e.nativeEvent.layout.y; }} testID="lesson-body">
          <View style={{ gap: 8 }}>
            <MathText text={r.title} style={{ ...text.h1, fontSize: 26, lineHeight: 32 }} selectable />
            {r.summary ? <MathText text={r.summary} style={text.muted} selectable /> : null}
            <View style={st.pills}>
              <Badge tone="brand" label={`${readingMinutes(r.body)} min read`} />
              {r.videos?.length ? (
                // The count is a way to the videos, as a contents entry is.
                <Pressable onPress={() => goTo(VIDEOS)} accessibilityRole="button" accessibilityLabel={`${videoCount(r.videos.length)}: watch`}
                  hitSlop={6} style={({ pressed }) => pressed && { opacity: 0.6 }} testID="lesson-videos-badge">
                  <Badge label={videoCount(r.videos.length)} />
                </Pressable>
              ) : null}
              {place?.topic ? <Badge label={place.topic} /> : null}
              {(place?.tags ?? []).map((t) => <Badge key={t} label={t} />)}
            </View>
          </View>
          {/* Before the contents, as the website draws them before the notes: a
              lesson is the video first, then its notes. The video itself, not a
              card leading to it (the owner, 2026-11-16: "just show the video"). */}
          {r.videos?.length ? (
            <View onLayout={(e) => { at.current.videos = e.nativeEvent.layout.y; }} testID="lesson-videos-place">
              <LessonVideos videos={r.videos} />
            </View>
          ) : null}
          {contents.length > 1 ? (
            <Card style={{ gap: 2, backgroundColor: b.soft, borderColor: b.line }}>
              <Text style={[text.label, { marginBottom: 4 }]}>In this lesson</Text>
              {contents.map((h, i) => (
                <Pressable key={h.key} onPress={() => goTo(h.key)} accessibilityRole="link" hitSlop={2} style={({ pressed }) => [st.toc, pressed && { opacity: 0.6 }]}
                  testID={`toc-${h.key}`}>
                  <Text style={[st.tocN, { color: b.primary, minWidth: contents.length >= 10 ? 26 : 18 }]} numberOfLines={1} testID={`toc-n-${h.key}`}>{i + 1}</Text>
                  <Text style={st.tocText}>{plainTitle(h.label)}</Text>
                </Pressable>
              ))}
            </Card>
          ) : null}
          <View onLayout={(e) => { at.current.reader = e.nativeEvent.layout.y; keepPlace(e.nativeEvent.layout.height); }} testID="lesson-reader">
            <ReadingView body={r.body} images={r.images as Record<string, string>} sizes={r.image_sizes as Record<string, { width?: number; height?: number }>} size={size}
              onHeadingAt={onHeadingAt} />
          </View>
          {/* A long press on the text now selects words (the owner, 2026-12-04),
              so the tutor is asked about the lesson from here, as under an
              explanation. Drawn only where the tutor is offered. */}
          <AskButton about={{ where: `the lesson “${r.title}”`, subjectId: r.subject_id }} />
        </View>
      )}
      {r?.worked_problems?.length ? (
        <View onLayout={(e) => { at.current.worked = e.nativeEvent.layout.y; }}>
          <SectionTitle title="Worked problems" />
          <View style={{ paddingHorizontal: gutter, gap: 12 }}>
            {r.worked_problems.map((w, i) => <Worked key={w.id} n={i + 1} problem={w} />)}
          </View>
        </View>
      ) : null}
      {r ? <Practise subjectId={r.subject_id} topicId={r.topic_id} topic={place?.topic?.split(" › ").pop() ?? null} /> : null}
      {place && (place.prev || place.next) ? (
        <View style={st.near}>
          {place.prev ? <Near dir="prev" title={place.prev.title} onPress={() => openLesson(place.prev!.id)} /> : <View style={{ flex: 1 }} />}
          {place.next ? <Near dir="next" title={place.next.title} onPress={() => openLesson(place.next!.id)} /> : <View style={{ flex: 1 }} />}
        </View>
      ) : null}
      <LessonMenu open={menu} onClose={() => setMenu(false)} place={place} current={id}
        contents={contents.map((c) => ({ key: c.key, label: c.label }))}
        // The sheet closes first, then the page scrolls under it.
        onContents={(key) => { setMenu(false); setTimeout(() => goTo(key), 250); }}
        onLesson={openLesson}
        onSubject={() => { setMenu(false); if (place) router.push(place.subjectRoute as never); }} />
    </Screen>
  );
}

const videoCount = (n: number) => `${n} video${n === 1 ? "" : "s"}`;

/** "Practise this topic": the topic's questions in a practice session,
 * never offering more than the topic has, and not shown when it has none. */
function Practise({ subjectId, topicId, topic }: { subjectId: number; topicId: number; topic: string | null }) {
  const b = useBrand();
  const text = useText();
  const st = useSt();
  const ask = useMemo(() => practiseRequest({ subject_id: subjectId, topic_id: topicId }), [subjectId, topicId]);
  const available = useQuery({
    queryKey: ["prep", "available", ask],
    queryFn: () => api.post("/api/v1/prep/sessions/available", ask),
    staleTime: 60_000,
  });
  const offered = practiseOffer(available.data?.available);
  const start = useStartSession();
  if (offered === 0) return null;
  const count = offered === undefined ? "Questions" : offered === 1 ? "1 question" : `${offered} questions`;
  return (
    <Card style={st.practise} testID="practise">
      <View style={[st.practiseIcon, { backgroundColor: b.soft }]}><Icon name="target" size={20} color={b.primary} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.practiseTitle}>Practise this topic</Text>
        <Text style={text.small} numberOfLines={2}>{`${count} on ${topic ?? "this topic"}`}</Text>
      </View>
      <Button kind="primary" small icon="play" label="Start" busy={start.isPending}
        onPress={() => start.mutate({ ...ask, count: offered ?? PRACTISE_COUNT })} testID="practise-start" />
    </Card>
  );
}

function Near({ dir, title, onPress }: { dir: "prev" | "next"; title: string; onPress: () => void }) {
  const b = useBrand();
  const st = useSt();
  return (
    <Card style={[st.nearCard, dir === "next" && { alignItems: "flex-end" }]} onPress={onPress} testID={`lesson-${dir}`}>
      <View style={[st.nearLabel, dir === "next" && { flexDirection: "row-reverse" }]}>
        <Icon name={dir === "prev" ? "left" : "right"} size={16} color={b.primary} />
        <Text style={[st.nearWord, { color: b.primary }]}>{dir === "prev" ? "Previous" : "Next"}</Text>
      </View>
      <Text style={[st.nearTitle, dir === "next" && { textAlign: "right" }]} numberOfLines={2}>{plainTitle(title)}</Text>
    </Card>
  );
}

type WorkedProblem = NonNullable<NonNullable<ReturnType<typeof useReading>["data"]>["worked_problems"]>[number];

/** A worked problem as the website asks it (web/src/readings/WorkedProblems.tsx):
 * the question with its picture and options, and behind "Show the working"
 * the answer (its option marked), the model answer, the bank's explanation
 * with its picture, and the key points. The working is the bank's own, so a
 * question corrected in the bank is corrected here; it stays folded so the
 * learner tries the problem first. */
function Worked({ n, problem }: { n: number; problem: WorkedProblem }) {
  const [open, setOpen] = useState(false);
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const q = problem.question;
  const w = problem.working;
  const options = q.options ?? [];
  const answer = answerLine(problem);
  const points = w.key_points ?? [];
  return (
    <Card style={{ gap: 10 }} testID={`worked-${problem.id}`}>
      <Text style={text.label}>{`Problem ${n}`}</Text>
      <MathText text={q.stem} selectable />
      <QuestionImage imageKey={q.stem_image_key} size={q.stem_image_size} alt={`The diagram for problem ${n}`} />
      {options.map((o, i) => {
        const right = open && o === w.correct_answer;
        return (
          <View key={o} style={[st.option, right && { borderColor: colors.ok, backgroundColor: colors.okBg }]} testID={right ? "worked-right" : undefined}>
            <Text style={[st.letter, right && { color: colors.ok }]}>{optionLetter(i)}</Text>
            <View style={{ flex: 1 }}><MathText text={optionMaths(o)} style={st.optionText} /></View>
            {right ? <Icon name="tickFill" size={18} color={colors.ok} /> : null}
          </View>
        );
      })}
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={6} style={st.show} testID="worked-toggle">
        <Icon name={open ? "up" : "down"} size={16} color={b.primary} />
        <Text style={{ color: b.primary, fontWeight: "700", fontSize: 15 }}>{open ? "Hide the working" : "Show the working"}</Text>
      </Pressable>
      {open ? (
        <View style={[st.working, { borderColor: b.line }]}>
          {answer ? (
            <View style={st.answerRow}>
              <Text style={st.answerLabel}>The answer:</Text>
              <View style={{ flex: 1 }}><MathText text={answer} style={st.answerText} selectable /></View>
            </View>
          ) : null}
          {problem.model_answer ? (
            <View style={{ gap: 4 }}>
              <Text style={text.label}>Model answer</Text>
              <MathText text={problem.model_answer} style={st.body} selectable />
            </View>
          ) : null}
          {w.explanation ? <MathText text={w.explanation} style={st.body} selectable /> : null}
          <QuestionImage imageKey={w.explanation_image_key} size={w.explanation_image_size} alt={`The diagram for the working of problem ${n}`} />
          {points.map((k) => (
            <View key={k} style={st.point}>
              <View style={[st.dot, { backgroundColor: b.primary }]} />
              <View style={{ flex: 1 }}><MathText text={k} style={st.body} selectable /></View>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  head: { flexDirection: "row", gap: 2, marginRight: 4 },
  headBtn: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  sizeA: { color: colors.text, fontWeight: "800" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  toc: { flexDirection: "row", gap: 10, paddingVertical: 6 },
  // The number never wraps ("10" once broke into "1" over "0" in a fixed
  // 18-point column): it keeps its own width, at least the column's so the
  // titles line up, and its digits are all one width.
  tocN: { flexShrink: 0, fontSize: 15, fontWeight: "800", fontVariant: ["tabular-nums"] },
  tocText: { flex: 1, color: colors.text, fontSize: 15 },
  practise: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: gutter, marginTop: 24 },
  practiseIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  practiseTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  near: { flexDirection: "row", gap: 12, paddingHorizontal: gutter, marginTop: 16 },
  nearCard: { flex: 1, gap: 4 },
  nearLabel: { flexDirection: "row", alignItems: "center", gap: 4 },
  nearWord: { fontSize: 13.5, fontWeight: "700" },
  nearTitle: { color: colors.text, fontSize: 15, fontWeight: "600" },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  letter: { width: 18, color: colors.muted, fontSize: 15, fontWeight: "800" },
  optionText: { fontSize: 15.5, lineHeight: 22, color: colors.text },
  show: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 4 },
  working: { gap: 10, borderLeftWidth: 3, paddingLeft: 12 },
  answerRow: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  answerLabel: { color: colors.muted, fontSize: 15.5, lineHeight: 22 },
  answerText: { fontSize: 15.5, lineHeight: 22, color: colors.text, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
}));
