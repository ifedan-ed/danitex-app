// The learner's stopwatch, started and stopped by their own hand, and the
// bench's speed beside it (web/src/labs/Stopwatch.tsx, the same props):
// faster, the apparatus and the stopwatch run faster together, so a reading
// is the same at any speed. Its face shows minutes and seconds once a run
// can last longer than a minute. On a phone the Start/Stop key is large and
// sits right under the face, because timing is done by the thumb.
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Button, Segmented } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { BenchNote, useKit } from "./kit";
import { Pointed } from "./Pointed";

export function Stopwatch({ shown, running, onStart, onStop, onReset, speed, speeds, onSpeed, long = false, note, pointed }: {
  shown: number;
  running: boolean;
  onStart: () => void;
  onStop: () => void;
  onReset: () => void;
  speed: number;
  speeds: readonly number[];
  onSpeed: (speed: number) => void;
  long?: boolean;
  note: string;
  /** The step of the lab's guide in hand is about this (guide.ts). */
  pointed?: true;
}) {
  const kit = useKit();
  const colors = useColors();
  const sw = useSw();
  return (
    <Pointed on={pointed}>
      <View style={sw.box}>
        <View style={sw.head}>
          <Icon name="timer" size={15} color={colors.subtle} />
          <Text style={kit.label}>Stopwatch</Text>
        </View>
        <Text style={sw.face} accessibilityRole="timer" accessibilityLabel={`Stopwatch: ${long ? watchClock(shown) : shown.toFixed(1)} ${long ? "minutes and seconds" : "seconds"}`}>
          {long ? watchClock(shown) : shown.toFixed(1)}<Text style={sw.unit}>{long ? " min:s" : " s"}</Text>
        </Text>
        <View style={sw.keys}>
          <Button kind={running ? "danger" : "primary"} icon={running ? "pause" : "play"} label={running ? "Stop" : "Start"}
            onPress={running ? onStop : onStart} style={{ flex: 1 }} testID="watch-startstop" />
          <Button icon="reset" label="Reset" disabled={running || shown === 0} onPress={onReset} />
        </View>
        <Text style={kit.label}>Speed</Text>
        <Segmented value={String(speed)} onChange={(v) => onSpeed(Number(v))} options={speeds.map((s) => [String(s), `${s}×`] as [string, string])} />
        <BenchNote text={note} />
      </View>
    </Pointed>
  );
}

/** Minutes and seconds to a tenth: 2:30.0. */
export function watchClock(s: number): string {
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest < 10 ? "0" : ""}${rest.toFixed(1)}`;
}

const useSw = makeStyles((colors) => ({
  box: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.well },
  head: { flexDirection: "row", alignItems: "center", gap: 6 },
  face: { fontSize: 40, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"], letterSpacing: -0.5 },
  unit: { fontSize: 18, fontWeight: "400", color: colors.subtle },
  keys: { flexDirection: "row", gap: 10 },
}));
