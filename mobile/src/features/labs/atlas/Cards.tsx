// Flashcards, "Name that part" (web/src/atlas/AtlasSystemPage.tsx Cards):
// the part is marked on the drawing with what it does asked; the learner
// names it, turns the card and says how well they knew it, and the server
// schedules when it comes back (GET /atlas/cards, POST .../review). The
// drawing is kept short so the mark and the card are on the screen together.
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { Button, Empty, ErrorBox, Loading, Note, useText } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { AtlasFigure } from "./AtlasFigure";
import { movingLayers } from "./draw";
import { useAtlasLook } from "./look";
import { useAtlasCards, useReview, type AtlasGrade } from "./hooks";
import { comesBack, dealt, nextDue, type AtlasCard } from "./study";
import type { AtlasFigure as Figure, AtlasSystem } from "./types";

export function Cards({ system, figure, width }: { system: AtlasSystem; figure: Figure; width: number }) {
  const cards = useAtlasCards(system.id);
  if (cards.isPending) return <Loading />;
  if (cards.error) return <ErrorBox message={cards.error.message} onRetry={() => cards.refetch()} />;
  return <Deck key={cards.dataUpdatedAt} system={system} figure={figure} width={width} cards={cards.data.cards ?? []} now={new Date(cards.data.now)} />;
}

const grades: { grade: AtlasGrade; label: string; kind: "danger" | "outline" | "primary" }[] = [
  { grade: "again", label: "Again", kind: "danger" }, { grade: "hard", label: "Hard", kind: "outline" },
  { grade: "good", label: "Good", kind: "primary" }, { grade: "easy", label: "Easy", kind: "outline" },
];

function Deck({ system, figure, width, cards, now }: { system: AtlasSystem; figure: Figure; width: number; cards: readonly AtlasCard[]; now: Date }) {
  // The sitting's cards, dealt once; one answered Again goes to the back.
  const [queue, setQueue] = useState(() => dealt(figure.parts, cards, now).map((p) => p.id));
  const [all, setAll] = useState(false);
  const [turned, setTurned] = useState(false);
  const [said, setSaid] = useState("");
  const [tally, setTally] = useState<Record<AtlasGrade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const review = useReview(system.id);
  const look = useAtlasLook();
  const st = useSt();
  const text = useText();
  const hidden = useMemo(() => movingLayers(figure), [figure]);
  const part = figure.parts.find((p) => p.id === queue[0]);

  const grade = (g: AtlasGrade) => part && review.mutate({ part: part.id, grade: g }, {
    onSuccess: (card) => {
      setTally((t) => ({ ...t, [g]: t[g] + 1 }));
      setSaid(`${figure.parts.find((p) => p.id === card.part_id)?.name ?? "That card"} comes back ${comesBack(card)}.`);
      setQueue((q) => (g === "again" ? [...q.slice(1), q[0] as string] : q.slice(1)));
      setTurned(false);
    },
  });

  if (!part) {
    const due = nextDue(figure.parts, cards);
    return (
      <View style={{ paddingHorizontal: gutter }}>
        <Empty icon="cards" title={all || cards.length === 0 ? "That is every card for now" : "No cards are due"}
          text={`${said ? `${said} ` : ""}${due && !all ? `Your next card comes due ${due.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}.` : "Come back later and they will be dealt again as they fall due."}`}
          action={<Button kind="outline" label="Go through them all anyway" onPress={() => { setAll(true); setSaid(""); setQueue(figure.parts.map((p) => p.id)); }} />} />
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {/* The drawing stands on its atlas theme's own stage (draw.ts), which
          the learner chose: it does not follow the phone's scheme. */}
      <View style={[st.stage, { backgroundColor: look.stage.bg, borderColor: look.stage.border }, { marginHorizontal: gutter, alignItems: "center" }]}>
        {/* Short: about a third of the screen, so the card is in view under it. */}
        <AtlasFigure figure={figure} hidden={hidden} marks="none" selected={part.id} still label={`${figure.name}, one part marked`}
          width={Math.min(width - gutter * 2 - 16, (260 * figure.size[0]) / figure.size[1])} />
      </View>
      <View style={[st.card, { marginHorizontal: gutter }]} accessibilityLiveRegion="polite" testID="atlas-card">
        <Text style={text.small}>{`${queue.length} card${queue.length === 1 ? "" : "s"} left`}</Text>
        <Text style={st.face}>{turned ? "The answer" : "Name that part"}</Text>
        {turned ? (
          <>
            <Text style={st.answer}>{part.name}</Text>
            <Text style={st.body}>{part.note}</Text>
          </>
        ) : (
          <>
            <Text style={st.ask}>{part.ask}</Text>
            <Text style={text.muted}>Name the part marked on the drawing, then show the answer.</Text>
            <Button kind="primary" label="Show the answer" onPress={() => setTurned(true)} testID="atlas-turn" />
          </>
        )}
      </View>
      {turned ? (
        <View style={{ paddingHorizontal: gutter, gap: 8 }}>
          <Text style={st.lead}>How well did you know it?</Text>
          <View style={st.grades}>
            {grades.map((g) => <Button key={g.grade} kind={g.kind} small label={g.label} disabled={review.isPending} onPress={() => grade(g.grade)} style={{ flex: 1, paddingHorizontal: 4 }} />)}
          </View>
          {review.isError ? <Note tone="warn" text={review.error.message} /> : null}
        </View>
      ) : null}
      {said ? <Text style={[text.small, { paddingHorizontal: gutter }]}>{said}</Text> : null}
      <View style={[st.card, { marginHorizontal: gutter }]}>
        <Text style={st.lead}>This sitting</Text>
        <View style={st.tallies}>
          {grades.map((g) => (
            <View key={g.grade} style={st.tally}><Text style={st.tallyN}>{String(tally[g.grade])}</Text><Text style={text.small}>{g.label}</Text></View>
          ))}
        </View>
        <Text style={text.small}>A card you knew well comes back in a few days, further each time; one you answer Again comes back in ten minutes.</Text>
      </View>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  stage: { borderRadius: 16, borderWidth: 1, padding: 8 },
  card: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 10 },
  face: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase" },
  ask: { color: colors.text, fontSize: 18.5, lineHeight: 26, fontWeight: "600" },
  answer: { color: colors.text, fontSize: 22, fontWeight: "800" },
  body: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  lead: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  grades: { flexDirection: "row", gap: 8 },
  tallies: { flexDirection: "row", justifyContent: "space-between" },
  tally: { alignItems: "center", flex: 1 },
  tallyN: { color: colors.text, fontSize: 20, fontWeight: "800" },
}));
