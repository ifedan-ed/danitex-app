// Watching a real run of a practical on the phone (docs/prep.md, "Watching
// a real run"; the website's web/src/prep/PracticalRun.tsx): a picture of
// the apparatus at each moment that matters with the readings to be seen
// on it, or a program's text screen, and what is happening, one frame at a
// time (Previous and Next, or played), ending with the results table the
// run filled in, the learner's own value under each cell she filled in.
// Full screen, as the owner asked of the website's ("it should expand, be
// bigger and be a real run"). Where the player is, playing, and the
// results come from the website's practicalRun.ts, imported rather than
// copied; only the drawing is the phone's. The API hands a run in only in
// practice, and in a mock once it is finished; never in an exam.
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import { SafeAreaView } from "react-native-safe-area-context";
import { Image } from "expo-image";

import type { Practical } from "@/api/prep";
import { headersFor } from "@/api/client";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { Button } from "@/components/ui";
import { plainMath } from "@/features/shared/plainMath";
import { usePageRoom } from "@/lib/page";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { axisName } from "../../../../web/src/prep/practical";
import { autoplayNext, frameMillis, isResults, move, onPicture, readingText, results, runLength } from "../../../../web/src/prep/practicalRun";
import { questionImageUrl } from "./QuestionImage";

type Run = NonNullable<Practical["run"]>;
type Frame = NonNullable<Run["frames"]>[number];
type Column = { heading: string; unit?: string; kind?: string };

/** "Watch a real run", for a practical that has one: opens the player over
 * everything. `given` is the table's given cells and `mine` the learner's
 * own table (null, or nothing filled in, before she has any), set beside
 * the run's results. */
export function WatchRunButton({ run, columns, given, mine }: {
  run: Run | null | undefined; columns: readonly Column[] | null | undefined; given: (string[] | null)[] | null | undefined; mine: string[][] | null;
}) {
  const [open, setOpen] = useState(false);
  if (!run || (run.frames ?? []).length === 0) return null;
  // A table with nothing written in it is no table of hers to compare.
  const own = mine && mine.some((r) => r.some((c) => c.trim() !== "")) ? mine : null;
  return (
    <>
      <Button small kind="outline" icon="film" label="Watch a real run" style={{ alignSelf: "flex-start", marginTop: 12 }}
        onPress={() => setOpen(true)} testID="practical-run" />
      <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setOpen(false)}>
        {open ? <RunPlayer run={run} columns={columns ?? []} given={given} mine={own} onClose={() => setOpen(false)} /> : null}
      </Modal>
    </>
  );
}

export function RunPlayer({ run, columns, given, mine, onClose }: {
  run: Run; columns: readonly Column[]; given: (string[] | null)[] | null | undefined; mine: string[][] | null; onClose: () => void;
}) {
  const colors = useColors();
  const st = useSt();
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const frames = run.frames ?? [];
  const n = runLength(run);
  const atResults = isResults(run, at);

  // Playing moves on after each frame's own time (longer for more to
  // read) and stops at the end rather than starting over.
  useEffect(() => {
    if (!playing) return;
    const next = autoplayNext(run, at);
    if (next === null) { setPlaying(false); return; } // eslint-disable-line react-hooks/set-state-in-effect
    const t = setTimeout(() => setAt(next), frameMillis(run, at) || 4000);
    return () => clearTimeout(t);
  }, [playing, at, run]);

  const { side } = usePageRoom();
  // A tap on Previous or Next takes over from playing.
  const go = (by: 1 | -1) => { setPlaying(false); setAt((i) => move(run, i, by)); };

  return (
    <SafeAreaView style={[st.screen, side > 0 && { paddingHorizontal: side }]} edges={["top", "left", "right", "bottom"]}>
      <View style={st.head}>
        <Text style={st.title} accessibilityRole="header">A real run</Text>
        <Text style={st.count} accessibilityLiveRegion="polite" testID="run-count">{atResults ? "The results" : `${at + 1} of ${frames.length}`}</Text>
        <Pressable onPress={onClose} hitSlop={10} style={st.close} accessibilityRole="button" accessibilityLabel="Close the run" testID="run-close">
          <Icon name="x" size={20} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={st.body}>
        {run.intro && at === 0 ? <MathText text={run.intro} style={st.intro} /> : null}
        {atResults ? <RunResults run={run} columns={columns} given={given} mine={mine} />
          : frames[at] ? <FrameView key={at} frame={frames[at]!} /> : null}
      </ScrollView>
      <View style={st.foot}>
        <Button small label="Previous" icon="left" onPress={() => go(-1)} disabled={at === 0} testID="run-previous" />
        {n > 1 ? (
          <Button small label={playing ? "Pause" : "Play"} icon={playing ? "pause" : "play"} disabled={!playing && at === n - 1}
            onPress={() => setPlaying((p) => !p)} testID="run-play" />
        ) : null}
        <View style={{ flex: 1 }} />
        {at < n - 1 ? (
          <Button small kind="primary" label={isResults(run, at + 1) ? "See the results" : "Next"} icon="right" onPress={() => go(1)} testID="run-next" />
        ) : (
          <Button small kind="outline" label="Done" onPress={onClose} testID="run-done" />
        )}
      </View>
    </SafeAreaView>
  );
}

/** One frame: its picture with the placed readings on it (or its text
 * screen), what is happening, and every reading listed, placed ones too,
 * so it reads without the picture or when the picture cannot be had. */
function FrameView({ frame }: { frame: Frame }) {
  const st = useSt();
  const { width } = usePageRoom();
  const [failed, setFailed] = useState(false);
  // Width over height once loaded; 4:3 holds the room until then.
  const [ratio, setRatio] = useState(4 / 3);
  const readings = frame.readings ?? [];
  const placed = frame.image_key ? readings.filter(onPicture) : [];
  const beside = readings.filter((r) => !frame.image_key || !onPicture(r));
  const alt = plainMath(frame.image_alt ?? "");
  const uri = frame.image_key ? questionImageUrl(frame.image_key) : "";
  const w = width - 32;
  return (
    <View style={{ gap: 12 }} testID="run-frame">
      {frame.image_key ? (failed ? (
        <View style={st.missing} accessibilityRole="image" accessibilityLabel={alt}><Text style={st.missingText}>{alt}</Text></View>
      ) : (
        <View style={[st.paper, { width: w, height: w / ratio }]}>
          <Image source={{ uri, headers: headersFor(uri) }} style={StyleSheet.absoluteFill} contentFit="contain" transition={120} accessibilityLabel={alt}
            onError={() => setFailed(true)} onLoad={(e) => { if (e.source.width > 0 && e.source.height > 0) setRatio(e.source.width / e.source.height); }} />
          {placed.map((r, i) => (
            <View key={i} style={[st.tag, { left: `${r.x}%`, top: `${r.y}%` }]} pointerEvents="none"
              accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Text style={st.tagLabel} numberOfLines={1}>{plainMath(r.label)}</Text>
              <Text style={st.tagValue} numberOfLines={1}>{plainMath(readingText(r))}</Text>
            </View>
          ))}
        </View>
      )) : null}
      {frame.screen ? <TextScreen screen={frame.screen} /> : null}
      <MathText text={frame.caption} style={st.caption} />
      {readings.length ? (
        <View style={st.readings} accessibilityLabel="Readings">
          {[...placed, ...beside].map((r, i) => (
            <View key={i} style={[st.reading, i > 0 && st.readingLine]}>
              <View style={{ flex: 1 }}><MathText text={r.label} style={st.readingLabel} /></View>
              <MathText text={readingText(r)} style={st.readingValue} />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** A program's output or a terminal, as written (spaces are a QBASIC print
 * zone's layout), in monospace, scrolled sideways rather than wrapped.
 * Never through MathText: a $ on a screen is a string's. */
function TextScreen({ screen }: { screen: NonNullable<Frame["screen"]> }) {
  const st = useSt();
  return (
    <View style={st.term} accessibilityLabel={screen.title || "Screen"}>
      {screen.title ? <Text style={st.termTitle}>{screen.title}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Text style={st.termText} selectable>{screen.text}</Text>
      </ScrollView>
    </View>
  );
}

/** The run's table, each row a card on the phone (a grid would be too
 * narrow for most), the learner's own value under each cell she filled
 * in; one that differs is marked, never called wrong: real readings
 * differ a little from run to run. */
function RunResults({ run, columns, given, mine }: { run: Run; columns: readonly Column[]; given: (string[] | null)[] | null | undefined; mine: string[][] | null }) {
  const st = useSt();
  const cells = results(run, given, mine, columns.map((c) => c.kind));
  const anyYours = cells.some((r) => r.some((c) => c.yours !== null));
  return (
    <View style={{ gap: 10 }} testID="run-results">
      {anyYours ? <Text style={st.note}>Yours under each cell you filled in.</Text> : null}
      {cells.map((row, i) => (
        <View key={i} style={st.rowCard}>
          {row.map((c, j) => (
            <View key={j} style={[st.cellRow, j > 0 && st.readingLine]}>
              <View style={{ flex: 1 }}><MathText text={axisName(columns[j]?.heading ?? "", columns[j]?.unit)} style={st.readingLabel} /></View>
              <View style={{ alignItems: "flex-end", gap: 2 }}>
                <MathText text={c.run} style={st.readingValue} />
                {c.yours !== null ? (
                  <Text style={[st.yours, c.same === false && st.differs]} accessibilityLabel={`yours: ${c.yours}${c.same === false ? ", different" : ""}`}>
                    {`yours: ${c.yours}`}
                  </Text>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  title: { color: colors.text, fontSize: 17, fontWeight: "800" },
  count: { flex: 1, color: colors.muted, fontSize: 14, fontVariant: ["tabular-nums"] },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  body: { padding: 16, gap: 14 },
  intro: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  caption: { color: colors.text, fontSize: 16.5, lineHeight: 24 },
  missing: { padding: 16, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, backgroundColor: colors.well },
  missingText: { color: colors.muted, fontSize: 14, textAlign: "center" },
  // A frame's picture is a photo or a drawing of the bench, kept on paper
  // (white) in both schemes, as the website's --paper. The readings laid on
  // it are paper too: nearly white tags in the light palette's own ink, so
  // they read on the picture whatever the phone's scheme.
  paper: { alignSelf: "center", backgroundColor: colors.paper, borderRadius: 8 },
  tag: { position: "absolute", maxWidth: 150, transform: [{ translateX: -4 }, { translateY: -12 }], paddingHorizontal: 6, paddingVertical: 3, borderRadius: 7, backgroundColor: "rgba(255,255,255,0.95)", borderWidth: 1, borderColor: palettes.light.borderStrong },
  tagLabel: { color: palettes.light.muted, fontSize: 10.5, fontWeight: "700" },
  tagValue: { color: colors.paperInk, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
  readings: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  reading: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  readingLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  readingLabel: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  readingValue: { color: colors.text, fontSize: 15.5, fontWeight: "700", fontVariant: ["tabular-nums"] },
  // A program's screen keeps its own dark terminal colours in both
  // schemes: it is the screen being shown, not the app's surface.
  term: { borderRadius: 10, backgroundColor: "#0f172a", padding: 12, gap: 6 },
  termTitle: { color: "#94a3b8", fontSize: 12, fontWeight: "700" },
  termText: { color: "#e2e8f0", fontSize: 13, lineHeight: 19, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) },
  note: { color: colors.muted, fontSize: 14 },
  rowCard: { borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  cellRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 9 },
  yours: { color: colors.muted, fontSize: 13, fontVariant: ["tabular-nums"] },
  differs: { color: colors.warnFg, fontWeight: "700" },
  foot: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
