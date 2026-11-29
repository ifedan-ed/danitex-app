// Stop 6, where the energy goes next: what the leaf's glucose becomes
// (stored, carried, built into the plant, respired), drawn on one plant
// with the chosen path lit; then the energy passed along a food chain,
// about a tenth at a time, with the share passed on to change. A native
// port of web/src/photosynthesis/EnergyPart.tsx (keep the two in step).
import { useState } from "react";
import { Text, View } from "react-native";
import { Circle, Ellipse, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { Chip } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { capturedShare, chain, efficiencyRange, energies, fates, kj, losses, oneStepOrTwo, sunlightKJ, type FateId } from "./energyFlow";
import { Draw, Goal, Notes, P, Panel, Range, Readings, Stage, useGoal, useLoop } from "./kit";
import { edge, ps } from "./palette";
import { parts as stops } from "./parts";
import { equations } from "./stages";

export function EnergyPart({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const [fate, setFate] = useState<FateId>("store");
  const [seen, setSeen] = useState<Set<FateId>>(() => new Set(["store"]));
  const [efficiency, setEfficiency] = useState(0.1);
  const reached = fates.every((f) => seen.has(f.id));
  useGoal(reached, onDone);
  const choose = (f: FateId) => { setFate(f); setSeen((s) => (s.has(f) ? s : new Set([...s, f]))); };
  const chosen = fates.find((f) => f.id === fate)!;
  const producer = sunlightKJ * capturedShare;
  const levels = energies(producer, efficiency);
  const people = oneStepOrTwo(producer, efficiency);
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[5].goal} done={reached} />
      <Text style={st.h3} accessibilityRole="header">What the glucose becomes</Text>
      <View style={st.chips} accessibilityLabel="Paths for glucose">
        {fates.map((f) => <Chip key={f.id} label={f.name} on={f.id === fate} icon={seen.has(f.id) ? "check" : undefined} onPress={() => choose(f.id)} testID={`fate-${f.id}`} />)}
      </View>
      <Stage label={`A plant: ${chosen.name.toLowerCase()}`}>
        <Plant fate={fate} />
      </Stage>
      <Panel>
        <Text style={st.title} accessibilityLiveRegion="polite">{chosen.name}</Text>
        <Text style={st.body}>{chosen.says}</Text>
        <Text style={st.micro}>ON THE FARM</Text>
        <Text style={st.body}>{chosen.farm}</Text>
      </Panel>

      <Text style={st.h3} accessibilityRole="header">Along a food chain</Text>
      <Stage label="Energy at each level of a food chain"
        caption={`Of ${kj(sunlightKJ)} of sunlight on the maize, about 1% (${kj(producer)}) is captured in new plant material. Each bar is the energy at one level, to scale.`}>
        <Pyramid levels={levels} />
      </Stage>
      <Panel>
        <Range label="Share passed to the next level" value={Math.round(efficiency * 100)} min={efficiencyRange.min * 100} max={efficiencyRange.max * 100} step={1}
          onChange={(v) => setEfficiency(v / 100)} shown={`${Math.round(efficiency * 100)}%`} says={`${Math.round(efficiency * 100)} per cent`} />
        <Readings rows={chain.map((l, i) => [l.name, kj(levels[i]!)] as [string, string])} />
      </Panel>
      <Panel title="The same field, two ways to eat it">
        <Text style={st.body}>
          {"People eating the maize get about "}<Text style={{ fontWeight: "800" }}>{kj(people.eatPlants)}</Text>
          {"; people eating cattle fed on it get about "}<Text style={{ fontWeight: "800" }}>{kj(people.eatAnimals)}</Text>
          {". A short food chain feeds more people from the same land."}
        </Text>
      </Panel>
      <Notes>
        <P>Energy flows one way: in as sunlight, along the chain as food, and out as heat. It is not recycled, unlike carbon and nitrogen. At each step only about a tenth is passed on, which is why food chains seldom have more than four or five links, and why there are fewer hawks than grasshoppers.</P>
        {losses.map((l) => <P key={l.id}><Text style={{ fontWeight: "800" }}>{`${l.name}. `}</Text>{l.says}</P>)}
        <P>{`Respiration is photosynthesis run backwards in its overall equation, ${equations.respiration} + energy, but by a quite different route, in the mitochondria of every living cell, plant and animal, day and night.`}</P>
      </Notes>
    </View>
  );
}

// Points along a cubic Bézier, for sucrose moving along the phloem (the
// website moves it with SVG's animateMotion, which react-native-svg lacks).
type Pt = [number, number];
function bezier([a, b, c, d]: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t;
  return [0, 1].map((i) => u ** 3 * a[i]! + 3 * u * u * t * b[i]! + 3 * u * t * t * c[i]! + t ** 3 * d[i]!) as Pt;
}
const down: [Pt, Pt, Pt, Pt] = [[283, 150], [285, 180], [283, 220], [290, 290]];
const up: [Pt, Pt, Pt, Pt] = [[283, 150], [285, 120], [283, 80], [283, 60]];

// A plant with a cassava-like root, a pod and a growing tip; the chosen
// path for glucose is lit on it.
function Plant({ fate }: { fate: FateId }) {
  const t = useLoop(fate === "move");
  const lit = (f: FateId) => fate === f;
  const litEdge = { stroke: ps.accent, strokeWidth: 3.5 };
  const small = { fontSize: 18, fontWeight: "600" as const, fill: ps.inkMuted };
  return (
    <Draw w={560} h={360} label={{
      store: "Starch grains in the chloroplasts of the leaf, and starch packed into the swollen storage root.",
      move: "Sucrose carried in the phloem from the leaf down to the root and up to the pod and the growing tip.",
      build: "The growing tip and the young pod, where glucose becomes cellulose walls, proteins and oils.",
      burn: "Every part of the plant respiring: glucose and oxygen in, carbon(IV) oxide, water and energy as ATP out.",
    }[fate]}>
      <Rect x={0} y={250} width={560} height={110} fill={ps.soil} opacity={0.45} />
      <SvgText x={14} y={276} {...small}>soil</SvgText>
      {/* The stem, the phloem in it, the leaves, the pod and the tip. */}
      <Path d="M 280 252 C 278 200 284 140 280 52" fill="none" stroke={ps.leafDeep} strokeWidth={7} strokeLinecap="round" />
      <Path d="M 283 250 C 281 200 287 140 283 56" fill="none" {...(lit("move") ? { stroke: ps.glucose, strokeWidth: 3.5 } : { stroke: ps.phloem, strokeWidth: 2, strokeDasharray: "2 4", opacity: 0.7 })} />
      <Path d="M 280 150 C 340 110 430 104 486 128 C 440 170 350 178 280 150 Z" fill={ps.leaf} stroke={ps.leafDeep} strokeWidth={2} />
      <Path d="M 280 150 C 360 136 430 126 486 128" fill="none" stroke={ps.vein} strokeWidth={3} />
      <Path d="M 280 196 C 220 168 140 172 96 196 C 140 226 224 224 280 196 Z" fill={ps.leaf} stroke={ps.leafDeep} strokeWidth={2} />
      <Path d="M 280 196 C 210 192 140 192 96 196" fill="none" stroke={ps.vein} strokeWidth={3} />
      <Path d="M 282 92 C 318 86 338 96 350 110 C 330 118 300 110 282 92 Z" fill={ps.leafLight} stroke={ps.leafDeep} strokeWidth={1.5} {...(lit("build") ? litEdge : {})} />
      <Path d="M 280 52 c -10 -14 -6 -30 0 -38 c 6 8 10 24 0 38 z" fill={ps.leafLight} stroke={ps.leafDeep} strokeWidth={1.5} {...(lit("build") ? litEdge : {})} />
      {/* The storage root. */}
      <Path d="M 280 252 C 300 270 330 300 318 340 C 300 352 280 330 276 300 C 272 280 274 262 280 252 Z" fill={ps.root} stroke={edge(ps.root)} strokeWidth={1.5} {...(lit("store") ? litEdge : {})} />
      <Path d="M 280 252 C 260 276 236 296 220 320" fill="none" stroke={edge(ps.root)} strokeWidth={2} />
      {/* Starch grains, lit for storing. */}
      {[[380, 140], [420, 134], [190, 198], [150, 200], [300, 300], [306, 322], [292, 282]].map(([x, y], i) => (
        <Ellipse key={i} cx={x} cy={y} rx={7} ry={4.5} fill={ps.starch} stroke={lit("store") ? ps.ink : ps.inkMuted} strokeWidth={1} opacity={lit("store") ? 1 : 0.35} />
      ))}
      {/* Sucrose on its way, for carrying: three down to the root, three up to the tip. */}
      {lit("move") ? [0, 1, 2, 3, 4, 5].map((i) => {
        const [x, y] = bezier(i % 2 ? down : up, ((t / 3) + i / 6) % 1);
        return <Circle key={i} r={6} cx={x} cy={y} fill={ps.glucose} stroke={ps.ink} strokeWidth={1} />;
      }) : null}
      {lit("move") ? <SvgText x={298} y={232} {...small}>sucrose in the phloem</SvgText> : null}
      {lit("build") ? (
        <G>
          <SvgText x={296} y={32} {...small}>new cells: walls, proteins</SvgText>
          <SvgText x={358} y={106} {...small}>seeds: oils, proteins</SvgText>
        </G>
      ) : null}
      {lit("store") ? (
        <G>
          <SvgText x={360} y={194} {...small}>starch in the leaf by day</SvgText>
          <SvgText x={330} y={322} {...small}>starch stored in the root</SvgText>
        </G>
      ) : null}
      {lit("burn") ? (
        <G>
          {[[300, 46], [440, 128], [130, 196], [300, 300], [320, 96], [282, 212]].map(([x, y], i) => (
            <G key={i} transform={`translate(${x} ${y})`}>
              <Circle r={14} fill={ps.atp} stroke={edge(ps.atp)} />
              <SvgText y={4.5} fontSize={11} fontWeight="800" fill="#fff" textAnchor="middle">ATP</SvgText>
            </G>
          ))}
          <SvgText x={346} y={38} {...small}>glucose + O₂ → CO₂ + H₂O</SvgText>
          <SvgText x={346} y={60} {...small}>+ energy (as ATP)</SvgText>
        </G>
      ) : null}
    </Draw>
  );
}

const levelFill = [ps.leaf, "#9bc46a", "#d9b25b", "#c98a4a", "#a8664a"];

// The energy at each level as bars, to scale, the producer at the bottom.
// The phone puts each level's name and energy above its bar, so the words
// never run off a narrow drawing.
function Pyramid({ levels }: { levels: number[] }) {
  const w = 560;
  const barH = 26;
  const row = 62;
  const h = chain.length * row + 8;
  const widest = 520;
  return (
    <Draw w={w} h={h} label={chain.map((l, i) => `${l.name}: ${kj(levels[i]!)}`).join("; ")}>
      {chain.map((l, i) => {
        const y = h - (i + 1) * row + 26;
        const bw = Math.max(3, (levels[i]! / levels[0]!) * widest);
        return (
          <G key={l.id}>
            <SvgText x={w / 2} y={y - 8} fontSize={18} fontWeight="700" fill={ps.ink} textAnchor="middle">{`${l.name}${i ? ` (${l.level.toLowerCase()})` : ""}: ${kj(levels[i]!)}`}</SvgText>
            <Rect x={w / 2 - bw / 2} y={y} width={bw} height={barH} rx={4} fill={levelFill[i]} stroke={ps.ink} strokeWidth={1} />
          </G>
        );
      })}
    </Draw>
  );
}

const useSt = makeStyles((colors) => ({
  h3: { color: colors.text, fontSize: 17.5, fontWeight: "800", marginTop: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  title: { color: colors.text, fontSize: 17, fontWeight: "800" },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  micro: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
}));
