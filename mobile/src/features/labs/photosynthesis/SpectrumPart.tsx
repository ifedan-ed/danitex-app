// Stop 2, why leaves are green: light of one colour at a time falls on a
// leaf and on a shoot of pondweed. The learner changes the colour and sees
// how much the leaf's pigments absorb (the absorption spectrum), how fast
// the pondweed then gives off oxygen (the action spectrum), and, in
// Engelmann's experiment, where oxygen-loving bacteria crowd along an alga.
// A native port of web/src/photosynthesis/SpectrumPart.tsx (keep in step).
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { makeStyles, useColors } from "@/lib/theme";
import { Draw, strongInk, Goal, Notes, P, Panel, Range, Readings, Stage, head, useGoal, useLoop } from "./kit";
import { ps } from "./palette";
import { parts as stops } from "./parts";
import { absorbance, action, colourName, colours, leafAbsorbance, longest, pigmentName, pigments, shortest, verdict, wavelengthColour, type Pigment } from "./spectrum";

const G_ = { w: 560, h: 300, left: 58, right: 16, top: 18, bottom: 74 };
const gx = (nm: number) => G_.left + ((nm - shortest) / (longest - shortest)) * (G_.w - G_.left - G_.right);
const gy = (v: number) => G_.h - G_.bottom - v * (G_.h - G_.top - G_.bottom);

// The path of a curve across the visible range.
const path = (f: (nm: number) => number) => {
  let d = "";
  for (let nm = shortest; nm <= longest; nm += 2) d += `${nm === shortest ? "M" : "L"} ${gx(nm).toFixed(1)} ${gy(f(nm)).toFixed(1)} `;
  return d;
};

const pigmentPeak: Record<Pigment, number> = (() => {
  const out = {} as Record<Pigment, number>;
  for (const p of pigments) { let m = 0; for (let nm = shortest; nm <= longest; nm++) m = Math.max(m, absorbance(p, nm)); out[p] = m; }
  return out;
})();
const pigmentColour: Record<Pigment, string> = { chlA: "#2f9e5b", chlB: "#8fb63a", carotenoid: "#f08c1e" };

// Which bands the learner has shone, for the goal.
export const band = (nm: number) => (nm < 500 ? "blue" : nm < 570 ? "green" : nm >= 620 ? "red" : "other");

// The rainbow under the graph, drawn once.
const rainbow = Array.from({ length: 16 }, (_, i) => shortest + (i * (longest - shortest)) / 15);
function Rainbow() {
  return (
    <LinearGradient id="ps-rainbow" x1="0" x2="1" y1="0" y2="0">
      {rainbow.map((w) => <Stop key={w} offset={`${((w - shortest) / (longest - shortest)) * 100}%`} stopColor={wavelengthColour(w)} />)}
    </LinearGradient>
  );
}

export function SpectrumPart({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const colors = useColors();
  const [nm, setNm] = useState(530);
  const [show, setShow] = useState<Record<Pigment, boolean>>({ chlA: false, chlB: false, carotenoid: false });
  const [tried, setTried] = useState<Set<string>>(() => new Set([band(530)]));
  const reached = ["red", "blue", "green"].every((b) => tried.has(b));
  useGoal(reached, onDone);
  const choose = (v: number) => {
    setNm(v);
    setTried((t) => (t.has(band(v)) ? t : new Set([...t, band(v)])));
  };
  const absorbed = leafAbsorbance(nm);
  const rate = action(nm);
  const colour = wavelengthColour(nm);
  const curves = useMemo(() => ({ absorb: path(leafAbsorbance), act: path(action) }), []);
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[1].goal} done={reached} />
      <Stage label="The leaf and the pondweed in coloured light">
        <LeafInLight nm={nm} absorbed={absorbed} rate={rate} colour={colour} />
      </Stage>
      <Panel>
        <Range label="Colour of the light" value={nm} min={shortest} max={longest} step={1} onChange={choose}
          shown={`${nm} nm`} says={`${nm} nanometres, ${colourName(nm).toLowerCase()}`} colour={colour} />
        <View style={st.swatches} accessibilityLabel="Colours">
          {colours.map((c) => {
            const on = colourName(nm) === c.name;
            return (
              <Pressable key={c.id} onPress={() => choose(c.nm)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[st.swatch, on && st.swatchOn]} testID={`colour-${c.id}`}>
                <View style={[st.dot, { backgroundColor: wavelengthColour(c.nm) }]} />
                <Text style={[st.swatchText, on && { color: strongInk(colors) }]}>{c.name}</Text>
              </Pressable>
            );
          })}
        </View>
        <Readings rows={[
          ["Colour", `${colourName(nm)}, ${nm} nm`],
          ["Absorbed by the pigments", `${Math.round(absorbed * 100)}%`],
          ["Rate of photosynthesis", `${Math.round(rate * 100)}% of the best`],
        ]} />
        <Text style={st.verdict} accessibilityLiveRegion="polite">{verdict(nm)}</Text>
      </Panel>
      <Stage label="Absorption and action spectra" caption="The solid line is how strongly the pigments extracted from a leaf absorb each colour; the dashed line is the action spectrum, the rate of photosynthesis in light of each colour at the same energy. They match: the light that is absorbed is the light that is used.">
        <Draw w={G_.w} h={G_.h} label={`Absorption spectrum of leaf pigments with peaks in the blue near 430 to 450 nm and in the red near 660 nm and a trough in the green; the action spectrum follows it. Marked at ${nm} nm: ${Math.round(absorbed * 100)}% absorbed.`}>
          <Defs><Rainbow /></Defs>
          <Rect x={gx(shortest)} y={G_.h - G_.bottom + 6} width={gx(longest) - gx(shortest)} height={12} rx={3} fill="url(#ps-rainbow)" />
          {[0, 0.25, 0.5, 0.75, 1].map((v) => (
            <G key={v}>
              <Line x1={G_.left} x2={G_.w - G_.right} y1={gy(v)} y2={gy(v)} stroke={ps.ink} strokeOpacity={0.1} />
              <SvgText x={G_.left - 8} y={gy(v) + 6} fontSize={17} fill={ps.inkMuted} textAnchor="end">{String(v * 100)}</SvgText>
            </G>
          ))}
          {[400, 500, 600, 700].map((w) => <SvgText key={w} x={gx(w)} y={G_.h - 30} fontSize={17} fill={ps.inkMuted} textAnchor="middle">{String(w)}</SvgText>)}
          <SvgText x={(G_.left + G_.w - G_.right) / 2} y={G_.h - 6} fontSize={18} fontWeight="600" fill={ps.inkMuted} textAnchor="middle">wavelength / nm</SvgText>
          <SvgText x={16} y={G_.top + 2} fontSize={17} fontWeight="600" fill={ps.inkMuted} transform={`rotate(-90 16 ${G_.top + 2})`} textAnchor="end">relative %</SvgText>
          {pigments.map((p) => show[p] ? (
            <Path key={p} d={path((w) => absorbance(p, w) / pigmentPeak[p])} fill="none" stroke={pigmentColour[p]} strokeWidth={2.4} opacity={0.85} />
          ) : null)}
          <Path d={curves.absorb} fill="none" stroke={ps.leafDeep} strokeWidth={3.5} strokeLinejoin="round" />
          <Path d={curves.act} fill="none" stroke={ps.ink} strokeWidth={2.6} strokeDasharray="8 6" strokeLinejoin="round" />
          <Line x1={gx(nm)} x2={gx(nm)} y1={G_.top} y2={G_.h - G_.bottom + 18} stroke={colour} strokeWidth={2.5} strokeDasharray="4 3" />
          <Circle cx={gx(nm)} cy={gy(absorbed)} r={7} fill={colour} stroke={ps.ink} strokeWidth={1.6} />
          <Circle cx={gx(nm)} cy={gy(rate)} r={5} fill={ps.halo} stroke={ps.ink} strokeWidth={1.6} />
        </Draw>
      </Stage>
      <View style={st.legend}>
        <Key colour={ps.leafDeep} label="Absorption by leaf pigments" />
        <Key colour={ps.ink} dashed label="Action spectrum (rate of photosynthesis)" />
        {pigments.filter((p) => show[p]).map((p) => <Key key={p} colour={pigmentColour[p]} label={pigmentName[p]} />)}
      </View>
      <Panel title="Show each pigment">
        {pigments.map((p) => (
          <Pressable key={p} onPress={() => setShow((s) => ({ ...s, [p]: !s[p] }))} style={st.check} accessibilityRole="checkbox" accessibilityState={{ checked: show[p] }}>
            <View style={[st.box, show[p] && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
              {show[p] ? <Icon name="check" size={14} color={colors.primaryFg} /> : null}
            </View>
            <Text style={st.checkText}>{pigmentName[p]}</Text>
          </Pressable>
        ))}
      </Panel>
      <Engelmann nm={nm} />
      <Notes>
        <P>White sunlight is a mixture of colours, from violet (about 400 nm) to red (about 700 nm). Chlorophyll a and chlorophyll b absorb violet-blue and red light strongly and green light hardly at all; the carotenoids (yellow and orange) absorb blue-green light and pass some of its energy on to chlorophyll.</P>
        <P>So the green light is the light left over. It is reflected from the leaf or passes through it, and that is what reaches your eye: a leaf looks green because chlorophyll does not absorb green light. In a whole leaf, thick with cells, some of the green light is caught as it bounces about inside, so a leaf still photosynthesises slowly in green light; the curves above are for the pigments in a thin layer.</P>
        <P>In the dry season and in old leaves, the chlorophyll breaks down first, and the yellow and orange of the carotenoids, there all along, show through.</P>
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

/** The colour a leaf shows in light of one colour: the light it does not
 * absorb, darker the more it absorbs. */
export function seenColour(light: string, absorbed: number): string {
  const k = 0.12 + 0.88 * (1 - absorbed);
  const ch = (i: number) => Math.round(parseInt(light.slice(1 + i * 2, 3 + i * 2), 16) * k).toString(16).padStart(2, "0");
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

// The leaf and the shoot of pondweed in light of one colour: the light that
// is absorbed glows in the leaf; what is not bounces off it, in its own
// colour; the pondweed gives off bubbles as fast as the action spectrum says.
function LeafInLight({ nm, absorbed, rate, colour }: { nm: number; absorbed: number; rate: number; colour: string }) {
  // Bubbles rise faster for a faster rate: the time one takes, in s.
  const period = rate < 0.05 ? 0 : 3.2 / (0.3 + rate * 2.2);
  const bubbles = rate < 0.05 ? 0 : Math.max(2, Math.round(2 + rate * 6));
  const t = useLoop(bubbles > 0);
  const big = { fontSize: 18, fill: ps.inkMuted };
  return (
    <Draw w={560} h={240} label={`${colourName(nm)} light falls on a leaf; ${Math.round(absorbed * 100)}% is absorbed and the rest reflected. A shoot of pondweed in the same light gives off ${rate < 0.05 ? "almost no" : rate < 0.4 ? "a few" : "many"} bubbles of oxygen.`}>
      <Defs>
        <RadialGradient id="ps-lamp-glow"><Stop offset="0%" stopColor={colour} stopOpacity={0.9} /><Stop offset="100%" stopColor={colour} stopOpacity={0} /></RadialGradient>
      </Defs>
      {/* The lamp and its filter. */}
      <Circle cx={56} cy={62} r={46} fill="url(#ps-lamp-glow)" />
      <Rect x={34} y={40} width={44} height={44} rx={8} fill="#cfcac4" stroke={ps.ink} strokeWidth={1.4} />
      <Rect x={74} y={44} width={8} height={36} rx={2} fill={colour} />
      {/* Incoming light, and the share that bounces back. */}
      {[0, 1, 2].map((i) => (
        <G key={i}>
          <Line x1={90} y1={52 + i * 10} x2={208} y2={92 + i * 16} stroke={colour} strokeWidth={3} strokeLinecap="round" />
          <Path d={head(90, 52 + i * 10, 208, 92 + i * 16, 9)} fill={colour} />
        </G>
      ))}
      <G transform="translate(200 120) rotate(-28)">
        {/* The leaf as it looks in this light: only what it does not absorb comes back to the eye. */}
        <Path d="M 0 0 C 30 -46 110 -50 150 -8 C 110 30 34 40 0 0 Z" fill={seenColour(colour, absorbed)} stroke={ps.inkMuted} strokeWidth={1.5} />
        <Path d="M 0 0 Q 80 -6 150 -8" fill="none" stroke={ps.vein} strokeWidth={3} opacity={0.35} />
      </G>
      {[0, 1].map((i) => (
        <G key={`r${i}`} opacity={Math.max(0.08, 1 - absorbed)}>
          <Line x1={256 + i * 20} y1={74 - i * 8} x2={292 + i * 22} y2={26 - i * 6} stroke={colour} strokeWidth={3} strokeLinecap="round" />
          <Path d={head(256 + i * 20, 74 - i * 8, 292 + i * 22, 26 - i * 6, 9)} fill={colour} />
        </G>
      ))}
      <SvgText x={322} y={30} {...big}>{`${Math.round((1 - absorbed) * 100)}% not absorbed`}</SvgText>
      <SvgText x={120} y={228} {...big}>{`${Math.round(absorbed * 100)}% absorbed`}</SvgText>
      {/* Pondweed in a tube, in the same light. */}
      <G transform="translate(474 34)">
        <Rect x={0} y={0} width={70} height={190} rx={14} fill="#f4f8fb" stroke={ps.ink} strokeWidth={1.6} />
        <Rect x={3} y={26} width={64} height={161} rx={11} fill={ps.water} opacity={0.7} />
        <Rect x={3} y={26} width={64} height={161} rx={11} fill={colour} opacity={0.12} />
        <Path d="M 35 182 C 30 140 40 110 35 66 M 35 150 l -16 -14 M 35 130 l 16 -12 M 35 108 l -15 -12 M 35 88 l 14 -10" fill="none" stroke={ps.leaf} strokeWidth={3.2} strokeLinecap="round" />
        {Array.from({ length: bubbles }, (_, i) => {
          // Each bubble rises from the shoot's tip to the surface, staggered.
          const f = period ? (((t / period) + i / bubbles) % 1) : i / Math.max(1, bubbles);
          return <Circle key={`${bubbles}-${i}`} cx={35 + ((i % 3) - 1) * 3} cy={62 - f * 34} r={3.4} fill="#ffffff" fillOpacity={0.75} stroke={ps.ink} strokeWidth={1} opacity={1 - f * 0.6} />;
        })}
        <SvgText x={35} y={-8} {...big} textAnchor="middle">Elodea</SvgText>
      </G>
    </Draw>
  );
}

// Engelmann's experiment (1882): a filament of an alga lit by a spectrum
// spread along it. Bacteria that need oxygen crowd where most oxygen is
// made, along the red and the blue. Their numbers follow the action
// spectrum exactly; their places are fixed, so the picture never jumps.
const EW = 560;
const ex = (v: number) => 20 + ((v - shortest) / (longest - shortest)) * (EW - 40);
// The bacteria, placed once by a fixed seed (the picture never jumps).
const dots = (() => {
  const out: { x: number; y: number }[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let v = shortest; v <= longest; v += 5) {
    const n = Math.round(action(v) * 9);
    for (let i = 0; i < n; i++) out.push({ x: ex(v) + (rnd() - 0.5) * 10, y: 46 + (rnd() < 0.5 ? -1 : 1) * (14 + rnd() * 16) });
  }
  return out;
})();

function Engelmann({ nm }: { nm: number }) {
  const w = EW;
  const x = ex;
  return (
    <Stage label="Engelmann’s experiment" caption="Engelmann’s experiment (1882): a spectrum spread along a filament of the alga Cladophora. Bacteria that need oxygen gather where the alga gives off most oxygen: in the blue and the red light. This was the first action spectrum. Your colour is marked.">
      <Draw w={w} h={112} label="Bacteria crowd along the alga in the blue and in the red parts of the spectrum, and are few in the green.">
        <Defs><Rainbow /></Defs>
        <Rect x={20} y={40} width={w - 40} height={12} rx={6} fill="url(#ps-rainbow)" opacity={0.35} />
        <Rect x={20} y={41} width={w - 40} height={10} rx={5} fill={ps.leaf} fillOpacity={0.75} stroke={ps.leafDeep} strokeWidth={1} />
        {Array.from({ length: 22 }, (_, i) => <Line key={i} x1={20 + i * 24} x2={20 + i * 24} y1={41} y2={51} stroke={ps.leafDeep} strokeWidth={1} opacity={0.6} />)}
        {dots.map((d, i) => <Ellipse key={i} cx={d.x} cy={d.y} rx={2.8} ry={1.5} fill={ps.ink} opacity={0.75} />)}
        <Line x1={x(nm)} x2={x(nm)} y1={8} y2={86} stroke={wavelengthColour(nm)} strokeWidth={2.5} strokeDasharray="4 3" />
        {[450, 550, 665].map((v) => <SvgText key={v} x={x(v)} y={106} fontSize={17} fill={ps.inkMuted} textAnchor="middle">{v === 450 ? "blue" : v === 550 ? "green" : "red"}</SvgText>)}
      </Draw>
    </Stage>
  );
}

const useSt = makeStyles((colors) => ({
  swatches: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatch: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, minHeight: 38, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  swatchOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, // A hairline round the light's own colour, the same in both schemes.
    borderColor: "rgba(0,0,0,0.2)" },
  swatchText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  verdict: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  legend: { gap: 6 },
  key: { flexDirection: "row", alignItems: "center", gap: 8 },
  keyLine: { width: 26, borderTopWidth: 3 },
  keyText: { color: colors.muted, fontSize: 13.5, flex: 1 },
  check: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  checkText: { color: colors.text, fontSize: 15 },
}));
