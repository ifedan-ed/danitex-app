// The lessons' drawings, ported from web/src/electricity/Figures.tsx to
// react-native-svg (the same coordinates; keep the two in step). Each scales
// to the phone's width from its own viewBox. The website's classes are the
// props below; its letters are drawn a size larger (as the website's phone
// layout does) so they stay readable at a phone's scale.
import { View } from "react-native";
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { palettes, useColors, useScheme, type Palette, type Scheme } from "@/lib/theme";
import { els, svgFont, type El } from "./Symbols";

// A figure's lettering and lines, for a palette.
function lookFor(colors: Palette, el: El) {
  return {
    colors, el,
    name: { fontFamily: svgFont, fontSize: 15, fontWeight: "700" as const, fill: colors.text },
    note: { fontFamily: svgFont, fontSize: 13.5, fontWeight: "500" as const, fill: colors.muted },
    small: { fontFamily: svgFont, fontSize: 13, fontWeight: "500" as const, fill: colors.muted },
    leadLine: { stroke: colors.text, strokeWidth: 2.5, strokeLinecap: "round" as const, fill: "none" },
    outline: { fill: "none", stroke: colors.text, strokeWidth: 2.5 },
  };
}

const looks: Record<Scheme, ReturnType<typeof lookFor>> = { light: lookFor(palettes.light, els.light), dark: lookFor(palettes.dark, els.dark) };

// The water loop, the plug and the heater are pictures of things (a grey
// pipe, a white plug, a metal case), so they stay drawn as on paper: the
// light look on a white ground in both schemes. The graph is drawn by code,
// as a chart, so it follows the scheme on the lesson's card.
const paperLook = looks.light;

function Figure({ w, h, label, paper, children }: { w: number; h: number; label: string; paper?: boolean; children: React.ReactNode }) {
  const c = useColors();
  const scheme = useScheme();
  // In light the card is already white, so the figure keeps no ground of its own, as before.
  const ground = paper && scheme === "dark" ? { backgroundColor: c.paper, borderRadius: 10 } : null;
  return (
    <View style={[{ width: "100%", aspectRatio: w / h }, ground]} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`}>{children}</Svg>
    </View>
  );
}

/** Water pumped round a loop of pipe with a narrow part: the picture of a circuit. */
export function WaterFigure() {
  const { colors, el, name, note, small } = paperLook;
  const loop = "M330,96 L330,60 Q330,50 320,50 L120,50 Q110,50 110,60 L110,176 Q110,186 120,186 L320,186 Q330,186 330,176 L330,140";
  return (
    <Figure paper w={440} h={236} label="A pump drives water round a closed loop of pipe. One part of the pipe is narrow. The pump stands for the cell, the flowing water for the current, the narrow pipe for a resistance, and the difference in pressure across the narrow pipe for the p.d.">
      <Path d={loop} fill="none" stroke={el.pipe} strokeWidth={20} strokeLinejoin="round" />
      <Path d={loop} fill="none" stroke={el.water} strokeWidth={14} strokeLinejoin="round" />
      <Path d="M321,92 L326,102 L326,134 L321,144 L339,144 L334,134 L334,102 L339,92 Z" fill={el.pipe} />
      <Line x1={330} y1={96} x2={330} y2={140} stroke={el.water} strokeWidth={4} />
      {[[200, 50, 0], [250, 50, 0], [240, 186, 180], [190, 186, 180], [110, 150, 270]].map(([x, y, r]) => (
        <Path key={`${x}-${y}`} d="M-5,-5 L4,0 L-5,5" fill="none" stroke={colors.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" transform={`translate(${x} ${y}) rotate(${r})`} />
      ))}
      <Circle cx={110} cy={104} r={24} fill={el.surface} stroke={colors.text} strokeWidth={2.5} />
      <Path d="M110,90 L122,112 L98,112 Z" fill={el.pipe} />
      <SvgText x={80} y={100} textAnchor="end" {...name}>Pump</SvgText>
      <SvgText x={80} y={117} textAnchor="end" {...note}>the cell</SvgText>
      <SvgText x={220} y={20} textAnchor="middle" {...name}>Water flowing</SvgText>
      <SvgText x={220} y={37} textAnchor="middle" {...note}>the current</SvgText>
      <SvgText x={346} y={114} {...name}>Narrow</SvgText>
      <SvgText x={346} y={130} {...name}>pipe</SvgText>
      <SvgText x={346} y={146} {...note}>a resistance</SvgText>
      <SvgText x={220} y={110} textAnchor="middle" {...name}>Pressure difference</SvgText>
      <SvgText x={220} y={127} textAnchor="middle" {...note}>across the narrow pipe:</SvgText>
      <SvgText x={220} y={144} textAnchor="middle" {...note}>the p.d. (voltage)</SvgText>
      <SvgText x={318} y={84} textAnchor="end" {...small}>high pressure</SvgText>
      <SvgText x={318} y={164} textAnchor="end" {...small}>low pressure</SvgText>
      <SvgText x={220} y={226} textAnchor="middle" {...note}>The same water goes round and round. None is used up.</SvgText>
    </Figure>
  );
}

/** P.d. against current: a straight line through the origin for a resistor,
 * with the points given; and, if asked, the curve of a filament lamp. */
export function VIGraph({ points, lamp }: { points: readonly { amps: number; volts: number }[]; lamp?: boolean }) {
  const { colors, el, name, note, small } = looks[useScheme()];
  const ox = 56;
  const oy = 196;
  const x = (a: number) => ox + (a / 0.5) * 240;
  const y = (v: number) => oy - (v / 5) * 170;
  const grid = { stroke: colors.border, strokeWidth: 1 };
  return (
    <Figure w={330} h={240} label={lamp
      ? "A graph of p.d. against current. The resistor gives a straight line through the origin. The filament lamp gives a curve that bends upwards: as it gets hotter, more p.d. is needed for each extra ampere."
      : "A graph of p.d. against current for the resistor: the readings lie on a straight line through the origin, with a slope of 10 ohms."}>
      {[1, 2, 3, 4, 5].map((v) => <Line key={v} x1={ox} y1={y(v)} x2={x(0.5)} y2={y(v)} {...grid} />)}
      {[0.1, 0.2, 0.3, 0.4, 0.5].map((a) => <Line key={a} x1={x(a)} y1={oy} x2={x(a)} y2={y(5)} {...grid} />)}
      <Path d={`M${ox},${y(5) - 8} L${ox},${oy} L${x(0.5) + 8},${oy}`} fill="none" stroke={colors.text} strokeWidth={2} />
      {[0, 1, 2, 3, 4, 5].map((v) => <SvgText key={v} x={ox - 8} y={y(v) + 4} textAnchor="end" {...small}>{String(v)}</SvgText>)}
      {[0.1, 0.2, 0.3, 0.4, 0.5].map((a) => <SvgText key={a} x={x(a)} y={oy + 16} textAnchor="middle" {...small}>{a.toFixed(1)}</SvgText>)}
      <SvgText x={x(0.25)} y={oy + 36} textAnchor="middle" {...note}>Current, I / A</SvgText>
      <G transform={`translate(16 ${y(2.5)}) rotate(-90)`}><SvgText textAnchor="middle" {...note}>P.d., V / V</SvgText></G>
      <Line x1={x(0)} y1={y(0)} x2={x(0.46)} y2={y(4.6)} stroke={colors.primary} strokeWidth={2.5} strokeLinecap="round" />
      {points.map((p) => <Circle key={p.amps} cx={x(p.amps)} cy={y(p.volts)} r={4.5} fill={el.surface} stroke={colors.primary} strokeWidth={2.5} />)}
      {lamp ? (
        <>
          <Path d={`M${x(0)},${y(0)} Q${x(0.3)},${y(0.9)} ${x(0.42)},${y(4.6)}`} fill="none" stroke={el.current} strokeWidth={2.5} strokeDasharray={[7, 5]} />
          <SvgText x={x(0.2)} y={y(3.1)} textAnchor="end" {...name}>resistor</SvgText>
          <SvgText x={x(0.36)} y={y(0.9)} {...name} fill={el.current}>lamp</SvgText>
        </>
      ) : <SvgText x={x(0.24)} y={y(1.5)} {...note}>slope = V ÷ I = 10 Ω</SvgText>}
    </Figure>
  );
}

/** A three-pin plug with its cover off, cable at the bottom. */
export function PlugFigure() {
  const { colors, el, name, note } = paperLook;
  const wire = (colour: string) => ({ fill: "none", stroke: colour, strokeWidth: 7, strokeLinecap: "round" as const });
  const pin = { fill: el.brass, stroke: colors.muted, strokeWidth: 1.5 };
  const leader = { stroke: colors.subtle, strokeWidth: 1 };
  return (
    <Figure paper w={440} h={300} label="A three-pin plug with its cover off and the cable coming in at the bottom. The earth wire, green and yellow, goes to the top pin. The neutral wire, blue, goes to the left pin. The live wire, brown, goes to the right pin through the fuse.">
      <Path d="M150,20 L290,20 Q322,20 322,52 L322,214 Q322,246 290,246 L150,246 Q118,246 118,214 L118,52 Q118,20 150,20 Z" fill={el.plug} stroke={colors.muted} strokeWidth={2.5} />
      <Rect x={205} y={232} width={30} height={68} fill={colors.well} stroke={colors.muted} strokeWidth={2} />
      <Rect x={196} y={222} width={48} height={12} rx={3} fill={colors.well} stroke={colors.muted} strokeWidth={2} />
      <Path d="M220,226 L220,74" {...wire(el.green)} />
      <Path d="M220,226 L220,74" fill="none" stroke={el.yellow} strokeWidth={7} strokeDasharray={[9, 9]} />
      <Path d="M212,226 C204,196 162,196 162,140" {...wire(el.blue)} />
      <Path d="M228,226 C236,208 270,226 278,196" {...wire(el.brown)} />
      <Rect x={210} y={36} width={20} height={42} rx={2} {...pin} />
      <Rect x={144} y={120} width={36} height={20} rx={2} {...pin} />
      <Rect x={260} y={120} width={36} height={20} rx={2} {...pin} />
      <Rect x={269} y={142} width={18} height={52} rx={3} fill={el.surface} stroke={colors.muted} strokeWidth={1.5} />
      <Rect x={269} y={142} width={18} height={9} rx={2} {...pin} />
      <Rect x={269} y={185} width={18} height={9} rx={2} {...pin} />
      <SvgText x={336} y={48} {...name}>Earth</SvgText>
      <SvgText x={336} y={64} {...note}>green and</SvgText>
      <SvgText x={336} y={79} {...note}>yellow</SvgText>
      <Line x1={232} y1={50} x2={330} y2={46} {...leader} />
      <SvgText x={336} y={126} {...name}>Live</SvgText>
      <SvgText x={336} y={142} {...note}>brown</SvgText>
      <Line x1={298} y1={128} x2={330} y2={124} {...leader} />
      <SvgText x={336} y={176} {...name}>Fuse</SvgText>
      <SvgText x={336} y={192} {...note}>on the</SvgText>
      <SvgText x={336} y={207} {...note}>live side</SvgText>
      <Line x1={289} y1={170} x2={330} y2={172} {...leader} />
      <SvgText x={104} y={126} textAnchor="end" {...name}>Neutral</SvgText>
      <SvgText x={104} y={142} textAnchor="end" {...note}>blue</SvgText>
      <Line x1={142} y1={128} x2={110} y2={124} {...leader} />
      <SvgText x={104} y={232} textAnchor="end" {...name}>Cable grip</SvgText>
      <SvgText x={104} y={248} textAnchor="end" {...note}>holds the</SvgText>
      <SvgText x={104} y={263} textAnchor="end" {...note}>cable</SvgText>
      <Line x1={194} y1={228} x2={110} y2={230} {...leader} />
    </Figure>
  );
}

/** An appliance with a metal case, and what earthing does when the live
 * wire touches the case. */
export function EarthFigure() {
  const { colors, el, name, note, small, leadLine, outline } = paperLook;
  return (
    <Figure paper w={440} h={262} label="A heater with a metal case. The live wire, with the fuse and the switch in it, and the neutral wire go to the heating element. The earth wire joins the case to the ground. A fault has let the live wire touch the case: a large current flows from the live wire through the case and down the earth wire, and it melts the fuse.">
      <Rect x={236} y={34} width={176} height={124} rx={10} fill={el.case} stroke={colors.text} strokeWidth={3} />
      <SvgText x={324} y={150} textAnchor="middle" {...note}>Metal case</SvgText>
      <Path d="M24,62 L74,62 M114,62 L140,62 M176,62 L300,62 L300,70" {...leadLine} />
      <Rect x={74} y={54} width={40} height={16} rx={2} {...outline} fill={el.surface} />
      <Line x1={74} y1={62} x2={114} y2={62} stroke={colors.text} strokeWidth={1.5} />
      <Line x1={140} y1={62} x2={176} y2={62} {...leadLine} />
      <Circle cx={140} cy={62} r={3.5} fill={el.surface} stroke={colors.text} strokeWidth={2} />
      <Circle cx={176} cy={62} r={3.5} fill={el.surface} stroke={colors.text} strokeWidth={2} />
      <Path d="M300,70 L292,74 L308,82 L292,90 L308,98 L292,106 L300,110 L300,118" {...leadLine} strokeLinejoin="round" />
      <Path d="M300,118 L300,126 L24,126" {...leadLine} />
      <Path d="M324,158 L324,206" fill="none" stroke={el.green} strokeWidth={7} strokeLinecap="round" />
      <Path d="M324,158 L324,206" fill="none" stroke={el.yellow} strokeWidth={7} strokeDasharray={[9, 9]} />
      <Path d="M306,206 L342,206 M312,214 L336,214 M318,222 L330,222" {...leadLine} />
      <Path d="M262,62 L262,34" stroke={el.current} strokeWidth={2.5} />
      <Path d="M262,26 L266,34 L274,32 L268,38 L272,46 L262,42 L252,46 L256,38 L250,32 L258,34 Z" fill={el.lamp} stroke={el.current} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M44,50 L196,50 M208,50 L250,50 M278,26 L330,26 M344,170 L344,196" fill="none" stroke={el.current} strokeWidth={2} strokeDasharray={[5, 4]} />
      <Path d="M196,45 L206,50 L196,55 Z M250,45 L260,50 L250,55 Z M330,21 L340,26 L330,31 Z M339,196 L344,206 L349,196 Z" fill={el.current} />
      <SvgText x={24} y={84} {...name}>Live</SvgText>
      <SvgText x={24} y={146} {...name}>Neutral</SvgText>
      <SvgText x={94} y={90} textAnchor="middle" {...small}>fuse</SvgText>
      <SvgText x={158} y={90} textAnchor="middle" {...small}>switch</SvgText>
      <SvgText x={314} y={98} {...small}>element</SvgText>
      <SvgText x={232} y={20} textAnchor="end" {...small} fill={el.current}>fault: live touches the case</SvgText>
      <SvgText x={352} y={186} {...name}>Earth</SvgText>
      <SvgText x={352} y={202} {...name}>wire</SvgText>
      <SvgText x={324} y={244} textAnchor="middle" {...note}>the ground</SvgText>
    </Figure>
  );
}
