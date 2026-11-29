// Virtual labs: one home for everything worked on the screen, as the
// website's /learn/labs (web/src/learn/VirtualLabsPage.tsx): the science
// labs (practicals with a bench, from the bank, by subject), the
// photosynthesis journey, Electricity from the ground up, the computer labs
// and the Body atlas.
//
// On a phone the website's one long page (every stop, lesson and lab drawn
// out) is too long to find anything in, so this is an overview: the five
// tracks as cards with how far the learner has got, each opening its own
// screen (the science labs' list is learn/labs/science). A science lab
// is a Prep session of that one practical (POST /prep/sessions with
// practical_id), so it is in History as on the website, and played in the
// app's player with its bench.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { api } from "@/api/client";
import { Icon, type IconName } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Bar, tap, useText } from "@/components/ui";
import { systems } from "@/features/labs/atlas/systems";
import { computerLabsRoute, labs as computerLabs } from "@/features/labs/computer/catalogue";
import { electricityRoute, lessons } from "@/features/labs/electricity/lessons";
import { labsBySubject, type LabPractical } from "@/features/labs/kinds";
import { partDone, parts as photoParts, photosynthesisRoute } from "@/features/labs/photosynthesis/parts";
import { computerProgress, electricityProgress, photosynthesisProgress } from "@/features/labs/stores";
import { gutter, makeStyles, useColors } from "@/lib/theme";

export default function VirtualLabs() {
  const science = useQuery({ queryKey: ["prep", "labs"], queryFn: () => api.get("/api/v1/prep/labs"), staleTime: 5 * 60_000 });
  const photo = photosynthesisProgress.use().progress;
  const elec = electricityProgress.use().progress;
  const comp = computerProgress.use().progress;
  const stops = photoParts.filter((p) => partDone(p.id, photo[p.id])).length;
  const mastered = lessons.filter((l) => elec[l.id]?.mastered).length;
  const compMastered = computerLabs.filter((l) => comp[l.id]?.mastered).length;
  const text = useText();
  const st = useSt();
  return (
    <Screen title="Virtual labs" refreshing={science.isRefetching} onRefresh={() => science.refetch()} testID="virtual-labs">
      <Text style={[text.muted, st.lead]}>
        Work the apparatus, build the circuit, use the computer and open up the body: the practical side of your subjects, done by you and checked as you go.
      </Text>
      <View style={st.tracks}>
        <Track icon="flask" title="Science labs" lead="Real practicals with the apparatus on a bench: set it up, take every reading yourself and be marked as the practical paper marks."
          says={science.isPending ? "…" : science.error ? "Could not load the labs: pull down to try again" : scienceSays(science.data ?? [])} to="/learn/labs/science" testID="vl-science" />
        <Track icon="leaf" title="Photosynthesis" lead="Follow the energy in your food back to sunlight, from a chloroplast to a leaf tested for starch."
          done={stops} total={photoParts.length} says={`${stops} of ${photoParts.length} stops done`} to={photosynthesisRoute} testID="vl-photosynthesis" />
        <Track icon="zap" title="Electricity from the ground up" lead="Build circuits on a board, watch the charge flow and read the meters, from one bulb to the bill."
          done={mastered} total={lessons.length} says={`${mastered} of ${lessons.length} lessons mastered`} to={electricityRoute} testID="vl-electricity" />
        <Track icon="monitor" title="Computer labs" lead="Build the computer, boot it, type, work files, a document, a worksheet and slides, and write programs in Python and Go that really run."
          done={compMastered} total={computerLabs.length} says={`${compMastered} of ${computerLabs.length} mastered`}
          to={computerLabsRoute} testID="vl-computer" />
        <Track icon="pulse" title="Body atlas" lead="The body's systems drawn in layers, with the blood moving, a quiz on every label and flashcards."
          says={`${systems.length} system${systems.length === 1 ? "" : "s"}: ${systems.map((s) => s.name.replace(/ system$/i, "").toLowerCase()).join(", ")}`}
          to="/learn/atlas" testID="vl-atlas" />
      </View>
    </Screen>
  );
}

/** One of the four tracks: what it is, how far the learner has got, and the way in. */
function Track({ icon, title, lead, done, total, says, to, testID }: {
  icon: IconName; title: string; lead: string; done?: number; total?: number; says: string; to: string; testID: string;
}) {
  const colors = useColors();
  const text = useText();
  const st = useSt();
  return (
    <Pressable onPress={() => { tap(); router.push(to as never); }} style={({ pressed }) => [st.track, pressed && { opacity: 0.92 }]}
      accessibilityRole="button" accessibilityLabel={`${title}. ${says}`} testID={testID}>
      <View style={st.trackHead}>
        <View style={st.icon}><Icon name={icon} size={20} color={colors.primary} /></View>
        <Text style={st.trackTitle}>{title}</Text>
        <Icon name="right" size={18} color={colors.subtle} />
      </View>
      <Text style={st.trackLead}>{lead}</Text>
      {total !== undefined ? <Bar value={total ? (done ?? 0) / total : 0} /> : null}
      <Text style={text.small}>{says}</Text>
    </Pressable>
  );
}

/** "19 labs in Physics, Chemistry, Biology and Mathematics". */
export function scienceSays(list: readonly LabPractical[]): string {
  const subjects = labsBySubject(list).map((g) => g.subject);
  if (!subjects.length) return "None in the bank yet";
  const named = subjects.length === 1 ? subjects[0] : `${subjects.slice(0, -1).join(", ")} and ${subjects[subjects.length - 1]}`;
  return `${list.length} lab${list.length === 1 ? "" : "s"} in ${named}`;
}

const useSt = makeStyles((colors) => ({
  lead: { paddingHorizontal: gutter, marginBottom: 6, lineHeight: 21 },
  tracks: { paddingHorizontal: gutter, gap: 12, marginTop: 8 },
  track: { gap: 8, padding: 14, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line },
  trackHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft },
  trackTitle: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "800" },
  trackLead: { color: colors.muted, fontSize: 14, lineHeight: 20 },
}));
