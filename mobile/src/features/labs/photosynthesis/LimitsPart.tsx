// Stop 5, limiting factors: the learner sets the light, the carbon(IV)
// oxide and the temperature, and the rate is drawn live against whichever
// of the three is chosen for the x-axis, the curve coloured by the factor
// limiting it along its length. A curve can be kept to compare with the
// next, and respiration drawn to find the compensation point. A native port
// of web/src/photosynthesis/LimitsPart.tsx (keep the two in step).
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Circle, G, Line, Path, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { Segmented } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { Act, Draw, Goal, Notes, P, Panel, Range, Stage, Toggle, useGoal } from "./kit";
import { ps } from "./palette";
import { parts as stops } from "./parts";
import { air, compensation, curve, explain, factorName, factors, factorShort, formatFactor, limiting, optimum, ranges, rate, respiration, start, type Conditions, type Factor } from "./rate";

const G_ = { w: 600, h: 360, left: 62, right: 20, top: 22, bottom: 64 };
const MAX_KEPT = 3;
const gx = (f: Factor, v: number) => G_.left + ((v - ranges[f].min) / (ranges[f].max - ranges[f].min)) * (G_.w - G_.left - G_.right);
const gy = (r: number) => G_.h - G_.bottom - (r / 100) * (G_.h - G_.top - G_.bottom);

// Quick settings to try, each a real situation.
const presets: { name: string; c: Conditions }[] = [
  { name: "Early morning", c: { light: 12, co2: air, temp: 22 } },
  { name: "Noon, open field", c: { light: 100, co2: air, temp: 30 } },
  { name: "Greenhouse with extra CO₂", c: { light: 100, co2: 0.12, temp: 30 } },
  { name: "Cool morning, rich CO₂", c: { light: 90, co2: 0.15, temp: 12 } },
  { name: "Overheated greenhouse", c: { light: 100, co2: 0.15, temp: 44 } },
];

const ticks: Record<Factor, number[]> = { light: [0, 25, 50, 75, 100], co2: [0, 0.05, 0.1, 0.15, 0.2], temp: [0, 10, 20, 30, 40, 50] };
const axisShort: Record<Factor, string> = { light: "Light", co2: "CO₂", temp: "Temperature" };
const axisName: Record<Factor, string> = { light: "light / % of full sun", co2: "carbon(IV) oxide / %", temp: "temperature / °C" };
export const factorColour: Record<Factor, string> = { light: ps.light, co2: ps.co2Line, temp: ps.temp };

/** The curve as runs of one colour: where the same factor limits. Each run
 * starts where the last ended, so the curve is unbroken. */
export function runs(points: ReturnType<typeof curve>, along: Factor) {
  const out: { factor: Factor; d: string }[] = [];
  points.forEach((pt, i) => {
    const xy = `${gx(along, pt.x).toFixed(1)} ${gy(pt.rate).toFixed(1)}`;
    const last = out[out.length - 1];
    if (!last || last.factor !== pt.limiting) {
      const prev = points[i - 1];
      const from = prev ? `M ${gx(along, prev.x).toFixed(1)} ${gy(prev.rate).toFixed(1)} L ${xy}` : `M ${xy}`;
      out.push({ factor: pt.limiting, d: from });
    } else last.d += ` L ${xy}`;
  });
  return out;
}

const describe = (c: Conditions) => `${formatFactor("light", c.light)}, ${formatFactor("co2", c.co2)} CO₂, ${formatFactor("temp", c.temp)}`;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function LimitsPart({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const colors = useColors();
  const [c, setC] = useState<Conditions>(start);
  const [along, setAlong] = useState<Factor>("light");
  const [kept, setKept] = useState<Conditions[]>([]);
  const [showResp, setShowResp] = useState(false);
  const [found, setFound] = useState<Set<Factor>>(() => new Set([limiting(start).factor]));
  const reached = factors.every((f) => found.has(f));
  useGoal(reached, onDone);
  const set = (next: Conditions) => {
    setC(next);
    const f = limiting(next).factor;
    setFound((s) => (s.has(f) ? s : new Set([...s, f])));
  };
  const points = useMemo(() => curve(c, along), [c, along]);
  const coloured = useMemo(() => runs(points, along), [points, along]);
  const now = rate(c);
  const lim = limiting(c);
  const comp = along === "light" && showResp ? compensation(c) : null;
  const respPath = useMemo(() => {
    if (!showResp) return "";
    if (along !== "temp") return `M ${gx(along, ranges[along].min)} ${gy(respiration(c.temp))} L ${gx(along, ranges[along].max)} ${gy(respiration(c.temp))}`;
    return Array.from({ length: 51 }, (_, i) => `${i ? "L" : "M"} ${gx("temp", i).toFixed(1)} ${gy(respiration(i)).toFixed(1)}`).join(" ");
  }, [showResp, along, c.temp]);
  const keptCurves = useMemo(() => kept.map((k) => curve(k, along)), [kept, along]);
  const keep = () => setKept((k) => [...k.filter((x) => describe(x) !== describe(c)), c].slice(-MAX_KEPT));
  const tick = { fontSize: 17, fill: ps.inkMuted };
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[4].goal} done={reached} />
      <Text style={st.label}>Plot the rate against</Text>
      <Segmented value={along} onChange={setAlong} options={factors.map((f) => [f, axisShort[f]] as [Factor, string])} />
      <Stage label="The rate of photosynthesis">
        <Draw w={G_.w} h={G_.h} label={`Rate of photosynthesis against ${factorName[along].toLowerCase()}, with ${describe(c)}. The rate now is ${Math.round(now)} of 100; ${factorShort[lim.factor]} is limiting.`}>
          {[0, 25, 50, 75, 100].map((v) => (
            <G key={v}>
              <Line x1={G_.left} x2={G_.w - G_.right} y1={gy(v)} y2={gy(v)} stroke={ps.ink} strokeOpacity={0.1} />
              <SvgText x={G_.left - 8} y={gy(v) + 6} {...tick} textAnchor="end">{String(v)}</SvgText>
            </G>
          ))}
          {ticks[along].map((v) => (
            <SvgText key={v} x={gx(along, v)} y={G_.h - G_.bottom + 24} {...tick} textAnchor="middle">{along === "co2" ? v.toFixed(2) : String(v)}</SvgText>
          ))}
          <Line x1={G_.left} x2={G_.w - G_.right} y1={gy(0)} y2={gy(0)} stroke={ps.ink} strokeWidth={1.4} />
          <Line x1={G_.left} x2={G_.left} y1={G_.top} y2={gy(0)} stroke={ps.ink} strokeWidth={1.4} />
          <SvgText x={G_.w - G_.right} y={G_.h - 8} fontSize={18} fontWeight="600" fill={ps.inkMuted} textAnchor="end">{axisName[along]}</SvgText>
          <SvgText x={18} y={G_.top} fontSize={18} fontWeight="600" fill={ps.inkMuted} transform={`rotate(-90 18 ${G_.top})`} textAnchor="end">rate of photosynthesis</SvgText>
          {along === "co2" ? <Line x1={gx("co2", air)} x2={gx("co2", air)} y1={G_.top} y2={gy(0)} stroke={ps.inkMuted} strokeDasharray="2 4" /> : null}
          {along === "co2" ? <SvgText x={gx("co2", air) + 5} y={G_.top + 14} {...tick}>air</SvgText> : null}
          {along === "temp" ? <Line x1={gx("temp", optimum)} x2={gx("temp", optimum)} y1={G_.top} y2={gy(0)} stroke={ps.inkMuted} strokeDasharray="2 4" /> : null}
          {along === "temp" ? <SvgText x={gx("temp", optimum) + 5} y={G_.top + 14} {...tick}>optimum</SvgText> : null}
          {keptCurves.map((pts, i) => {
            const d = pts.map((pt, j) => `${j ? "L" : "M"} ${gx(along, pt.x).toFixed(1)} ${gy(pt.rate).toFixed(1)}`).join(" ");
            const end = pts[pts.length - 1]!;
            return (
              <G key={describe(kept[i]!)}>
                <Path d={d} fill="none" stroke={ps.inkMuted} strokeWidth={2} strokeDasharray="6 5" opacity={0.75} />
                <SvgText x={gx(along, end.x) - 4} y={gy(end.rate) - 8} fontSize={17} fontWeight="800" fill={ps.inkMuted} textAnchor="end">{String.fromCharCode(65 + i)}</SvgText>
              </G>
            );
          })}
          {showResp ? <Path d={respPath} fill="none" stroke={ps.ink} strokeWidth={2.4} strokeDasharray="2 4" strokeLinecap="round" /> : null}
          {coloured.map((r, i) => <Path key={i} d={r.d} fill="none" stroke={factorColour[r.factor]} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />)}
          {comp !== null ? (
            <G>
              <Circle cx={gx("light", comp)} cy={gy(respiration(c.temp))} r={6} fill={ps.halo} stroke={ps.ink} strokeWidth={2} />
              <SvgText x={gx("light", comp) + 10} y={gy(respiration(c.temp)) + 24} fontSize={16} fontWeight="700" fill={ps.ink}>compensation point</SvgText>
            </G>
          ) : null}
          <Circle cx={gx(along, c[along])} cy={gy(now)} r={9} fill={factorColour[lim.factor]} stroke={ps.halo} strokeWidth={3} />
        </Draw>
      </Stage>
      <View style={st.legend}>
        {factors.map((f) => <Key key={f} colour={factorColour[f]} label={`${cap(factorShort[f])} limiting`} />)}
        {showResp ? <Key colour={ps.ink} dashed label="Respiration" /> : null}
        {kept.map((k, i) => <Key key={describe(k)} colour={ps.inkMuted} dashed label={`${String.fromCharCode(65 + i)}: ${describe(k)}`} />)}
      </View>
      <Panel>
        {factors.map((f) => (
          <Range key={f} label={factorName[f]} value={c[f]} {...ranges[f]} onChange={(v) => set({ ...c, [f]: v })}
            shown={formatFactor(f, c[f])} says={formatFactor(f, c[f])} colour={factorColour[f]} testID={`range-${f}`} />
        ))}
        <Text style={st.micro}>TRY</Text>
        <View style={st.presets}>
          {presets.map((p) => (
            <Pressable key={p.name} onPress={() => set(p.c)} style={({ pressed }) => [st.preset, pressed && { backgroundColor: colors.pressed }]} accessibilityRole="button">
              <Text style={st.presetText}>{p.name}</Text>
            </Pressable>
          ))}
        </View>
      </Panel>
      <Panel>
        <View style={st.now} accessibilityLiveRegion="polite">
          <Text style={st.nowValue}>{Math.round(now)}</Text>
          <Text style={st.nowOf}>rate, of 100</Text>
          <View style={[st.badge, { backgroundColor: factorColour[lim.factor] }]}>
            <Text style={[st.badgeText, lim.factor === "light" && { color: ps.ink }]}>{`${factorShort[lim.factor]} limiting${lim.with ? `, ${factorShort[lim.with]} nearly` : ""}`}</Text>
          </View>
        </View>
        <Text style={st.narration}>{explain(c)}</Text>
        <View style={st.found} accessibilityLabel="Limiting factors found">
          {factors.map((f) => (
            <View key={f} style={[st.foundItem, found.has(f) && st.foundOn]}>
              <Icon name={found.has(f) ? "check" : "x"} size={14} color={found.has(f) ? colors.okFg : colors.subtle} />
              <Text style={[st.foundText, found.has(f) && { color: colors.okFg }]}>{factorName[f]}</Text>
            </View>
          ))}
        </View>
      </Panel>
      <Panel>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><Act icon="plus" label="Keep this curve" onPress={keep} /></View>
          <View style={{ flex: 1 }}><Act icon="reset" label="Clear kept" onPress={() => setKept([])} disabled={kept.length === 0} /></View>
        </View>
        <Toggle label="Show respiration" description="Respiration goes on all the time. Where the curves cross is the compensation point." value={showResp} onChange={setShowResp} />
      </Panel>
      <Notes>
        <P>A limiting factor is the one in shortest supply: it holds the rate down, and only increasing it raises the rate (Blackman’s law of limiting factors). Move along the light curve: at first the rate rises in step with the light, because light limits. Then it bends and levels off into a plateau. More light no longer helps, because now carbon(IV) oxide, or the temperature, is in shortest supply. Raise the CO₂ and the plateau rises.</P>
        <P>{`Temperature works differently because it acts on enzymes. The light stage hardly depends on it, so in dim light warmth makes no difference. The Calvin cycle’s enzymes work about twice as fast for every 10 °C, up to an optimum near ${Math.round(optimum)} °C for the tropical plants modelled here; above it they are denatured and the rate falls steeply. Plot the rate against temperature to see it.`}</P>
        <P>On the farm: in ordinary air (about 0.04% CO₂) a crop in full sun is usually limited by carbon(IV) oxide, which is why greenhouse growers raise it to about 0.1%. Crowded or weedy crops shade each other and are limited by light, which is why spacing and weeding matter. In a drought the stomata close to save water, the CO₂ inside the leaf runs short, and the rate falls even in bright sun.</P>
      </Notes>
    </View>
  );
}

function Key({ colour, label, dashed }: { colour: string; label: string; dashed?: boolean }) {
  const st = useSt();
  return (
    <View style={st.key}>
      <View style={[st.keyLine, { borderColor: colour, borderStyle: dashed ? "dashed" : "solid" }]} />
      <Text style={st.keyText}>{label}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  label: { color: colors.muted, fontSize: 13.5, fontWeight: "700", marginBottom: -4 },
  legend: { gap: 6 },
  key: { flexDirection: "row", alignItems: "center", gap: 8 },
  keyLine: { width: 26, borderTopWidth: 4 },
  keyText: { color: colors.muted, fontSize: 13.5, flex: 1 },
  now: { flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" },
  nowValue: { color: colors.text, fontSize: 34, fontWeight: "800", fontVariant: ["tabular-nums"] },
  nowOf: { color: colors.muted, fontSize: 14 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "center" },
  // White on the limiting factor's own colour (factorColour), which is
  // the same in both schemes.
  badgeText: { color: "#fff", fontSize: 13.5, fontWeight: "800" },
  narration: { color: colors.text, fontSize: 15, lineHeight: 22 },
  found: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  foundItem: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.well },
  foundOn: { backgroundColor: colors.okBg },
  foundText: { color: colors.muted, fontSize: 13, fontWeight: "600" },
  micro: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  presets: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  preset: { paddingHorizontal: 12, minHeight: 38, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  presetText: { color: colors.text, fontSize: 14, fontWeight: "600" },
}));
