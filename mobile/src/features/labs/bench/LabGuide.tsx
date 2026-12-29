// A lab's guide on the phone (guide.ts has what a guide is and its rules;
// web/src/labs/LabGuide.tsx is the website's): the idea above the bench, a
// card for each part of it, swiped through one at a time; the coach at the
// bench, one step at a time, ticked off by the bench as the learner works
// it; and the notes that meet what happens there.
//
// Terms: the website makes each term a button inside the sentence. On a
// phone the sentence's maths is drawn as maths (MathText), which cannot sit
// inside a line of tappable words, so the terms a sentence uses are offered
// as small chips under it instead: the maths stays right, and a thumb has a
// target bigger than one word.
import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Circle, Line, Path } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { plainMath } from "@/features/shared/plainMath";
import { Button, tap } from "@/components/ui";
import { useRoomWidth } from "@/lib/page";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { pieces, stepAfter, type BenchEvent, type Place, type GuideCard, type GuideNote, type GuideStep, type GuideTerm, type LabGuide } from "./guide";
import { Drawing } from "./kit";

const cardIcons: Record<GuideCard["icon"], IconName> = {
  rule: "calc", graph: "chart", target: "target", clock: "timer", reaction: "flask", colour: "sparkles", volume: "flask", repeat: "refresh", eye: "eye",
  care: "shield",
};
// What is drawn on paper (TermPicture) keeps the light theme's colours.
const pen = palettes.light;
const places = { bench: "At the bench", table: "In your table", graph: "On your graph" } as const;

/** Where the learner is in a guide: the step she is on, and the notes she
 * has met at the bench, the newest first. onEvent is handed to the bench. */
export function useLabGuide(guide: LabGuide | undefined) {
  const [place, setPlace] = useState<Place>({ at: 0, got: 0 });
  const [met, setMet] = useState<GuideNote[]>([]);
  const onEvent = useCallback((event: BenchEvent) => {
    if (!guide) return;
    setPlace((p) => stepAfter(guide.steps ?? [], p, event));
    const note = (guide.notes ?? []).find((n) => n.on === event);
    if (note) setMet((was) => [note, ...was.filter((n) => n !== note)]);
  }, [guide]);
  // A step chosen by hand (Back, Next, the rail) starts its count afresh.
  const setAt = useCallback((at: number) => setPlace({ at, got: 0 }), []);
  return { at: place.at, setAt, met, onEvent };
}

/** The guide's terms a text uses, once each, in the order they appear. */
export function termsIn(text: string, terms: readonly GuideTerm[]): GuideTerm[] {
  const out: GuideTerm[] = [];
  for (const p of pieces(text, terms)) if ("term" in p && !out.includes(p.term)) out.push(p.term);
  return out;
}

/** Text with its maths drawn, and the terms it uses as chips that open
 * their meaning under it, in the flow (nothing floats over the bench). */
export function TermText({ text, terms, size = 15.5 }: { text: string; terms: readonly GuideTerm[]; size?: number }) {
  const g = useG();
  const colors = useColors();
  const [open, setOpen] = useState<GuideTerm | null>(null);
  const used = termsIn(text, terms);
  return (
    <View style={{ gap: 8 }}>
      <MathText text={text} style={{ color: colors.text, fontSize: size, lineHeight: size * 1.42 }} />
      {used.length ? (
        <View style={g.terms}>
          {used.map((t) => (
            <Pressable key={t.term} onPress={() => { tap(); setOpen(open === t ? null : t); }} accessibilityRole="button"
              accessibilityState={{ expanded: open === t }} accessibilityLabel={`What “${t.term}” means`}
              style={[g.term, open === t && g.termOn]}>
              <Icon name="help" size={14} color={open === t ? colors.primaryFg : colors.primary} />
              <Text style={[g.termText, open === t && { color: colors.primaryFg }]}>{t.term}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {open ? (
        <View style={g.meaning} accessibilityRole="summary">
          {open.picture ? <TermPicture picture={open.picture} /> : null}
          <Text style={g.meaningTerm}>{open.term}</Text>
          <MathText text={open.means} style={g.meaningText} />
        </View>
      ) : null}
    </View>
  );
}

/** The two terms a drawing says better than words. Drawn in the light
 * theme's ink in both schemes: Drawing gives it a paper ground in dark. */
function TermPicture({ picture }: { picture: NonNullable<GuideTerm["picture"]> }) {
  const line = { stroke: pen.text, strokeWidth: 1.6, fill: "none" } as const;
  const faint = { stroke: pen.borderStrong, strokeWidth: 1.2, strokeDasharray: "3 3" } as const;
  if (picture === "oscillation") {
    return (
      <Drawing w={120} h={88} maxWidth={180}
        label="A pendulum swinging from the left end across to the right end, then back to the left: one oscillation.">
        <Line x1={60} y1={6} x2={96} y2={58} {...faint} />
        <Circle cx={96} cy={58} r={6} fill="none" stroke={pen.borderStrong} strokeWidth={1.2} />
        <Line x1={60} y1={6} x2={24} y2={58} {...line} />
        <Circle cx={24} cy={58} r={6} fill={pen.primary} />
        <Path d="M 36 66 Q 60 76 86 66" stroke={pen.primary} strokeWidth={1.6} fill="none" />
        <Path d="M 86 66 l -6 -3 l 1 6 z" fill={pen.primary} />
        <Path d="M 84 78 Q 60 88 34 78" stroke={pen.primary} strokeWidth={1.6} fill="none" />
        <Path d="M 34 78 l 6 -3 l -1 6 z" fill={pen.primary} />
      </Drawing>
    );
  }
  return (
    <Drawing w={120} h={84} maxWidth={180}
      label="Liquid in a burette with a curved surface. A level line of sight meets the bottom of the curve: that is where it is read.">
      <Path d="M 62 34 Q 80 48 98 34 L 98 84 L 62 84 Z" fill="#9cc9e8" opacity={0.45} />
      <Path d="M 62 0 L 62 84 M 98 0 L 98 84" {...line} />
      {[14, 27, 41, 55, 69].map((y) => <Line key={y} x1={62} x2={y === 41 ? 78 : 72} y1={y} y2={y} stroke={pen.muted} strokeWidth={1} />)}
      <Path d="M 62 34 Q 80 48 98 34" {...line} />
      <Line x1={26} y1={41} x2={76} y2={41} stroke={pen.primary} strokeWidth={1.6} />
      <Path d="M 80 41 l -6 -3 l 0 6 z" fill={pen.primary} />
      <Path d="M 6 41 Q 15 32 24 41 Q 15 50 6 41 Z" {...line} />
      <Circle cx={15} cy={41} r={3} fill={pen.text} />
    </Drawing>
  );
}

/** The idea behind the practical, a card for each part, swiped sideways. */
export function IdeaCards({ cards, terms }: { cards: readonly GuideCard[]; terms: readonly GuideTerm[] }) {
  const g = useG();
  const colors = useColors();
  const width = useRoomWidth();
  // A card a little narrower than the card it sits in, so the next one
  // peeks in and says there is more to swipe to.
  const w = Math.min(420, Math.max(240, width - 92));
  return (
    <View style={{ gap: 8 }}>
      <Text style={g.h} accessibilityRole="header">{`The idea, in ${cards.length} cards`}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={w + 10} decelerationRate="fast"
        contentContainerStyle={{ gap: 10, paddingRight: 16, alignItems: "flex-start" }} accessibilityLabel="The idea behind this practical">
        {cards.map((card, i) => (
          <View key={i} style={[g.card, { width: w }]}>
            <View style={g.cardHead}>
              <View style={g.cardIcon}><Icon name={cardIcons[card.icon] ?? "bulb"} size={18} color={colors.primary} /></View>
              <Text style={g.cardTitle}>{card.title}</Text>
              <Text style={g.cardN}>{`${i + 1}/${cards.length}`}</Text>
            </View>
            <TermText text={card.text} terms={terms} size={15} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** What was just seen at the bench, and the reason for it. */
function NoteCard({ note, terms }: { note: GuideNote; terms: readonly GuideTerm[] }) {
  const g = useG();
  const colors = useColors();
  return (
    <View style={g.note}>
      <View style={{ gap: 4 }}>
        <View style={g.noteHead}><Icon name="eye" size={14} color={colors.infoFg} /><Text style={g.noteLabel}>What you see</Text></View>
        <TermText text={note.see} terms={terms} size={14.5} />
      </View>
      <View style={{ gap: 4 }}>
        <View style={g.noteHead}><Icon name="bulb" size={14} color={colors.infoFg} /><Text style={g.noteLabel}>Why</Text></View>
        <TermText text={note.why} terms={terms} size={14.5} />
      </View>
    </View>
  );
}

/** The coach at the bench: the procedure one step at a time, on a rail that
 * shows how far the learner has got. The bench ticks a step off when she
 * does it (useLabGuide); a step done elsewhere is ticked by hand. The whole
 * procedure is one press away. `teach` is practice: a mock has the steps
 * but not the notes. */
export function LabCoach({ guide, procedure, at, onAt, met, teach }: {
  guide: LabGuide; procedure: readonly string[]; at: number; onAt: (at: number) => void; met: readonly GuideNote[]; teach: boolean;
}) {
  const g = useG();
  const colors = useColors();
  const steps = guide.steps ?? [];
  const terms = guide.terms ?? [];
  const step: GuideStep | undefined = steps[at];
  const latest = teach ? met[0] : undefined;
  const [whole, setWhole] = useState(false);
  return (
    <View style={{ gap: 10 }} testID="lab-coach">
      <View style={g.coach} accessibilityLabel="Lab guide">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={g.rail}>
          {steps.map((s, i) => (
            <Pressable key={i} onPress={() => { tap(); onAt(i); }} accessibilityRole="button"
              accessibilityLabel={`Step ${i + 1} of ${steps.length}${i < at ? ", done" : ""}: ${places[s.where].toLowerCase()}`}
              accessibilityState={{ selected: i === at }}
              style={[g.dot, i < at && g.dotDone, i === at && g.dotNow]}>
              {i < at ? <Icon name="check" size={14} color={colors.primaryFg} strokeWidth={3} /> : <Text style={[g.dotText, i === at && { color: colors.primaryFg }]}>{i + 1}</Text>}
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
          {step ? (
            <>
              <View style={g.countRow}>
                <Text style={g.count}>{`Step ${at + 1} of ${steps.length}`}</Text>
                <View style={[g.place, step.where !== "bench" && g.placeElse]}>
                  {step.where !== "bench" ? <Icon name="arrowDown" size={12} color={colors.goldInk} /> : null}
                  <Text style={[g.placeText, step.where !== "bench" && { color: colors.goldInk }]}>{places[step.where]}</Text>
                </View>
              </View>
              <TermText key={at} text={step.text} terms={terms} size={16} />
            </>
          ) : (
            <>
              <Text style={g.count}>{`All ${steps.length} steps done`}</Text>
              <Text style={g.body}>The bench work is finished. Complete your table, then answer the questions underneath.</Text>
            </>
          )}
        </View>
        <View style={g.keys}>
          <Button small icon="left" label="Back" disabled={at === 0} onPress={() => onAt(at - 1)} />
          {step ? <Button small kind="outline" icon="right" label={step.done ? "Next" : "Done, next"} onPress={() => onAt(at + 1)} testID="coach-next" /> : null}
        </View>
      </View>
      {latest ? <NoteCard key={latest.on} note={latest} terms={terms} /> : null}
      <Pressable onPress={() => { tap(); setWhole(!whole); }} accessibilityRole="button" accessibilityState={{ expanded: whole }} style={g.wholeHead}>
        <Icon name={whole ? "up" : "down"} size={16} color={colors.primary} />
        <Text style={g.wholeText}>Read the whole procedure</Text>
      </Pressable>
      {whole ? (
        <View style={{ gap: 8 }}>
          <MathText text={(procedure.length > 0 ? procedure : steps.map((s) => s.text)).map((line, i) => `${i + 1}. ${line}`).join("\n")} style={g.body} gap={6} />
          {teach && met.length > 1 ? (
            <View style={{ gap: 8 }}>
              <Text style={g.noteLabel}>Earlier notes from the bench</Text>
              {met.slice(1).map((n) => <NoteCard key={n.on} note={n} terms={terms} />)}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** The construction sheet's coach (the website's StepBar; docs/labs-and-
 * atlas.md, "The step and the sheet together"): the same guide as one slim
 * bar that stands at the foot of the page while the sheet is drawn on above
 * it, so the step is never scrolled away and the sheet has the screen. Two
 * lines of the step, its number ("8/17") and Next; opened, the whole step with Back,
 * and what was seen and the whole procedure behind Why? and All steps.
 * `teach` is practice: a mock has the steps but not the notes. */
export function StepBar({ guide, procedure, at, onAt, met, teach }: {
  guide: LabGuide; procedure: readonly string[]; at: number; onAt: (at: number) => void; met: readonly GuideNote[]; teach: boolean;
}) {
  const g = useG();
  const colors = useColors();
  const { height } = useWindowDimensions();
  const steps = guide.steps ?? [];
  const terms = guide.terms ?? [];
  const step: GuideStep | undefined = steps[at];
  const note = teach ? met[0] : undefined;
  const [open, setOpen] = useState(false);
  const [fold, setFold] = useState<"why" | "all" | null>(null);
  // A new step starts folded: its note is not the last step's. Reset as the
  // step changes, during the render that shows it (React's "adjusting state
  // when a prop changes"), not in an effect after it: the effect drew the
  // new step once with the last step's note still open, then again folded.
  const [foldAt, setFoldAt] = useState(at);
  if (foldAt !== at) { setFoldAt(at); setFold(null); }
  const toggle = (which: "why" | "all") => { tap(); setFold(fold === which ? null : which); };
  const words = step ? step.text : "The construction is finished. Answer the questions underneath.";
  return (
    <View style={g.bar} accessibilityLabel="Lab guide" testID="construct-step">
      <View style={g.barRow}>
        {/* The number short ("8/17") so the step's words have the room; said in full. */}
        <Text style={g.barN} maxFontSizeMultiplier={1.3} accessibilityLabel={step ? `Step ${at + 1} of ${steps.length}` : `All ${steps.length} steps done`}
          testID="step-n">{step ? `${at + 1}/${steps.length}` : `${steps.length}/${steps.length}`}</Text>
        {/* Closed: two lines of the step, in plain words (its maths as it is said). */}
        {open ? <View style={{ flex: 1 }} /> : <Text style={g.barLine} numberOfLines={2} accessibilityLiveRegion="polite" testID="step-line">{plainMath(words)}</Text>}
        <Pressable onPress={() => { tap(); setOpen(!open); }} accessibilityRole="button" accessibilityLabel={open ? "Show less of the step" : "Show the whole step"}
          accessibilityState={{ expanded: open }} style={({ pressed }) => [g.barOpen, pressed && { backgroundColor: colors.pressed }]} testID="step-open">
          <Icon name={open ? "down" : "up"} size={18} color={colors.text} />
        </Pressable>
        {open ? <Button small icon="left" label="Back" disabled={at === 0} onPress={() => onAt(at - 1)} style={g.barKey} testID="coach-back" /> : null}
        {step ? <Button small kind="outline" icon="right" label={step.done ? "Next" : "Done, next"} onPress={() => onAt(at + 1)} style={g.barKey} testID="coach-next" /> : null}
      </View>
      {open ? (
        <ScrollView style={{ maxHeight: Math.round(height * 0.42) }} contentContainerStyle={{ gap: 10 }} keyboardShouldPersistTaps="handled">
          <TermText key={at} text={words} terms={terms} size={16} />
          <View style={g.barLinks}>
            {note ? (
              <Pressable onPress={() => toggle("why")} accessibilityRole="button" accessibilityState={{ expanded: fold === "why" }} style={g.barLinkBox} testID="step-why">
                <Text style={[g.barLink, fold === "why" && { fontWeight: "800" }]}>Why?</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => toggle("all")} accessibilityRole="button" accessibilityState={{ expanded: fold === "all" }} style={g.barLinkBox} testID="step-all">
              <Text style={[g.barLink, fold === "all" && { fontWeight: "800" }]}>All steps</Text>
            </Pressable>
          </View>
          {fold === "why" && note ? <NoteCard note={note} terms={terms} /> : null}
          {fold === "all" ? (
            <MathText text={(procedure.length > 0 ? procedure : steps.map((s) => s.text)).map((line, i) => `${i + 1}. ${line}`).join("\n")} style={g.body} gap={6} />
          ) : null}
        </ScrollView>
      ) : null}
    </View>
  );
}

const useG = makeStyles((colors) => ({
  bar: { gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.borderStrong },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  barN: { color: colors === palettes.light ? colors.primaryDeep : colors.text, backgroundColor: colors.primarySoft, fontWeight: "800", fontSize: 13,
    paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, overflow: "hidden" },
  barLine: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 19, fontWeight: "600" },
  // Every control on the bar is 44 tall at least: a thumb's target (Apple's
  // and Android's guidance), not a hit slop around something smaller.
  barOpen: { width: 44, height: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  barKey: { minHeight: 44 },
  barLinks: { flexDirection: "row", gap: 18 },
  barLinkBox: { minHeight: 44, justifyContent: "center" },
  barLink: { color: colors.primary, fontSize: 15, fontWeight: "600", textDecorationLine: "underline" },
  h: { color: colors.text, fontSize: 15, fontWeight: "800" },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  terms: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  term: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, minHeight: 32, borderRadius: 999, borderWidth: 1,
    borderColor: colors.primaryLine, backgroundColor: colors.primarySoft },
  termOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  // On the soft ground dark's primary reads at only 4.1:1: the word takes
  // the text colour there (its icon and border keep the green).
  termText: { color: colors === palettes.light ? colors.primary : colors.text, fontSize: 13.5, fontWeight: "700" },
  meaning: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: colors.well, borderWidth: 1, borderColor: colors.border },
  meaningTerm: { color: colors.text, fontWeight: "800", fontSize: 14.5 },
  meaningText: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  card: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  cardIcon: { width: 32, height: 32, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  cardTitle: { flex: 1, color: colors.text, fontSize: 15.5, fontWeight: "800" },
  cardN: { color: colors.subtle, fontSize: 12.5, fontWeight: "700" },
  note: { gap: 10, padding: 12, borderRadius: 12, backgroundColor: colors.infoBg, borderWidth: 1, borderColor: colors.infoBd },
  noteHead: { flexDirection: "row", alignItems: "center", gap: 5 },
  noteLabel: { color: colors.infoFg, fontSize: 12, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase" },
  coach: { gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryLine },
  rail: { gap: 6, paddingRight: 4 },
  dot: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.primaryLine },
  dotDone: { backgroundColor: colors.ok, borderColor: colors.ok },
  dotNow: { backgroundColor: colors.primary, borderColor: colors.primary },
  dotText: { color: colors.text, fontWeight: "800", fontSize: 13 },
  countRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  // The deep green reads on the coach's soft ground in light; in dark the
  // deep colour is a dark ground itself (and primary only 4.1:1 on the soft
  // ground), so the count takes the text colour.
  count: { color: colors === palettes.light ? colors.primaryDeep : colors.text, fontWeight: "800", fontSize: 13.5 },
  place: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.card },
  placeElse: { backgroundColor: colors.goldSoft },
  placeText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  keys: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  wholeHead: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40 },
  wholeText: { color: colors.primary, fontWeight: "700", fontSize: 15 },
}));
