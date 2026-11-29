// Electricity from the ground up: the six lessons in order, each with how
// the learner is doing in it, and the way on to the Ohm's law bench among
// the science labs (web/src/electricity/ElectricityPage.tsx).
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Bar, useText } from "@/components/ui";
import { lessonRoute, lessons } from "@/features/labs/electricity/lessons";
import { stateOf } from "@/features/labs/progress";
import { electricityProgress } from "@/features/labs/stores";
import { gutter, makeStyles, mix, palettes, useColors } from "@/lib/theme";

export default function Electricity() {
  const { progress } = electricityProgress.use();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  const mastered = lessons.filter((l) => progress[l.id]?.mastered).length;
  return (
    <Screen title="Electricity" testID="electricity">
      <View style={st.page}>
        <Text style={st.title} accessibilityRole="header">Electricity from the ground up</Text>
        <Text style={st.lead}>For anyone who has never handled a circuit. Build circuits on a board, watch the charge flow, read the meters, and work up from a single bulb to the electricity bill and the fuse box.</Text>
        <Text style={[text.muted, { lineHeight: 21 }]}>Take the lessons in order. Each one teaches a step at a time on a circuit board you work yourself, lets you practise with help, then checks that you can do it alone. What the board shows is worked out from the circuit you really built: a bulb lights only if its circuit is complete, and a meter connected wrongly does what a real one would.</Text>
        <View style={st.track}>
          <Bar value={mastered / lessons.length} style={{ flex: 1 }} />
          <Text style={text.small}>{`${mastered} of ${lessons.length} mastered`}</Text>
        </View>
        {lessons.map((l, i) => {
          const s = stateOf(progress[l.id]);
          return (
            <Pressable key={l.id} onPress={() => router.push(lessonRoute(l.id) as never)} testID={`lesson-${l.id}`}
              style={({ pressed }) => [st.lesson, s === "mastered" && st.done, pressed && { opacity: 0.9 }]}
              accessibilityRole="button" accessibilityLabel={`Lesson ${i + 1}: ${l.name}`}>
              <View style={[st.n, s === "mastered" && { backgroundColor: colors.primary }]}>
                {s === "mastered" ? <Icon name="check" size={16} color={colors.primaryFg} /> : <Text style={st.nText}>{i + 1}</Text>}
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={st.name}>{l.name}</Text>
                <Text style={st.summary}>{l.summary}</Text>
                <Text style={st.topics}>{l.topics.join(" · ")}</Text>
                <Badge tone={s === "mastered" ? "ok" : s === "started" ? "info" : "neutral"} label={s === "mastered" ? "Mastered" : s === "started" ? "In progress" : "Not started"} style={{ alignSelf: "flex-start", marginTop: 2 }} />
              </View>
              <Icon name="right" size={18} color={colors.subtle} />
            </Pressable>
          );
        })}
        <Pressable onPress={() => router.push("/learn/labs" as never)} style={({ pressed }) => [st.lesson, pressed && { opacity: 0.9 }]}
          accessibilityRole="button" accessibilityLabel="The Ohm’s law practical, among the science labs" testID="electricity-practical">
          <View style={[st.n, { backgroundColor: colors.primarySoft }]}><Icon name="flask" size={18} color={colors.primary} /></View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.name}>The Ohm’s law practical</Text>
            <Text style={st.summary}>After lesson 4: the experiment as the practical paper sets it, with a rheostat, a resistance wire and meters whose needles you read. It is among the Physics science labs.</Text>
          </View>
          <Icon name="right" size={18} color={colors.subtle} />
        </Pressable>
      </View>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  page: { paddingHorizontal: gutter, gap: 12 },
  title: { color: colors.text, fontSize: 24, fontWeight: "800", letterSpacing: -0.3, lineHeight: 30 },
  lead: { color: colors.text, fontSize: 16, lineHeight: 23 },
  track: { flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 4 },
  lesson: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  // A mastered lesson's card, tinted faintly green: light keeps its own
  // hand-picked tint; dark tints the dark card the same way.
  done: { borderColor: colors.primaryLine, backgroundColor: colors === palettes.light ? "#f7fbf9" : mix(colors.card, colors.primary, 0.08) },
  n: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.well, alignSelf: "flex-start" },
  nText: { color: colors.text, fontWeight: "800", fontSize: 15 },
  name: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  summary: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  topics: { color: colors.subtle, fontSize: 12.5, lineHeight: 18 },
}));
