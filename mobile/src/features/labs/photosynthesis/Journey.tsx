// The journey's own pieces, from web/src/photosynthesis/PhotosynthesisPage
// and JourneyArt: the eight stops as a strip to jump along, the journey in
// one picture, each stop's body, and the pondweed practical it leads to.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useRef, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Circle, Defs, Line, Path, Polygon, RadialGradient, Stop, Text as SvgText } from "react-native-svg";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { useStartSession } from "@/features/prep/hooks";
import { makeStyles, useColors } from "@/lib/theme";
import { CalvinPart } from "./CalvinPart";
import { CheckPart } from "./CheckPart";
import { EnergyPart } from "./EnergyPart";
import { Draw, head, strongInk } from "./kit";
import { LeafZoom } from "./LeafZoom";
import { LightStagePart } from "./LightStagePart";
import { LimitsPart } from "./LimitsPart";
import { ps } from "./palette";
import { partDone, partRoute, parts, type PartId } from "./parts";
import { SpectrumPart } from "./SpectrumPart";
import { StarchTestPart } from "./StarchTestPart";
import type { Progress } from "@/features/labs/progress";

export const journeyTitle = "Where energy first comes from: photosynthesis";

/** The eight stops in a row to jump along, the current one marked. On a
 * phone they scroll sideways, the current stop brought into view. */
export function JourneyStrip({ at, progress }: { at?: PartId; progress: Progress<PartId> }) {
  const st = useSt();
  const colors = useColors();
  const count = parts.filter((p) => partDone(p.id, progress[p.id])).length;
  const scroller = useRef<ScrollView>(null);
  const here = at ? parts.findIndex((p) => p.id === at) : -1;
  return (
    <View style={{ gap: 8 }}>
      <View style={st.meterRow}>
        <View style={st.meter}><View style={[st.meterFill, { width: `${(count / parts.length) * 100}%` }]} /></View>
        <Text style={st.count}>{`${count} of ${parts.length} stops done`}</Text>
      </View>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 16 }}
        onContentSizeChange={() => { if (here > 1) scroller.current?.scrollTo({ x: (here - 1) * 132, animated: false }); }}>
        {parts.map((p, i) => {
          const done = partDone(p.id, progress[p.id]);
          const on = p.id === at;
          return (
            <Pressable key={p.id} onPress={() => !on && router.replace(partRoute(p.id) as never)} accessibilityRole="button"
              accessibilityState={{ selected: on }} accessibilityLabel={`Stop ${i + 1}: ${p.name}${done ? ", done" : ""}`}
              style={[st.stop, on && st.stopHere]}>
              <View style={[st.stopN, done && { backgroundColor: colors.ok, borderColor: colors.ok }]}>
                {/* The tick in the card's colour on the ok fill: white in light, as
                    before; the dark card on dark's brighter green. */}
                {done ? <Icon name="check" size={13} color={colors.card} /> : <Text style={st.stopNText}>{i + 1}</Text>}
              </View>
              <Text style={[st.stopName, on && { color: strongInk(colors) }]} numberOfLines={2}>{p.name}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** One stop's body. Keyed by the stop by its screen, so each opens fresh. */
export function StopBody({ id, done }: { id: PartId; done: () => void }) {
  const body: Record<PartId, ReactNode> = {
    leaf: <LeafZoom onDone={done} />,
    colour: <SpectrumPart onDone={done} />,
    "light-stage": <LightStagePart onDone={done} />,
    calvin: <CalvinPart onDone={done} />,
    limits: <LimitsPart onDone={done} />,
    energy: <EnergyPart onDone={done} />,
    "starch-test": <StarchTestPart onDone={done} />,
    check: <CheckPart />,
  };
  return <>{body[id]}</>;
}

/** The bench practical among the science labs: counting the bubbles from
 * pondweed. The journey does not repeat it; it leads to it. Where the bank
 * has the pondweed lab, its bench opens straight from here (a Prep session
 * of that one practical, as Virtual labs opens it); otherwise this goes to
 * Virtual labs. */
export function Pondweed({ children }: { children?: string }) {
  const st = useSt();
  const colors = useColors();
  const labs = useQuery({ queryKey: ["prep", "labs"], queryFn: () => api.get("/api/v1/prep/labs"), staleTime: 5 * 60_000 });
  const start = useStartSession();
  const lab = (labs.data ?? []).find((l) => l.kind === "photosynthesis");
  const open = () => (lab ? start.mutate({ practical_id: lab.question_id }) : router.push("/learn/labs" as never));
  return (
    <Pressable onPress={open} disabled={start.isPending} accessibilityRole="button" style={({ pressed }) => [st.more, pressed && { opacity: 0.9 }]} testID="pondweed">
      <View style={st.moreIcon}><Icon name="flask" size={20} color={colors.primary} /></View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={st.moreName}>The practical: photosynthesis in pondweed</Text>
        <Text style={st.moreText}>{children ?? "Measure the rate yourself at the bench: move a lamp along a metre rule and count the bubbles of oxygen from a shoot of Elodea for a minute at each distance, as the practical paper sets it."}</Text>
        <Text style={st.moreGo}>{lab ? "Open the bench" : "Among the Biology science labs"}</Text>
      </View>
      <Icon name="right" size={18} color={colors.subtle} />
    </Pressable>
  );
}

/** The journey in one picture: the sun, a leaf catching its light,
 * glucose, and the food chain it feeds. */
export function JourneyArt() {
  const hex = (cx: number, cy: number, r: number) => Array.from({ length: 6 }, (_, i) => `${cx + r * Math.cos(((60 * i + 30) * Math.PI) / 180)},${cy + r * Math.sin(((60 * i + 30) * Math.PI) / 180)}`).join(" ");
  const label = { fontSize: 18, fontWeight: "600" as const, fill: ps.inkMuted };
  const flow = { fill: "none", stroke: ps.lead, strokeWidth: 2.4, strokeDasharray: "5 5" };
  return (
    <Draw w={420} h={240} label="Sunlight falls on a leaf, which makes glucose from carbon(IV) oxide and water and gives off oxygen; the glucose feeds a food chain.">
      <Defs>
        <RadialGradient id="ps-hero-sun"><Stop offset="0%" stopColor="#fff6c8" stopOpacity={1} /><Stop offset="100%" stopColor="#ffd75e" stopOpacity={0} /></RadialGradient>
      </Defs>
      <Circle cx={56} cy={56} r={54} fill="url(#ps-hero-sun)" />
      <Circle cx={56} cy={56} r={24} fill={ps.sun} stroke={ps.sunInk} strokeWidth={1.5} />
      {[0, 1, 2, 3].map((i) => <Line key={i} x1={78 + i * 2} y1={66 + i * 8} x2={126 + i * 6} y2={102 + i * 8} stroke={ps.ray} strokeWidth={2.4} strokeLinecap="round" strokeDasharray="7 6" />)}
      <Path d="M 116 170 C 134 104 210 82 262 92 C 244 148 186 182 116 170 Z" fill={ps.leaf} stroke={ps.leafDeep} strokeWidth={2} />
      <Path d="M 116 170 Q 196 136 262 92" fill="none" stroke={ps.vein} strokeWidth={3} />
      {[0.3, 0.5, 0.7].map((t) => <Path key={t} d={`M ${116 + 146 * t} ${170 - 78 * t} q 10 -14 34 -18`} fill="none" stroke={ps.vein} strokeWidth={1.6} />)}
      <SvgText x={118} y={204} {...label}>CO₂ + H₂O</SvgText>
      <Path d="M 268 128 C 290 128 300 134 312 140" {...flow} />
      <Path d={head(300, 134, 312, 140, 9)} fill={ps.lead} />
      <Polygon points={hex(336, 146, 20)} fill={ps.glucose} stroke="#8a6512" strokeWidth={2} />
      <SvgText x={336} y={190} textAnchor="middle" {...label}>glucose</SvgText>
      <Path d="M 336 120 C 336 100 340 86 352 72" {...flow} />
      <Path d={head(344, 82, 352, 72, 9)} fill={ps.lead} />
      <SvgText x={414} y={60} {...label} textAnchor="end">food chain</SvgText>
      <Path d="M 210 84 C 220 60 236 48 254 40" {...flow} stroke={ps.o2} />
      <Path d={head(244, 44, 254, 40, 9)} fill={ps.o2} />
      <SvgText x={260} y={42} {...label}>O₂</SvgText>
    </Draw>
  );
}

const useSt = makeStyles((colors) => ({
  meterRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  meter: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.well, overflow: "hidden" },
  meterFill: { height: "100%", backgroundColor: colors.ok, borderRadius: 4 },
  count: { color: colors.muted, fontSize: 13.5, fontWeight: "600" },
  stop: { width: 124, flexDirection: "row", alignItems: "center", gap: 8, padding: 9, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, minHeight: 52 },
  stopHere: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  stopN: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: ps.stageBorder, backgroundColor: ps.stage, alignItems: "center", justifyContent: "center" },
  stopNText: { color: ps.ink, fontSize: 12, fontWeight: "800" },
  stopName: { flex: 1, color: colors.text, fontSize: 12.5, fontWeight: "700", lineHeight: 16 },
  more: { flexDirection: "row", gap: 12, alignItems: "center", padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card },
  moreIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  moreName: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  moreText: { color: colors.muted, fontSize: 13.5, lineHeight: 19 },
  moreGo: { color: colors.primary, fontSize: 14, fontWeight: "700", marginTop: 2 },
}));
