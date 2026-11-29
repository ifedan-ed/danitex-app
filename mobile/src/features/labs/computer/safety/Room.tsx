// The computer room on a phone (web/src/complabs/safety/Room.tsx): the plan
// from above with the power's path under it, and the settings.
import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { useColors } from "@/lib/theme";
import { clFor, svgFont } from "../palette";
import { ChoiceRow, FaultList, Group, sf, SwitchRow } from "./controls";
import { coolingLabel, extinguisherLabel, powerLabel, roomFaults, type Room, type RoomRuleId } from "./room";

// The scene is drawn on its own light wall and floor (the website's light
// --sf-* colours), so it keeps the light drawing set in either scheme and
// reads the same on a dark page; only its frame follows the scheme.
const cl = clFor("light");
const desks = [[110, 92], [265, 92], [420, 92], [110, 192], [265, 192], [420, 192]] as const;
const markAt: Record<RoomRuleId, [number, number]> = {
  power: [320, 352], sockets: [578, 168], cooling: [70, 150], covers: [320, 100], food: [140, 110], fire: [496, 268], cables: [380, 250], glare: [320, 22],
};
const bandOf = { co2: cl.dark, water: "#c62828", foam: "#efe3c2", none: "none" } as const;
const box = { fill: cl.surface, stroke: cl.muted, strokeWidth: 1.5 };
const boxOn = { fill: "#e9f2ee", stroke: cl.primary, strokeWidth: 1.5 };
const dashed = { fill: "none", stroke: cl.muted, strokeWidth: 1.5, strokeDasharray: "4 3" };

export function RoomFigure({ r, aided }: { r: Room; aided: boolean }) {
  const frame = useColors().borderStrong;
  const faults = aided ? roomFaults(r) : [];
  const open = r.cooling === "fan-open";
  const stab = r.power === "stabiliser" || r.power === "stabiliser-ups";
  const ups = r.power === "ups" || r.power === "stabiliser-ups";
  const label = `The computer room from above. Power: ${powerLabel[r.power]}.${faults.length ? ` ${faults.length} thing${faults.length === 1 ? "" : "s"} wrong.` : ""}`;
  const strong = { fontFamily: svgFont, fontSize: 13, fontWeight: "700" as const, fill: cl.text };
  const weak = { fontFamily: svgFont, fontSize: 12, fontWeight: "600" as const, fill: cl.muted };
  return (
    <View style={{ borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: frame }} accessible accessibilityRole="image" accessibilityLabel={label} testID="room-figure">
      <Svg width="100%" style={{ aspectRatio: 640 / 400 }} viewBox="0 0 640 400">
        <Rect width="640" height="400" fill={sf.wall} />
        <Rect x="20" y="20" width="600" height="280" fill={sf.floor} stroke={cl.muted} strokeWidth="6" />
        {[120, 280, 440].map((x) => (
          <G key={x}>
            <Rect x={x} y="14" width="80" height="12" fill={sf.glass} stroke={sf.frame} strokeWidth="3" />
            {open ? <Line x1={x} y1="26" x2={x + 30} y2="54" stroke={sf.frame} strokeWidth="3" /> : null}
            {r.blinds ? [8, 24, 40, 56, 72].map((d) => <Line key={d} x1={x + d} y1="14" x2={x + d} y2="26" stroke={sf.frame} strokeWidth="3" />) : null}
            {!r.blinds ? <Polygon points={`${x},26 ${x + 80},26 ${x + 110},86 ${x + 30},86`} fill={sf.sun} opacity={0.45} /> : null}
            {open ? [0, 1, 2].map((i) => <Circle key={i} cx={x + 30 + i * 18} cy={40 + i * 9} r="2.5" fill={sf.woodEdge} opacity={0.6} />) : null}
          </G>
        ))}
        {r.cooling === "ac" ? <G><Rect x="22" y="118" width="14" height="64" rx="2" {...box} />{[0, 1, 2].map((i) => <Path key={i} d={`M 42 ${130 + i * 20} q 14 -6 28 0 t 28 0`} fill="none" stroke={sf.cool} strokeWidth="2" strokeLinecap="round" />)}</G> : null}
        {open ? <G transform="translate(345 152)"><Circle r="6" {...box} />{[0, 120, 240].map((a) => <Ellipse key={a} rx="22" ry="6" fill={sf.cloth} stroke={cl.outline} transform={`rotate(${a}) translate(16 0)`} />)}</G> : null}
        {desks.map(([x, y], i) => (
          <G key={i}>
            <Rect x={x} y={y} width="110" height="44" rx="3" fill={sf.wood} stroke={sf.woodEdge} strokeWidth="1.2" />
            {r.covers ? <Rect x={x + 33} y={y + 2} width="44" height="22" rx="7" fill={sf.cloth} stroke={cl.outline} />
              : <G><Rect x={x + 37} y={y + 4} width="36" height="7" rx="2" fill={cl.dark} /><Rect x={x + 35} y={y + 18} width="40" height="11" rx="2" fill={cl.metal} stroke={cl.outline} /></G>}
          </G>
        ))}
        {r.food ? <G><Circle cx="138" cy="122" r="10" fill="#f3efe6" stroke={cl.outline} /><Circle cx="138" cy="122" r="5" fill="#d9822b" /><Circle cx="448" cy="224" r="6" fill={sf.red} stroke={cl.dark} /></G> : null}
        <Rect x="608" y="112" width="10" height="18" {...box} />
        {r.chained
          ? <G><Rect x="584" y="134" width="20" height="9" {...box} /><Rect x="566" y="152" width="20" height="9" {...box} /><Rect x="548" y="170" width="20" height="9" {...box} /><Path d="M 608 122 L 600 134 M 584 140 L 580 152 M 566 158 L 562 170" fill="none" stroke={sf.red} strokeWidth="3" /></G>
          : <G>{[112, 180, 248].map((y) => <G key={y}><Rect x="608" y={y} width="10" height="18" {...box} /><Rect x="584" y={y + 22} width="20" height="9" {...box} /></G>)}</G>}
        {r.trunking
          ? <Path d="M 612 40 L 612 290 M 612 40 L 28 40 M 28 40 L 28 290 M 165 40 L 165 92 M 320 40 L 320 92 M 475 40 L 475 92 M 612 236 L 475 236" fill="none" stroke={cl.metal} strokeWidth="7" />
          : <Path d="M 560 178 C 500 250 420 260 330 248 S 180 250 165 236 M 560 178 C 520 150 500 140 475 136 M 560 178 C 470 160 380 150 320 136 M 560 178 C 400 170 220 160 165 136" fill="none" stroke={sf.red} strokeWidth="3" strokeLinecap="round" />}
        <Path d="M 520 300 A 56 56 0 0 1 576 244" {...dashed} />
        <Line x1="522" y1="300" x2="576" y2="300" stroke={sf.floor} strokeWidth="8" />
        {r.extinguisher === "none" ? <Rect x="488" y="252" width="16" height="34" rx="4" {...dashed} />
          : <G><Rect x="488" y="252" width="16" height="34" rx="5" fill="#c62828" stroke={cl.dark} /><Rect x="488" y="258" width="16" height="7" fill={bandOf[r.extinguisher]} stroke={cl.dark} strokeWidth="0.8" /></G>}
        <G transform="translate(0 322)">
          <SvgText {...strong} x="40" y="34">Mains</SvgText>
          <Line x1="92" y1="30" x2="150" y2="30" stroke={cl.muted} strokeWidth="1.5" />
          <Rect x="150" y="10" width="120" height="40" rx="6" {...(stab ? boxOn : dashed)} />
          <SvgText {...(stab ? strong : weak)} x="210" y="35" textAnchor="middle">{stab ? "Stabiliser" : "no stabiliser"}</SvgText>
          <Line x1="270" y1="30" x2="330" y2="30" stroke={cl.muted} strokeWidth="1.5" />
          <Rect x="330" y="10" width="120" height="40" rx="6" {...(ups ? boxOn : dashed)} />
          <SvgText {...(ups ? strong : weak)} x="390" y="35" textAnchor="middle">{ups ? "UPS" : "no UPS"}</SvgText>
          <Line x1="450" y1="30" x2="510" y2="30" stroke={cl.muted} strokeWidth="1.5" />
          <SvgText {...strong} x="516" y="34">Computers</SvgText>
        </G>
        {faults.map((f, i) => {
          const [x, y] = markAt[f.id];
          return (
            <G key={f.id}>
              <Circle cx={x} cy={y} r="15" fill="none" stroke={sf.red} strokeWidth="2.5" />
              <Circle cx={x + 13} cy={y - 13} r="10" fill={sf.red} />
              <SvgText fontFamily={svgFont} fontSize={12} fontWeight="700" fill="#fff" x={x + 13} y={y - 9} textAnchor="middle">{String(i + 1)}</SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
}

export function RoomBench({ r, onChange, locked, aided }: { r: Room; onChange: (next: Room) => void; locked: boolean; aided: boolean }) {
  const to = <K extends keyof Room>(k: K) => (v: Room[K]) => onChange({ ...r, [k]: v });
  return (
    <View style={{ gap: 12 }}>
      <RoomFigure r={r} aided={aided} />
      {aided ? <FaultList items={roomFaults(r).map((f) => ({ says: f.says, harm: f.why }))} /> : null}
      <Group title="Power">
        <ChoiceRow label="Power to the computers" value={r.power} options={Object.entries(powerLabel) as [Room["power"], string][]} onChange={to("power")} disabled={locked} testID="power" />
        <ChoiceRow label="Extension boards" value={r.chained ? "chained" : "one"} options={[["one", "One to each wall socket"], ["chained", "Plugged into each other"]] as const} onChange={(v) => onChange({ ...r, chained: v === "chained" })} disabled={locked} testID="boards" />
        <ChoiceRow label="Cables" value={r.trunking ? "trunking" : "floor"} options={[["floor", "Across the floor"], ["trunking", "In trunking along the walls"]] as const} onChange={(v) => onChange({ ...r, trunking: v === "trunking" })} disabled={locked} testID="cables" />
      </Group>
      <Group title="Air and light">
        <ChoiceRow label="Cooling" value={r.cooling} options={Object.entries(coolingLabel) as [Room["cooling"], string][]} onChange={to("cooling")} disabled={locked} testID="cooling" />
        <SwitchRow label="Dust covers on" value={r.covers} onChange={to("covers")} disabled={locked} testID="covers" />
        <SwitchRow label="Blinds drawn" value={r.blinds} onChange={to("blinds")} disabled={locked} testID="room-blinds" />
      </Group>
      <Group title="Safety">
        <SwitchRow label="Food and drink on the desks" value={r.food} onChange={to("food")} disabled={locked} testID="food" />
        <ChoiceRow label="Fire extinguisher" value={r.extinguisher} options={Object.entries(extinguisherLabel) as [Room["extinguisher"], string][]} onChange={to("extinguisher")} disabled={locked} testID="extinguisher" />
      </Group>
    </View>
  );
}
