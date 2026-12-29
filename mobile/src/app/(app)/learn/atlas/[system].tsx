// One system of the Body atlas (web/src/atlas/AtlasSystemPage.tsx): its
// figures to explore layer by layer, a quiz on the labels, and flashcards
// on what each part does, each over the same drawing. A system the app
// does not have (an old link, content newer than this build) says so.
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Screen } from "@/components/Screen";
import { Button, Empty, Segmented, useText } from "@/components/ui";
import { AtlasFigure } from "@/features/labs/atlas/AtlasFigure";
import { Cards } from "@/features/labs/atlas/Cards";
import { movingLayers } from "@/features/labs/atlas/draw";
import { Explore } from "@/features/labs/atlas/Explore";
import { figureOf } from "@/features/labs/atlas/guide";
import { useAtlasLook } from "@/features/labs/atlas/look";
import { Quiz } from "@/features/labs/atlas/Quiz";
import { systemOf } from "@/features/labs/atlas/systems";
import { ThemePicker } from "@/features/labs/atlas/ThemePicker";
import { useRoomWidth } from "@/lib/page";
import { gutter, makeStyles, useColors } from "@/lib/theme";

type Mode = "explore" | "quiz" | "cards";

export default function AtlasSystemScreen() {
  const { system: id, mode: start } = useLocalSearchParams<{ system: string; mode?: Mode }>();
  const system = systemOf(id);
  const [mode, setMode] = useState<Mode>(start === "quiz" || start === "cards" ? start : "explore");
  const [at, setAt] = useState(0);
  // The part chosen in Explore: here, because the guide's cards choose a
  // part on any of the system's figures.
  const [selected, setSelected] = useState<string | null>(null);
  const scroller = useRef<ScrollView>(null);
  const look = useAtlasLook();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  // The screen's own width, capped as a tablet's would make a drawing too big to take in.
  const width = Math.min(useRoomWidth(), 640);
  if (!system) {
    return (
      <Screen title="Body atlas">
        <Empty icon="pulse" title="No such body system" text="This phone's atlas has no system at this address. Updating the app may bring it."
          action={<Button kind="outline" label="Open the Body atlas" onPress={() => router.replace("/learn/atlas" as never)} />} />
      </Screen>
    );
  }
  const figure = system.figures[at] ?? system.figures[0];
  return (
    // The screen scrolls itself, so that the guide can bring the drawing
    // (or a card) into view.
    <Screen title={system.name} testID="atlas-system" scroll={false} right={<ThemePicker />}>
      <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {/* In the quiz and the cards the drawing must be in view with the
          question, so the summary is only shown while exploring. */}
      {mode === "explore" ? <Text style={[text.muted, st.pad, { marginBottom: 12, lineHeight: 21 }]}>{system.summary}</Text> : null}
      <View style={[st.pad, { marginBottom: 12 }]}>
        <Segmented value={mode} onChange={setMode} options={[["explore", "Explore"], ["quiz", "Quiz"], ["cards", "Flashcards"]]} />
      </View>
      {system.figures.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.thumbs} accessibilityLabel="Figures">
          {system.figures.map((f, i) => (
            <Pressable key={f.id} onPress={() => { setAt(i); setSelected(null); }} style={[st.thumb, i === at && st.thumbOn]}
              accessibilityRole="button" accessibilityState={{ selected: i === at }} accessibilityLabel={f.name} testID={`figure-${f.id}`}>
              <View style={[st.thumbArt, { backgroundColor: look.stage.bg }]}><AtlasFigure figure={f} marks="none" hidden={movingLayers(f)} still width={(48 * f.size[0]) / f.size[1]} /></View>
              <Text style={[st.thumbName, i === at && { color: colors.text }]} numberOfLines={2}>{f.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {figure ? (
        // Keyed by figure, so a new figure starts its quiz and its deck afresh.
        mode === "explore" ? (
          <Explore key={figure.id} system={system} figure={figure} width={width} selected={selected} onSelected={setSelected}
            onShowPart={(part) => { const f = figureOf(system, part); if (f >= 0) { setAt(f); setSelected(part); } }}
            scrollTo={(y) => scroller.current?.scrollTo({ y: Math.max(0, y), animated: true })} />
        )
          : mode === "quiz" ? <Quiz key={figure.id} system={system} figure={figure} width={width} />
            : <Cards key={figure.id} system={system} figure={figure} width={width} />
      ) : null}
      </ScrollView>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  pad: { paddingHorizontal: gutter },
  thumbs: { paddingHorizontal: gutter, gap: 8, paddingBottom: 12 },
  thumb: { width: 96, padding: 5, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, gap: 6 },
  thumbOn: { borderColor: colors.gold, backgroundColor: colors.goldSoft },
  thumbArt: { height: 54, alignItems: "center", justifyContent: "center", borderRadius: 9, overflow: "hidden" },
  thumbName: { color: colors.muted, fontSize: 12, fontWeight: "700", textAlign: "center" },
}));
