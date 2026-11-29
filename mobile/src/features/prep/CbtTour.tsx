// "How the CBT works" on a phone (web/src/prep/cbt/CbtTour.tsx): the tour's
// steps (cbtTour.ts) one at a time in a sheet, Back and Next at its foot.
// Before a first paper it ends in starting the paper, which can also be
// done from any step (the paper's clock starts when it is dealt, so the
// tour never stands in the way); opened from the setup's help button, it
// only shows and closes.
import { useState } from "react";
import { Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Sheet } from "@/components/Sheet";
import { Button } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { gutter, makeStyles } from "@/lib/theme";
import type { CbtChoice } from "./cbt";
import { tourSteps as stepsFor } from "./cbtTour";

export function CbtTour({ open, preview, busy, onStart, onClose, clock }: {
  open: boolean;
  /** The clock chosen on the setup, which the clock step describes. */
  clock: CbtChoice["clock"];
  /** Opened to read, not before starting a paper. */
  preview: boolean;
  busy?: boolean;
  onStart: () => void;
  onClose: () => void;
}) {
  const brand = useBrand();
  const st = useSt();
  const tourSteps = stepsFor(clock);
  const [step, setStep] = useState(0);
  // Each opening starts at the first step. Set while drawing, when `open`
  // turns true, rather than in an effect, so the sheet never shows the old
  // step for a frame first (React's "adjusting state when a prop changes").
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setStep(0);
  }
  const s = tourSteps[step] ?? tourSteps[0]!;
  const last = step === tourSteps.length - 1;
  const close = () => { if (!busy) onClose(); };
  return (
    <Sheet open={open} title="How the CBT works" onClose={close} testID="cbt-tour"
      footer={
        <>
          {step > 0 ? <Button kind="outline" icon="left" label="Back" onPress={() => setStep(step - 1)} style={{ flex: 1 }} /> : null}
          {!last ? <Button kind="primary" label="Next" onPress={() => setStep(step + 1)} style={{ flex: 1 }} testID="cbt-tour-next" />
            : preview ? <Button kind="primary" label="Done" onPress={onClose} style={{ flex: 1 }} testID="cbt-tour-done" />
              : <Button kind="primary" icon="play" label="Start the paper" busy={busy} onPress={onStart} style={{ flex: 1.4 }} testID="cbt-tour-start" />}
        </>
      }>
      <View style={st.body}>
        <View style={st.top}>
          <View style={[st.icon, { backgroundColor: brand.soft }]}><Icon name={s.icon} size={20} color={brand.primary} /></View>
          <View style={{ flex: 1 }}>
            <Text style={st.count}>{`${step + 1} of ${tourSteps.length}`}</Text>
            <Text style={st.title} accessibilityRole="header">{s.title}</Text>
          </View>
        </View>
        {s.lines.map((l) => <Text key={l} style={st.line}>{l}</Text>)}
        {s.legend ? (
          // The palette's three states, drawn as the player draws them (Player.tsx cellBtn).
          <View style={{ gap: 8 }}>
            <Key label="Answered" style={{ backgroundColor: brand.primary, borderColor: brand.primary }} />
            <Key label="Not answered" />
            <Key label="Flagged for review" style={st.flag} />
          </View>
        ) : null}
        {s.after?.map((l) => <Text key={l} style={st.line}>{l}</Text>)}
        {s.note ? <Text style={st.note}>{s.note}</Text> : null}
        <View style={st.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {tourSteps.map((x, i) => <View key={x.title} style={[st.dot, i <= step && { backgroundColor: brand.primary }, i === step && st.dotOn]} />)}
        </View>
        {!preview && !last ? (
          <Button label="Skip tour and start" busy={busy} onPress={onStart} testID="cbt-tour-skip" />
        ) : null}
      </View>
    </Sheet>
  );
}

function Key({ label, style }: { label: string; style?: object }) {
  const st = useSt();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={[st.key, style]} />
      <Text style={st.line}>{label}</Text>
    </View>
  );
}

const useSt = makeStyles((colors) => ({
  body: { paddingHorizontal: gutter + 2, paddingTop: 14, paddingBottom: 6, gap: 12 },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  count: { color: colors.subtle, fontSize: 12.5, fontWeight: "700" },
  title: { color: colors.text, fontSize: 18, fontWeight: "800" },
  line: { color: colors.text, fontSize: 15, lineHeight: 22 },
  note: { color: colors.muted, fontSize: 13.5, lineHeight: 20, padding: 10, borderRadius: 10, backgroundColor: colors.well },
  key: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border },
  flag: { borderColor: colors.gold, borderWidth: 3 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 6, paddingTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 18 },
}));
