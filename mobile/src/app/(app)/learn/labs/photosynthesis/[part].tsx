// One stop of the photosynthesis journey (the website's
// /learn/photosynthesis/<stop>): the journey strip above it, the stop
// itself, and the way back and on below. Reaching a stop's goal for the
// first time counts it done (a practice outcome), as on the website; the
// mastery check records its own attempts.
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect } from "react";
import { Text, View } from "react-native";

import { Screen } from "@/components/Screen";
import { Button } from "@/components/ui";
import { JourneyStrip, Pondweed, StopBody } from "@/features/labs/photosynthesis/Journey";
import { partIndex, partOf, partRoute, parts, photosynthesisRoute, type PartId } from "@/features/labs/photosynthesis/parts";
import { photosynthesisProgress } from "@/features/labs/stores";
import { gutter, makeStyles } from "@/lib/theme";

export default function PhotosynthesisStop() {
  const { part } = useLocalSearchParams<{ part: string }>();
  const st = useSt();
  const current = partOf(part);
  const { progress, record } = photosynthesisProgress.use();
  const done = useCallback((id: PartId) => { if (!progress[id]?.rounds) record(id, { kind: "practice" }); }, [progress, record]);
  // A stop the journey does not have goes back to the journey.
  useEffect(() => { if (!current) router.replace(photosynthesisRoute as never); }, [current]);
  if (!current) return null;
  const i = partIndex(current.id);
  const prev = parts[i - 1];
  const next = parts[i + 1];
  return (
    <Screen title={current.name} testID={`stop-${current.id}`}>
      <View style={st.body}>
        <JourneyStrip at={current.id} progress={progress} />
        <Text style={st.lead}>{`Stop ${i + 1} of ${parts.length} on the journey of energy: ${current.summary}`}</Text>
        {/* Keyed by the stop, so each opens fresh. */}
        <View key={current.id}><StopBody id={current.id} done={() => done(current.id)} /></View>
        {current.id === "colour" || current.id === "limits" ? (
          <Pondweed>
            {current.id === "colour"
              ? "The bubbles here are what the pondweed practical counts. At the bench you change the light by moving the lamp, and count them yourself."
              : "These curves are what the pondweed practical measures: count the bubbles at each distance of the lamp, plot them, and find the plateau and the limiting factor from your own readings."}
          </Pondweed>
        ) : null}
        <View style={st.nav}>
          <Button icon="left" label={prev ? prev.name : "The journey"} style={{ flex: 1 }}
            onPress={() => router.replace((prev ? partRoute(prev.id) : photosynthesisRoute) as never)} />
          <Button kind="primary" icon="right" label={next ? next.name : "Virtual labs"} style={{ flex: 1 }}
            onPress={() => (next ? router.replace(partRoute(next.id) as never) : router.push("/learn/labs" as never))} testID="stop-next" />
        </View>
      </View>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  body: { paddingHorizontal: gutter, gap: 14, paddingBottom: 12 },
  lead: { color: colors.muted, fontSize: 14.5, lineHeight: 20 },
  nav: { flexDirection: "row", gap: 10, marginTop: 6 },
}));
