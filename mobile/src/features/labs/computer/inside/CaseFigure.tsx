// The system unit with its side panel off, and its back panel, drawn with
// react-native-svg: a native port of web/src/complabs/inside/CaseFigure.tsx
// and PortsFigure.tsx (the same drawing in the same 480-unit box; keep the
// two in step). The website colours by CSS classes; here each is a set of
// props (palette.ts). A place or part is tapped through a transparent
// rectangle over it, made a little larger than the drawn part where the
// part is thin (a RAM stick, a cable) so a finger can hit it.
import type { ReactNode } from "react";
import { View } from "react-native";
import Svg, { Circle, G, Path, Rect, Text as SvgText } from "react-native-svg";

import { useColors, useScheme } from "@/lib/theme";
import { clFor, svgFont, useCl, type LabColours } from "../palette";
import { onBoard, ports, slotName, type Fitted, type InsideId, type PartId, type Plugged, type PortId, type SlotId } from "./assembly";

// Where each part's art is drawn (its top-left corner) once fitted.
const at: Record<PartId, readonly [number, number]> = {
  motherboard: [14, 98], cpu: [96, 124], cooler: [86, 114], ram: [193, 110], psu: [14, 14], hdd: [336, 120], "power-cable": [0, 0], "sata-cable": [0, 0],
};
// Where the heat sink rests when it is lifted off, so the processor shows.
const LIFTED: readonly [number, number] = [344, 232];

// The places a part can be offered to, as rectangles.
const slotBox: Record<SlotId, readonly [number, number, number, number]> = {
  "board-tray": [14, 98, 296, 248], "cpu-socket": [90, 118, 76, 76], "ram-slot": [182, 106, 56, 136], "expansion-slot": [44, 230, 172, 66],
  "psu-bay": [14, 14, 132, 74], "drive-bay": [336, 120, 126, 62], "power-connector": [248, 106, 44, 78], "sata-port": [236, 292, 66, 38],
};

// Where each thing is pointed at.
export const insideSpot: Record<InsideId, readonly [number, number]> = {
  motherboard: [124, 322], cpu: [128, 156], cooler: [128, 156], ram: [201, 172], psu: [80, 51], hdd: [399, 151],
  "power-cable": [222, 60], "sata-cable": [304, 236], rom: [233, 206], cmos: [288, 258], expansion: [130, 263], io: [24, 158],
};

// The paint for each kind of shape, from the scheme's drawing colours.
function paintsOf(cl: LabColours) {
  return {
  pcb: { fill: cl.pcb, stroke: cl.dark, strokeWidth: 1 },
  trace: { fill: "none", stroke: cl.trace, strokeWidth: 1.5, opacity: 0.7 },
  screw: { fill: cl.metal, stroke: cl.dark, strokeWidth: 0.8 },
  metal: { fill: cl.metal, stroke: cl.outline, strokeWidth: 1 },
  plate: { fill: cl.cage, stroke: cl.outline, strokeWidth: 1 },
  metalLine: { stroke: cl.metalLine, strokeWidth: 1.5 },
  socket: { fill: cl.label, stroke: cl.dark, strokeWidth: 1 },
  socketPins: { fill: cl.gold, opacity: 0.55 },
  slot: { fill: cl.dark },
  clip: { fill: cl.label },
  connector: { fill: cl.label, stroke: cl.dark, strokeWidth: 1 },
  chip: { fill: cl.chip },
  coin: { fill: cl.metal, stroke: cl.dark, strokeWidth: 1.2 },
  coinMark: { stroke: cl.metalLine, strokeWidth: 1.5 },
  sata: { fill: cl.cableData, stroke: cl.dark, strokeWidth: 0.8 },
  cap: { fill: cl.chip, stroke: cl.metal, strokeWidth: 1 },
  cpuBase: { fill: cl.pcb, stroke: cl.dark, strokeWidth: 1 },
  gold: { fill: cl.gold },
  cooler: { fill: cl.metal, stroke: cl.outline, strokeWidth: 1 },
  fin: { stroke: cl.metalLine, strokeWidth: 1.5 },
  fan: { fill: cl.chip, stroke: cl.outline, strokeWidth: 1 },
  blade: { fill: cl.metalLine, opacity: 0.9 },
  hub: { fill: cl.metal, stroke: cl.dark, strokeWidth: 0.8 },
  grille: { fill: "none", stroke: cl.metal, strokeWidth: 1.5 },
  ram: { fill: cl.ram, stroke: cl.dark, strokeWidth: 0.8 },
  notch: { fill: cl.pcb },
  label: { fill: cl.label },
  labelLine: { stroke: cl.metalLine, strokeWidth: 2, strokeLinecap: "round" as const },
  warning: { fill: cl.gold },
  platter: { fill: cl.label, stroke: cl.metalLine, strokeWidth: 1.5 },
  cablePower: { fill: "none", stroke: cl.cablePower, strokeWidth: 7, strokeLinecap: "round" as const },
  cableData: { fill: "none", stroke: cl.cableData, strokeWidth: 4.5, strokeLinecap: "round" as const },
  case: { fill: cl.case, stroke: cl.outline, strokeWidth: 2 },
  cage: { fill: cl.cage },
  bay: { fill: cl.bay, stroke: cl.outline, strokeWidth: 1, strokeDasharray: "4 4" },
  };
}
type Paints = ReturnType<typeof paintsOf>;

// Made once per scheme, then only picked from.
const paintSets = { light: paintsOf(clFor("light")), dark: paintsOf(clFor("dark")) };
function usePaints(): Paints {
  return paintSets[useScheme()];
}

const fan = (p: Paints, cx0: number, cy0: number, r: number) => (
  <>
    <Circle cx={cx0} cy={cy0} r={r} {...p.fan} />
    {[0, 60, 120, 180, 240, 300].map((a) => (
      <Path key={a} transform={`rotate(${a} ${cx0} ${cy0})`} d={`M${cx0} ${cy0} q${r * 0.55} ${-r * 0.25} ${r * 0.82} ${-r * 0.5} q${-r * 0.1} ${r * 0.5} ${-r * 0.82} ${r * 0.5}`} {...p.blade} />
    ))}
    <Circle cx={cx0} cy={cy0} r={r * 0.2} {...p.hub} />
  </>
);

export const partSize: Record<PartId, readonly [number, number]> = {
  motherboard: [296, 248], cpu: [64, 64], cooler: [84, 84], ram: [16, 128], psu: [132, 74], hdd: [126, 62], "power-cable": [80, 44], "sata-cable": [80, 44],
};

/** Each part, drawn with its top-left corner at 0,0. */
export function PartArt({ id }: { id: PartId }): ReactNode {
  const p = usePaints();
  const cl = useCl();
  switch (id) {
    case "motherboard":
      return (
        <>
          <Rect width="296" height="248" rx="4" {...p.pcb} />
          <Path d="M40 20 H180 M40 100 V200 M176 150 H236 M100 100 V130 H176 M236 86 V190 M60 216 H180" {...p.trace} />
          {[[6, 6], [290, 6], [6, 242], [290, 242], [150, 6], [150, 242]].map(([x, y]) => <Circle key={`${x}-${y}`} cx={x} cy={y} r="3" {...p.screw} />)}
          <Rect x="0" y="12" width="20" height="96" rx="2" {...p.metal} />
          <Path d="M0 36 H20 M0 60 H20 M0 84 H20" {...p.metalLine} />
          <Rect x="82" y="26" width="64" height="64" rx="3" {...p.socket} />
          <Rect x="90" y="34" width="48" height="48" rx="1" {...p.socketPins} />
          <Rect x="180" y="12" width="8" height="128" rx="2" {...p.slot} /><Rect x="198" y="12" width="8" height="128" rx="2" {...p.slot} />
          <Rect x="179" y="8" width="10" height="6" {...p.clip} /><Rect x="197" y="8" width="10" height="6" {...p.clip} />
          <Rect x="179" y="138" width="10" height="6" {...p.clip} /><Rect x="197" y="138" width="10" height="6" {...p.clip} />
          <Rect x="248" y="18" width="16" height="58" rx="2" {...p.connector} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <Rect key={i} x="251" y={22 + i * 6.6} width="10" height="3.6" {...p.slot} />)}
          <Rect x="232" y="98" width="30" height="20" rx="2" {...p.chip} />
          {/* White print on the chip, as on a real one: the chip is dark in both schemes. */}
          <SvgText x="247" y="112" textAnchor="middle" fontSize="7" fontWeight="700" fill="#fff">BIOS</SvgText>
          <Circle cx="248" cy="158" r="13" {...p.coin} /><Path d="M241 158 H255 M248 151 V165" {...p.coinMark} />
          {[138, 160, 182].map((y) => <Rect key={y} x="36" y={y} width="160" height="9" rx="2" {...p.slot} />)}
          <Rect x="176" y="198" width="34" height="34" rx="2" {...p.chip} />
          <Rect x="236" y="208" width="16" height="10" rx="1.5" {...p.sata} /><Rect x="258" y="208" width="16" height="10" rx="1.5" {...p.sata} />
          {[28, 40, 52, 64].map((x) => <Circle key={x} cx={x} cy="216" r="4.5" {...p.cap} />)}
        </>
      );
    case "cpu":
      return (
        <>
          <Rect width="64" height="64" rx="3" {...p.cpuBase} />
          <Rect x="8" y="8" width="48" height="48" rx="4" {...p.metal} />
          <Path d="M4 60 L12 60 L4 52 Z" {...p.gold} />
          <SvgText x="32" y="37" textAnchor="middle" fontSize="11" fontWeight="700" fill={cl.dark}>CPU</SvgText>
        </>
      );
    case "cooler":
      return (
        <>
          <Rect width="84" height="84" rx="6" {...p.cooler} />
          {[10, 20, 30, 40, 50, 60, 70].map((x) => <Path key={x} d={`M${x + 2} 4 V80`} {...p.fin} />)}
          {fan(p, 42, 42, 34)}
        </>
      );
    case "ram":
      return (
        <>
          <Rect width="16" height="128" rx="2" {...p.ram} />
          {[8, 28, 48, 72, 92, 112].map((y) => <Rect key={y} x="3" y={y} width="10" height="12" rx="1" {...p.chip} />)}
          <Rect x="0" y="62" width="4" height="5" {...p.notch} />
        </>
      );
    case "psu":
      return (
        <>
          <Rect width="132" height="74" rx="4" {...p.metal} />
          {fan(p, 38, 37, 28)}
          <Rect x="76" y="12" width="46" height="26" rx="2" {...p.label} />
          <Path d="M81 20 H117 M81 26 H110 M81 32 H114" {...p.labelLine} />
          <Path d="M92 60 V50 H100 V44 H106 V50 H114 V60 Z" {...p.warning} />
        </>
      );
    case "hdd":
      return (
        <>
          <Rect width="126" height="62" rx="4" {...p.metal} />
          <Rect x="8" y="8" width="70" height="46" rx="3" {...p.label} />
          <Path d="M14 18 H70 M14 26 H58 M14 34 H66 M14 42 H48" {...p.labelLine} />
          <Circle cx="100" cy="31" r="17" {...p.platter} /><Circle cx="100" cy="31" r="4" {...p.hub} />
        </>
      );
    case "power-cable":
      return (
        <>
          <Path d="M2 22 C20 4 34 40 52 22" {...p.cablePower} />
          <Rect x="50" y="6" width="26" height="32" rx="3" {...p.connector} />
          {[0, 1, 2, 3].map((i) => <G key={i}><Rect x="55" y={10 + i * 7} width="6" height="4" {...p.slot} /><Rect x="65" y={10 + i * 7} width="6" height="4" {...p.slot} /></G>)}
        </>
      );
    case "sata-cable":
      return (
        <>
          <Path d="M2 22 C20 40 34 4 52 22" {...p.cableData} />
          <Path d="M50 12 H76 V32 H58 V26 H50 Z" {...p.chip} />
          <Rect x="60" y="16" width="12" height="4" {...p.gold} />
        </>
      );
  }
}

/** A part's picture on its own, for the tray. RAM is laid on its side. */
export function PartThumb({ id, size = 44 }: { id: PartId; size?: number }) {
  const [w, h] = partSize[id];
  const tall = id === "ram";
  return (
    <Svg width={size} height={size} viewBox={tall ? `-4 -50 ${h + 8} ${w + 100}` : `-4 -4 ${w + 8} ${h + 8}`} accessible={false}>
      <G transform={tall ? `translate(0 ${w}) rotate(-90)` : undefined}><PartArt id={id} /></G>
    </Svg>
  );
}

type Tone = "armed" | "chosen" | "right" | "wrong" | undefined;
// The tints are the scheme's own colour with an alpha (#rrggbbaa): in light
// they are the same as the old rgba(31,107,79,0.06) and the rest.
const hotLook = (cl: LabColours, tone: Tone) => {
  switch (tone) {
    case "armed": return { fill: `${cl.primary}0f`, stroke: cl.primary, strokeWidth: 2.5, strokeDasharray: "6 4" };
    case "chosen": return { fill: `${cl.primary}24`, stroke: cl.primary, strokeWidth: 2.5 };
    case "right": return { fill: `${cl.ok}38`, stroke: cl.ok, strokeWidth: 4 };
    case "wrong": return { fill: `${cl.danger}38`, stroke: cl.danger, strokeWidth: 4 };
    // All but clear in both schemes: only there to take a touch.
    default: return { fill: "rgba(0,0,0,0.001)", stroke: "transparent", strokeWidth: 2.5 };
  }
};

/** A tappable place on a drawing. The fill is all but clear, not "none":
 * a shape with no fill takes no touches. */
export function Hot({ id, box: [x, y, w, h], onPick, tone, round, label }: {
  id: string; box: readonly [number, number, number, number]; onPick: (id: string) => void; tone?: Tone; round?: boolean; label: string;
}) {
  const cl = useCl();
  return <Rect x={x} y={y} width={w} height={h} rx={round ? Math.min(w, h) / 2 : 5} {...hotLook(cl, tone)} onPress={() => onPick(id)} accessibilityLabel={label} testID={`hot-${id}`} />;
}

export function Pin({ at: [x, y], n, on }: { at: readonly [number, number]; n: number; on?: boolean }) {
  const cl = useCl();
  const c = useColors();
  return (
    <G pointerEvents="none">
      <Circle cx={x} cy={y} r="12" fill={on ? cl.primary : cl.surface} stroke={on ? cl.primary : cl.text} strokeWidth={1.5} />
      <SvgText x={x} y={y + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill={on ? c.primaryFg : cl.text}>{String(n)}</SvgText>
    </G>
  );
}

const spotBox = (id: InsideId, lifted: boolean): readonly [number, number, number, number] => {
  switch (id) {
    case "motherboard": return [14, 98, 296, 248];
    case "cpu": return [96, 124, 64, 64];
    case "cooler": return lifted ? [LIFTED[0], LIFTED[1], 84, 84] : [86, 114, 84, 84];
    case "ram": return [183, 108, 36, 132];
    case "psu": return [14, 14, 132, 74];
    case "hdd": return [336, 120, 126, 62];
    case "power-cable": return [150, 40, 122, 36];
    case "sata-cable": return [284, 184, 42, 104];
    case "rom": return [242, 190, 38, 30];
    case "cmos": return [245, 239, 34, 34];
    case "expansion": return [48, 232, 164, 62];
    case "io": return [10, 108, 30, 100];
  }
};

export interface CaseFigureProps {
  fitted: Fitted;
  /** The heat sink lifted off and set down beside the drive bays, so the processor can be seen. */
  lifted?: boolean;
  label: string;
  /** Assembling: the places a part can be offered to. */
  slots?: { onPick: (slot: SlotId) => void; armed: boolean; numbered: boolean };
  /** Exploring or answering: the things that can be pointed at. */
  spots?: { ids: readonly InsideId[]; onPick: (id: InsideId) => void; chosen?: InsideId; names?: Partial<Record<InsideId, string>>; numbered: boolean; marked?: Partial<Record<InsideId, "right" | "wrong">> };
  power?: "off" | "on";
}

export function CaseFigure({ fitted, lifted = false, label, slots, spots, power }: CaseFigureProps) {
  const p = usePaints();
  const cl = useCl();
  const has = (id: PartId) => fitted.has(id);
  const place = (id: PartId, where: readonly [number, number] = at[id]) => <G transform={`translate(${where[0]} ${where[1]})`}><PartArt id={id} /></G>;
  const spotAt = (id: InsideId): readonly [number, number] => (id === "cooler" && lifted ? [LIFTED[0] + 42, LIFTED[1] + 42] : insideSpot[id]);
  // The motherboard is behind everything on it: its target is drawn first, so the others are on top of it.
  const order = spots ? [...spots.ids].sort((a, b) => Number(b === "motherboard") - Number(a === "motherboard")) : [];
  const slotIds = (Object.keys(slotBox) as SlotId[]).filter((s) => !onBoard.includes(s) || has("motherboard"));
  return (
    <View style={{ width: "100%", aspectRatio: 480 / 360 }} accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox="0 0 480 360" fontFamily={svgFont}>
        <Rect x="4" y="4" width="472" height="352" rx="12" {...p.case} />
        <Rect x="326" y="10" width="140" height="340" rx="6" {...p.cage} />
        <Rect x="336" y="18" width="126" height="40" rx="3" {...p.bay} /><Rect x="336" y="66" width="126" height="40" rx="3" {...p.bay} />
        <Rect x="336" y="120" width="126" height="62" rx="3" {...p.bay} />
        <Rect x="14" y="14" width="132" height="74" rx="4" {...p.bay} />
        <Rect x="14" y="98" width="296" height="248" rx="4" {...p.bay} />
        <Circle cx="448" cy="326" r="9" fill={power === "on" ? cl.ok : cl.metal} stroke={cl.outline} strokeWidth={1.2} />
        <Path d="M448 320 V326 M444 322.5 A5.5 5.5 0 1 0 452 322.5" fill="none" stroke={cl.dark} strokeWidth={1.6} strokeLinecap="round" />
        {has("motherboard") && place("motherboard")}
        {has("psu") && place("psu")}
        {has("hdd") && place("hdd")}
        {has("cpu") && place("cpu")}
        {has("ram") && place("ram")}
        {has("cooler") && place("cooler", lifted ? LIFTED : at.cooler)}
        {has("power-cable") && <Path d="M146 58 C216 58 270 62 270 116" {...p.cablePower} />}
        {has("sata-cable") && <Path d="M336 160 C296 172 318 300 272 311" {...p.cableData} />}
        {slots && slotIds.map((s, i) => (
          <G key={s}>
            <Hot id={s} box={slotBox[s]} label={slotName[s]} onPick={(id) => slots.onPick(id as SlotId)} tone={slots.armed ? "armed" : undefined} />
            {slots.numbered ? <Pin at={[slotBox[s][0] + slotBox[s][2] / 2, slotBox[s][1] + (s === "board-tray" ? 226 : slotBox[s][3] / 2)]} n={i + 1} /> : null}
          </G>
        ))}
        {spots && order.map((id) => (
          <Hot key={id} id={id} box={spotBox(id, lifted)} label={spots.names?.[id] ?? `Spot ${spots.ids.indexOf(id) + 1}`} onPick={(x) => spots.onPick(x as InsideId)}
            tone={spots.marked?.[id] ?? (spots.chosen === id ? "chosen" : undefined)} />
        ))}
        {/* The processor's number shows only when the heat sink is off it. */}
        {spots?.numbered && spots.ids.map((id, i) => (id === "cpu" && !lifted && has("cooler") ? null : <Pin key={id} at={spotAt(id)} n={i + 1} on={spots.chosen === id} />))}
      </Svg>
    </View>
  );
}

// ------------------------------------------------------------ the back panel

// Each port's place. USB has four sockets; the rest have one.
const usb: readonly (readonly [number, number, number, number])[] = [[336, 30, 38, 15], [336, 53, 38, 15], [336, 92, 38, 15], [336, 115, 38, 15]];
const box: Record<Exclude<PortId, "usb">, readonly [number, number, number, number]> = {
  power: [36, 142, 64, 46], "ps2-keyboard": [190, 30, 32, 32], "ps2-mouse": [190, 78, 32, 32], vga: [238, 30, 82, 34], hdmi: [246, 84, 62, 24],
  ethernet: [392, 30, 46, 38], "audio-out": [252, 148, 30, 30], mic: [212, 148, 30, 30], "line-in": [292, 148, 30, 30],
};
const pinAt: Record<PortId, readonly [number, number]> = {
  power: [68, 128], "ps2-keyboard": [180, 46], "ps2-mouse": [180, 94], vga: [279, 20], hdmi: [322, 96], usb: [356, 80], ethernet: [415, 18],
  "audio-out": [267, 192], mic: [227, 192], "line-in": [307, 192],
};

export function PortsFigure({ label, plugged = {}, onPick, armed, named, numbered, chosen, marked }: {
  label: string; plugged?: Plugged; onPick: (port: PortId) => void; armed?: boolean; named: boolean; numbered?: boolean; chosen?: PortId;
  marked?: Partial<Record<PortId, "right" | "wrong">>;
}) {
  const p = usePaints();
  const cl = useCl();
  const inUsb = Object.values(plugged).filter((x) => x === "usb").length;
  const used = (id: PortId) => Object.values(plugged).includes(id);
  const name = (id: PortId, n: number) => (named ? (ports.find((x) => x.id === id) as { name: string }).name : `Port ${n}`);
  const tone = (id: PortId): Tone => marked?.[id] ?? (chosen === id ? "chosen" : armed ? "armed" : undefined);
  const plugAt = ([x, y, w, h]: readonly [number, number, number, number], key: string) => (
    <G key={key} pointerEvents="none">
      <Rect x={x + w / 2 - Math.min(w, 26) / 2} y={y + h / 2 - 6} width={Math.min(w, 26)} height="12" rx="3" fill={cl.outline} stroke={cl.dark} strokeWidth={1} />
      <Path d={`M${x + w / 2} ${y + h / 2 + 6} V214`} fill="none" stroke={cl.outline} strokeWidth={5} strokeLinecap="round" />
    </G>
  );
  const order = ports.map((x) => x.id);
  const ring = (fill: string) => ({ fill, stroke: cl.dark, strokeWidth: 1 });
  return (
    <View style={{ width: "100%", aspectRatio: 480 / 220 }} accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox="0 0 480 220" fontFamily={svgFont}>
        <Rect x="4" y="4" width="472" height="212" rx="10" {...p.case} />
        <Rect x="14" y="14" width="140" height="192" rx="5" {...p.metal} />
        <Circle cx="84" cy="74" r="48" {...p.fan} />
        {[14, 26, 38].map((r) => <Circle key={r} cx="84" cy="74" r={r} {...p.grille} />)}
        <Path d="M36 74 H132 M84 26 V122" {...p.grille} />
        <Rect x="36" y="142" width="64" height="46" rx="5" {...p.socket} />
        <Rect x="64" y="150" width="8" height="12" {...p.slot} /><Rect x="48" y="168" width="8" height="12" {...p.slot} /><Rect x="80" y="168" width="8" height="12" {...p.slot} />
        <Rect x="112" y="150" width="26" height="30" rx="3" {...p.chip} />{/* White print on the dark chip, in both schemes. */}<SvgText x="125" y="169" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">I O</SvgText>
        <Rect x="170" y="14" width="296" height="192" rx="5" {...p.plate} />
        <Circle cx="206" cy="46" r="15" {...ring(cl.purple)} /><Circle cx="206" cy="46" r="8" {...p.slot} />
        <Circle cx="206" cy="94" r="15" {...ring(cl.green)} /><Circle cx="206" cy="94" r="8" {...p.slot} />
        <Path d="M240 32 H318 L310 62 H248 Z" {...ring(cl.blue)} />
        {[0, 1, 2].map((row) => [0, 1, 2, 3, 4].map((i) => <Circle key={`${row}-${i}`} cx={257 + i * 11 + (row === 1 ? 5.5 : 0)} cy={40 + row * 7} r="2" {...p.slot} />))}
        <Circle cx="232" cy="47" r="3.5" {...p.screw} /><Circle cx="326" cy="47" r="3.5" {...p.screw} />
        <Path d="M248 86 H306 V98 L300 106 H254 L248 98 Z" {...p.socket} /><Rect x="256" y="93" width="42" height="4" {...p.gold} />
        {usb.map(([x, y, w, h], i) => <G key={i}><Rect x={x} y={y} width={w} height={h} rx="2" {...p.socket} /><Rect x={x + 4} y={y + 8} width={w - 8} height="4" fill={cl.blue} /></G>)}
        <Rect x="392" y="30" width="46" height="38" rx="3" {...p.socket} /><Path d="M400 62 V44 H408 V38 H422 V44 H430 V62 Z" {...p.slot} />
        <Circle cx="227" cy="163" r="11" {...ring(cl.pink)} /><Circle cx="227" cy="163" r="4.5" {...p.slot} />
        <Circle cx="267" cy="163" r="11" {...ring(cl.green)} /><Circle cx="267" cy="163" r="4.5" {...p.slot} />
        <Circle cx="307" cy="163" r="11" {...ring(cl.blue)} /><Circle cx="307" cy="163" r="4.5" {...p.slot} />
        {usb.slice(0, inUsb).map((b, i) => plugAt(b, `usb-${i}`))}
        {(Object.keys(box) as Exclude<PortId, "usb">[]).filter(used).map((id) => plugAt(box[id], id))}
        {order.map((id, n) => (id === "usb"
          ? usb.map((b, i) => <Hot key={`usb-${i}`} id="usb" box={b} label={named ? `USB port ${i + 1}` : `Port ${n + 1}`} onPick={() => onPick("usb")} tone={tone("usb")} />)
          : <Hot key={id} id={id} round={id.startsWith("ps2") || id === "audio-out" || id === "mic" || id === "line-in"} box={box[id]} label={name(id, n + 1)} onPick={() => onPick(id)} tone={tone(id)} />))}
        {numbered ? order.map((id, n) => <Pin key={id} at={pinAt[id]} n={n + 1} on={chosen === id} />) : null}
      </Svg>
    </View>
  );
}
