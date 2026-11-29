// The devices drawn as on the website (web/src/complabs/networks/DeviceArt.tsx),
// centred on 0,0 in a box about 56 by 44 units, in react-native-svg with the
// labs' palette, light or dark as the phone is.
import { Circle, Ellipse, G, Path, Rect } from "react-native-svg";

import { useScheme, type Scheme } from "@/lib/theme";
import { clFor, type LabColours } from "../palette";
import type { DeviceKind } from "./net";

// The website's --cl-net-* tokens (networks/networks.css), both schemes: in
// dark the cables are lighter, so each still reads on the dark desk.
const nets = {
  light: {
    utp: "#2f6fb8", coax: "#2b3238", fibre: "#e07d1f", wifi: "#6f8696",
    desk: "#f4f7f9", grid: "#e3e9ed", screen: "#5b9fd8", switchFill: "#d9e9f7",
  },
  dark: {
    utp: "#5d9be0", coax: "#c4cdd3", fibre: "#f0953c", wifi: "#8fa6b5",
    desk: "#161d21", grid: "#222b30", screen: "#3f7fb8", switchFill: "#20384d",
  },
} as const;
export type NetColours = (typeof nets)[Scheme];

/** The network drawing's own colours on screen now. */
export function useNet(): NetColours {
  return nets[useScheme()];
}

// The paint for each kind of shape, made once per scheme.
function paintsOf(cl: LabColours, net: NetColours) {
  return {
    cl, net,
    body: { fill: cl.surface, stroke: cl.muted, strokeWidth: 1.6 },
    dark: { fill: cl.chip, stroke: cl.outline, strokeWidth: 1.2 },
    line: { fill: "none", stroke: cl.muted, strokeWidth: 1.8, strokeLinecap: "round" as const },
    arrow: { fill: "none", stroke: cl.text, strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const },
    led: { fill: cl.green },
    wave: { fill: "none", stroke: net.utp, strokeWidth: 2, strokeLinecap: "round" as const },
  };
}
const paints = { light: paintsOf(clFor("light"), nets.light), dark: paintsOf(clFor("dark"), nets.dark) };

export function DeviceArt({ kind }: { kind: DeviceKind }) {
  const { cl, net, body, dark, line, arrow, led, wave } = paints[useScheme()];
  switch (kind) {
    case "pc":
      return (
        <G>
          <Rect x={-26} y={-21} width={36} height={27} rx={3} {...body} />
          <Rect x={-23} y={-18} width={30} height={20} rx={1} fill={net.screen} />
          <Path d="M-11 6 v6 M-17 13 h12" {...line} />
          <Rect x={14} y={-21} width={12} height={34} rx={2} {...body} />
          <Path d="M17 -15 h6 M17 -11 h6" {...line} />
          <Circle cx={20} cy={7} r={1.6} {...led} />
        </G>
      );
    case "laptop":
      return (
        <G>
          <Rect x={-18} y={-19} width={36} height={25} rx={3} {...body} />
          <Rect x={-15} y={-16} width={30} height={19} rx={1} fill={net.screen} />
          <Path d="M-25 7 H25 L21 14 H-21 Z" {...body} />
        </G>
      );
    case "phone":
      return (
        <G>
          <Rect x={-10} y={-21} width={20} height={38} rx={4} {...dark} />
          <Rect x={-8} y={-17} width={16} height={28} rx={1} fill={net.screen} />
          <Circle cx={0} cy={14} r={1.5} {...led} />
        </G>
      );
    case "printer":
      return (
        <G>
          <Rect x={-13} y={-21} width={26} height={14} fill={cl.sheet} stroke={cl.sheetEdge} />
          <Rect x={-24} y={-9} width={48} height={19} rx={3} {...body} />
          <Rect x={-15} y={9} width={30} height={7} fill={cl.sheet} stroke={cl.sheetEdge} />
          <Circle cx={17} cy={-2} r={1.8} {...led} />
        </G>
      );
    case "server":
      return (
        <G>
          <Rect x={-15} y={-22} width={30} height={40} rx={3} {...dark} />
          {[-16, -6, 4].map((y) => <G key={y}><Rect x={-11} y={y} width={22} height={7} rx={1} fill={cl.outline} /><Circle cx={7} cy={y + 3.5} r={1.4} {...led} /></G>)}
        </G>
      );
    case "hub":
    case "switch":
      return (
        <G>
          <Rect x={-27} y={-11} width={54} height={22} rx={3} {...body} fill={kind === "switch" ? net.switchFill : cl.surface} />
          {[-21, -14, -7, 0, 7, 14].map((x) => <Rect key={x} x={x} y={2} width={5} height={4.5} fill={cl.chip} />)}
          {kind === "switch" ? <Path d="M-8 -6 h16 l-3 -2.5 M8 -6 l-3 2.5 M8 -2 h-16 l3 -2.5 M-8 -2 l3 2.5" {...arrow} /> : <Path d="M-7 -4 h14" {...line} />}
          <Circle cx={22} cy={-5} r={1.5} {...led} />
        </G>
      );
    case "router":
      return (
        <G>
          <Ellipse cx={0} cy={4} rx={24} ry={11} {...body} fill={net.switchFill} />
          <Ellipse cx={0} cy={-3} rx={24} ry={11} {...body} fill={net.switchFill} />
          <Path d="M-4 -3 h-11 l3 -2.5 M-15 -3 l3 2.5 M4 -3 h11 l-3 -2.5 M15 -3 l-3 2.5 M0 -6 v-5 M0 0 v5" {...arrow} />
        </G>
      );
    case "modem":
      return (
        <G>
          <Rect x={-22} y={-6} width={44} height={17} rx={4} {...body} />
          {[-14, -8, -2].map((x) => <Circle key={x} cx={x} cy={2.5} r={1.7} {...led} />)}
          <Path d="M-20 -14 q5 -8 10 0 t10 0 t10 0 t10 0" {...wave} />
        </G>
      );
    case "wap":
      return (
        <G>
          <Ellipse cx={0} cy={9} rx={20} ry={7} {...body} />
          <Circle cx={0} cy={-5} r={2.6} fill={net.utp} />
          <Path d="M-7 -10 a9 9 0 0 1 14 0 M-12 -15 a16 16 0 0 1 24 0 M-17 -20 a23 23 0 0 1 34 0" {...wave} />
        </G>
      );
    case "internet":
      return <Path d="M-20 14 a10 10 0 0 1 -2 -20 a13 13 0 0 1 24 -6 a10 10 0 0 1 18 8 a9 9 0 0 1 -2 18 z" fill={cl.surface} stroke={net.utp} strokeWidth={2} />;
  }
}
