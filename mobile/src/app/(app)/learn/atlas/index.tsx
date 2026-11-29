// The Body atlas (web/src/atlas/AtlasHomePage.tsx): the systems that are
// drawn, each with its first drawing as its picture and how the learner is
// doing in it. The list is every content file the website has
// (features/labs/atlas/systems), so a new system appears here unchanged.
// Progress is a nicety: the atlas reads without it, offline too.
import { router } from "expo-router";
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Bar, Card, Empty, useText } from "@/components/ui";
import { AtlasFigure } from "@/features/labs/atlas/AtlasFigure";
import { movingLayers, standing } from "@/features/labs/atlas/draw";
import { useAtlasProgress } from "@/features/labs/atlas/hooks";
import { useAtlasLook } from "@/features/labs/atlas/look";
import { systems } from "@/features/labs/atlas/systems";
import { ThemePicker } from "@/features/labs/atlas/ThemePicker";
import { gutter, makeStyles, useColors } from "@/lib/theme";

export default function AtlasHome() {
  const progress = useAtlasProgress();
  const look = useAtlasLook();
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <Screen title="Body atlas" refreshing={progress.isRefetching} onRefresh={() => progress.refetch()} testID="atlas-home" right={<ThemePicker />}>
      <Text style={[text.muted, st.lead]}>The systems of the human body, drawn in layers you can switch on and off. Learn the parts, then test yourself.</Text>
      {systems.length === 0 ? <Empty icon="pulse" title="No body systems yet" /> : (
        <View style={st.list}>
          {systems.map((s) => {
            const first = s.figures[0];
            const parts = s.figures.reduce((n, f) => n + f.parts.length, 0);
            const { best, due } = standing(progress.data ?? undefined, s.id);
            return (
              <Card key={s.id} style={st.card} onPress={() => router.push(`/learn/atlas/${s.id}` as never)} testID={`atlas-system-${s.id}`}>
                {first ? (
                  <View style={[st.art, { backgroundColor: look.stage.bg, borderColor: look.stage.border }]}>
                    <AtlasFigure figure={first} marks="none" hidden={movingLayers(first)} still label={`${first.name}, a drawing`} width={96} />
                  </View>
                ) : null}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={st.name}>{s.name}</Text>
                  <Text style={st.summary} numberOfLines={3}>{s.summary}</Text>
                  <Text style={text.small}>{`${s.figures.length} drawing${s.figures.length === 1 ? "" : "s"} · ${parts} labelled parts`}</Text>
                  <View style={st.standing}>
                    <Text style={st.best}>{best === null ? "No quiz yet" : `Best quiz ${best}%`}</Text>
                    <Bar value={(best ?? 0) / 100} style={{ flex: 1 }} />
                  </View>
                  {due > 0 ? <Text style={st.due}>{`${due} card${due === 1 ? "" : "s"} due`}</Text> : null}
                </View>
                <Icon name="right" size={18} color={colors.subtle} />
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  lead: { paddingHorizontal: gutter, marginBottom: 14, lineHeight: 21 },
  list: { gap: 12, paddingHorizontal: gutter },
  card: { flexDirection: "row", alignItems: "center", gap: 12 },
  art: { width: 104, alignItems: "center", justifyContent: "center", padding: 4, borderRadius: 12, borderWidth: 1 },
  name: { color: colors.text, fontSize: 17, fontWeight: "800" },
  summary: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  standing: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  best: { color: colors.muted, fontSize: 12.5, fontWeight: "700" },
  due: { color: colors.goldInk, fontSize: 12.5, fontWeight: "800" },
}));
