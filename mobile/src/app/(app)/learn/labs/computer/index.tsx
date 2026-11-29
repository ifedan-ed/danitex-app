// The computer labs (web/src/complabs/ComputerLabsPage.tsx): every lab the
// website has, in its order, each with how far the learner has got. All of
// them are worked here (what a phone changes about a lab made for a
// keyboard and a mouse is said at the top of that lab, LabFrame.tsx).
// Each card names the syllabus topics it serves, and the foot leads to the
// SQL and spreadsheet practicals (the computing subjects' alone,
// ./practicals.tsx), as the website's page does.
import { router } from "expo-router";
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Card, useText } from "@/components/ui";
import { computerLabRoute, computerPracticalsRoute, labs } from "@/features/labs/computer/catalogue";
import { stateOf } from "@/features/labs/progress";
import { computerProgress } from "@/features/labs/stores";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles, useColors } from "@/lib/theme";

export default function ComputerLabs() {
  const { progress } = computerProgress.use();
  const b = useBrand();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <Screen title="Computer labs" testID="computer-labs">
      <Text style={[text.muted, st.lead]}>Do on the screen what Computer Studies and Data Processing describe on paper. Each lab is learn, practise, then a mastery check.</Text>
      <View style={st.list}>
        {labs.map((l) => {
          const s = stateOf(progress[l.id]);
          return (
            <Card key={l.id} onPress={() => router.push(computerLabRoute(l.id) as never)} style={st.card} testID={`complab-${l.id}`}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={st.name}>{l.name}</Text>
                <Text style={st.does}>{l.does}</Text>
                <Text style={st.topics}>{l.topics.join(" · ")}</Text>
                <Badge tone={s === "mastered" ? "ok" : s === "started" ? "info" : "neutral"} label={s === "mastered" ? "Mastered" : s === "started" ? "In progress" : "Not started"} style={{ marginTop: 4 }} />
              </View>
              <Icon name="right" size={18} color={colors.subtle} />
            </Card>
          );
        })}
        <Card onPress={() => router.push(computerPracticalsRoute as never)} style={st.card} testID="complab-practicals">
          <View style={[st.moreIcon, { backgroundColor: b.soft }]}><Icon name="grid" size={20} color={b.primary} /></View>
          <Text style={[st.name, { flex: 1 }]}>SQL and spreadsheet practicals</Text>
          <Icon name="right" size={18} color={colors.subtle} />
        </Card>
      </View>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  lead: { paddingHorizontal: gutter, marginBottom: 12, lineHeight: 21 },
  list: { paddingHorizontal: gutter, gap: 10 },
  card: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { color: colors.text, fontSize: 16.5, fontWeight: "700" },
  does: { color: colors.muted, fontSize: 14, lineHeight: 19 },
  topics: { color: colors.subtle, fontSize: 12.5, lineHeight: 17 },
  moreIcon: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
}));
