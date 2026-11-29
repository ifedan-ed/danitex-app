// Stop 1, into the leaf: four drawings at four scales, from a leaf in the
// sun to a chloroplast, each zooming out of a point in the one before (the
// cut through the leaf, a palisade cell, one chloroplast). A native port of
// web/src/photosynthesis/LeafZoom.tsx: the same drawings, levels and notes
// (keep the two in step). Every labelled part has a note; tap a numbered
// pin on the drawing, or a part in the list under it.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { Chip } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { Act, Draw, strongInk, Goal, Notes, P, Panel, Stage, head, lerp, span, useAnim, useGoal } from "./kit";
import { mix, ps } from "./palette";
import { parts as stops } from "./parts";

const W = 640;
const H = 400;
// How much a drawing is enlarged as the next one grows out of it.
const ZOOM = 6;
const ZOOM_MS = 650;

interface Part { name: string; note: string; x: number; y: number }
interface Level { id: string; name: string; scale: string; bar: number; says: string; focus: [number, number]; parts: Part[] }

export const levels: Level[] = [
  {
    id: 'leaf', name: 'Leaf', scale: '2 cm', bar: 96, focus: [430, 185],
    says: 'A green leaf on its stalk in the sunlight, its veins branching from the midrib.',
    parts: [
      { name: 'Sunlight', x: 104, y: 104, note: 'The source of all the energy. About half of the sunlight reaching the ground is light a leaf can use; a leaf captures only a small part of that, and about 1% ends up stored in the plant.' },
      { name: 'Lamina (blade)', x: 488, y: 150, note: 'Broad and flat, a large surface to catch light; thin, so that carbon(IV) oxide has only a short way to diffuse to every cell.' },
      { name: 'Midrib and veins', x: 352, y: 222, note: 'The veins hold xylem, which brings water and mineral salts from the roots, and phloem, which carries away the sugar the leaf makes. The network of veins also holds the blade out flat.' },
      { name: 'Petiole (leaf stalk)', x: 208, y: 312, note: 'Holds the blade out towards the light; leaves on a stem are arranged so that they shade each other as little as possible (a leaf mosaic).' },
    ],
  },
  {
    id: 'section', name: 'Leaf section', scale: '100 µm', bar: 97, focus: [427, 146],
    says: 'A section through the leaf: cuticle, upper epidermis, a row of tall palisade cells packed with chloroplasts, rounded spongy cells with air spaces, a vein, and the lower epidermis with a stoma.',
    parts: [
      { name: 'Waxy cuticle', x: 70, y: 61, note: 'A thin, waterproof, transparent layer of wax: it cuts down water loss and lets the light straight through.' },
      { name: 'Upper epidermis', x: 120, y: 78, note: 'One layer of cells with no chloroplasts: clear, so the light passes through to the cells below.' },
      { name: 'Palisade mesophyll', x: 168, y: 150, note: 'Tall cells packed closely in a row just under the upper surface, where the light is brightest, each crowded with chloroplasts. Most of the leaf’s photosynthesis happens here.' },
      { name: 'Spongy mesophyll', x: 100, y: 262, note: 'Rounded, loosely packed cells with fewer chloroplasts. Their moist walls are where carbon(IV) oxide dissolves and oxygen leaves.' },
      { name: 'Air space', x: 258, y: 290, note: 'Air spaces connect every cell with the stomata, so gases diffuse quickly through the leaf.' },
      { name: 'Vein: xylem and phloem', x: 330, y: 254, note: 'A vascular bundle. Xylem (above) brings the water that is split in photosynthesis; phloem (below) takes the sugar away.' },
      { name: 'Stoma and guard cells', x: 200, y: 336, note: 'A pore in the lower epidermis, opened and closed by its two guard cells. Carbon(IV) oxide diffuses in through it; oxygen and water vapour diffuse out.' },
      { name: 'Lower epidermis', x: 520, y: 334, note: 'Mostly on this surface are the stomata, shaded from the sun, so less water is lost through them.' },
    ],
  },
  {
    id: 'cell', name: 'Palisade cell', scale: '10 µm', bar: 45, focus: [394, 123],
    says: 'One palisade cell: the cell wall, a thin layer of cytoplasm with many chloroplasts against the walls, the nucleus, and a large vacuole filling the middle.',
    parts: [
      { name: 'Cellulose cell wall', x: 255, y: 40, note: 'Strong and freely permeable: carbon(IV) oxide and water pass straight through it.' },
      { name: 'Cell membrane', x: 389, y: 340, note: 'Controls what enters and leaves the cell. Carbon(IV) oxide and oxygen cross it by diffusion.' },
      { name: 'Chloroplasts', x: 394, y: 123, note: 'Dozens of them in each palisade cell. They can move within the cytoplasm, crowding to the top of the cell in dim light and turning edge-on in very bright light.' },
      { name: 'Large vacuole', x: 322, y: 210, note: 'Full of cell sap. It presses the cytoplasm, and the chloroplasts in it, out against the walls, close to the light and to the gases.' },
      { name: 'Nucleus', x: 271, y: 252, note: 'Holds the genes, including those for the enzymes of photosynthesis.' },
      { name: 'Cytoplasm', x: 262, y: 96, note: 'A thin layer between the membrane and the vacuole, where the chloroplasts lie.' },
    ],
  },
  {
    id: 'chloroplast', name: 'Chloroplast', scale: '1 µm', bar: 104, focus: [320, 200],
    says: 'A chloroplast: a double membrane around the stroma, with stacks of thylakoid discs (grana) joined by lamellae, and grains of starch.',
    parts: [
      { name: 'Double membrane (envelope)', x: 92, y: 140, note: 'An outer and an inner membrane around the whole chloroplast.' },
      { name: 'Granum', x: 222, y: 110, note: 'A stack of thylakoids, like a pile of coins. The grana give a great area of membrane holding a great deal of chlorophyll.' },
      { name: 'Thylakoid membrane', x: 335, y: 158, note: 'Where chlorophyll is, and where the light-dependent stage happens: light is absorbed, water is split, oxygen is given off and ATP and NADPH are made.' },
      { name: 'Stroma', x: 470, y: 285, note: 'The fluid inside, full of enzymes. The light-independent stage (the Calvin cycle) happens here: carbon(IV) oxide is fixed into sugar.' },
      { name: 'Lamella', x: 290, y: 205, note: 'A thylakoid that runs between grana, joining them.' },
      { name: 'Starch grain', x: 395, y: 298, note: 'Some of the sugar made is stored here as starch by day, and turned back into sugar and carried away at night.' },
    ],
  },
];

// Where drawing i sits when the view is at level `at` (a fraction while
// zooming): enlarged about its focus once passed, shrunk into the previous
// one's focus before it is reached, as the website's CSS transforms do.
function placed(i: number, at: number): { transform: string; opacity: number } | null {
  const d = i - at;
  if (d <= -1 || d >= 1) return null;
  if (d <= 0) {
    // Leaving (or here), t from 0 to 1: the drawing grows Z^t about its
    // focus, and the focus slides to the middle, where the next one appears:
    // a point p is drawn at c + s(p − f), with c going from f to the middle.
    const t = -d;
    const s = ZOOM ** t;
    const [fx, fy] = levels[i]!.focus;
    return { transform: `translate(${lerp(fx, W / 2, t) - s * fx} ${lerp(fy, H / 2, t) - s * fy}) scale(${s})`, opacity: 1 - t };
  }
  // Arriving, t from 1 to 0: shrunk by Z into the previous drawing's focus,
  // its middle drawn at c, which slides from that focus back to the middle.
  const t = d;
  const s = ZOOM ** -t;
  const [fx, fy] = levels[i - 1]!.focus;
  return { transform: `translate(${lerp(W / 2, fx, t) - s * (W / 2)} ${lerp(H / 2, fy, t) - s * (H / 2)}) scale(${s})`, opacity: 1 - t };
}

export function LeafZoom({ onDone }: { onDone: () => void }) {
  const st = useSt();
  const colors = useColors();
  const [level, setLevel] = useState(0);
  const [from, setFrom] = useState(0);
  const [chosen, setChosen] = useState(0);
  const [deepest, setDeepest] = useState(0);
  const anim = useAnim();
  const reachedAll = deepest === levels.length - 1;
  useGoal(reachedAll, onDone);
  const go = (to: number) => {
    const l = Math.max(0, Math.min(levels.length - 1, to));
    if (l === level) return;
    setFrom(level);
    setLevel(l);
    setChosen(0);
    setDeepest((d) => Math.max(d, l));
    anim.play(ZOOM_MS);
  };
  // While zooming, the view moves from one level to the next; far jumps
  // (Leaf straight to Chloroplast) cut to the last step of the way.
  const start = Math.abs(level - from) > 1 ? level - Math.sign(level - from) : from;
  const at = anim.moving ? lerp(start, level, span(anim.p, 0, 1)) : level;
  const here = levels[level]!;
  const part = here.parts[chosen];
  return (
    <View style={{ gap: 12 }}>
      <Goal text={stops[0].goal} done={reachedAll} />
      <View style={st.chips}>
        {levels.map((l, i) => <Chip key={l.id} label={l.name} on={i === level} onPress={() => go(i)} testID={`zoom-${l.id}`} />)}
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Act label="Zoom out" onPress={() => go(level - 1)} disabled={level === 0} /></View>
        <View style={{ flex: 1 }}><Act kind="primary" icon="plus" label="Zoom in" onPress={() => go(level + 1)} disabled={level === levels.length - 1} testID="zoom-in" /></View>
      </View>
      <Stage label={`${here.name}, scale bar ${here.scale}. ${here.says}`}>
        <Draw w={W} h={H}>
          <Glows />
          {levels.map((l, i) => {
            const p = placed(i, at);
            if (!p) return null;
            return (
              <G key={l.id} transform={p.transform} opacity={p.opacity}>
                {drawings[i]}
              </G>
            );
          })}
          {!anim.moving && here.parts.map((p, n) => (
            <G key={p.name} transform={`translate(${p.x} ${p.y})`} onPress={() => setChosen(n)}>
              {/* A ring wider than the pin, so a finger finds it. */}
              <Circle r={30} fill="transparent" />
              <Circle r={18} fill={n === chosen ? ps.accent : ps.halo} stroke={n === chosen ? ps.accent : ps.ink} strokeWidth={1.8} />
              <SvgText y={7} fontSize={20} fontWeight="700" textAnchor="middle" fill={n === chosen ? ps.onAccent : ps.ink}>{String(n + 1)}</SvgText>
            </G>
          ))}
          <G transform={`translate(${W - 24 - here.bar} ${H - 22})`}>
            <Line x1={0} x2={here.bar} y1={0} y2={0} stroke={ps.ink} strokeWidth={3} />
            <SvgText x={here.bar / 2} y={-9} fontSize={20} fontWeight="600" textAnchor="middle" fill={ps.ink}>{here.scale}</SvgText>
          </G>
        </Draw>
      </Stage>
      <Panel>
        <Text style={st.micro}>{`${here.name.toUpperCase()} · PART ${chosen + 1} OF ${here.parts.length}`}</Text>
        <Text style={st.title} accessibilityLiveRegion="polite">{part?.name}</Text>
        <Text style={st.note}>{part?.note}</Text>
      </Panel>
      <View style={st.parts} accessibilityLabel={`Parts of the ${here.name.toLowerCase()}`}>
        {here.parts.map((p, n) => (
          <Pressable key={p.name} onPress={() => setChosen(n)} accessibilityRole="button" accessibilityState={{ selected: n === chosen }}
            style={[st.part, n === chosen && st.partOn]}>
            <View style={[st.partN, n === chosen && { backgroundColor: ps.accent }]}>
              <Text style={[st.partNText, n === chosen && { color: ps.onAccent }]}>{n + 1}</Text>
            </View>
            <Text style={[st.partName, n === chosen && { color: strongInk(colors) }]}>{p.name}</Text>
          </Pressable>
        ))}
      </View>
      <Notes><P>{notes[level]}</P></Notes>
    </View>
  );
}

// What each scale teaches, under the drawing.
const notes = [
  'A leaf is an organ built for photosynthesis. Light falls on a broad, thin blade held out on its stalk; water arrives up the xylem in the veins; carbon(IV) oxide comes in from the air through pores on the underside. Zoom in to see where the light goes.',
  'The light passes through the clear cuticle and epidermis into the palisade layer, where the chloroplasts are crowded. Carbon(IV) oxide diffuses in through the stomata, through the air spaces and into the cells; oxygen diffuses out the same way. This is why a leaf section is a favourite drawing in WAEC and NECO papers: every layer has a job in photosynthesis.',
  'A palisade cell is a plant cell like any other, but crowded with chloroplasts held close to its walls by the large vacuole. Look for them along the sides of the cell, where the light and the gases reach them first.',
  'Inside the chloroplast, two places, two stages. On the thylakoid membranes of the grana, chlorophyll absorbs the light and the light-dependent stage turns it into ATP and NADPH, splitting water and giving off oxygen. In the stroma around them, the Calvin cycle uses that ATP and NADPH to fix carbon(IV) oxide into sugar. The next stops take each in turn.',
];

function Glows() {
  return (
    <Defs>
      <RadialGradient id="ps-sun-glow">
        <Stop offset="0%" stopColor="#fff6c8" stopOpacity={0.95} />
        <Stop offset="60%" stopColor="#ffd75e" stopOpacity={0.35} />
        <Stop offset="100%" stopColor="#ffd75e" stopOpacity={0} />
      </RadialGradient>
      <LinearGradient id="ps-leaf-shade" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0%" stopColor={ps.leafLight} />
        <Stop offset="100%" stopColor={ps.leafDeep} />
      </LinearGradient>
    </Defs>
  );
}

// The website's drawing classes, as props.
const leaf = { fill: ps.leaf, stroke: ps.leafDeep, strokeWidth: 2, strokeLinejoin: "round" as const };
const vein = { fill: "none", stroke: ps.vein, strokeWidth: 1.6, strokeLinecap: "round" as const, opacity: 0.9 };
const veinMid = { ...vein, strokeWidth: 3 };
const stem = { fill: "none", stroke: ps.leafDeep, strokeWidth: 7, strokeLinecap: "round" as const };
const ray = { stroke: ps.ray, strokeWidth: 2.4, strokeLinecap: "round" as const, strokeDasharray: "7 6", opacity: 0.85 };
const focus = { fill: "none", stroke: ps.accent, strokeWidth: 2.5, strokeDasharray: "6 4" };
const cellwall = { fill: mix(ps.cyto, ps.stage, 0.15), stroke: ps.wall, strokeWidth: 2 };
const sunDisc = { fill: ps.sun, stroke: ps.sunInk, strokeWidth: 1.5 };

/** A chloroplast as seen in a cell: a green lens with grana as dark marks. */
function Chloroplast({ x, y, r = 0, size = 1 }: { x: number; y: number; r?: number; size?: number }) {
  return (
    <G transform={`translate(${x} ${y}) rotate(${r}) scale(${size})`}>
      <Ellipse rx={13} ry={7} fill={ps.chloro} stroke={ps.chloroDeep} strokeWidth={1} />
      {[-7, -2, 3, 8].map((dx) => <Line key={dx} x1={dx} x2={dx} y1={-3} y2={3} stroke={ps.chloroDeep} strokeWidth={1.6} strokeLinecap="round" />)}
    </G>
  );
}

/** A ray of light falling with its head, as the website's marker draws it. */
function Ray({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  return (
    <G>
      <Line x1={x1} y1={y1} x2={x2} y2={y2} {...ray} />
      <Path d={head(x1, y1, x2, y2, 8)} fill={ps.ray} />
    </G>
  );
}

// Drawing 1: a leaf in the sun.
function LeafDrawing() {
  const veins = [[0.25, 1], [0.4, -1], [0.5, 1], [0.62, -1], [0.72, 1], [0.82, -1]] as const;
  // Points along the midrib (a quadratic from the base to the tip).
  const mid = (t: number) => ({ x: (1 - t) ** 2 * 232 + 2 * (1 - t) * t * 400 + t * t * 566, y: (1 - t) ** 2 * 292 + 2 * (1 - t) * t * 222 + t * t * 112 });
  return (
    <G>
      <Circle cx={96} cy={96} r={70} fill="url(#ps-sun-glow)" />
      <Circle cx={96} cy={96} r={30} {...sunDisc} />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (14 + i * 9) * (Math.PI / 180);
        return <Line key={i} x1={96 + 44 * Math.cos(a)} y1={96 + 44 * Math.sin(a)} x2={96 + 300 * Math.cos(a)} y2={96 + 300 * Math.sin(a)} {...ray} />;
      })}
      <Path d="M 150 400 C 160 360 175 330 200 312" {...stem} />
      <Path d="M 200 312 L 232 292" {...stem} strokeWidth={4} />
      <Path d="M 232 292 C 268 168 420 108 566 112 C 520 198 408 300 232 292 Z" {...leaf} fill="url(#ps-leaf-shade)" />
      <Path d="M 232 292 Q 400 222 566 112" {...veinMid} />
      {veins.map(([t, side], i) => {
        const p = mid(t);
        const len = 70 - t * 40;
        return <Path key={i} d={`M ${p.x} ${p.y} q ${side * 8 + 18} ${-side * 22 - 6} ${len * 0.9} ${-side * (len * 0.55)}`} {...vein} />;
      })}
      <Rect x={396} y={168} width={64} height={34} rx={4} {...focus} transform="rotate(-22 428 185)" />
    </G>
  );
}

// Drawing 2: a section through the leaf.
function SectionDrawing() {
  const xs = Array.from({ length: 15 }, (_, i) => 46 + i * 37.5);
  const spongy = [
    [70, 228, 26, 18], [120, 262, 22, 20], [92, 304, 26, 14], [170, 226, 24, 16], [160, 282, 18, 14], [240, 228, 24, 18],
    [404, 230, 26, 20], [460, 270, 24, 18], [520, 228, 28, 18], [570, 276, 22, 18], [500, 302, 24, 12], [420, 300, 20, 12],
    [250, 302, 16, 10], [300, 300, 14, 10],
  ] as const;
  const epi = { fill: mix(ps.halo, ps.sap, 0.15), stroke: ps.ink, strokeWidth: 1, opacity: 0.9 };
  return (
    <G>
      {[0, 1, 2, 3].map((i) => <Ray key={i} x1={130 + i * 120} y1={8} x2={110 + i * 120} y2={46} />)}
      <Rect x={40} y={56} width={560} height={6} fill={ps.cuticle} />
      {xs.map((x) => <Rect key={`u${x}`} x={x - 18} y={62} width={37} height={28} rx={3} {...epi} />)}
      {xs.map((x, i) => (
        <G key={`p${x}`}>
          <Rect x={x - 16} y={92} width={33} height={104} rx={9} {...cellwall} />
          {[104, 122, 140, 158, 176].map((y, j) => <Chloroplast key={y} x={x + (j % 2 ? 9 : -9)} y={y + (i % 2) * 4} r={90} size={0.62} />)}
        </G>
      ))}
      <Rect x={40} y={198} width={560} height={120} fill={ps.air} opacity={0.55} />
      {spongy.map(([x, y, rx, ry], i) => (
        <G key={i}>
          <Ellipse cx={x} cy={y} rx={rx} ry={ry} {...cellwall} />
          <Chloroplast x={x - rx * 0.45} y={y} r={70} size={0.55} />
          <Chloroplast x={x + rx * 0.45} y={y + 2} r={110} size={0.55} />
        </G>
      ))}
      <Circle cx={330} cy={255} r={40} fill={mix(ps.cyto, ps.stage, 0.2)} stroke={ps.wall} strokeWidth={2.2} />
      {[[316, 240], [334, 236], [350, 246], [322, 256]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={7} fill={ps.halo} stroke={ps.xylem} strokeWidth={2.6} />)}
      {[[318, 276], [332, 280], [346, 272]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={4.5} fill={ps.phloem} stroke={ps.ink} strokeWidth={0.8} />)}
      {xs.map((x) => (x > 180 && x < 220 ? null : <Rect key={`l${x}`} x={x - 18} y={320} width={37} height={24} rx={3} {...epi} />))}
      <Path d="M 184 322 q 12 -4 14 10 q -2 14 -14 10 z" fill={ps.leafLight} stroke={ps.leafDeep} strokeWidth={1.4} />
      <Path d="M 216 322 q -12 -4 -14 10 q 2 14 14 10 z" fill={ps.leafLight} stroke={ps.leafDeep} strokeWidth={1.4} />
      <Rect x={40} y={344} width={560} height={5} fill={ps.cuticle} />
      <Line x1={200} y1={392} x2={200} y2={352} stroke={ps.co2} strokeWidth={2} />
      <Path d={head(200, 392, 200, 352)} fill={ps.co2} />
      <SvgText x={208} y={384} fontSize={20} fontWeight="600" fill={ps.inkMuted}>CO₂ in</SvgText>
      <Line x1={238} y1={352} x2={262} y2={388} stroke={ps.o2} strokeWidth={2} />
      <Path d={head(238, 352, 262, 388)} fill={ps.o2} />
      <SvgText x={268} y={392} fontSize={20} fontWeight="600" fill={ps.inkMuted}>O₂, H₂O out</SvgText>
      <Rect x={409} y={88} width={37} height={112} rx={10} {...focus} />
    </G>
  );
}

// Drawing 3: one palisade cell.
function CellDrawing() {
  const plastids: [number, number, number][] = [
    [262, 60, 0], [292, 52, 0], [322, 52, 0], [352, 52, 0], [380, 62, 0],
    [394, 92, 90], [394, 123, 90], [394, 154, 90], [394, 185, 90], [394, 216, 90], [394, 247, 90], [394, 278, 90], [394, 309, 90],
    [262, 120, 90], [262, 150, 90], [262, 300, 90], [262, 330, 90], [290, 350, 0], [322, 352, 0], [354, 350, 0],
  ];
  return (
    <G>
      {[0, 1, 2].map((i) => <Ray key={i} x1={250 + i * 60} y1={0} x2={240 + i * 60} y2={24} />)}
      {/* Neighbours, cut off at the sides. */}
      <Rect x={90} y={30} width={140} height={340} rx={34} {...cellwall} opacity={0.5} />
      <Rect x={430} y={30} width={140} height={340} rx={34} {...cellwall} opacity={0.5} />
      {[60, 110, 160, 210, 260, 310].map((y) => <Chloroplast key={`a${y}`} x={216} y={y} r={90} />)}
      {[60, 110, 160, 210, 260, 310].map((y) => <Chloroplast key={`b${y}`} x={444} y={y + 20} r={90} />)}
      <Rect x={244} y={28} width={168} height={344} rx={36} fill="none" stroke={ps.wall} strokeWidth={7} />
      <Rect x={250} y={34} width={156} height={332} rx={31} fill={ps.cyto} stroke={ps.leafDeep} strokeWidth={1} />
      <Rect x={276} y={72} width={104} height={262} rx={22} fill={ps.sap} stroke={ps.inkMuted} strokeWidth={1} strokeDasharray="3 3" />
      <Ellipse cx={271} cy={225} rx={15} ry={34} fill={ps.nucleus} stroke={ps.ink} strokeWidth={1.2} />
      <Circle cx={271} cy={215} r={5} fill={mix(ps.nucleus, "#000000", 0.5)} />
      {plastids.map(([x, y, r]) => <Chloroplast key={`${x},${y}`} x={x} y={y} r={r} />)}
      <Circle cx={394} cy={123} r={19} {...focus} />
    </G>
  );
}

// Drawing 4: a chloroplast. The grana as stacks of discs, joined by lamellae.
function ChloroplastDrawing() {
  const grana: [number, number, number][] = [[150, 190, 6], [222, 128, 7], [262, 250, 6], [335, 168, 8], [420, 232, 7], [480, 150, 6], [520, 230, 5]];
  const stack = (x: number, y: number, n: number) => Array.from({ length: n }, (_, i) => (
    <Rect key={i} x={x - 26} y={y - (n * 9) / 2 + i * 9} width={52} height={7.5} rx={3.75} fill={ps.thylakoid} stroke={ps.chloroDeep} strokeWidth={1} />
  ));
  return (
    <G>
      <Ellipse cx={320} cy={200} rx={268} ry={156} fill={ps.envelope} stroke={ps.leafDeep} strokeWidth={2.5} />
      <Ellipse cx={320} cy={200} rx={258} ry={146} fill={ps.stroma} stroke={ps.leafDeep} strokeWidth={1.5} />
      {[[150, 190, 222, 128], [222, 128, 335, 168], [150, 190, 262, 250], [262, 250, 335, 168], [335, 168, 420, 232], [335, 168, 480, 150], [420, 232, 520, 230], [480, 150, 520, 230]].map(([a, b, c, d], i) => (
        <Path key={i} d={`M ${a} ${b} C ${(a! + c!) / 2} ${b}, ${(a! + c!) / 2} ${d}, ${c} ${d}`} fill="none" stroke={ps.thylakoid} strokeWidth={4} strokeLinecap="round" opacity={0.8} />
      ))}
      {grana.map(([x, y, n]) => <G key={`${x},${y}`}>{stack(x, y, n)}</G>)}
      <Ellipse cx={395} cy={304} rx={30} ry={15} fill={ps.starch} stroke={ps.inkMuted} strokeWidth={1.2} />
      <Ellipse cx={168} cy={276} rx={20} ry={11} fill={ps.starch} stroke={ps.inkMuted} strokeWidth={1.2} />
      {[[440, 300], [470, 112], [200, 300], [290, 98], [560, 180]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={3} fill={ps.chloroDeep} opacity={0.6} />)}
      <Path d="M 24 52 l 14 10 l -8 6 l 14 10 l -8 6 l 18 12" fill="none" stroke={ps.ray} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <SvgText x={320} y={26} fontSize={20} fontWeight="600" fill={ps.inkMuted} textAnchor="middle">Light stage: thylakoids · Calvin cycle: stroma</SvgText>
    </G>
  );
}

const drawings = [<LeafDrawing key="leaf" />, <SectionDrawing key="section" />, <CellDrawing key="cell" />, <ChloroplastDrawing key="chloroplast" />];

const useSt = makeStyles((colors) => ({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  micro: { color: colors.subtle, fontSize: 12, fontWeight: "800", letterSpacing: 0.6 },
  title: { color: colors.text, fontSize: 17, fontWeight: "800" },
  note: { color: colors.text, fontSize: 15, lineHeight: 22 },
  parts: { gap: 6 },
  part: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card, minHeight: 44 },
  partOn: { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft },
  partN: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.well, alignItems: "center", justifyContent: "center" },
  partNText: { color: colors.text, fontWeight: "800", fontSize: 13 },
  partName: { color: colors.text, fontSize: 15, fontWeight: "600", flex: 1 },
}));
