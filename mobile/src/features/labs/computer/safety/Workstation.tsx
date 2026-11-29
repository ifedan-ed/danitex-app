// The workstation on a phone (web/src/complabs/safety/Workstation.tsx): the
// side view drawn from figure.ts, the same geometry the website draws, and
// the settings under it. Aided, the drawing carries the elbow's angle, the
// eye line and the faults numbered; in the mastery check it is bare.
import { Text, View } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";

import { useColors } from "@/lib/theme";
import { clFor, svgFont } from "../palette";
import { useLabText } from "../LabFrame";
import { ChoiceRow, FaultList, Group, NumberRow, sf, SwitchRow } from "./controls";
import {
  breaksLabel, footrestLabel, keyboardLabel, lightLabel, mouseLabel, ranges, screenToEye, set, windowLabel,
  type Desk, type Station,
} from "./desk";
import { figureOf, FLOOR_Y, marked, VIEW, type P } from "./figure";

// The scene is drawn on its own light wall and floor (the website's light
// --sf-* colours), so it keeps the light drawing set in either scheme and
// reads the same on a dark page; only its frame follows the scheme.
const cl = clFor("light");
const pts = (...ps: P[]) => ps.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(" ");

export function WorkstationFigure({ s, aided }: { s: Station; aided: boolean }) {
  const frame = useColors().borderStrong;
  const f = figureOf(s);
  const { desk } = s;
  const marks = aided ? marked(s) : [];
  const off = screenToEye(s);
  const glare = desk.window !== "side" && !desk.blinds;
  const win = desk.window === "behind-you" ? { x: 14, y: 70, w: 40, h: 150 } : desk.window === "behind-screen" ? { x: 590, y: 70, w: 40, h: 150 } : { x: 160, y: 30, w: 80, h: 100 };
  const label = `A person at a workstation, from the side. ${aided ? `Elbow ${f.angle}°. Top of the screen ${Math.abs(off)} cm ${off > 0 ? "above" : "below"} the eyes. ` : ""}${marks.length ? `${marks.length} thing${marks.length === 1 ? "" : "s"} wrong.` : ""}`;
  const text = { fontFamily: svgFont, fontSize: 12, fontWeight: "600" as const, fill: cl.muted };
  return (
    <View style={{ borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: frame }} accessible accessibilityRole="image" accessibilityLabel={label} testID="desk-figure">
      <Svg width="100%" style={{ aspectRatio: VIEW.w / VIEW.h }} viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}>
        <Rect x="0" y="0" width={VIEW.w} height={VIEW.h} fill={sf.wall} />
        <Rect x="0" y={FLOOR_Y} width={VIEW.w} height={VIEW.h - FLOOR_Y} fill={sf.floor} />
        <Rect x={win.x} y={win.y} width={win.w} height={win.h} rx="3" fill={sf.glass} stroke={sf.frame} strokeWidth="3" />
        {desk.window === "side" ? <Line x1={win.x + win.w / 2} y1={win.y} x2={win.x + win.w / 2} y2={win.y + win.h} stroke={sf.frame} strokeWidth="3" /> : null}
        {desk.blinds ? Array.from({ length: 9 }, (_, i) => <Line key={i} x1={win.x} x2={win.x + win.w} y1={win.y + 8 + (i * (win.h - 12)) / 8} y2={win.y + 8 + (i * (win.h - 12)) / 8} stroke={sf.frame} strokeWidth="3" />) : null}
        {glare ? <Polygon fill={sf.sun} opacity={0.45} points={desk.window === "behind-you" ? pts({ x: win.x + win.w, y: win.y }, { x: win.x + win.w, y: win.y + win.h }, f.screen.bottom, f.screen.top) : pts({ x: win.x, y: win.y }, { x: win.x, y: win.y + win.h }, f.eye, { x: f.eye.x, y: f.eye.y - 8 })} /> : null}
        <Rect x="270" y="0" width="60" height="8" rx="2" fill={cl.outline} />
        {desk.light === "bright" ? (
          <G>
            <Polygon fill={sf.sun} opacity={0.35} points={pts({ x: 560, y: f.desk.top - 70 }, { x: f.screen.top.x + 4, y: f.screen.top.y }, { x: f.screen.bottom.x + 4, y: f.screen.bottom.y })} />
            <Line x1="575" y1={f.desk.top} x2="570" y2={f.desk.top - 66} stroke={sf.chair} strokeWidth="5" strokeLinecap="round" />
            <Circle cx="563" cy={f.desk.top - 70} r="9" fill={cl.outline} />
          </G>
        ) : null}
        <G transform="translate(590 40)">
          <Circle r="17" fill={cl.surface} stroke={cl.muted} strokeWidth="2" />
          <Line x1="0" y1="0" x2="0" y2="-11" stroke={cl.text} strokeWidth="2" strokeLinecap="round" />
          <Line x1="0" y1="0" x2={desk.breaks ? 8 : 0} y2={desk.breaks ? 3 : 7} stroke={cl.text} strokeWidth="2" strokeLinecap="round" />
          <SvgText {...text} x="0" y="34" textAnchor="middle">{desk.breaks ? `${desk.breaks} min` : "no break"}</SvgText>
        </G>
        <Rect x={f.desk.x1} y={f.desk.top} width={f.desk.x2 - f.desk.x1} height="9" fill={sf.wood} stroke={sf.woodEdge} strokeWidth="1.5" />
        <Rect x={f.desk.x1 + 4} y={f.desk.top + 9} width="8" height={FLOOR_Y - f.desk.top - 9} fill={sf.wood} stroke={sf.woodEdge} strokeWidth="1.5" />
        <Rect x={f.desk.x2 - 12} y={f.desk.top + 9} width="8" height={FLOOR_Y - f.desk.top - 9} fill={sf.wood} stroke={sf.woodEdge} strokeWidth="1.5" />
        <Rect x={f.stand.x - 3} y={f.stand.top} width="6" height={Math.max(0, f.stand.bottom - f.stand.top)} fill={cl.metal} stroke={cl.outline} />
        <Rect x={f.stand.x - 20} y={f.stand.bottom - 4} width="40" height="4" rx="2" fill={cl.metal} stroke={cl.outline} />
        <Line x1={f.screen.top.x} y1={f.screen.top.y} x2={f.screen.bottom.x} y2={f.screen.bottom.y} stroke={cl.dark} strokeWidth="9" strokeLinecap="round" />
        <Line x1={f.screen.top.x - 3} y1={f.screen.top.y + 3} x2={f.screen.bottom.x - 3} y2={f.screen.bottom.y - 3} stroke="#2d5f8a" strokeWidth="3" strokeLinecap="round" />
        <Rect x={f.keyboard.x1} y={f.keyboard.y - 2} width={f.keyboard.x2 - f.keyboard.x1} height={f.desk.top - f.keyboard.y + 2} rx="2" fill={cl.metal} stroke={cl.outline} />
        {f.wristRest ? <Rect x={f.wristRest.x1} y={f.wristRest.y} width={f.wristRest.x2 - f.wristRest.x1} height={f.desk.top - f.wristRest.y} rx="3" fill={cl.outline} /> : null}
        <Line x1={(f.seat.x1 + f.seat.x2) / 2} y1={f.seat.y + 8} x2={(f.seat.x1 + f.seat.x2) / 2} y2={FLOOR_Y - 14} stroke={sf.chair} strokeWidth="5" strokeLinecap="round" />
        <Line x1={f.seat.x1 - 6} y1={FLOOR_Y - 12} x2={f.seat.x2 + 6} y2={FLOOR_Y - 12} stroke={sf.chair} strokeWidth="5" strokeLinecap="round" />
        <Circle cx={f.seat.x1 - 6} cy={FLOOR_Y - 6} r="6" fill={sf.chair} /><Circle cx={f.seat.x2 + 6} cy={FLOOR_Y - 6} r="6" fill={sf.chair} />
        <Rect x={f.seat.x1} y={f.seat.y} width={f.seat.x2 - f.seat.x1} height="10" rx="4" fill={sf.chair} />
        <Line x1={f.backrest.from.x} y1={f.backrest.from.y} x2={f.backrest.to.x} y2={f.backrest.to.y} stroke={sf.chair} strokeWidth="9" strokeLinecap="round" />
        {desk.lumbar ? <Ellipse cx={f.lumbar.x + 4} cy={f.lumbar.y} rx="6" ry="16" fill={cl.primary} /> : null}
        {f.footrest ? <Polygon fill={sf.wood} stroke={sf.woodEdge} strokeWidth="1.5" points={pts({ x: f.footrest.x1, y: FLOOR_Y }, { x: f.footrest.x1, y: f.footrest.top + 4 }, { x: f.footrest.x2, y: f.footrest.top - 4 }, { x: f.footrest.x2, y: FLOOR_Y })} /> : null}
        <Polyline points={pts(f.hip, f.knee, f.ankle)} fill="none" stroke={sf.trousers} strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" />
        <Polyline points={pts(f.ankle, f.toe)} fill="none" stroke={cl.dark} strokeWidth="9" strokeLinecap="round" />
        <Line x1={f.hip.x} y1={f.hip.y} x2={f.shoulder.x} y2={f.shoulder.y} stroke={sf.shirt} strokeWidth="26" strokeLinecap="round" />
        <Line x1={f.shoulder.x + 4} y1={f.shoulder.y} x2={f.head.x} y2={f.head.y} stroke={sf.skin} strokeWidth="9" strokeLinecap="round" />
        <Circle cx={f.head.x} cy={f.head.y} r={f.headR} fill={sf.skin} />
        <Circle cx={f.eye.x + 4} cy={f.eye.y} r="2.5" fill={cl.dark} />
        <Polyline points={pts(f.shoulder, f.elbow)} fill="none" stroke={sf.shirt} strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        <Polyline points={pts(f.elbow, f.hand)} fill="none" stroke={sf.skin} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        {aided ? (
          <G>
            <Line x1={f.eye.x + 6} y1={f.eye.y} x2={f.screen.top.x + 30} y2={f.eye.y} stroke={cl.primary} strokeWidth="1.5" strokeDasharray="6 4" />
            <SvgText {...text} x={f.screen.top.x + 34} y={f.eye.y + 4}>eye level</SvgText>
            <SvgText {...text} fontSize={14} fontWeight="700" fill={cl.text} x={f.elbow.x + 12} y={f.elbow.y - 12}>{`${f.angle}°`}</SvgText>
            <Line x1={f.eye.x} y1={FLOOR_Y - 4} x2={f.screen.top.x} y2={FLOOR_Y - 4} stroke={cl.muted} strokeWidth="1.2" />
            <SvgText {...text} x={(f.eye.x + f.screen.top.x) / 2} y={FLOOR_Y + 14} textAnchor="middle">{`${desk.distance} cm to the screen`}</SvgText>
          </G>
        ) : null}
        {marks.map((m) => (
          <G key={m.id}>
            <Circle cx={m.at.x} cy={m.at.y} r="15" fill="none" stroke={sf.red} strokeWidth="2.5" />
            <Circle cx={m.at.x + 13} cy={m.at.y - 13} r="10" fill={sf.red} />
            <SvgText fontFamily={svgFont} fontSize={12} fontWeight="700" fill="#fff" x={m.at.x + 13} y={m.at.y - 9} textAnchor="middle">{String(m.n)}</SvgText>
          </G>
        ))}
        <G transform="translate(12 12)">
          <Rect width="132" height="92" rx="6" fill={cl.surface} stroke={cl.borderStrong} />
          <SvgText {...text} x="8" y="15">From above</SvgText>
          <Rect x="10" y="22" width="112" height="44" rx="2" fill={sf.wood} stroke={sf.woodEdge} />
          <Rect x={desk.keyboard === "side" ? 74 : 38} y={desk.keyboard === "far" ? 28 : 46} width="44" height="14" rx="2" fill={cl.metal} stroke={cl.outline} />
          {desk.wristRest ? <Rect x={desk.keyboard === "side" ? 74 : 38} y={desk.keyboard === "far" ? 43 : 61} width="44" height="4" rx="2" fill={cl.outline} /> : null}
          <Ellipse cx={desk.mouse === "far" ? 114 : desk.keyboard === "side" ? 66 : 92} cy={desk.mouse === "far" ? 28 : 54} rx="5" ry="7" fill={cl.metal} stroke={cl.outline} />
          <Path d="M 38 86 Q 60 74 82 86" fill="none" stroke={sf.shirt} strokeWidth="9" strokeLinecap="round" />
        </G>
      </Svg>
    </View>
  );
}

export function WorkstationControls({ s, onChange, disabled }: { s: Station; onChange: (next: Station) => void; disabled?: boolean }) {
  const d = s.desk;
  const to = <K extends keyof Desk>(k: K) => (v: Desk[K]) => onChange(set(s, k, v));
  return (
    <View style={{ gap: 10 }}>
      <Group title="Chair">
        <NumberRow label="Seat height" unit=" cm" value={d.seat} min={ranges.seat[0]} max={ranges.seat[1]} onChange={to("seat")} disabled={disabled} testID="seat" />
        <NumberRow label="Back rest angle" unit="°" step={5} value={d.back} min={ranges.back[0]} max={ranges.back[1]} onChange={to("back")} disabled={disabled} testID="back" />
        <SwitchRow label="Lumbar support" value={d.lumbar} onChange={to("lumbar")} disabled={disabled} testID="lumbar" />
        <ChoiceRow label="Footrest" value={String(d.footrest)} options={([0, 5, 10, 15] as const).map((v) => [String(v), footrestLabel[v]] as const)} onChange={(v) => onChange(set(s, "footrest", Number(v) as Desk["footrest"]))} disabled={disabled} testID="footrest" />
      </Group>
      <Group title="Screen">
        <NumberRow label="Screen height" unit=" cm" value={d.screenTop} min={ranges.screenTop[0]} max={ranges.screenTop[1]} onChange={to("screenTop")} disabled={disabled} testID="screen-height" />
        <NumberRow label="Screen distance" unit=" cm" value={d.distance} min={ranges.distance[0]} max={ranges.distance[1]} onChange={to("distance")} disabled={disabled} testID="screen-distance" />
        <NumberRow label="Screen tilt" unit="°" value={d.tilt} min={ranges.tilt[0]} max={ranges.tilt[1]} onChange={to("tilt")} disabled={disabled} testID="screen-tilt" />
      </Group>
      <Group title="Hands">
        <ChoiceRow label="Keyboard" value={d.keyboard} options={Object.entries(keyboardLabel) as [Desk["keyboard"], string][]} onChange={to("keyboard")} disabled={disabled} testID="keyboard" />
        <ChoiceRow label="Mouse" value={d.mouse} options={Object.entries(mouseLabel) as [Desk["mouse"], string][]} onChange={to("mouse")} disabled={disabled} testID="mouse" />
        <SwitchRow label="Wrist rest" value={d.wristRest} onChange={to("wristRest")} disabled={disabled} testID="wrist-rest" />
      </Group>
      <Group title="Room">
        <ChoiceRow label="Window" value={d.window} options={Object.entries(windowLabel) as [Desk["window"], string][]} onChange={to("window")} disabled={disabled} testID="window" />
        <SwitchRow label="Blinds drawn" value={d.blinds} onChange={to("blinds")} disabled={disabled} testID="blinds" />
        <ChoiceRow label="Lighting" value={d.light} options={Object.entries(lightLabel) as [Desk["light"], string][]} onChange={to("light")} disabled={disabled} testID="light" />
        <ChoiceRow label="Break timer" value={String(d.breaks)} options={([0, 30, 60, 120] as const).map((v) => [String(v), breaksLabel[v]] as const)} onChange={(v) => onChange(set(s, "breaks", Number(v) as Desk["breaks"]))} disabled={disabled} testID="breaks" />
      </Group>
    </View>
  );
}

export function WorkstationBench({ s, onChange, locked, aided }: { s: Station; onChange: (next: Station) => void; locked: boolean; aided: boolean }) {
  const t = useLabText();
  return (
    <View style={{ gap: 12 }}>
      <Text style={t.micro}>{`${s.person.name} · desk ${s.deskHeight} cm high`}</Text>
      <WorkstationFigure s={s} aided={aided} />
      {aided ? <FaultList items={marked(s).map((m) => ({ says: m.says, harm: m.injury }))} /> : null}
      <WorkstationControls s={s} onChange={onChange} disabled={locked} />
    </View>
  );
}
