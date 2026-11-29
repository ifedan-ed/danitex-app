// Where energy first comes from: photosynthesis (docs/photosynthesis.md),
// the journey's front page, as the website's /learn/photosynthesis: the
// whole path in one picture, each stop as a card with how far the learner
// has got, and the bench practical it leads to. Progress is kept on the
// phone (features/labs/stores), as the website keeps it in the browser.
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button } from "@/components/ui";
import { JourneyArt, JourneyStrip, Pondweed, journeyTitle } from "@/features/labs/photosynthesis/Journey";
import { Stage } from "@/features/labs/photosynthesis/kit";
import { partDone, partRoute, parts } from "@/features/labs/photosynthesis/parts";
import { ps } from "@/features/labs/photosynthesis/palette";
import { photosynthesisProgress } from "@/features/labs/stores";
import { gutter, makeStyles, useColors } from "@/lib/theme";

export default function PhotosynthesisJourney() {
  const { progress } = photosynthesisProgress.use();
  const colors = useColors();
  const st = useSt();
  const next = parts.find((p) => !partDone(p.id, progress[p.id])) ?? parts[0];
  const begun = partDone(parts[0].id, progress[parts[0].id]);
  return (
    <Screen title="Photosynthesis" testID="photosynthesis">
      <View style={st.body}>
        <Text style={st.h1} accessibilityRole="header">{journeyTitle}</Text>
        <Text style={st.lead}>Follow the energy in your food back to where it starts: sunlight caught by a leaf. Eight stops, each worked with your own hands, from inside a chloroplast to the food chain, ending in a WAEC-style check.</Text>
        <JourneyStrip progress={progress} />
        <Stage label="The journey of energy">
          <View style={{ padding: 8 }}><JourneyArt /></View>
          <View style={st.hero}>
            <Text style={st.heroTitle}>Every meal began as sunlight</Text>
            <Text style={st.heroText}>The energy in a plate of rice, a piece of yam or a fried fish was once sunlight. A leaf caught it, split water with it, and locked it into glucose from carbon(IV) oxide in the air:</Text>
            <Text style={st.equation} accessibilityLabel="6 C O 2 plus 6 H 2 O gives C 6 H 12 O 6 plus 6 O 2, with light energy and chlorophyll">6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂</Text>
            <Text style={st.heroSmall}>with light energy, absorbed by chlorophyll</Text>
            <Text style={st.heroText}>Follow that energy in eight stops. At each you do something (zoom, shine, split, fix, test) and see what happens before you are told why.</Text>
            <Button kind="primary" icon="play" label={begun ? `Go on: ${next.name}` : "Start the journey"} onPress={() => router.push(partRoute(next.id) as never)} testID="journey-start" />
          </View>
        </Stage>
        {parts.map((p, i) => {
          const done = partDone(p.id, progress[p.id]);
          const state = p.id === "check"
            ? progress.check?.mastered ? <Badge tone="ok" label="Mastered" /> : progress.check?.checks ? <Badge tone="info" label="Tried" /> : <Badge label="Not started" />
            : done ? <Badge tone="ok" label="Done" /> : <Badge label="Not started" />;
          return (
            <Pressable key={p.id} onPress={() => router.push(partRoute(p.id) as never)} accessibilityRole="button" testID={`stop-${p.id}`}
              style={({ pressed }) => [st.card, done && st.cardDone, pressed && { opacity: 0.9 }]}>
              <View style={[st.n, done && { backgroundColor: colors.ok }]}>
                {/* The tick is cut out of the green: white on the light card, the dark card in dark, where the green is light. */}
                {done ? <Icon name="check" size={15} color={colors.card} /> : <Text style={st.nText}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={st.name}>{p.name}</Text>
                <Text style={st.summary}>{p.summary}</Text>
                <View style={{ alignSelf: "flex-start" }}>{state}</View>
              </View>
              <Icon name="right" size={18} color={colors.subtle} />
            </Pressable>
          );
        })}
        <Pondweed />
      </View>
    </Screen>
  );
}

// The hero sits on the journey's stage, a warm paper ground in both
// schemes as the drawings need it, so its words take the scene's own ink
// (palette.ts), not the scheme's text colours, which are light in dark.

const useSt = makeStyles((colors) => ({
  body: { paddingHorizontal: gutter, gap: 12, paddingBottom: 12 },
  h1: { color: colors.text, fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  hero: { padding: 14, paddingTop: 4, gap: 10, backgroundColor: ps.stage },
  heroTitle: { color: ps.ink, fontSize: 19, fontWeight: "800" },
  heroText: { color: ps.inkMuted, fontSize: 14.5, lineHeight: 21 },
  equation: { color: ps.ink, fontSize: 19, fontWeight: "700" },
  heroSmall: { color: ps.inkMuted, fontSize: 13, marginTop: -6 },
  card: { flexDirection: "row", gap: 12, alignItems: "center", padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  cardDone: { borderColor: colors.okBd },
  n: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  nText: { color: colors.text, fontWeight: "800" },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
  summary: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
}));
