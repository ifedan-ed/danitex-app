// The disappearing cross on the phone (the website's
// web/src/labs/RatesBench.tsx, drawn with react-native-svg): measure out
// the mixture, warm it if the run asks for it (watching the thermometer),
// add the acid, start the stopwatch, and stop it when the cross under the
// flask can no longer be seen from above. The reaction runs at whatever
// temperature the mixture really was, and the stopwatch is only as good as
// the thumb on it. The rules are rates.ts, the server's own sums.
import { useState } from "react";
import { Text, View } from "react-native";
import { Circle, ClipPath, Defs, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { Button } from "@/components/ui";
import { makeStyles } from "@/lib/theme";
import { paint } from "./apparatus";
import { Choices } from "./entry";
import { pointed } from "./guide";
import { BenchNote, Drawing, useKit, Label } from "./kit";
import { Pointed } from "./Pointed";
import { addAcid, advance, cloud, diluted, heat, measure, newBench, progress, reading, resetWatch, seen, startWatch, stopWatch, stopwatch, warmed,
  type Bench as RatesState } from "./rates";
import { ScaleLens } from "./ScaleLens";
import { Stopwatch } from "./Stopwatch";
import type { BenchProps, Lab } from "./types";
import { useBenchEvent } from "./useBenchEvent";
import { useTicker } from "./useTicker";

const W = 300;
const H = 300;
const flask = { x: 120, base: 250 };
const speeds = [1, 2, 4] as const;
// One clip id per bench is enough: a practical shows one rates bench at a time.
const clip = "rates-flask";

export const RatesBench = ({ lab, table, onRecord, focus, onEvent, now = () => performance.now() }: BenchProps<NonNullable<Lab["rates"]>> & {
  /** The wall clock, in milliseconds: the tests hand in their own, so the
   * flask warms and clouds only when they move time (as the newer benches). */
  now?: () => number;
}) => {
  const kit = useKit();
  const st = useSt();
  const runs = lab.runs ?? [];
  const hot = warmed(lab);
  const [at, setAt] = useState(0);
  const [bench, setBench] = useState<RatesState>(() => newBench(lab, now()));
  const [said, setSaid] = useState("");
  const run = runs[at];
  const p = run ? progress(lab, run, bench) : 0;
  const moving = bench.started !== null || bench.heating || (bench.mixed !== null && p < 1) || (bench.filled && bench.mixed === null && bench.temp > lab.room_c);
  const clock = useTicker(moving, now, (wall) => setBench((b) => advance(lab, b, wall)));
  // What happens in the flask by itself: the mixture reaching its temperature, and the cross going.
  useBenchEvent(onEvent, run && hot && bench.filled && bench.mixed === null && run.temp_c > lab.room_c && bench.temp >= run.temp_c - 0.5 ? `warmed ${at}` : null, "warmed");
  useBenchEvent(onEvent, run && p >= 1 ? `gone ${at}` : null, "gone");
  if (!run) return null;
  // Whatever is pressed happens at the moment it is pressed, not at the last frame drawn.
  const act = (change: (b: RatesState) => RatesState) => setBench((b) => change(advance(lab, b, clock.current())));
  const cloudy = cloud(p);
  const shown = stopwatch(bench);
  const running = bench.started !== null;
  const recorded = (row: number) => (table[row]?.[lab.time_column] ?? "").trim();
  const name = (r: typeof run) => [diluted(lab) || !hot ? `${r.thio_cm3} cm³ + ${r.water_cm3} cm³ water` : "", hot ? `${r.temp_c} °C` : ""].filter(Boolean).join(", ");
  const choose = (to: number) => { setAt(to); setSaid(""); setBench((b) => ({ ...newBench(lab, clock.current()), speed: b.speed })); };
  const record = () => {
    onRecord(at, lab.time_column, reading(shown));
    setSaid(`Recorded ${reading(shown)} s for ${name(run)}.`);
    onEvent?.("record");
    if (runs.every((_, i) => i === at || recorded(i) !== "")) onEvent?.("complete");
  };

  const depth = bench.filled ? 52 + (bench.mixed !== null ? 5 : 0) : 0;
  const wide = (d: number) => 46 - (d * 34) / 96;
  const words = seen(bench, p);
  const described = `A conical flask standing on a sheet of paper marked with a cross${hot ? ", on a tripod over a Bunsen burner, with a thermometer in it" : ""}. ` +
    `${bench.heating ? "The burner is lit. " : ""}${words}`;
  const outline = `M ${flask.x - 46} ${flask.base} L ${flask.x - 12} ${flask.base - 96} L ${flask.x + 12} ${flask.base - 96} L ${flask.x + 46} ${flask.base} Z`;

  return (
    <View style={kit.bench}>
      <View style={st.stageRow}>
        <View style={[kit.stage, { flex: hot ? 1.65 : 1 }]}>
          <Drawing w={W} h={H} label={described}>
            <Defs><ClipPath id={clip}><Path d={outline} /></ClipPath></Defs>
            <Rect x={0} y={H - 12} width={W} height={12} {...paint.top} />
            {hot ? (
              <G>
                <Rect x={flask.x - 62} y={flask.base + 6} width={124} height={4} {...paint.metalDark} />
                <Path d={`M ${flask.x - 54} ${flask.base + 10} L ${flask.x - 64} ${H - 12} M ${flask.x + 54} ${flask.base + 10} L ${flask.x + 64} ${H - 12}`} {...paint.leg} />
                <Rect x={flask.x - 8} y={H - 26} width={16} height={14} rx={2} {...paint.metal} />
                {bench.heating ? <Path d={`M ${flask.x} ${flask.base + 8} C ${flask.x - 8} ${flask.base + 18} ${flask.x - 5} ${H - 30} ${flask.x} ${H - 26} C ${flask.x + 5} ${H - 30} ${flask.x + 8} ${flask.base + 18} ${flask.x} ${flask.base + 8} Z`} {...paint.flame} /> : null}
              </G>
            ) : null}
            {/* The paper with its cross, seen edge on, and the flask on it. */}
            <Rect x={flask.x - 62} y={flask.base} width={124} height={5} {...paint.tile} />
            {bench.filled ? (
              <G clipPath={`url(#${clip})`}>
                <Rect x={flask.x - 46} y={flask.base - depth} width={92} height={depth} {...paint.water} />
                <Rect x={flask.x - 46} y={flask.base - depth} width={92} height={depth} {...paint.sulphur} opacity={cloudy} />
              </G>
            ) : null}
            <Path d={`M ${flask.x - 12} ${flask.base - 122} L ${flask.x - 12} ${flask.base - 96} L ${flask.x - 46} ${flask.base} L ${flask.x + 46} ${flask.base} L ${flask.x + 12} ${flask.base - 96} L ${flask.x + 12} ${flask.base - 122}`} {...paint.glass} />
            {bench.filled ? <Line x1={flask.x - wide(depth)} x2={flask.x + wide(depth)} y1={flask.base - depth} y2={flask.base - depth} {...paint.glassMark} /> : null}
            {hot ? (
              <G>
                <Rect x={flask.x + 2} y={flask.base - 190} width={5} height={176} rx={2.5} {...paint.thermometer} />
                <Rect x={flask.x + 3.5} y={flask.base - 16 - (bench.temp - 10) * 1.9} width={2} height={(bench.temp - 10) * 1.9} {...paint.threadFill} />
                <Circle cx={flask.x + 4.5} cy={flask.base - 12} r={5} {...paint.threadFill} />
              </G>
            ) : null}
            {/* Looking down through the mouth of the flask at the cross. */}
            <G>
              <Circle cx={232} cy={92} r={52} {...paint.tile} />
              <Path d="M 207 67 L 257 117 M 257 67 L 207 117" {...paint.cross} />
              {bench.filled ? <Circle cx={232} cy={92} r={52} {...paint.water} /> : null}
              <Circle cx={232} cy={92} r={52} {...paint.sulphur} opacity={cloudy} />
              <Circle cx={232} cy={92} r={52} {...paint.glass} />
              <Circle cx={232} cy={92} r={15} {...paint.glass} />
              <SvgText x={232} y={164} textAnchor="middle" {...paint.part} fontSize={14}>From above</SvgText>
            </G>
          </Drawing>
        </View>
        {hot ? (
          <View style={[kit.stage, { flex: 1 }]}>
            <ScaleLens vertical rising thread name="The thermometer" what="The top of the thread" unit="°C" testid="thermometer" value={bench.temp} division={1} span={26} />
          </View>
        ) : null}
      </View>
      {hot ? <BenchNote text="The thermometer, magnified. One small division is 1 °C." /> : null}

      <Choices label="Mixture" value={at} pointed={pointed(focus, "mixture")} onChange={choose}
        options={runs.map((r, i) => ({ value: i, label: hot && !diluted(lab) ? `${r.temp_c} °C` : `${r.thio_cm3} cm³`, done: recorded(i) !== "" }))} />

      <Pointed on={pointed(focus, "flask")}>
        <View style={{ gap: 8 }}>
          <Label>In the flask</Label>
          <Button kind={bench.filled ? "outline" : "primary"} icon="flask" testID="rates-measure"
            label={bench.filled ? "Wash the flask, measure again" : "Measure out the mixture"}
            onPress={() => { act((b) => measure(lab, b)); setSaid(""); onEvent?.("measure"); }} />
          {/* A button's label stays on one line on a phone, so the amounts are said under it. */}
          <BenchNote text={`${run.thio_cm3} cm³ of sodium thiosulphate solution${run.water_cm3 > 0 ? ` and ${run.water_cm3} cm³ of water` : ""}, into the flask on the cross.`} />
          {hot ? (
            <Button kind="outline" icon="zap" label={bench.heating ? "Turn the burner off" : "Light the burner"} disabled={!bench.filled || bench.mixed !== null}
              onPress={() => act((b) => heat(b, !b.heating))} />
          ) : null}
          <Button kind={bench.filled && bench.mixed === null && !bench.heating ? "primary" : "outline"} label={`Add ${lab.acid_cm3} cm³ of acid`}
            disabled={!bench.filled || bench.mixed !== null} onPress={() => { act(addAcid); onEvent?.("acid"); }} testID="rates-acid" />
          {hot ? <BenchNote text={`Warm this one to ${run.temp_c} °C. Take the flame away in time: the acid goes in at whatever the thermometer reads.`} /> : null}
          <Text style={st.seen}>{words}</Text>
        </View>
      </Pointed>

      <Stopwatch shown={shown} running={running} pointed={pointed(focus, "watch")}
        onStart={() => act(startWatch)} onStop={() => { act(stopWatch); onEvent?.("timed"); }} onReset={() => act(resetWatch)}
        speed={bench.speed} speeds={speeds} onSpeed={(v) => act((b) => ({ ...b, speed: v }))}
        note="Faster, the reaction and the stopwatch run faster together: the time is the same, but your hand is no quicker." />

      <Pointed on={(pointed(focus, "record") && !running && shown > 0) || undefined}>
        <View style={{ gap: 6 }}>
          <Button kind="primary" disabled={running || shown === 0} onPress={record} testID="rates-record"
            label={!running && shown > 0 ? `Record ${reading(shown)} s` : "Record the time"} />
          <BenchNote text={`For ${name(run)}.`} />
        </View>
      </Pointed>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite">{said}</Text> : null}
    </View>
  );
};

const useSt = makeStyles((colors) => ({
  stageRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  seen: { color: colors.text, fontSize: 15, fontWeight: "600", lineHeight: 21 },
  said: { color: colors.okFg, fontSize: 15, fontWeight: "600", lineHeight: 21 },
}));
