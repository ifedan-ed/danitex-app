// A library chapter, read on the phone with the lesson reader, marked up
// and listened to (docs/library.md, "Highlights" and "Listening to a
// chapter").
//
// Highlights are the reader's own and the same ones the website shows: a
// highlight is a range of the chapter's words (features/learn/anchors.ts),
// found here in the text the phone drew. A long press on a sentence
// selects it, a tap on a word then moves the nearer end of the selection
// there, and a colour makes the highlight (features/learn/marking.ts); the
// pen in the header does the same from a tap, for a reader who does not
// think to press and hold. A tap on a highlight opens it: its colour, its
// note, taking it off.
//
// Where the chapter has a recording, a bar at the bottom plays it; the
// sentence being said is marked in the text and kept in view, so a learner
// can follow along. Speed goes round the website's speeds and is kept for
// every chapter; where the reader stopped is kept per chapter, and the
// recording starts there next time (web/src/library/ListenBar.tsx). Once
// listening has started, a tap on a sentence plays from it, as on the
// website; a tap on a highlight still opens the highlight. The skips are
// the website's 15 seconds, and the seek track shows the time gone and
// the time left, dragged or tapped to move through the chapter.
// Previous and Next move through the book (Previous from the first
// chapter goes to the cover, where the book has one), and the head's
// Contents lists the cover and every chapter with its reading time.
//
// Light or dark: the chapter's words follow the phone's scheme, as the
// website's reader does (light text on the dark page reads better at night
// than a white sheet in a dark room); the figures in it stay on white paper,
// which ReadingView sees to. The listening bar and the contents follow the
// scheme too.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dimensions, Pressable, StyleSheet, Text, View, type ScrollView } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Listen } from "@/api/learn";
import { api, headersFor, urlOf } from "@/api/client";
import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Sheet } from "@/components/Sheet";
import { Button, ErrorBox, Loading, tap, useText, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors, useScheme } from "@/lib/theme";
import { lay, quoteOf, type Anchor } from "@/features/learn/anchors";
import { HighlightList } from "@/features/learn/HighlightList";
import type { Colour } from "@/features/learn/highlights";
import { clock, nextSpeed, placeKey, placeMoved, placeSentences, rateKey, readRate, resumeFrom, seekAt, sentenceIndexAt } from "@/features/learn/listen";
import { HighlightSheet, MarkBar } from "@/features/learn/MarkBar";
import { drawnReading, sentenceAt, sentenceStarts, stretchTo, stretchesFor, wordStarts } from "@/features/learn/marking";
import { segments } from "@/features/learn/reading";
import { ReadingView, type ReadingMarks } from "@/features/learn/ReadingView";
import { readingTime } from "../../../../../../../web/src/library/highlights";
import { sentenceOver } from "../../../../../../../web/src/library/readalong";

/** The website's skip, in seconds. */
const SKIP = 15;

export default function ChapterPage() {
  const params = useLocalSearchParams<{ slug: string; chapter: string }>();
  const slug = String(params.slug);
  const chapter = String(params.chapter);
  // Keyed by the chapter: Next and Previous replace the route in place, and
  // a selection or an open highlight belongs to the chapter it was made in.
  return <Chapter key={`${slug}/${chapter}`} slug={slug} chapter={chapter} />;
}

function Chapter({ slug, chapter }: { slug: string; chapter: string }) {
  const b = useBrand();
  // `colors`, as `c` is the chapter here.
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const toast = useToast();
  const qc = useQueryClient();
  const ch = useQuery({
    queryKey: ["library", "chapter", slug, chapter],
    queryFn: () => api.get("/api/v1/library/{slug}/read/{chapter}", { params: { slug, chapter } }),
  });
  const listen = useQuery({
    queryKey: ["library", "listen", slug, chapter],
    queryFn: () => api.get("/api/v1/library/{slug}/listen/{chapter}", { params: { slug, chapter } }),
    enabled: !!ch.data?.audio_ms,
    meta: { noPersist: true },
  });
  const marks = useQuery({
    queryKey: ["library", "highlights", slug],
    queryFn: () => api.get("/api/v1/library/{slug}/highlights", { params: { slug } }),
    enabled: !!ch.data,
  });
  // The title (for its cover) and the contents (for the sheet): both are
  // read on the title page first, so these usually cost nothing.
  const book = useQuery({ queryKey: ["library", "title", slug], queryFn: () => api.get("/api/v1/library/{slug}", { params: { slug } }) });
  const contents = useQuery({ queryKey: ["library", "contents", slug], queryFn: () => api.get("/api/v1/library/{slug}/contents", { params: { slug } }) });
  const hasCover = !!book.data?.cover?.version;
  const [contentsOpen, setContentsOpen] = useState(false);
  const c = ch.data;
  const here = useMemo(() => (marks.data ?? []).filter((m) => c && m.chapter_index === c.index), [marks.data, c]);

  // The chapter as the phone draws it, and where the chapter's own words
  // are in that: found once per chapter, whatever is then painted on it.
  const drawn = useMemo(() => drawnReading(segments(c?.body ?? "")), [c?.body]);
  const layout = useMemo(() => lay(drawn.text, c?.blocks ?? []), [drawn, c?.blocks]);
  const places = useMemo(() => placeSentences(drawn.text, listen.data?.sentences ?? []), [drawn, listen.data]);

  // The selection (the chapter's words, not a place on the screen), whether
  // the pen is on, the highlight opened by a tap, and the sentence being said.
  const [pick, setPick] = useState<Anchor | null>(null);
  const [pen, setPen] = useState(false);
  const [opened, setOpened] = useState<number | null>(null);
  const [said, setSaid] = useState(-1);
  // Listening has started once a sentence is being said (or was): from then
  // on every sentence answers a tap, to play from it.
  const listening = said >= 0;
  const listenCtl = useRef<((seconds: number) => void) | null>(null);
  const onControl = useCallback((play: ((seconds: number) => void) | null) => { listenCtl.current = play; }, []);

  // Highlights take the scheme's washes: the light ones glare on dark text.
  const scheme = useScheme();
  const painted = useMemo(
    () => stretchesFor(layout, here, said >= 0 ? places[said] ?? null : null, b.primary, pick, scheme),
    [layout, here, said, places, b.primary, pick, scheme],
  );
  // While words are being chosen every word answers a tap; otherwise the
  // text is cut only at its sentences, which is all a long press needs.
  const choosing = pen || !!pick;
  const cuts = useMemo(() => (choosing ? wordStarts(drawn.text) : sentenceStarts(drawn.text)), [drawn, choosing]);

  // The presses read the latest state through a ref, so the handlers given
  // to every paragraph stay the same ones and no paragraph is drawn again
  // because a selection changed elsewhere.
  const now = useRef({ layout, text: drawn.text, pick, pen, places, sentences: listen.data?.sentences ?? [] });
  useEffect(() => { now.current = { layout, text: drawn.text, pick, pen, places, sentences: listen.data?.sentences ?? [] }; });
  const select = useCallback((at: number) => {
    const sentence = sentenceAt(now.current.layout, now.current.text, at);
    if (!sentence) return;
    tap();
    setPick(sentence);
  }, []);
  const onPress = useCallback((at: number, id: number | undefined) => {
    const s = now.current;
    if (s.pick) setPick(stretchTo(s.layout, s.pick, at));
    else if (s.pen) select(at);
    else if (id !== undefined) setOpened(id);
    else {
      const i = sentenceOver(s.places, at);
      if (i >= 0 && s.sentences[i]) listenCtl.current?.(s.sentences[i].start_ms / 1000);
    }
  }, [select]);

  // Keeping the sentence being said in view: its paragraph says where it is
  // on the screen when the marker reaches it. A reader who has scrolled
  // well away to look at something else is left there, as on the website.
  const scroller = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const playing = useRef(false);
  const onPlaying = useCallback((p: boolean) => { playing.current = p; }, []);
  const onWatched = useCallback((pageY: number, height: number) => {
    if (!playing.current) return;
    const screen = Dimensions.get("window").height;
    const inView = pageY < screen * 0.62 && pageY + height > screen * 0.3;
    const near = pageY < screen * 1.7 && pageY + height > -screen;
    if (!inView && near) scroller.current?.scrollTo({ y: Math.max(0, scrollY.current + pageY - screen * 0.25), animated: true });
  }, []);

  const readingMarks = useMemo<ReadingMarks>(() => ({
    starts: drawn.starts, stretches: painted.stretches, cuts, onPress, pressAll: choosing || listening, onLongPress: select,
    watch: "said", onWatched,
  }), [drawn, painted, cuts, onPress, choosing, listening, select, onWatched]);

  const save = useMutation({
    mutationFn: (colour: Colour) => api.post("/api/v1/library/{slug}/highlights",
      { chapter_index: c!.index, anchor: pick!, quote: quoteOf(c!.blocks ?? [], pick!), colour }, { params: { slug } }),
    onSuccess: () => {
      setPick(null);
      setPen(false);
      toast("Highlighted");
      qc.invalidateQueries({ queryKey: ["library", "highlights", slug] });
    },
    onError: (e) => toast((e as Error).message, { error: true }),
  });

  const go = (to?: string) => { if (to) router.replace(`/learn/book/${slug}/${to}`); };
  const toCover = () => router.replace(`/learn/book/${slug}/cover`);
  const stop = () => { setPick(null); setPen(false); };
  const hasListen = !!listen.data;
  return (
    <Screen title={c?.heading ?? "Chapter"} scrollRef={scroller} onScrollY={(y) => { scrollY.current = y; }}
      right={c ? (
        <View style={{ flexDirection: "row" }}>
          <Pressable onPress={() => (choosing ? stop() : setPen(true))} hitSlop={6} accessibilityRole="button"
            accessibilityLabel={choosing ? "Stop highlighting" : "Highlight"} accessibilityState={{ selected: choosing }}
            style={[st.pen, choosing && { backgroundColor: b.soft }]} testID="pen">
            <Icon name="edit" size={20} color={choosing ? b.primary : colors.muted} />
          </Pressable>
          <Pressable onPress={() => setContentsOpen(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Contents" style={st.pen} testID="chapter-contents">
            <Icon name="lists" size={21} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}
      footer={(
        <View>
          {choosing ? (
            <MarkBar quote={pick && c ? quoteOf(c.blocks ?? [], pick) : null} busy={save.isPending} lifted={hasListen}
              onColour={(colour) => save.mutate(colour)} onCancel={stop} />
          ) : null}
          {listen.data ? (
            <ListenBar listen={listen.data} place={placeKey(slug, chapter)} onSentence={setSaid} onPlaying={onPlaying} onControl={onControl} />
          ) : null}
        </View>
      )}>
      {ch.isPending ? <Loading /> : ch.error || !c ? <ErrorBox message={ch.error?.message ?? "This chapter could not be opened."} onRetry={() => ch.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 18 }}>
          <Text style={text.small} testID="chapter-time">{`${readingTime(c.words)} · press and hold a sentence to highlight it`}</Text>
          <ReadingView body={c.body} marks={readingMarks} />
          {here.length > 0 ? (
            <View style={{ gap: 10 }} testID="chapter-highlights">
              <Text style={[text.h2, { fontSize: 17 }]}>My highlights</Text>
              <Text style={text.small}>In this chapter. Only you can see them.</Text>
              <HighlightList marks={here} slug={slug} />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button small icon="left" label="Previous" disabled={!c.prev_slug && !hasCover} onPress={() => (c.prev_slug ? go(c.prev_slug) : toCover())}
              accessibilityLabel={c.prev_slug ? "Previous" : "Previous: the cover"} style={{ flex: 1 }} testID="chapter-prev" />
            <Button small kind="primary" label="Next" disabled={!c.next_slug} onPress={() => go(c.next_slug)} style={{ flex: 1 }} />
          </View>
        </View>
      )}
      <HighlightSheet mark={here.find((m) => m.id === opened) ?? null} slug={slug} onClose={() => setOpened(null)} />
      <Sheet open={contentsOpen} title="Contents" onClose={() => setContentsOpen(false)} testID="chapter-contents-sheet">
        {hasCover ? (
          <Pressable accessibilityRole="button" onPress={() => { setContentsOpen(false); toCover(); }} style={st.toc} testID="toc-cover">
            <Text style={st.tocHeading}>Cover</Text>
          </Pressable>
        ) : null}
        {(contents.data ?? []).map((x) => {
          const hereNow = x.slug === chapter;
          return (
            <Pressable key={x.slug} accessibilityRole="button" accessibilityState={{ selected: hereNow }} testID={`toc-${x.slug}`}
              onPress={() => { setContentsOpen(false); if (!hereNow) go(x.slug); }} style={[st.toc, hereNow && { backgroundColor: b.soft }]}>
              <Text style={[st.tocHeading, hereNow && { color: b.primary }]} numberOfLines={2}>{x.heading || `Chapter ${x.index}`}</Text>
              <Text style={st.tocTime}>{`${readingTime(x.words)}${x.audio_ms ? ` · ${clock(x.audio_ms / 1000)} of listening` : ""}`}</Text>
            </Pressable>
          );
        })}
      </Sheet>
    </Screen>
  );
}

function ListenBar({ listen, place, onSentence, onPlaying, onControl }: {
  listen: Listen;
  /** Where this chapter's place is kept. */
  place: string;
  /** The sentence being said, by its number; -1 before the recording has been started. */
  onSentence: (index: number) => void;
  onPlaying: (playing: boolean) => void;
  /** Given "play from this many seconds", for a tap on a sentence; null when gone. */
  onControl: (play: ((seconds: number) => void) | null) => void;
}) {
  const b = useBrand();
  const text = useText();
  const st = useSt();
  const insets = useSafeAreaInsets();
  const src = urlOf(listen.src);
  const player = useAudioPlayer({ uri: src, headers: headersFor(src) });
  const status = useAudioPlayerStatus(player);
  const ms = Math.round((status.currentTime ?? 0) * 1000);
  const sentences = useMemo(() => listen.sentences ?? [], [listen.sentences]);
  const index = useMemo(() => sentenceIndexAt(sentences, ms), [sentences, ms]);
  // Nothing is marked in a chapter nobody has started listening to.
  const started = status.playing || ms > 0;
  useEffect(() => { onSentence(started ? index : -1); }, [onSentence, started, index]);
  useEffect(() => { onPlaying(status.playing); }, [onPlaying, status.playing]);
  const total = listen.duration_ms || 1;

  // The speed, kept for every chapter, set on the recording once it has
  // loaded and whenever it is changed.
  const [rate, setRate] = useState(1);
  useEffect(() => { AsyncStorage.getItem(rateKey).then((v) => setRate(readRate(v))).catch(() => {}); }, []);
  useEffect(() => { if (status.isLoaded) player.setPlaybackRate(rate); }, [player, rate, status.isLoaded]);
  const changeRate = () => {
    const next = nextSpeed(rate);
    setRate(next);
    AsyncStorage.setItem(rateKey, String(next)).catch(() => {});
  };

  // Where the reader left off: found once the recording has loaded (its
  // length known), then kept every five seconds of listening, on a pause,
  // and cleared at the end, so a finished chapter starts again from the top.
  const resumed = useRef(false);
  const kept = useRef(0);
  useEffect(() => {
    if (resumed.current || !status.isLoaded) return;
    resumed.current = true;
    AsyncStorage.getItem(place).then((v) => {
      const at = resumeFrom(v, status.duration || total / 1000);
      kept.current = at;
      if (at > 0) player.seekTo(at);
    }).catch(() => {});
  }, [player, place, status.isLoaded, status.duration, total]);
  const now = status.currentTime ?? 0;
  useEffect(() => {
    if (!resumed.current || !status.playing || !placeMoved(kept.current, now)) return;
    kept.current = now;
    AsyncStorage.setItem(place, String(Math.floor(now))).catch(() => {});
  }, [place, now, status.playing]);
  const wasPlaying = useRef(false);
  useEffect(() => {
    if (wasPlaying.current && !status.playing && !status.didJustFinish && now > 0) AsyncStorage.setItem(place, String(Math.floor(now))).catch(() => {});
    wasPlaying.current = status.playing;
  }, [place, status.playing, status.didJustFinish, now]);
  useEffect(() => { if (status.didJustFinish) { kept.current = 0; AsyncStorage.removeItem(place).catch(() => {}); } }, [place, status.didJustFinish]);

  useEffect(() => {
    onControl((seconds) => { player.seekTo(Math.max(0, seconds)); player.play(); });
    return () => onControl(null);
  }, [onControl, player]);

  const length = status.duration || total / 1000;
  return (
    <View style={[st.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      <SeekTrack time={now} length={length} onSeek={(t) => player.seekTo(t)} />
      <View style={st.row}>
        <Pressable onPress={() => player.seekTo(Math.max(0, (status.currentTime ?? 0) - SKIP))} accessibilityRole="button" accessibilityLabel={`Back ${SKIP} seconds`} style={st.btn}>
          <Icon name="back15" size={26} />
        </Pressable>
        <Pressable onPress={() => (status.playing ? player.pause() : player.play())} accessibilityRole="button" accessibilityLabel={status.playing ? "Pause" : "Listen"}
          style={[st.play, { backgroundColor: b.primary }]}>
          <Icon name={status.playing ? "pause" : "play"} size={24} color={b.onPrimary} />
        </Pressable>
        <Pressable onPress={() => player.seekTo((status.currentTime ?? 0) + SKIP)} accessibilityRole="button" accessibilityLabel={`Forward ${SKIP} seconds`} style={st.btn}>
          <Icon name="forward15" size={26} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={text.small} numberOfLines={2}>{index >= 0 ? sentences[index].plain : "Listen to this chapter"}</Text>
        </View>
        <Pressable onPress={changeRate} accessibilityRole="button" accessibilityLabel={`Speed ${rate}×`} style={[st.speed, { borderColor: b.line }]} hitSlop={4} testID="listen-speed">
          <Text style={[st.speedText, { color: b.primary }]}>{`${rate}×`}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Where the recording is, as the website's seek bar has it
 * (web/src/library/ListenBar.tsx): the time gone, a track to drag or tap,
 * and the time left. While a finger is on the track it shows where the
 * finger is, and the recording moves there when it lifts: seeking on every
 * move would stutter the sound under the finger. A screen reader moves it
 * by the skip's 15 seconds. */
function SeekTrack({ time, length, onSeek }: { time: number; length: number; onSeek: (seconds: number) => void }) {
  const b = useBrand();
  const st = useSt();
  const width = useRef(0);
  const [held, setHeld] = useState<number | null>(null);
  const shown = held ?? time;
  const done = length > 0 ? Math.max(0, Math.min(1, shown / length)) : 0;
  const at = (x: number) => seekAt(x, width.current, length);
  return (
    <View style={st.seek}>
      <Text style={st.time}>{clock(shown)}</Text>
      <View style={st.track} onLayout={(e) => { width.current = e.nativeEvent.layout.width; }} testID="listen-seek"
        accessibilityRole="adjustable" accessibilityLabel="Position in the chapter"
        accessibilityValue={{ min: 0, max: Math.max(1, Math.floor(length)), now: Math.floor(shown), text: `${clock(shown)} of ${clock(length)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => onSeek(Math.max(0, Math.min(length, time + (e.nativeEvent.actionName === "increment" ? SKIP : -SKIP))))}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => setHeld(at(e.nativeEvent.locationX))}
        onResponderMove={(e) => setHeld(at(e.nativeEvent.locationX))}
        onResponderRelease={(e) => { const t = at(e.nativeEvent.locationX); setHeld(null); onSeek(t); }}
        onResponderTerminate={() => setHeld(null)}>
        <View style={st.rail} />
        <View style={[st.done, { width: `${done * 100}%`, backgroundColor: b.primary }]} />
        <View style={[st.thumb, { left: `${done * 100}%`, backgroundColor: b.primary }]} />
      </View>
      <Text style={st.time} accessibilityLabel={`${clock(Math.max(0, length - shown))} left`}>{`−${clock(Math.max(0, length - shown))}`}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  pen: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", marginRight: 6 },
  bar: { backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingHorizontal: gutter, paddingTop: 0 },
  seek: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8 },
  // Tall for the finger; the rail drawn in it is thin.
  track: { flex: 1, height: 28, justifyContent: "center" },
  rail: { height: 4, borderRadius: 2, backgroundColor: colors.pressed },
  done: { position: "absolute", left: 0, height: 4, borderRadius: 2 },
  thumb: { position: "absolute", width: 14, height: 14, borderRadius: 7, marginLeft: -7 },
  time: { color: colors.subtle, fontSize: 12.5, fontVariant: ["tabular-nums"], minWidth: 38, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10 },
  btn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  play: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  speed: { minWidth: 48, height: 34, borderRadius: 17, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  toc: { paddingVertical: 11, paddingHorizontal: 10, borderRadius: 10, gap: 2 },
  tocHeading: { color: colors.text, fontSize: 15.5, fontWeight: "600" },
  tocTime: { color: colors.subtle, fontSize: 12.5 },
  speedText: { fontSize: 14, fontWeight: "800", fontVariant: ["tabular-nums"] },
}));
