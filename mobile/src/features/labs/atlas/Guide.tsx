// How a system works, under its drawing (web/src/atlas/AtlasGuide.tsx):
// the write-up as short cards of one idea each, a section at a time with
// a quick check at its end, the hard words opening their meaning (the
// labs' TermText) and the parts each card names offered as chips that show
// the part on its drawing. "Read it all" lays every card out in order, so
// nothing is reachable only a piece at a time.
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button, Segmented } from "@/components/ui";
import { TermText } from "@/features/labs/bench/LabGuide";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { cardCount, type CardAt } from "./guide";
import type { AtlasCard, AtlasCheck, AtlasSystem, AtlasTerm } from "./types";

type Reading = "step" | "all";

export function Guide({ system, onShowPart, focus }: {
  system: AtlasSystem;
  onShowPart: (part: string) => void;
  // A part's card asked for the card that explains it; `n` changes with every ask.
  focus: (CardAt & { n: number }) | null;
}) {
  const colors = useColors();
  const g = useG();
  const { sections, terms } = system.guide;
  const [view, setView] = useState<Reading>("step");
  const [at, setAt] = useState(0);
  const [lit, setLit] = useState<CardAt | null>(null);
  // A new ask opens its section and lights its card at once, while this
  // render runs (React's way to follow a prop, not an effect's second
  // render); the light then goes out after a moment.
  const [asked, setAsked] = useState(focus);
  if (focus !== asked) {
    setAsked(focus);
    if (focus) { setAt(focus.section); setLit(focus); }
  }
  useEffect(() => {
    if (!focus) return;
    const off = setTimeout(() => setLit(null), 1800);
    return () => clearTimeout(off);
  }, [focus]);
  const section = sections[at];
  const next = sections[at + 1];
  const name = (part: string) => system.figures.flatMap((f) => f.parts).find((p) => p.id === part)?.name ?? part;
  const cards = (s: number) => (sections[s]?.cards ?? []).map((c, i) => (
    <IdeaCard key={i} card={c} n={i + 1} of={sections[s]?.cards.length ?? 0} terms={terms} name={name} onShowPart={onShowPart}
      lit={lit?.section === s && lit.card === i} />
  ));

  return (
    <View style={[g.pad, { gap: 14 }]} testID="atlas-guide">
      <View style={{ gap: 4 }}>
        <Text style={g.h} accessibilityRole="header">{`How the ${system.name.toLowerCase()} ${/s$/.test(system.name) ? "work" : "works"}`}</Text>
        <Text style={g.lead}>{`${cardCount(system)} short cards in ${sections.length} parts. Tap a dotted word for its meaning, a part's name to see it on the drawing.`}</Text>
      </View>
      <Segmented value={view} onChange={setView} options={[["step", "A part at a time"], ["all", "Read it all"]]} />
      {view === "step" && section ? (
        <View style={{ gap: 12 }}>
          {/* The sections by number: the one being read filled. */}
          <View style={g.rail} accessibilityLabel="Parts of the guide">
            {sections.map((s, i) => (
              <Pressable key={s.id} onPress={() => setAt(i)} style={[g.railN, i === at && g.railNow]}
                accessibilityRole="button" accessibilityState={{ selected: i === at }} accessibilityLabel={`Part ${i + 1}: ${s.title}`}>
                <Text style={[g.railText, i === at && { color: colors.primaryFg }]}>{String(i + 1)}</Text>
              </Pressable>
            ))}
          </View>
          <View style={{ gap: 2 }}>
            <Text style={g.part}>{`PART ${at + 1} OF ${sections.length}`}</Text>
            <Text style={g.h2} accessibilityRole="header">{section.title}</Text>
          </View>
          {cards(at)}
          <View style={g.check} accessibilityLabel="Check yourself">
            <View style={g.row}><Icon name="help" size={16} color={colors.muted} /><Text style={g.label}>Check yourself</Text></View>
            {section.check.map((q, i) => <Question key={`${section.id}-${i}`} q={q} />)}
          </View>
          <View style={[g.row, { justifyContent: "space-between" }]}>
            <Button label="Back" icon="left" disabled={at === 0} onPress={() => setAt(at - 1)} small />
            {next ? <Button kind="primary" label={`Next: ${next.title}`} onPress={() => setAt(at + 1)} small style={{ flexShrink: 1 }} testID="guide-next" />
              : <Button kind="outline" label="Back to the start" onPress={() => setAt(0)} small />}
          </View>
        </View>
      ) : (
        <View style={{ gap: 18 }}>
          {sections.map((s, i) => (
            <View key={s.id} style={{ gap: 12 }}>
              <View style={{ gap: 2 }}>
                <Text style={g.part}>{`PART ${i + 1}`}</Text>
                <Text style={g.h2} accessibilityRole="header">{s.title}</Text>
              </View>
              {cards(i)}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function IdeaCard({ card, n, of, terms, name, onShowPart, lit }: {
  card: AtlasCard; n: number; of: number; terms: readonly AtlasTerm[]; name: (part: string) => string; onShowPart: (part: string) => void; lit: boolean;
}) {
  const colors = useColors();
  const g = useG();
  // A part linked twice in one card is offered once.
  const parts = [...new Set((card.links ?? []).map((l) => l.part))];
  return (
    <View style={[g.card, lit && g.cardLit]}>
      <View style={g.cardHead}>
        <View style={g.cardN}><Text style={g.cardNText}>{String(n)}</Text></View>
        <Text style={g.cardTitle}>{card.title}</Text>
        <Text style={g.of}>{`${n}/${of}`}</Text>
      </View>
      <TermText text={card.text} terms={terms} size={15.5} />
      {parts.length ? (
        <View style={g.links}>
          {parts.map((p) => (
            <Pressable key={p} onPress={() => onShowPart(p)} style={g.link} accessibilityRole="button" accessibilityLabel={`${name(p)}: show it on the drawing`}>
              <Icon name="eye" size={14} color={colors.primary} />
              <Text style={g.linkText}>{name(p)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {card.callout ? (
        <View style={[g.callout, card.callout.kind === "mistake" && g.mistake]}>
          <Text style={[g.label, { color: card.callout.kind === "mistake" ? colors.dangerFg : colors.goldInk }]}>
            {card.callout.kind === "tip" ? "Exam tip" : "Common mistake"}
          </Text>
          <TermText text={card.callout.text} terms={terms} size={14.5} />
        </View>
      ) : null}
    </View>
  );
}

// One question at a section's end: answered with one tap, then the right
// answer and why. It teaches, so nothing is kept.
function Question({ q }: { q: AtlasCheck }) {
  const g = useG();
  const [chosen, setChosen] = useState<number | null>(null);
  return (
    <View style={{ gap: 8 }}>
      <Text style={g.ask}>{q.ask}</Text>
      {q.options.map((o, i) => {
        const right = chosen !== null && i === q.answer;
        const wrong = chosen === i && i !== q.answer;
        return (
          <Pressable key={i} disabled={chosen !== null} onPress={() => setChosen(i)} accessibilityRole="button" accessibilityState={{ selected: chosen === i }}
            style={[g.option, right && g.optRight, wrong && g.optWrong, chosen !== null && !right && !wrong && { opacity: 0.6 }]}>
            <Text style={g.letter}>{String.fromCharCode(65 + i)}</Text>
            <Text style={g.optText}>{o}</Text>
          </Pressable>
        );
      })}
      {chosen !== null ? (
        <Text style={g.why} accessibilityLiveRegion="polite">
          <Text style={{ fontWeight: "800" }}>{chosen === q.answer ? "Right. " : `Not quite: the answer is ${String.fromCharCode(65 + q.answer)}. `}</Text>
          {q.why}
        </Text>
      ) : null}
    </View>
  );
}

const useG = makeStyles((colors) => ({
  pad: { paddingHorizontal: gutter, marginTop: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  h: { color: colors.text, fontSize: 20, fontWeight: "800" },
  h2: { color: colors.text, fontSize: 18, fontWeight: "800", lineHeight: 24 },
  lead: { color: colors.muted, fontSize: 14.5, lineHeight: 21 },
  part: { color: colors.subtle, fontSize: 11.5, fontWeight: "800", letterSpacing: 0.6 },
  label: { color: colors.muted, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  rail: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  railN: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  railNow: { backgroundColor: colors.primary, borderColor: colors.primary },
  railText: { color: colors.muted, fontWeight: "800", fontSize: 14 },
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10 },
  cardLit: { borderColor: colors.primary, borderWidth: 2 },
  cardHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  cardN: { width: 30, height: 30, borderRadius: 9, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  cardNText: { color: colors.primary, fontWeight: "800" },
  cardTitle: { flex: 1, color: colors.text, fontSize: 15.5, fontWeight: "800", lineHeight: 20 },
  of: { color: colors.subtle, fontSize: 12 },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  link: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 34, paddingHorizontal: 10, borderRadius: 17, borderWidth: 1, borderColor: colors.primaryLine, backgroundColor: colors.primarySoft },
  linkText: { color: colors.primary, fontSize: 13.5, fontWeight: "700" },
  callout: { borderLeftWidth: 3, borderLeftColor: colors.gold, backgroundColor: colors.goldSoft, borderRadius: 8, padding: 10, gap: 4 },
  mistake: { borderLeftColor: colors.danger, backgroundColor: colors.dangerBg },
  check: { borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong, backgroundColor: colors.well, padding: 14, gap: 14 },
  ask: { color: colors.text, fontSize: 16, fontWeight: "700", lineHeight: 22 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  optRight: { borderColor: colors.ok, backgroundColor: colors.okBg },
  optWrong: { borderColor: colors.danger, backgroundColor: colors.dangerBg },
  letter: { width: 26, height: 26, borderRadius: 13, textAlign: "center", lineHeight: 26, backgroundColor: colors.well, color: colors.muted, fontWeight: "800", overflow: "hidden" },
  optText: { flex: 1, color: colors.text, fontSize: 15, lineHeight: 20 },
  why: { color: colors.text, fontSize: 15, lineHeight: 21, backgroundColor: colors.card, borderRadius: 10, padding: 10 },
}));
